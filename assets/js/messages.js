// Messages page: the contact form, sent to my e-mail by FormSubmit (https://formsubmit.co).
//
// With JavaScript the form goes through FormSubmit's AJAX endpoint and the page says whether it
// worked (including FormSubmit's "this form needs activation" answer, which only happens until the
// first message is confirmed from the inbox). Without JavaScript the form still works: it posts to
// FormSubmit, which comes back to /messages/sent.html.
//
// The address is in the form's data-formsubmit attribute (index.html). After activation FormSubmit
// offers a random alias for it, which can replace the address there and in the LaTeX editor.
(function () {
  document.addEventListener("DOMContentLoaded", () => {
    const form = document.querySelector("form.msg-form[data-formsubmit]");
    if (!form) return;
    const status = form.querySelector(".msg-status");
    const button = form.querySelector("button[type=submit]");
    const next = form.querySelector("input[name=_next]");
    if (next) next.value = `${location.origin}/messages/sent.html`;

    function say(text, kind) {
      status.textContent = text;
      status.className = `msg-status ${kind || ""}`.trim();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      if (data._honey) return; // a robot filled the hidden field
      if (!data._subject) data._subject = "Message from mraianeto.github.io";
      delete data._next;
      button.disabled = true;
      say("Sending…", "busy");
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        const response = await fetch(`https://formsubmit.co/ajax/${form.dataset.formsubmit}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(data),
          signal: controller.signal,
        });
        clearTimeout(timer);
        const answer = await response.json().catch(() => ({}));
        if (response.ok && String(answer.success) === "true") {
          say("Thank you! Your message was sent, I will answer you by e-mail.", "ok");
          form.reset();
        } else {
          say(answer.message || `The message could not be sent (HTTP ${response.status}). Please try again later.`, "error");
        }
      } catch (error) {
        say(error.name === "AbortError" ? "The mail service did not answer in time; please try again." : "The message could not be sent (no connection?). Please try again.", "error");
      } finally {
        button.disabled = false;
      }
    });
  });
})();
