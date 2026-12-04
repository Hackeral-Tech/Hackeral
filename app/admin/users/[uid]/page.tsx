import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { loadAccount } from "@/lib/admin-users";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account · Admin · Hackeral" };

const STAGES: Record<string, string> = {
  interested: "Interested",
  preparing: "Preparing",
  submitted: "Submitted",
  shortlisted: "Shortlisted",
  won: "Won",
  lost: "Lost",
};

const STAGE_TONE: Record<string, string> = {
  interested: "tw-border-lime/25 tw-bg-lime/[0.07] tw-text-lime",
  preparing: "tw-border-amber-400/25 tw-bg-amber-400/[0.07] tw-text-amber-200",
  submitted: "tw-border-white/15 tw-bg-white/[0.04] tw-text-white/70",
  shortlisted: "tw-border-lime/25 tw-bg-lime/[0.07] tw-text-lime",
  won: "tw-border-lime/40 tw-bg-lime/[0.12] tw-text-lime",
  lost: "tw-border-red-400/25 tw-bg-red-400/[0.06] tw-text-red-300",
};

function formatWhen(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-px-4 tw-py-3">
      <p className="tw-m-0 tw-font-display tw-text-[22px] tw-leading-none">{value}</p>
      <p className="tw-mb-0 tw-mt-1.5 tw-text-[11px] tw-text-white/45">{label}</p>
      {hint && <p className="tw-mb-0 tw-mt-1 tw-text-[10.5px] tw-text-white/25">{hint}</p>}
    </div>
  );
}

export default async function AdminUserPage({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params;
  const { db } = await requireAdmin();
  if (!db) return null;

  const account = await loadAccount(db, uid);

  if (!account) {
    return (
      <div className="tw-relative">
        <div className="wrap">
          <div className="tw-mt-10 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-8">
            <h1 className="tw-m-0 tw-text-2xl">Account not found</h1>
            <p className="tw-mb-5 tw-mt-2 tw-text-sm tw-text-white/50">
              No Auth user or Firestore profile matches <span className="tw-font-mono">{uid}</span>. It may have been
              deleted.
            </p>
            <Link href="/admin/users" className="btn btn--secondary">Back to users</Link>
          </div>
        </div>
      </div>
    );
  }

  const initial = (account.name || account.email || "?").slice(0, 1).toUpperCase();
  const preparing = account.saved.filter((call) => call.stage === "interested" || call.stage === "preparing").length;

  return (
    <div className="tw-relative">
      <div className="wrap">
        <header className="tw-flex tw-flex-col tw-gap-5 tw-border-b tw-border-white/10 tw-pb-7 md:tw-flex-row md:tw-items-end md:tw-justify-between">
          <div>
            <Link href="/admin/users" className="tw-text-[12px] tw-text-white/40 hover:tw-text-white">
              ← All users
            </Link>
            <div className="tw-mt-4 tw-flex tw-items-center tw-gap-3">
              <span className="tw-grid tw-h-12 tw-w-12 tw-flex-none tw-place-items-center tw-rounded-full tw-border tw-border-white/15 tw-bg-white/[0.06] tw-font-display tw-text-[20px]">
                {initial}
              </span>
              <div>
                <h1 className="tw-m-0 tw-font-display tw-text-[clamp(26px,3.2vw,38px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.03em]">
                  {account.name}
                </h1>
                <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-white/45">
                  {account.email || "No email"}
                  {account.handle && <span className="tw-text-white/30"> · @{account.handle}</span>}
                </p>
              </div>
              <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-2 tw-py-0.5 tw-text-[10.5px] tw-text-white/50">
                {account.role}
              </span>
              {account.disabled && (
                <span className="tw-rounded-full tw-border tw-border-red-400/30 tw-bg-red-400/[0.06] tw-px-2 tw-py-0.5 tw-text-[10.5px] tw-text-red-300">
                  disabled
                </span>
              )}
            </div>
          </div>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            <Link href="/admin" className="btn btn--secondary">Moderation</Link>
            <Link href="/admin/engine" className="btn btn--secondary">Engine</Link>
          </div>
        </header>

        <div className="tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-2 md:tw-grid-cols-4">
          <Stat label="Tracked calls" value={account.saved.length} hint={`${preparing} in preparation`} />
          <Stat label="Prep tasks" value={`${account.tasks.done}/${account.tasks.total}`} hint="done" />
          <Stat label="Drafts" value={account.drafts.length} />
          <Stat label="Joined" value={formatWhen(account.joined)} hint={`last seen ${formatWhen(account.lastSeen)}`} />
        </div>

        <div className="tw-mt-8 tw-grid tw-gap-6 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2">
              <h2 className="tw-m-0 tw-text-base tw-font-medium">Tracked calls</h2>
              <span className="tw-font-mono tw-text-[11px] tw-text-white/35">{account.saved.length}</span>
            </div>
            <div className="tw-mt-3 tw-grid tw-gap-2">
              {account.saved.length === 0 && (
                <p className="tw-m-0 tw-text-sm tw-text-white/40">This account has not tracked a call yet.</p>
              )}
              {account.saved.map((call) => (
                <div
                  key={`${call.id}-${call.stage}`}
                  className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-border-b tw-border-white/5 tw-pb-2"
                >
                  <span className={`tw-rounded-full tw-border tw-px-2 tw-py-0.5 tw-text-[10.5px] ${STAGE_TONE[call.stage] ?? STAGE_TONE.interested}`}>
                    {STAGES[call.stage] ?? call.stage}
                  </span>
                  <Link
                    href={call.code ? `/event/${call.code}` : "/hackathons"}
                    className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-[13.5px] tw-text-white/80 hover:tw-text-lime"
                  >
                    {call.title}
                  </Link>
                  <span className="tw-text-[11px] tw-text-white/35">
                    {call.city || "Remote"}
                    {call.deadline ? ` · closes ${formatWhen(call.deadline).split(",")[0]}` : ""}
                  </span>
                  <span className="tw-font-mono tw-text-[10.5px] tw-text-white/25">{formatWhen(call.updatedAt)}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="tw-grid tw-content-start tw-gap-6">
            <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
              <h2 className="tw-m-0 tw-text-base tw-font-medium">Drafts</h2>
              <div className="tw-mt-3 tw-grid tw-gap-2">
                {account.drafts.length === 0 && (
                  <p className="tw-m-0 tw-text-sm tw-text-white/40">No drafts.</p>
                )}
                {account.drafts.map((draft) => (
                  <div key={draft.id} className="tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-border-b tw-border-white/5 tw-pb-2">
                    <span className="tw-truncate tw-text-[13px] tw-text-white/75">{draft.title}</span>
                    <span className="tw-flex-none tw-text-[10.5px] tw-text-white/35">{draft.status}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
              <h2 className="tw-m-0 tw-text-base tw-font-medium">Identity</h2>
              <dl className="tw-mt-3 tw-grid tw-grid-cols-[auto_1fr] tw-gap-x-4 tw-gap-y-2 tw-text-[12.5px]">
                <dt className="tw-text-white/35">UID</dt>
                <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-[11px] tw-text-white/60">{account.uid}</dd>
                <dt className="tw-text-white/35">Joined</dt>
                <dd className="tw-m-0 tw-text-white/60">{formatWhen(account.joined)}</dd>
                <dt className="tw-text-white/35">Last seen</dt>
                <dd className="tw-m-0 tw-text-white/60">{formatWhen(account.lastSeen)}</dd>
                <dt className="tw-text-white/35">Sign-in</dt>
                <dd className="tw-m-0 tw-text-white/60">{account.providers.join(" · ") || "—"}</dd>
                {account.location && (
                  <>
                    <dt className="tw-text-white/35">Location</dt>
                    <dd className="tw-m-0 tw-text-white/60">{account.location}</dd>
                  </>
                )}
                {account.website && (
                  <>
                    <dt className="tw-text-white/35">Website</dt>
                    <dd className="tw-m-0 tw-truncate">
                      <a href={account.website} target="_blank" rel="noreferrer" className="tw-text-white/60 hover:tw-text-lime">
                        {account.website}
                      </a>
                    </dd>
                  </>
                )}
                {account.github && (
                  <>
                    <dt className="tw-text-white/35">GitHub</dt>
                    <dd className="tw-m-0 tw-text-white/60">{account.github}</dd>
                  </>
                )}
                {account.x && (
                  <>
                    <dt className="tw-text-white/35">X</dt>
                    <dd className="tw-m-0 tw-text-white/60">{account.x}</dd>
                  </>
                )}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
