import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { getSession } from "@/lib/auth";
import { getDrafts, getSavedEvents } from "@/lib/db";
import { getProfileByHandle, type Profile } from "@/lib/profile";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

const ROLE_LABEL: Record<Profile["role"], string> = {
  builder: "Builder",
  organizer: "Organiser",
  admin: "Hackeral team",
};

const initialsOf = (profile: Profile) =>
  (profile.fullName || profile.handle || "H")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

const hrefFor = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);
const labelFor = (value: string) => value.replace(/^https?:\/\//i, "").replace(/\/$/, "");

function joinedLabel(iso: string) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-NG", { month: "long", year: "numeric" });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  if (!profile) return { title: "Profile not found · Hackeral" };
  return {
    title: `${profile.fullName || `@${profile.handle}`} (@${profile.handle}) · Hackeral`,
    description: profile.bio || `${profile.fullName || profile.handle} on Hackeral, the Nigerian hackathon calendar.`,
    alternates: { canonical: `/u/${profile.handle}` },
  };
}

export default async function ProfilePage({ params }: Props) {
  const { handle } = await params;
  const profile = await getProfileByHandle(handle);
  if (!profile) notFound();
  if (profile.handle !== handle.toLowerCase()) redirect(`/u/${profile.handle}`);

  const session = await getSession();
  const isOwner = session.user?.uid === profile.id;

  const [drafts, saved] = await Promise.all([getDrafts(profile.id), getSavedEvents(profile.id)]);
  const publicDrafts = drafts.filter((draft) => draft.status === "submitted");
  const joined = joinedLabel(profile.createdAt);
  const initials = initialsOf(profile);

  const stats = [
    ["Public submissions", String(publicDrafts.length)],
    ...(isOwner ? [["Calls tracked", String(saved.length)]] : []),
    ["Role", ROLE_LABEL[profile.role]],
    ...(joined ? [["Joined", joined]] : []),
  ];

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <header className="tw-flex tw-flex-col tw-gap-6 tw-border-b tw-border-white/10 tw-pb-8 md:tw-flex-row md:items-end md:tw-justify-between">
            <div className="tw-flex tw-items-center tw-gap-5">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt=""
                  className="tw-h-24 tw-w-24 tw-flex-none tw-rounded-full tw-border tw-border-white/10 tw-object-cover"
                />
              ) : (
                <span className="tw-flex tw-h-24 tw-w-24 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-white/10 tw-bg-white/[0.04] tw-font-display tw-text-[32px] tw-text-white/70">
                  {initials || "H"}
                </span>
              )}
              <div className="tw-min-w-0">
                <p className="tw-m-0 tw-font-mono tw-text-xs tw-text-white/40">@{profile.handle}</p>
                <h1 className="tw-mb-1 tw-mt-2 tw-font-display tw-text-[clamp(32px,4vw,46px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.04em]">
                  {profile.fullName || `@${profile.handle}`}
                </h1>
                <p className="tw-m-0 tw-text-[15px] tw-text-white/55">
                  {profile.headline || "Building on Hackeral."}
                </p>
              </div>
            </div>

            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
              {isOwner ? (
                <>
                  <Link href="/dashboard/settings" className="btn btn--primary">
                    Edit profile
                  </Link>
                  <Link href="/dashboard" className="btn btn--secondary">
                    Your desk
                  </Link>
                </>
              ) : session.user ? (
                <Link href="/hackathons" className="btn btn--secondary">
                  Browse hackathons
                </Link>
              ) : (
                <Link href="/signup" className="btn btn--primary">
                  Join Hackeral
                </Link>
              )}
            </div>
          </header>

          <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-[13px] tw-text-white/50">
            {profile.location && (
              <span className="tw-inline-flex tw-items-center tw-gap-1.5">
                <svg viewBox="0 0 16 16" className="tw-h-3.5 tw-w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                  <path d="M8 14.5s5-4.4 5-8.2A5 5 0 0 0 3 6.3c0 3.8 5 8.2 5 8.2z" />
                  <circle cx="8" cy="6.2" r="1.8" />
                </svg>
                {profile.location}
              </span>
            )}
            {profile.website && (
              <a href={hrefFor(profile.website)} target="_blank" rel="noreferrer" className="tw-text-white/60 tw-underline tw-underline-offset-4 hover:tw-text-lime">
                {labelFor(profile.website)}
              </a>
            )}
            {profile.github && (
              <a href={hrefFor(profile.github)} target="_blank" rel="noreferrer" className="tw-text-white/60 tw-underline tw-underline-offset-4 hover:tw-text-lime">
                GitHub
              </a>
            )}
            {profile.x && (
              <a href={hrefFor(profile.x)} target="_blank" rel="noreferrer" className="tw-text-white/60 tw-underline tw-underline-offset-4 hover:tw-text-lime">
                X
              </a>
            )}
            {joined && <span className="tw-text-white/35">Member since {joined}</span>}
          </div>

          {profile.bio && (
            <p className="tw-mt-7 tw-max-w-[64ch] tw-text-[17px] tw-leading-relaxed tw-text-white/70">{profile.bio}</p>
          )}

          <div className="tw-mt-8 tw-grid tw-grid-cols-2 tw-gap-3 md:tw-grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.025] tw-px-4 tw-py-3">
                <p className="tw-m-0 tw-font-display tw-text-[24px] tw-font-normal tw-leading-none tw-tracking-[-0.03em]">
                  {value}
                </p>
                <p className="tw-mb-0 tw-mt-1.5 tw-text-[11.5px] tw-text-white/40">{label}</p>
              </div>
            ))}
          </div>

          <section className="tw-mt-12">
            <div className="tw-flex tw-items-baseline tw-justify-between tw-border-b tw-border-white/10 tw-pb-3">
              <h2 className="tw-m-0 tw-text-xl tw-font-medium">Public submissions</h2>
              <span className="tw-text-xs tw-text-white/35">{publicDrafts.length} shared</span>
            </div>

            {publicDrafts.length === 0 ? (
              <div className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-6">
                <p className="tw-m-0 tw-text-base tw-text-white/70">Nothing public yet.</p>
                <p className="tw-mb-0 tw-mt-2 tw-max-w-[52ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                  {isOwner
                    ? "Submit a draft to a hackathon and it shows here, the way GitHub shows a public repo."
                    : "When this builder submits a project, it appears here with the repo and the demo."}
                </p>
              </div>
            ) : (
              <div className="tw-mt-6 tw-grid tw-gap-3 md:tw-grid-cols-2">
                {publicDrafts.map((draft) => (
                  <article key={draft.id} className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
                    <h3 className="tw-m-0 tw-text-lg tw-font-medium">{draft.title}</h3>
                    {draft.summary && (
                      <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-leading-relaxed tw-text-white/50">{draft.summary}</p>
                    )}
                    <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-3 tw-text-[12.5px]">
                      {draft.repoUrl && (
                        <a href={hrefFor(draft.repoUrl)} target="_blank" rel="noreferrer" className="tw-text-white/70 tw-underline tw-underline-offset-4 hover:tw-text-lime">
                          Repository
                        </a>
                      )}
                      {draft.demoUrl && (
                        <a href={hrefFor(draft.demoUrl)} target="_blank" rel="noreferrer" className="tw-text-white/70 tw-underline tw-underline-offset-4 hover:tw-text-lime">
                          Demo
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {isOwner && (
            <p className="tw-mt-10 tw-rounded-xl tw-border tw-border-lime/20 tw-bg-lime/[0.05] tw-px-4 tw-py-3 tw-text-[12.5px] tw-text-lime/80">
              This is your public profile — the same page anyone sees, signed in or not.
            </p>
          )}
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
