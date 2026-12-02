import type { Metadata } from "next";
import Link from "next/link";
import AvatarUpload from "@/app/components/AvatarUpload";
import { requireSession } from "@/lib/auth";
import { adminAuth } from "@/lib/firebase/admin";
import { describeAgent, listSessions } from "@/lib/profile";
import { updateProfile } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings · Hackeral" };

const PROVIDERS: Record<string, string> = {
  "google.com": "Google",
  "github.com": "GitHub",
  password: "Email & password",
};

const when = (iso?: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  });
};

const ERRORS: Record<string, string> = {
  name: "Add a display name with at least two characters.",
  handle: "Handles are 3–24 characters: letters, numbers and hyphens.",
  reserved: "That handle is reserved. Pick another one.",
  taken: "That handle is already taken.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireSession("/dashboard/settings");
  if (!user) return null;
  const sp = await searchParams;

  const auth = adminAuth();
  const [sessions, authUser] = await Promise.all([
    listSessions(user.uid),
    auth ? auth.getUser(user.uid).catch(() => null) : Promise.resolve(null),
  ]);

  /* Existing accounts may not have a handle yet; getSession writes one on first sight. */
  const handle = profile?.handle || "";
  const initials = (profile?.fullName || handle || "H")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const providers = (authUser?.providerData ?? [])
    .map((provider) => PROVIDERS[provider.providerId] ?? provider.providerId)
    .filter(Boolean);

  const error = sp.error ? ERRORS[sp.error] ?? "Could not save the profile." : null;

  return (
    <div className="tw-relative">
      <div className="wrap">
        <header className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-8 md:tw-flex-row md:tw-items-end md:tw-justify-between">
          <div>
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              Settings
            </p>
            <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(36px,4.4vw,54px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              Your account
            </h1>
            <p className="tw-m-0 tw-max-w-[54ch] tw-text-base tw-leading-relaxed tw-text-white/55">
              Your public profile, avatar and the devices signed in to Hackeral.
            </p>
          </div>
          <Link href={handle ? `/u/${handle}` : "/dashboard"} className="btn btn--secondary">
            View public profile
          </Link>
        </header>

        {(sp.saved || error) && (
          <p
            className={`tw-mt-6 tw-rounded-lg tw-border tw-px-3 tw-py-2 tw-text-sm ${
              error
                ? "tw-border-[#f5c76e]/30 tw-bg-[#f5c76e]/10 tw-text-[#f5c76e]"
                : "tw-border-lime/25 tw-bg-lime/[0.06] tw-text-lime"
            }`}
          >
            {error ?? "Profile saved. Your public page is updated."}
          </p>
        )}

        <div className="tw-mt-8 tw-grid tw-grid-cols-1 tw-gap-8 lg:tw-grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-6">
            <h2 className="tw-m-0 tw-text-lg tw-font-medium">Public profile</h2>
            <p className="tw-mb-6 tw-mt-1 tw-max-w-[56ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
              This is what people see at{" "}
              <span className="tw-text-white/65">hackeral.tech/u/{handle || "you"}</span>, signed in or out.
            </p>

            <AvatarUpload current={profile?.avatarUrl ?? ""} initials={initials} />

            <form action={updateProfile} className="tw-mt-7 tw-grid tw-gap-4">
              <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  Display name
                  <input
                    name="fullName"
                    required
                    minLength={2}
                    maxLength={80}
                    defaultValue={profile?.fullName ?? ""}
                    className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white focus:tw-border-white/35 focus:tw-outline-none"
                  />
                </label>
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  Username
                  <span className="tw-flex tw-h-11 tw-items-center tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-pl-4">
                    <span className="tw-font-mono tw-text-[12px] tw-text-white/30">/u/</span>
                    <input
                      name="handle"
                      required
                      pattern="[a-z0-9][a-z0-9-]{2,23}"
                      maxLength={24}
                      defaultValue={handle}
                      className="tw-h-full tw-w-full tw-border-0 tw-bg-transparent tw-px-2 tw-text-[14px] tw-font-normal tw-text-white focus:tw-outline-none"
                    />
                  </span>
                </label>
              </div>

              <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                Headline
                <input
                  name="headline"
                  maxLength={100}
                  defaultValue={profile?.headline ?? ""}
                  placeholder="Backend engineer · Lagos"
                  className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                />
              </label>

              <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                Bio
                <textarea
                  name="bio"
                  rows={4}
                  maxLength={280}
                  defaultValue={profile?.bio ?? ""}
                  placeholder="What you build, the stack you use, the teams you join."
                  className="tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-py-3 tw-text-[14px] tw-font-normal tw-leading-relaxed tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                />
              </label>

              <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  Location
                  <input
                    name="location"
                    maxLength={80}
                    defaultValue={profile?.location ?? ""}
                    placeholder="Lagos, Nigeria"
                    className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                  />
                </label>
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  Website
                  <input
                    name="website"
                    maxLength={200}
                    defaultValue={profile?.website ?? ""}
                    placeholder="yoursite.dev"
                    className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                  />
                </label>
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  GitHub
                  <input
                    name="github"
                    maxLength={200}
                    defaultValue={profile?.github ?? ""}
                    placeholder="github.com/you"
                    className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                  />
                </label>
                <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
                  X
                  <input
                    name="x"
                    maxLength={200}
                    defaultValue={profile?.x ?? ""}
                    placeholder="@you"
                    className="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[14px] tw-font-normal tw-text-white placeholder:tw-text-white/25 focus:tw-border-white/35 focus:tw-outline-none"
                  />
                </label>
              </div>

              <div className="tw-mt-1">
                <button className="btn btn--primary" type="submit">
                  Save profile
                </button>
              </div>
            </form>
          </section>

          <aside className="tw-grid tw-content-start tw-gap-6">
            <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-6">
              <h2 className="tw-m-0 tw-text-lg tw-font-medium">Account</h2>
              <dl className="tw-mt-4 tw-grid tw-gap-0">
                {[
                  ["Email", profile?.email || user.email || "—"],
                  ["Role", profile?.role === "admin" ? "Admin" : profile?.role === "organizer" ? "Organiser" : "Builder"],
                  ["Sign-in", providers.length ? providers.join(", ") : "Email & password"],
                  ["Last sign-in", when(authUser?.metadata.lastSignInTime) ?? "—"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="tw-flex tw-items-baseline tw-justify-between tw-gap-4 tw-border-b tw-border-white/[0.08] tw-py-3 first:tw-pt-0 last:tw-border-0"
                  >
                    <dt className="tw-text-[12.5px] tw-text-white/40">{label}</dt>
                    <dd className="tw-m-0 tw-text-right tw-text-[13px] tw-text-white/75">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-6">
              <div className="tw-flex tw-items-baseline tw-justify-between">
                <h2 className="tw-m-0 tw-text-lg tw-font-medium">Sessions</h2>
                <span className="tw-text-[11px] tw-text-white/35">{sessions.length} recent</span>
              </div>
              <p className="tw-mb-4 tw-mt-1 tw-text-[12.5px] tw-leading-relaxed tw-text-white/40">
                Every place your account is signed in.
              </p>

              {sessions.length === 0 ? (
                <p className="tw-m-0 tw-text-sm tw-text-white/45">No sessions recorded yet.</p>
              ) : (
                <ul className="tw-m-0 tw-grid tw-list-none tw-gap-3 tw-p-0">
                  {sessions.map((session, index) => (
                    <li key={session.id} className="tw-rounded-xl tw-border tw-border-white/[0.08] tw-bg-white/[0.02] tw-px-3 tw-py-2.5">
                      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
                        <span className="tw-text-[13px] tw-font-medium tw-text-white/80">{describeAgent(session.userAgent)}</span>
                        {index === 0 && (
                          <span className="tw-rounded-full tw-border tw-border-lime/30 tw-bg-lime/[0.08] tw-px-2 tw-py-0.5 tw-font-mono tw-text-[9px] tw-uppercase tw-tracking-[0.1em] tw-text-lime">
                            Latest
                          </span>
                        )}
                      </div>
                      <p className="tw-mb-0 tw-mt-1 tw-text-[11px] tw-text-white/35">
                        {when(session.createdAt) ?? "Unknown time"}
                        {session.ip ? ` · ${session.ip}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              <form action="/auth/signout-all" method="post" className="tw-mt-5">
                <button
                  type="submit"
                  className="tw-w-full tw-cursor-pointer tw-rounded-full tw-border tw-border-[#f28b82]/30 tw-bg-transparent tw-px-4 tw-py-2 tw-text-[12.5px] tw-text-[#f28b82] hover:tw-bg-[#f28b82]/10"
                >
                  Sign out of all devices
                </button>
              </form>
              <p className="tw-mb-0 tw-mt-2 tw-text-[11px] tw-leading-relaxed tw-text-white/30">
                Revokes every session, including this one. You will sign in again.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
