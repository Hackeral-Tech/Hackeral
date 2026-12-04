import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { loadAccounts, type AccountRow } from "@/lib/admin-users";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Users · Admin · Hackeral" };

const STAGES = [
  ["interested", "Interested"],
  ["preparing", "Preparing"],
  ["submitted", "Submitted"],
  ["shortlisted", "Shortlisted"],
  ["won", "Won"],
  ["lost", "Lost"],
] as const;

const PROVIDERS: Record<string, string> = {
  password: "Email",
  "google.com": "Google",
  "github.com": "GitHub",
};

function formatWhen(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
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

function providerLabel(row: AccountRow): string {
  if (!row.providers.length) return row.fromAuth ? "Unknown" : "Profile only";
  return row.providers.map((id) => PROVIDERS[id] ?? id).join(" · ");
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;

  const sp = await searchParams;
  const term = (sp.q ?? "").trim();
  const needle = term.toLowerCase();
  const { rows, stats, stages, top, authError } = await loadAccounts(db);
  const filtered = needle
    ? rows.filter((row) =>
        [row.name, row.email, row.handle, row.uid].some((value) => value.toLowerCase().includes(needle)),
      )
    : rows;
  const shown = filtered.slice(0, 200);

  const codes = top.map((entry) => entry.code);
  const titleByCode = new Map<string, string>();
  if (codes.length) {
    const events = await db.collection("events").where("code", "in", codes).get();
    for (const doc of events.docs) {
      const data = doc.data();
      titleByCode.set(String(data.code ?? ""), String(data.title ?? ""));
    }
  }

  return (
    <div className="tw-relative">
      <div className="wrap">
        <header className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-7 md:tw-flex-row md:tw-items-end md:tw-justify-between">
          <div>
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              Admin · users
            </p>
            <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(36px,4.2vw,52px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              Users
            </h1>
            <p className="tw-m-0 tw-text-sm tw-text-white/45">
              {stats.accounts} accounts · {stats.peopleTracking} tracking calls · {stats.drafts} drafts
            </p>
          </div>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            <Link href="/admin" className="btn btn--secondary">Moderation</Link>
            <Link href="/admin/engine" className="btn btn--secondary">Engine</Link>
            <Link href="/hackathons" className="btn btn--secondary">View site</Link>
          </div>
        </header>

        {authError && (
          <p className="tw-mt-5 tw-rounded-lg tw-border tw-border-amber-400/25 tw-bg-amber-400/[0.06] tw-px-3 tw-py-2 tw-text-[12.5px] tw-leading-relaxed tw-text-amber-200">
            The Auth directory could not be read ({authError}). Showing Firestore profiles only — accounts that
            never wrote a profile are missing from this list.
          </p>
        )}

        <div className="tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-2 md:tw-grid-cols-3 lg:tw-grid-cols-6">
          <Stat label="Accounts" value={stats.accounts} hint="Auth + profiles" />
          <Stat label="New this week" value={stats.newThisWeek} />
          <Stat label="Active this week" value={stats.seenThisWeek} hint="signed in" />
          <Stat label="Tracking calls" value={stats.trackedCalls} hint="saved by users" />
          <Stat label="People tracking" value={stats.peopleTracking} />
          <Stat label="Drafts" value={stats.drafts} />
        </div>

        <div className="tw-mt-8 tw-grid tw-gap-6 lg:tw-grid-cols-2">
          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <h2 className="tw-m-0 tw-text-base tw-font-medium">What they track</h2>
            <p className="tw-mb-4 tw-mt-1 tw-text-[12px] tw-text-white/40">Every saved call, by stage.</p>
            <div className="tw-grid tw-grid-cols-3 tw-gap-2">
              {STAGES.map(([key, label]) => (
                <Stat key={key} label={label} value={stages[key] ?? 0} />
              ))}
            </div>
          </section>

          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <h2 className="tw-m-0 tw-text-base tw-font-medium">Most tracked calls</h2>
            <p className="tw-mb-4 tw-mt-1 tw-text-[12px] tw-text-white/40">Across every account.</p>
            <div className="tw-grid tw-gap-2">
              {top.length === 0 && <p className="tw-m-0 tw-text-sm tw-text-white/40">No calls tracked yet.</p>}
              {top.map((entry) => (
                <div
                  key={entry.code}
                  className="tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-border-b tw-border-white/5 tw-pb-2"
                >
                  <Link
                    href={`/event/${entry.code}`}
                    className="tw-truncate tw-text-[13.5px] tw-text-white/80 hover:tw-text-lime"
                  >
                    {titleByCode.get(entry.code) || entry.code}
                  </Link>
                  <span className="tw-flex-none tw-font-mono tw-text-[11px] tw-text-white/40">
                    {entry.count} tracking
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="tw-mt-8">
          <div className="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-3">
            <div>
              <h2 className="tw-m-0 tw-text-lg tw-font-medium">Accounts</h2>
              <p className="tw-mb-0 tw-mt-1 tw-text-[12px] tw-text-white/40">
                {filtered.length} {filtered.length === 1 ? "account" : "accounts"}
                {filtered.length > shown.length ? ` · first ${shown.length} shown` : ""}
              </p>
            </div>
            <form className="tw-flex tw-w-full tw-gap-2 sm:tw-w-auto">
              <input
                name="q"
                defaultValue={term}
                placeholder="Name, email or @handle"
                className="tw-h-10 tw-w-full tw-rounded-full tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-sm tw-text-white placeholder:tw-text-white/30 focus:tw-outline-none sm:tw-w-64"
              />
              <button className="btn btn--secondary tw-h-10 tw-px-4 tw-text-[12px]" type="submit">
                Search
              </button>
            </form>
          </div>

          <div className="tw-mt-4 tw-overflow-x-auto tw-rounded-2xl tw-border tw-border-white/10">
            <table className="tw-w-full tw-min-w-[880px] tw-border-collapse tw-text-left tw-text-sm">
              <thead>
                <tr className="tw-text-[10.5px] tw-uppercase tw-tracking-[0.14em] tw-text-white/35">
                  <th className="tw-px-4 tw-py-3 tw-font-normal">Account</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Handle</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Joined</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Last seen</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Tracking</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Drafts</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Role</th>
                  <th className="tw-px-3 tw-py-3 tw-font-normal">Sign-in</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.uid} className="tw-border-t tw-border-white/[0.06] hover:tw-bg-white/[0.02]">
                    <td className="tw-px-4 tw-py-3">
                      <Link href={`/admin/users/${row.uid}`} className="tw-group tw-block">
                        <span className="tw-block tw-text-[13.5px] tw-font-medium tw-text-white group-hover:tw-text-lime">
                          {row.name}
                        </span>
                        <span className="tw-block tw-text-[11.5px] tw-text-white/40">
                          {row.email || row.uid}
                        </span>
                      </Link>
                    </td>
                    <td className="tw-px-3 tw-py-3 tw-text-[12.5px] tw-text-white/55">
                      {row.handle ? `@${row.handle}` : "—"}
                    </td>
                    <td className="tw-px-3 tw-py-3 tw-text-[12.5px] tw-text-white/45">{formatWhen(row.joined)}</td>
                    <td className="tw-px-3 tw-py-3 tw-text-[12.5px] tw-text-white/45">{formatWhen(row.lastSeen)}</td>
                    <td className="tw-px-3 tw-py-3">
                      <span className={`tw-font-mono tw-text-[12.5px] ${row.tracked ? "tw-text-lime" : "tw-text-white/25"}`}>
                        {row.tracked}
                      </span>
                    </td>
                    <td className="tw-px-3 tw-py-3 tw-font-mono tw-text-[12.5px] tw-text-white/55">{row.drafts}</td>
                    <td className="tw-px-3 tw-py-3">
                      <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-2 tw-py-0.5 tw-text-[10.5px] tw-text-white/50">
                        {row.role}
                      </span>
                    </td>
                    <td className="tw-px-3 tw-py-3 tw-text-[12px] tw-text-white/35">{providerLabel(row)}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="tw-px-4 tw-py-10 tw-text-center tw-text-sm tw-text-white/40">
                      {term ? `No account matches “${term}”.` : "No accounts yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
