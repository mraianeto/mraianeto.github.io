/**
 * Website messages -> my Gmail, as a Google Apps Script web app that runs in my own Google account
 * (no other service involved: Google itself sends the e-mail from my account to my address).
 *
 * The site (assets/js/messages-send.js) POSTs JSON here; name and e-mail are optional (messages can be
 * anonymous):
 *   message    the plain text (always; it is also the text part of the e-mail)
 *   doc        (messages page) the formatted message as a small structure of paragraphs, runs of text
 *              (bold, italic, underline, strike, super/subscript, code, colour, highlight, link), quotes,
 *              lists, code blocks and equations; the HTML of the e-mail is written here from it, so the
 *              page never sends HTML (everything is escaped, colours and links are checked)
 *   equations  PNG of each equation (rendered by MathJax in the browser), shown in the e-mail as inline
 *              images with their LaTeX source as alt text and listed at the end
 *   files      attachments, base64: images, PDFs, compressed files (and the LaTeX editor's .pdf and .tex),
 *              up to 25 MB in all (MailApp's and Gmail's limit per e-mail)
 *   id         a random id per message: the page may retry after a network failure, and an id already sent
 *              in the last 6 hours is answered "ok" without a second e-mail
 *
 * Set up, automatically: ~/Desktop/gitSITE/deploy_mailer.sh (installs Google's clasp tool, creates and
 * deploys this web app in my account, waits for me to authorize it, points the site at it and publishes;
 * run again after editing this file: it updates the same web app, same URL).
 *
 * Or by hand, once (about 5 minutes):
 *   1. https://script.google.com -> New project; replace the code with this file; save.
 *   2. Deploy -> New deployment -> type "Web app"; Execute as: "Me"; Who has access: "Anyone" -> Deploy.
 *   3. Authorize with my Google account (Google warns that the app is not verified because it is
 *      my own script: Advanced -> Go to the project -> Allow; it only asks to send e-mail as me).
 *   4. Copy the "Web app" URL (it ends in /exec) into assets/js/messages-config.js (endpoint).
 * After editing this script: Deploy -> Manage deployments -> edit -> Version: New version (same URL).
 */
const TO = "mraianeto@gmail.com";
const MAX_PER_HOUR = 30; // messages per hour for the whole site (protection against floods)
const MAX_TOTAL_BYTES = 25 * 1024 * 1024; // attachments and equation images of one e-mail
const MAX_FILES = 25;
const MAX_EQUATIONS = 200;
const HTML_LIMIT = 190000; // characters; MailApp refuses e-mail bodies over 200 kB

const FONT = "font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#202124;";
const MONO = "font-family:'Courier New',Courier,monospace;";

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (data._honey) return json_({ ok: true }); // a robot filled the hidden field: pretend it worked

    const cache = CacheService.getScriptCache();
    const msgId = String(data.id || "").replace(/[^\w-]/g, "").slice(0, 64);
    if (msgId && cache.get("sent-" + msgId)) return json_({ ok: true, duplicate: true }); // a retry of a sent message
    const key = "messages-" + Utilities.formatDate(new Date(), "UTC", "yyyyMMddHH");
    const count = Number(cache.get(key) || 0);
    if (count >= MAX_PER_HOUR) return json_({ ok: false, error: "Too many messages this hour; please try again later." });

    const name = clean_(data.name, 120);
    const email = clean_(data.email, 200);
    const subject = clean_(data.subject, 200) || "Message from mraianeto.github.io";
    const message = clean_(data.message, 50000, true);

    let used = 0;
    const attachments = [];
    const files = Array.isArray(data.files) ? data.files.slice(0, MAX_FILES) : [];
    for (let k = 0; k < files.length; k += 1) {
      const f = files[k] || {};
      const bytes = Utilities.base64Decode(String(f.base64 || ""));
      if (!bytes.length) continue;
      used += bytes.length;
      if (used > MAX_TOTAL_BYTES) return json_({ ok: false, error: "The attachments pass 25 MB, the limit of one e-mail." });
      const fileName = safeName_(f.name);
      attachments.push(Utilities.newBlob(bytes, mime_(f.type, fileName), fileName));
    }

    const eqs = {};
    const inlineImages = {};
    (Array.isArray(data.equations) ? data.equations.slice(0, MAX_EQUATIONS) : []).forEach(function (q) {
      const id = String((q && q.id) || "");
      if (!/^eq\d{1,3}$/.test(id) || eqs[id]) return;
      const tex = clean_(q.tex, 5000, true);
      const bytes = q.base64 ? Utilities.base64Decode(String(q.base64)) : [];
      const png = bytes.length >= 8 && bytes[0] === -119 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
      if (!png || used + bytes.length > MAX_TOTAL_BYTES) {
        eqs[id] = { tex: tex, image: false }; // no image (old browser): the e-mail shows the LaTeX source
        return;
      }
      used += bytes.length;
      inlineImages[id] = Utilities.newBlob(bytes, "image/png", id + ".png");
      eqs[id] = { tex: tex, image: true, w: num_(q.w, 1, 4000), h: num_(q.h, 1, 4000), va: num_(q.va, -500, 500) };
    });

    const doc = Array.isArray(data.doc) && data.doc.length ? data.doc : null;
    if (!message && !attachments.length && !doc) return json_({ ok: false, error: "The message is empty." });

    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const from = "From: " + (name || "anonymous") + (email ? " <" + email + ">" : " (no e-mail given)");
    const page = "Page: " + clean_(data.page, 300);
    const body = [from, page, "", message].join("\n");
    const options = { name: "mraianeto.github.io", attachments: attachments };
    if (validEmail) options.replyTo = email;
    if (doc) {
      const html = renderEmail_(doc, eqs, from + " · " + page);
      if (html.length <= HTML_LIMIT) {
        options.htmlBody = html;
        options.inlineImages = inlineImages;
      } else {
        attachments.push(Utilities.newBlob(html, "text/html", "message.html")); // too long for the body itself
      }
    }
    MailApp.sendEmail(TO, "[site] " + subject, body, options);
    cache.put(key, String(count + 1), 3700);
    if (msgId) cache.put("sent-" + msgId, "1", 21600);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: "The message could not be sent (" + err + ")." });
  }
}

// A GET tells whether the mailer can send (deploy_mailer.sh waits for "ready": true).
function doGet() {
  try {
    return json_({ ok: true, ready: true, service: "mraianeto.github.io messages", quota: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return json_({ ok: false, ready: false, service: "mraianeto.github.io messages", error: "Not authorized yet: run authorize() once in the editor." });
  }
}

// Run once in the Apps Script editor (select "authorize", press Run) to grant "send e-mail as me".
function authorize() {
  Logger.log("Authorized. E-mails left today: " + MailApp.getRemainingDailyQuota());
}

// ---------------------------------------------------------------- the HTML of the e-mail

function renderEmail_(doc, eqs, head) {
  const ctx = { eqs: eqs, used: [] };
  let html = '<div style="' + FONT + '">';
  html += '<div style="font-size:12px;color:#5f6368;margin:0 0 14px;">' + esc_(head) + "</div>";
  html += blocks_(doc, ctx, 0, false);
  if (ctx.used.length) {
    html +=
      '<div style="margin-top:18px;padding-top:8px;border-top:1px solid #dadce0;font-size:12px;color:#5f6368;">' +
      'Equations in LaTeX:<ol style="margin:4px 0 0;padding-left:22px;">' +
      ctx.used.map(function (id) {
        return '<li><code style="' + MONO + 'font-size:12px;color:#1f2328;white-space:pre-wrap;">' + esc_(ctx.eqs[id].tex) + "</code></li>";
      }).join("") +
      "</ol></div>";
  }
  return html + "</div>";
}

function blocks_(list, ctx, depth, tight) {
  if (!Array.isArray(list) || depth > 8) return "";
  return list.slice(0, 5000).map(function (b) {
    return block_(b, ctx, depth, tight);
  }).join("");
}

function block_(b, ctx, depth, tight) {
  if (!b || typeof b !== "object") return "";
  switch (b.t) {
    case "p":
      return '<p style="margin:' + (tight ? "0" : "0 0 6px") + ';">' + (inlines_(b.c, ctx) || "<br>") + "</p>";
    case "h":
      return '<p style="margin:12px 0 6px;font-size:18px;font-weight:bold;">' + inlines_(b.c, ctx) + "</p>";
    case "quote":
      return '<blockquote style="margin:6px 0 8px;padding:2px 0 2px 12px;border-left:3px solid #c4c7c5;color:#444746;">' + blocks_(b.c, ctx, depth + 1, false) + "</blockquote>";
    case "ul":
    case "ol": {
      const items = Array.isArray(b.items) ? b.items.slice(0, 1000) : [];
      return "<" + b.t + ' style="margin:4px 0 8px;padding-left:24px;">' +
        items.map(function (item) {
          return '<li style="margin:2px 0;">' + blocks_(item, ctx, depth + 1, true) + "</li>";
        }).join("") +
        "</" + b.t + ">";
    }
    case "code":
      return '<pre style="' + MONO + 'font-size:13px;line-height:1.45;background:#f6f8fa;color:#1f2328;border:1px solid #d0d7de;' +
        'border-radius:6px;padding:10px 12px;margin:6px 0 10px;white-space:pre;overflow-x:auto;">' + esc_(String(b.v || "")) + "</pre>";
    case "eq":
      return '<div style="text-align:center;margin:10px 0;">' + equation_(b.id, ctx, true) + "</div>";
    default:
      return "";
  }
}

function inlines_(runs, ctx) {
  if (!Array.isArray(runs)) return "";
  return runs.slice(0, 20000).map(function (r) {
    if (!r || typeof r !== "object") return "";
    if (r.t === "br") return "<br>";
    if (r.t === "eq") return equation_(r.id, ctx, false);
    if (r.t !== "text") return "";
    let h = esc_(String(r.v || ""));
    if (!h) return "";
    if (r.code) h = '<code style="' + MONO + 'font-size:0.92em;background:#eff1f3;color:#1f2328;border-radius:3px;padding:1px 4px;">' + h + "</code>";
    if (r.sup) h = "<sup>" + h + "</sup>";
    else if (r.sub) h = "<sub>" + h + "</sub>";
    if (r.s) h = "<s>" + h + "</s>";
    if (r.u) h = "<u>" + h + "</u>";
    if (r.i) h = "<i>" + h + "</i>";
    if (r.b) h = "<b>" + h + "</b>";
    const c = hex_(r.c);
    const bg = hex_(r.bg);
    if (c || bg) h = '<span style="' + (c ? "color:" + c + ";" : "") + (bg ? "background-color:" + bg + ";" : "") + '">' + h + "</span>";
    const a = href_(r.a);
    if (a) h = '<a href="' + esc_(a) + '" style="color:' + (c || "#1a73e8") + ';">' + h + "</a>";
    return h;
  }).join("");
}

function equation_(id, ctx, display) {
  const e = ctx.eqs[String(id)];
  if (!e) return "";
  if (ctx.used.indexOf(id) < 0) ctx.used.push(id);
  const n = ctx.used.indexOf(id) + 1;
  if (!e.image) return '<code style="' + MONO + 'font-size:13px;color:#1f2328;background:#eff1f3;border-radius:3px;padding:1px 4px;">' +
    (display ? "$$ " + esc_(e.tex) + " $$" : "$" + esc_(e.tex) + "$") + "</code>";
  return '<img src="cid:' + id + '" alt="' + esc_(e.tex) + '" title="(' + n + ") " + esc_(e.tex) + '" width="' + e.w + '" height="' + e.h +
    '" style="border:0;outline:0;' + (display ? "display:inline-block;" : "vertical-align:" + e.va + "px;") + '">';
}

// ---------------------------------------------------------------- helpers

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(value, max, multiline) {
  let s = String(value == null ? "" : value);
  s = multiline ? s.replace(/\r\n?/g, "\n") : s.replace(/[\r\n\t]+/g, " ");
  return s.trim().slice(0, max);
}

function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function hex_(c) {
  return /^#[0-9a-fA-F]{6}$/.test(String(c || "")) ? String(c) : "";
}

function href_(u) {
  u = String(u || "").trim();
  return /^(https?:\/\/|mailto:)/i.test(u) && u.length < 2000 ? u : "";
}

function num_(v, lo, hi) {
  const x = Number(v);
  return isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x * 10) / 10)) : lo;
}

function safeName_(name) {
  const s = String(name || "file").normalize("NFC").replace(/[^\p{L}\p{N}._ ()+-]+/gu, "_").replace(/^[._ ]+/, "").slice(0, 120);
  return s || "file";
}

// The type of an attachment: images, PDF, compressed files and text are kept; anything else is
// sent as plain bytes.
function mime_(type, fileName) {
  const t = String(type || "").toLowerCase();
  if (/^image\/(png|jpeg|gif|webp|bmp|tiff|heic|heif|avif|svg\+xml)$/.test(t)) return t;
  if (t === "application/pdf" || /\.pdf$/i.test(fileName)) return "application/pdf";
  const ext = (/\.([a-z0-9]+)$/i.exec(fileName) || [])[1];
  const byExt = {
    zip: "application/zip", rar: "application/vnd.rar", "7z": "application/x-7z-compressed", tar: "application/x-tar",
    gz: "application/gzip", tgz: "application/gzip", bz2: "application/x-bzip2", tbz2: "application/x-bzip2", tbz: "application/x-bzip2",
    xz: "application/x-xz", txz: "application/x-xz", zst: "application/zstd", tex: "text/plain", txt: "text/plain",
  }[String(ext || "").toLowerCase()];
  if (byExt) return byExt;
  if (/^text\//.test(t)) return "text/plain";
  return "application/octet-stream";
}
