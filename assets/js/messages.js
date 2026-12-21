// Messages page: the contact form. Name and e-mail are optional (a message can be anonymous).
// Sending is done by assets/js/messages-send.js: straight to my e-mail through my own mailer
// (tools/messages-mailer.gs), or, while that is not set up, by opening the visitor's e-mail program.
(function () {
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector("form.msg-form");
    if (!form || !window.sendWebsiteMessage) return;
    const status = form.querySelector(".msg-status");
    const button = form.querySelector("button[type=submit]");

    function say(text, kind) {
      status.textContent = text;
      status.className = `msg-status ${kind || ""}`.trim();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      button.disabled = true;
      say("Sending…", "busy");
      try {
        const result = await window.sendWebsiteMessage({
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.message,
          honey: data.website,
        });
        if (result.ok && result.mode === "sent") {
          say(data.email ? "Thank you! Your message was sent; I will answer you by e-mail." : "Thank you! Your message was sent (anonymously).", "ok");
          form.reset();
        } else if (result.ok) {
          say("Your e-mail program was opened with the message: press Send there.", "ok");
        } else {
          say(`${result.error} Please try again, or write to ${(window.MESSAGES || {}).address}.`, "error");
        }
      } finally {
        button.disabled = false;
      }
    });
  });
})();
