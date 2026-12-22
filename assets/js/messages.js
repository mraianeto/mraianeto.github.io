// Messages page: the contact form. Name and e-mail are optional (a message can be anonymous).
// The message is written in the rich editor (assets/js/rich-editor.js: formatting, colours, symbols,
// emojis, LaTeX equations, code, attachments). Sending is done by assets/js/messages-send.js: straight to
// my e-mail through my own mailer (tools/messages-mailer.gs), or, while that is not set up, by opening
// the visitor's e-mail program with the plain text.
(function () {
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector("form.msg-form");
    if (!form || !window.sendWebsiteMessage) return;
    const status = form.querySelector(".msg-status");
    const button = form.querySelector("button[type=submit]");
    const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

    function say(text, kind) {
      status.textContent = text;
      status.className = `msg-status ${kind || ""}`.trim();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const editor = window.RichEditor;
      if (!editor) return say("The editor did not load; please reload the page.", "error");
      const data = Object.fromEntries(new FormData(form).entries());
      const mailer = Boolean((window.MESSAGES || {}).endpoint);
      button.disabled = true;
      try {
        say("Preparing the message…", "busy");
        let content;
        try {
          content = await editor.collect({ images: mailer });
        } catch (error) {
          say(`An equation could not be prepared (${error.message}).`, "error");
          return;
        }
        if (content.empty && !content.files.length) {
          say("Please write a message (or attach a file).", "error");
          editor.area.focus();
          return;
        }
        if (JSON.stringify(content.doc).length > 150000) {
          say("The message is too long for one e-mail; please shorten it, or attach the long part as a file.", "error");
          return;
        }
        const size = content.files.reduce((s, f) => s + f.size, 0);
        const names = content.files.map((f) => f.name).join(", ");
        say(size > 2 * 1024 * 1024 && mailer ? `Sending (${kb(size)} of attachments; this can take a while)…` : "Sending…", "busy");
        const result = await window.sendWebsiteMessage({
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: content.text || "(see the attached files)",
          doc: content.doc,
          equations: content.equations,
          files: content.files,
          honey: data.website,
          mailtoNote: content.files.length ? `(Attached: ${names})` : "",
        });
        if (result.ok && result.mode === "sent") {
          say(data.email ? "Thank you! Your message was sent; I will answer you by e-mail." : "Thank you! Your message was sent (anonymously).", "ok");
          form.reset();
          editor.clear();
        } else if (result.ok) {
          say(
            `Your e-mail program was opened with the message: press Send there.${content.files.length ? ` Attach your files there too (${names}).` : ""}`,
            "ok",
          );
        } else {
          say(`${result.error} Please try again, or write to ${(window.MESSAGES || {}).address}.`, "error");
        }
      } finally {
        button.disabled = false;
      }
    });
  });
})();
