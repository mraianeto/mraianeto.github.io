// Sends a message of the site to my e-mail (used by messages.js and latex-editor.js).
//
//   const result = await window.sendWebsiteMessage({ name, email, subject, message, files, honey, doc, equations });
//   message: plain text; doc and equations (optional, from rich-editor.js): the formatted message and the
//   PNG of each equation, which my mailer turns into the HTML of the e-mail (equations as inline images);
//   result: { ok: true, mode: "sent" }       delivered by my mailer (tools/messages-mailer.gs)
//           { ok: false, error: "..." }
// The message is always sent from the page itself: nothing else (no e-mail program, no other form) opens.
//
// The request is a plain text POST (no custom header), so the browser sends it without a CORS
// preflight, which Google Apps Script web apps do not answer.
(function () {
  const config = window.MESSAGES || {};

  function base64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // Mailer addresses, tried in order: if one cannot be reached (network, outage, blocked in the visitor's
  // country), the next is used. Each message carries an id, and the mailer ignores an id it has already
  // sent, so a retry never gives two e-mails.
  const endpoints = () => [].concat(config.endpoints || [], config.endpoint || []).filter(Boolean);
  const newId = () => {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {
      /* fall through */
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function post(url, body, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { method: "POST", body, signal: controller.signal, credentials: "omit", cache: "no-store", redirect: "follow" });
      const answer = await response.json().catch(() => null);
      return { status: response.status, answer };
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendWebsiteMessage(msg) {
    if (!endpoints().length) return { ok: false, error: NOT_READY };
    if (navigator.onLine === false) return { ok: false, error: "This device is offline. Your message is kept on this page; send it again once you are connected." };
    const files = await Promise.all((msg.files || []).map(async (f) => ({ name: f.name, type: f.type, base64: await base64(f) })));
    const equations = await Promise.all(
      (msg.equations || []).map(async (e) => ({ id: e.id, tex: e.tex, display: Boolean(e.display), w: e.w, h: e.h, va: e.va, base64: e.blob ? await base64(e.blob) : "" })),
    );
    const body = JSON.stringify({
      id: newId(),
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
    // 90 s, plus 1 s per 100 kB to upload (attachments can reach 25 MB, 33 MB once encoded)
    const timeout = 90000 + body.length / 100;
    let lastError = "";
    for (const url of endpoints()) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const started = Date.now();
        try {
          const { status, answer } = await post(url, body, timeout);
          if (answer && answer.ok) return { ok: true, mode: "sent" };
          if (answer && answer.error) return { ok: false, error: `${answer.error} Your message is kept on this page.` }; // refused: no retry
          lastError = `The mail service answered HTTP ${status}.`;
        } catch (error) {
          lastError = error.name === "AbortError" ? "The mail service did not answer in time." : "The mail service could not be reached.";
          if (error.name === "AbortError") break; // a slow upload is not retried on the same address
        }
        if (Date.now() - started > 20000) break;
        await sleep(1500);
      }
    }
    return { ok: false, error: `${lastError} Your message is kept on this page; please try again in a moment.` };
  }

  const NOT_READY = "Sending is not available yet: the site's mail service is being set up. Your message is kept on this page; please try again later.";
  window.sendWebsiteMessage = sendWebsiteMessage;
  window.sendWebsiteMessage.ready = () => endpoints().length > 0;
})();
