type Mail = { to: string; subject: string; html: string; text?: string };

/** The wordmark every mail carries, served from the live site so it renders in clients. */
export const EMAIL_LOGO = "https://hackeral.tech/hackeral-logo.png";

const SITE = "https://hackeral.tech";

/**
 * One shell for every mail: the mark, the body, then the same links.
 *
 * Mail clients judge HTML by its structure as much as its content — a single-image or
 * bare-text body with no links and no plain-text alternative reads like bulk mail. This
 * shell always closes with real links and a reason the person is receiving it.
 */
export function emailShell(body: string, reason = "You are receiving this because you have a Hackeral account.") {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hackeral</title></head>
<body style="margin:0;padding:0;background:#0b0b0b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0b;">
    <tr><td align="center" style="padding:32px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td style="padding-bottom:22px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;"><img src="${EMAIL_LOGO}" width="30" height="30" alt="Hackeral" style="display:block;border-radius:8px;border:0;"></td>
            <td style="font:600 18px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;color:#ffffff;">Hackeral</td>
          </tr></table>
        </td></tr>
        <tr><td style="font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;color:#f4f1e8;">
          ${body}
        </td></tr>
        <tr><td style="padding-top:28px;border-top:1px solid #23261f;margin-top:24px;">
          <p style="margin:18px 0 10px;font:13px/1.6 system-ui,sans-serif;color:#9aa093;">
            <a href="${SITE}/hackathons" style="color:#dafa9c;text-decoration:none;">Open hackathons</a>
            &nbsp;·&nbsp;
            <a href="${SITE}/conference" style="color:#dafa9c;text-decoration:none;">Live session</a>
            &nbsp;·&nbsp;
            <a href="https://github.com/Hackeral-Tech" style="color:#dafa9c;text-decoration:none;">GitHub</a>
          </p>
          <p style="margin:0;font:12px/1.6 system-ui,sans-serif;color:#6f746a;">
            Hackeral — in-person hackathons across Nigeria.<br>
            <a href="${SITE}" style="color:#9aa093;text-decoration:underline;">hackeral.tech</a>
          </p>
          <p style="margin:10px 0 0;font:12px/1.6 system-ui,sans-serif;color:#6f746a;">${reason}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** A plain-text version. Mail clients and filters treat its absence as a bulk-mail signal. */
function htmlToText(html: string) {
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|tr|table|div|h1|h2|h3)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function sendEmail(mail: Mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Hackeral <hello@hackeral.tech>",
        /* Replies should reach a person, not a no-reply mailbox. */
        reply_to: process.env.EMAIL_REPLY_TO ?? "hello@hackeral.tech",
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text ?? htmlToText(mail.html),
        headers: {
          "List-Unsubscribe": "<mailto:hello@hackeral.tech?subject=unsubscribe>",
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function submissionReceived(name: string, event: string) {
  return emailShell(
    `<h1 style="margin:0 0 14px;font:400 26px/1.25 system-ui,sans-serif;color:#ffffff;">We have ${event}</h1>
     <p style="margin:0 0 12px;">Thanks, ${name}. Your call is in the queue now — the engine fetches the page, checks the organiser, the dates, the deadline and the apply link, then scores it.</p>
     <p style="margin:0;">If it passes, it appears in the directory automatically, usually within the hour. If something doesn't check out, it waits for a human and we come back to you within two days.</p>
     <p style="margin:22px 0 0;"><a href="${SITE}/hackathons" style="display:inline-block;background:#dafa9c;color:#0b0b0b;padding:11px 18px;border-radius:999px;text-decoration:none;font-weight:600;">See the directory</a></p>`,
    "You are receiving this because you submitted a call to Hackeral.",
  );
}

export function verifyEmail(link: string, name = "") {
  const first = name.trim().split(/\s+/)[0] || "there";
  return emailShell(
    `<h1 style="margin:0 0 14px;font:400 28px/1.2 system-ui,sans-serif;color:#ffffff;">Confirm your email, ${first}.</h1>
     <p style="margin:0 0 12px;">One click and your Hackeral account is ready to save calls, track deadlines and prepare a submission.</p>
     <p style="margin:22px 0;text-align:left;"><a href="${link}" style="display:inline-block;background:#dafa9c;color:#0b0b0b;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;">Confirm email</a></p>
     <p style="margin:0 0 10px;color:#9aa093;font-size:14px;">The link expires in an hour. If the button does not work, paste this into your browser:</p>
     <p style="margin:0;word-break:break-all;font-size:13px;"><a href="${link}" style="color:#dafa9c;text-decoration:none;">${link}</a></p>
     <p style="margin:18px 0 0;color:#9aa093;font-size:14px;">If you did not create an account, ignore this email.</p>`,
  );
}

export function welcomeEmail(name: string) {
  const first = name.trim().split(/\s+/)[0] || "there";
  return emailShell(
    `<h1 style="margin:0 0 14px;font:400 28px/1.2 system-ui,sans-serif;color:#ffffff;">Welcome, ${first}.</h1>
     <p style="margin:0 0 12px;">Your account is ready. Hackeral keeps the open hackathons in Nigeria in one place — every listing checked for a real organiser, real dates and a working apply link before it goes up.</p>
     <p style="margin:0 0 12px;">In person, near you. No group-chat archaeology.</p>
     <p style="margin:22px 0 0;"><a href="${SITE}/hackathons" style="display:inline-block;background:#dafa9c;color:#0b0b0b;padding:11px 18px;border-radius:999px;text-decoration:none;font-weight:600;">Find a hackathon</a></p>
     <p style="margin:18px 0 0;color:#9aa093;font-size:14px;">On 15 December, 9 PM WAT, I'm running a live session on picking, building and submitting — <a href="${SITE}/conference" style="color:#dafa9c;text-decoration:none;">save your seat</a>.</p>`,
  );
}
