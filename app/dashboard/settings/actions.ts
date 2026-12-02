"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { HANDLE_RE, claimHandle, isReservedHandle, saveProfile, slugHandle } from "@/lib/profile";

const clean = (value: FormDataEntryValue | null, max: number) => String(value ?? "").trim().slice(0, max);

function asWebsite(value: string) {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function asGithub(value: string) {
  const raw = value.replace(/^@/, "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/github\.com\//i.test(raw)) return `https://${raw}`;
  return `https://github.com/${raw}`;
}

function asX(value: string) {
  const raw = value.replace(/^@/, "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/(^|\.)x\.com\//i.test(raw) || /twitter\.com\//i.test(raw)) return `https://${raw}`;
  return `https://x.com/${raw}`;
}

export async function updateProfile(formData: FormData) {
  const { user } = await requireSession("/dashboard/settings");
  if (!user) return;

  const fullName = clean(formData.get("fullName"), 80);
  const handle = slugHandle(clean(formData.get("handle"), 32));
  const headline = clean(formData.get("headline"), 100);
  const bio = clean(formData.get("bio"), 280);
  const location = clean(formData.get("location"), 80);

  if (fullName.length < 2) redirect("/dashboard/settings?error=name");
  if (!HANDLE_RE.test(handle)) redirect("/dashboard/settings?error=handle");
  if (isReservedHandle(handle)) redirect("/dashboard/settings?error=reserved");

  /* Claim atomically: a rename releases the old username in the same transaction, and two
   * people saving the same name at once cannot both win. */
  const claim = await claimHandle(user.uid, handle);
  if (!claim.ok) {
    const reason = claim.reason === "reserved" ? "reserved" : claim.reason === "taken" ? "taken" : "handle";
    redirect(`/dashboard/settings?error=${reason}`);
  }

  await saveProfile(user.uid, {
    fullName,
    handle: claim.handle,
    headline,
    bio,
    location,
    website: asWebsite(clean(formData.get("website"), 200)),
    github: asGithub(clean(formData.get("github"), 200)),
    x: asX(clean(formData.get("x"), 200)),
  });

  revalidatePath("/dashboard/settings");
  revalidatePath(`/u/${handle}`);
  revalidatePath("/dashboard");
  redirect("/dashboard/settings?saved=1");
}

export async function saveAvatar(url: string) {
  const { user } = await requireSession("/dashboard/settings");
  if (!user) return { ok: false as const, error: "Sign in first." };
  if (!/^(https?:\/\/|\/api\/images\/)/.test(url)) return { ok: false as const, error: "Bad image URL." };

  await saveProfile(user.uid, { avatarUrl: url });
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { ok: true as const };
}
