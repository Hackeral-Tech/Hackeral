/* The community lives in WhatsApp, so the site has to point at it.
 *
 * Paste the group invite link in `WHATSAPP_COMMUNITY_URL` (or the public variant
 * `NEXT_PUBLIC_WHATSAPP_URL`) in Vercel, or set it here. When it is empty the link is
 * hidden rather than rendered as a dead invite — a broken join link is worse than none. */

const RAW = process.env.NEXT_PUBLIC_WHATSAPP_URL ?? process.env.WHATSAPP_COMMUNITY_URL ?? "";

/** A WhatsApp invite, or an empty string. */
export const WHATSAPP_COMMUNITY_URL = /^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(RAW.trim())
  ? RAW.trim()
  : "";

export const hasCommunityLink = () => WHATSAPP_COMMUNITY_URL.length > 0;
