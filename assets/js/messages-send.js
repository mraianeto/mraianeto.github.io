// Sends a message of the site to my e-mail (used by messages.js and latex-editor.js).
//
//   const result = await window.sendWebsiteMessage({ name, email, subject, message, files, honey, doc, equations });
//   message: plain text; doc and equations (optional, from rich-editor.js): the formatted message and the
//   PNG of each equation, which my mailer turns into the HTML of the e-mail (equations as inline images);
//   result: { ok: true, mode: "sent" }       delivered by my mailer (tools/messages-mailer.gs)
//           { ok: true, mode: "mailto" }     no mailer configured: the visitor's e-mail program was opened
//           { ok: false, error: "..." }
//
// The request is a plain text POST (no custom header), so the browser sends it without a CORS
// preflight, which Google Apps Script web apps do not answer.
(function () {
  const config = window.MESSAGES || {};
  const MAILTO_BODY_LIMIT = 1800; // characters: longer mailto: links fail in some e-mail programs

  function base64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function bodyText(msg, note) {
    const from = msg.name || msg.email ? `From: ${msg.name || ""}${msg.email ? ` <${msg.email}>` : ""}\n\n` : "";
    return `${from}${msg.message || ""}${note ? `\n\n${note}` : ""}`;
  }

  function openMailto(msg, note) {
    let body = bodyText(msg, note);
    if (body.length > MAILTO_BODY_LIMIT) body = `${body.slice(0, MAILTO_BODY_LIMIT)}\n[…]`;
    const subject = msg.subject || "Message from mraianeto.github.io";
    window.location.href = `mailto:${config.address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    return { ok: true, mode: "mailto" };
  }

  async function sendWebsiteMessage(msg) {
    if (!config.endpoint) return openMailto(msg, msg.mailtoNote);
    const files = await Promise.all((msg.files || []).map(async (f) => ({ name: f.name, type: f.type, base64: await base64(f) })));
    const equations = await Promise.all(
      (msg.equations || []).map(async (e) => ({ id: e.id, tex: e.tex, display: Boolean(e.display), w: e.w, h: e.h, va: e.va, base64: await base64(e.blob) })),
    );
    const body = JSON.stringify({
      name: msg.name || "",
      email: msg.email || "",
      subject: msg.subject || "",
      message: msg.message || "",
      doc: msg.doc || null,
      equations,
      page: location.href,
      files,
      _honey: msg.honey || "",
    });
    const controller = new AbortController();
    // 90 s, plus 1 s per 100 kB to upload (attachments can reach 25 MB, 33 MB once encoded)
    const timer = setTimeout(() => controller.abort(), 90000 + body.length / 100);
    try {
      const response = await fetch(config.endpoint, { method: "POST", body, signal: controller.signal });
      const answer = await response.json().catch(() => ({}));
      if (answer.ok) return { ok: true, mode: "sent" };
      return { ok: false, error: answer.error || `The mail service answered HTTP ${response.status}.` };
    } catch (error) {
      return { ok: false, error: error.name === "AbortError" ? "The mail service did not answer in time." : "The mail service could not be reached (no connection?)." };
    } finally {
      clearTimeout(timer);
    }
  }

  window.sendWebsiteMessage = sendWebsiteMessage;
})();
