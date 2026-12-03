/* Telling people when something lands near them.
 *
 * Sent after a publish, to accounts whose profile location names the same city. No
 * location, no email: the point is "this is near you", not a broadcast. Capped per publish
 * so one busy evening cannot burn the Resend allowance or look like spam. */

import type { Db } from "./store";
import { COLLECTIONS } from "./store";
import { sendEmail } from "../email";

const LIMIT = 10;

export type NearbyEvent = {
  title: string;
  city: string;
  code: string;
  deadline: string;
  summary: string;
};

function nearbyEmail(event: NearbyEvent): string {
  const where = event.city === "Remote" ? "Remote, open to Nigerians" : event.city;
  return `
    <div style="font-family:system-ui,sans-serif;background:#0b0b0b;color:#f4f1e8;padding:32px">
      <p style="font-size:20px;margin:0 0 4px">Hackeral</p>
      <p style="margin:0 0 20px;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#8f8f8f">New near you</p>
      <h1 style="font-size:26px;line-height:1.15;margin:0 0 8px">${event.title}</h1>
      <p style="margin:0 0 4px;color:#c9cdc5">${where}</p>
      <p style="margin:0 0 18px;color:#8f8f8f">Applications close ${event.deadline}</p>
      <p style="margin:0 0 18px;color:#c9cdc5">${event.summary}</p>
      <p style="margin:0 0 18px"><a href="https://hackeral.tech/event/${event.code}" style="display:inline-block;background:#dafa9c;color:#0f0f0f;padding:10px 16px;border-radius:999px;text-decoration:none;font-weight:600">See the call</a></p>
      <p style="margin:0;color:#666;font-size:12px">You get this because your Hackeral location is in ${event.city}.</p>
    </div>`;
}

/** Returns how many people were emailed. Never throws. */
export async function notifyNearby(db: Db, event: NearbyEvent): Promise<number> {
  if (!process.env.RESEND_API_KEY) return 0;
  if (!event.city || event.city === "Remote") return 0;

  try {
    const snap = await db.collection("profiles").limit(300).get();
    const city = event.city.toLowerCase();

    const recipients = snap.docs
      .map((doc) => doc.data())
      .filter((profile) => {
        const email = typeof profile.email === "string" ? profile.email : "";
        const location = typeof profile.location === "string" ? profile.location.toLowerCase() : "";
        return email.includes("@") && location.includes(city);
      })
      .slice(0, LIMIT);

    const html = nearbyEmail(event);
    let sent = 0;
    for (const profile of recipients) {
      const ok = await sendEmail({
        to: String(profile.email),
        subject: `New in ${event.city}: ${event.title}`,
        html,
      }).catch(() => false);
      if (ok) sent += 1;
    }
    return sent;
  } catch {
    return 0;
  }
}
