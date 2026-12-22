// Where the messages of /messages/ and of the LaTeX editor go.
//
// endpoint: the "Web app" URL (ending in /exec) of tools/messages-mailer.gs, a Google Apps Script in
// my Google account that e-mails each message, with its PDF, to my address: no other service, and
// the visitor may stay anonymous. While it is empty, nothing can be sent: the pages say so and keep the
// message (they never open the visitor's e-mail program or any other form).
// endpoints (optional): more mailer URLs, tried in order when one cannot be reached (for example a
// second relay outside Google, for countries where Google is blocked).
window.MESSAGES = {
  endpoint: "https://script.google.com/macros/s/AKfycbxvVhPOFMJI7nsfsT8OeIZm4h1loH223wXCYe6Y48Qbi9goPczjihGICupyJBg4prngmg/exec",
  endpoints: [],
  address: "mraianeto@gmail.com",
};
