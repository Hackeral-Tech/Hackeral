type Mail = { to: string; subject: string; html: string };

/** The wordmark every mail carries, served from the live site so it renders in clients. */
export const EMAIL_LOGO = "https://hackeral.tech/hackeral-logo.png";

export function emailShell(body: string): string {
  return `
    <div style="font-family:system-ui,sans-serif;background:#0b0b0b;color:#f4f1e8;padding:32px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px">
        <tr>
          <td style="padding-right:10px">
            <img src="${EMAIL_LOGO}" width="28" height="28" alt="" style="display:block;border-radius:8px" />
          </td>
          <td style="font-size:18px;color:#ffffff">Hackeral</td>
        </tr>
      </table>
      ${body}
      <p style="margin:26px 0 0;color:#666;font-size:12px">
        Hackeral · Nigeria's hackathon directory · <a href="https://hackeral.tech" style="color:#8f8f8f">hackeral.tech</a>
      </p>
    </div>`;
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
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function submissionReceived(name: string, event: string) {
  return `
    <div style="font-family:system-ui,sans-serif;background:#0f0f0f;color:#f4f1e8;padding:32px">
      <p style="font-size:20px;margin:0 0 12px">Hackeral</p>
      <h1 style="font-size:26px;margin:0 0 12px">We have ${event}</h1>
      <p style="margin:0 0 8px;color:#c9cdc5">Thanks, ${name}. A human reads every call before it goes live.</p>
      <p style="margin:0;color:#8f8f8f">We reply within two days. If we need a missing date or link, we will ask.</p>
    </div>`;
}

export function welcomeEmail(name: string) {
  const first = name.trim().split(/\s+/)[0] || "there";
  return `
    <div style="font-family:system-ui,sans-serif;background:#0f0f0f;color:#f4f1e8;padding:32px">
      <p style="font-size:20px;margin:0 0 12px">Hackeral</p>
      <h1 style="font-size:26px;margin:0 0 12px">Welcome, ${first}.</h1>
      <p style="margin:0 0 12px;color:#c9cdc5">Your account is ready. Hackeral keeps every Nigerian hackathon in one calendar, so you can find a call, track the deadline and prepare a submission without chasing links.</p>
      <p style="margin:0 0 18px"><a href="https://hackeral.tech/hackathons" style="display:inline-block;background:#dafa9c;color:#0f0f0f;padding:10px 16px;border-radius:999px;text-decoration:none;font-weight:600">Find a hackathon</a></p>
      <p style="margin:0;color:#8f8f8f;font-size:13px">You are receiving this because you created a Hackeral account.</p>
    </div>`;
}
