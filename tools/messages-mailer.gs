/**
 * Website messages -> my Gmail, as a Google Apps Script web app that runs in my own Google account
 * (no other service involved: Google itself sends the e-mail from my account to my address).
 *
 * The site (assets/js/messages-send.js) POSTs JSON here: name and e-mail are optional (messages can
 * be anonymous), the LaTeX editor adds message.pdf and message.tex as base64 attachments.
 *
 * Set up, once (about 5 minutes):
 *   1. https://script.google.com -> New project; replace the code with this file; save.
 *   2. Deploy -> New deployment -> type "Web app"; Execute as: "Me"; Who has access: "Anyone" -> Deploy.
 *   3. Authorize with my Google account (Google warns that the app is not verified because it is
 *      my own script: Advanced -> Go to the project -> Allow; it only asks to send e-mail as me).
 *   4. Copy the "Web app" URL (it ends in /exec) into assets/js/messages-config.js (endpoint).
 * After editing this script: Deploy -> Manage deployments -> edit -> Version: New version (same URL).
 */
const TO = "mraianeto@gmail.com";
const MAX_PER_HOUR = 30; // messages per hour for the whole site (protection against floods)
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (data._honey) return json_({ ok: true }); // a robot filled the hidden field: pretend it worked

    const cache = CacheService.getScriptCache();
    const key = "messages-" + Utilities.formatDate(new Date(), "UTC", "yyyyMMddHH");
    const count = Number(cache.get(key) || 0);
    if (count >= MAX_PER_HOUR) return json_({ ok: false, error: "Too many messages this hour; please try again later." });

    const name = clean_(data.name, 120);
    const email = clean_(data.email, 200);
    const subject = clean_(data.subject, 200) || "Message from mraianeto.github.io";
    const message = clean_(data.message, 50000, true);
    const attachments = [];
    (Array.isArray(data.files) ? data.files : []).slice(0, 3).forEach(function (f) {
      const bytes = Utilities.base64Decode(String(f.base64 || ""));
      if (!bytes.length || bytes.length > MAX_FILE_BYTES) return;
      const type = f.type === "application/pdf" ? "application/pdf" : "text/plain";
      attachments.push(Utilities.newBlob(bytes, type, String(f.name || "file").replace(/[^\w.\-]+/g, "_").slice(0, 80)));
    });
    if (!message && !attachments.length) return json_({ ok: false, error: "The message is empty." });

    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const body = [
      "From: " + (name || "anonymous") + (email ? " <" + email + ">" : " (no e-mail given)"),
      "Page: " + clean_(data.page, 300),
      "",
      message,
    ].join("\n");
    const options = { name: "mraianeto.github.io", attachments: attachments };
    if (validEmail) options.replyTo = email;
    MailApp.sendEmail(TO, "[site] " + subject, body, options);
    cache.put(key, String(count + 1), 3700);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: "The message could not be sent (" + err + ")." });
  }
}

function doGet() {
  return json_({ ok: true, service: "mraianeto.github.io messages" });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(value, max, multiline) {
  let s = String(value == null ? "" : value);
  s = multiline ? s.replace(/\r\n?/g, "\n") : s.replace(/[\r\n\t]+/g, " ");
  return s.trim().slice(0, max);
}
