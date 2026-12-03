import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listJobs, listJobRuns, getEngineStats, getUsage, listCandidates, getEngineConfig } from "@/lib/engine/store";
import type { Db, EngineStats } from "@/lib/engine/store";
import { listRecentVerifications, listSourceStats, BUCKETS } from "@/lib/engine/admin";
import { CRITERION_LABELS, SCORE_CRITERIA, round1 } from "@/lib/engine/config";
import { DECISION_COPY } from "@/lib/engine/decide";
import type { CandidateDoc, CandidateStatus, JobRun } from "@/lib/engine/types";
import {
  excludeDomain,
  runEngineNow,
  saveEngineSettings,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Intelligence · Hackeral admin" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "published", label: "Published" },
  { id: "attention", label: "Needs attention" },
  { id: "rejected", label: "Rejected" },
  { id: "sources", label: "Discovery sources" },
  { id: "jobs", label: "Scheduled jobs" },
  { id: "reports", label: "Verification reports" },
  { id: "config", label: "Engine configuration" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function formatWhen(value: unknown): string {
  if (!value || typeof value !== "string") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
}

function scoreTone(score: number | null | undefined): string {
  if (typeof score !== "number") return "tw-text-white/40";
  if (score >= 85) return "tw-text-lime";
  if (score >= 70) return "tw-text-amber-300";
  return "tw-text-red-300";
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

function CandidateRow({ candidate }: { candidate: CandidateDoc }) {
  const decision = candidate.decision;
  const reasons = decision?.reasons ?? [];
  const blocking = decision?.blocking ?? [];

  return (
    <article className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
      <div className="tw-flex tw-flex-col tw-gap-4 md:tw-flex-row md:tw-items-start md:tw-justify-between">
        <div className="tw-min-w-0">
          <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
            {candidate.status} · {candidate.domain || "unknown"} · score{" "}
            <span className={scoreTone(candidate.score)}>{candidate.score === null ? "—" : round1(candidate.score)}</span>
            {decision ? ` · ${DECISION_COPY[decision.decision]}` : ""}
          </p>
          <Link
            href={`/admin/engine/candidate/${candidate.id}`}
            className="tw-mt-1 tw-block tw-text-[17px] tw-font-medium tw-text-white/90 hover:tw-text-lime"
          >
            {candidate.extracted?.title.value ?? candidate.title ?? candidate.url}
          </Link>
          <p className="tw-mb-0 tw-mt-1 tw-line-clamp-1 tw-break-all tw-text-[11.5px] tw-text-white/35">{candidate.url}</p>

          {reasons.length > 0 && (
            <ul className="tw-mb-0 tw-mt-2 tw-list-disc tw-pl-5 tw-text-[12.5px] tw-leading-relaxed tw-text-white/55">
              {reasons.slice(0, 3).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          {blocking.length > 0 && (
            <p className="tw-mb-0 tw-mt-2 tw-font-mono tw-text-[10.5px] tw-text-white/30">
              {blocking.slice(0, 4).join(" · ")}
            </p>
          )}
        </div>
        <Link
          href={`/admin/engine/candidate/${candidate.id}`}
          className="btn btn--secondary tw-h-9 tw-flex-none tw-px-3 tw-text-[12px]"
        >
          Inspect evidence
        </Link>
      </div>
    </article>
  );
}

export default async function EngineDashboard({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; done?: string; error?: string }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;

  const sp = await searchParams;
  const tab: TabId = TABS.some((entry) => entry.id === sp.tab) ? (sp.tab as TabId) : "overview";

  const config = await getEngineConfig(db);
  const stats = await getEngineStats(db);

  return (
    <div className="tw-relative">
      <div className="wrap">
        <header className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-7 md:tw-flex-row md:tw-items-end md:tw-justify-between">
          <div>
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              Admin · engine
            </p>
            <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(36px,4.2vw,52px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              Intelligence
            </h1>
            <p className="tw-m-0 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/50">
              The engine discovers, verifies, scores and publishes on its own. Everything here is the evidence
              behind a decision — read it when something looks wrong, not to approve each call.
            </p>
          </div>
          <div className="tw-flex tw-flex-wrap tw-gap-2">
            <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-text-[11.5px] tw-text-white/45">
              publish ≥ {config.publishThreshold}
            </span>
            <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-text-[11.5px] tw-text-white/45">
              review ≥ {config.reviewThreshold}
            </span>
            <span
              className={`tw-rounded-full tw-border tw-px-3 tw-py-1 tw-text-[11.5px] ${
                config.autoPublish
                  ? "tw-border-lime/30 tw-bg-lime/[0.07] tw-text-lime"
                  : "tw-border-amber-400/30 tw-bg-amber-400/[0.07] tw-text-amber-300"
              }`}
            >
              auto-publish {config.autoPublish ? "on" : "off"}
            </span>
          </div>
        </header>

        {(sp.done || sp.error) && (
          <p
            className={`tw-mt-5 tw-rounded-lg tw-border tw-px-3 tw-py-2 tw-text-sm ${
              sp.error
                ? "tw-border-red-400/30 tw-bg-red-400/[0.06] tw-text-red-300"
                : "tw-border-lime/25 tw-bg-lime/[0.06] tw-text-lime"
            }`}
          >
            {sp.error ? decodeURIComponent(sp.error) : sp.done}
          </p>
        )}

        <nav className="tw-mt-6 tw-flex tw-flex-wrap tw-gap-2">
          {TABS.map((entry) => (
            <Link
              key={entry.id}
              href={`/admin/engine?tab=${entry.id}`}
              className={`tw-rounded-full tw-border tw-px-3 tw-py-1.5 tw-text-[12.5px] tw-transition-colors ${
                tab === entry.id
                  ? "tw-border-lime/40 tw-bg-lime/[0.08] tw-text-lime"
                  : "tw-border-white/10 tw-text-white/55 hover:tw-border-white/25 hover:tw-text-white"
              }`}
            >
              {entry.label}
            </Link>
          ))}
        </nav>

        {tab === "overview" && <Overview stats={stats} db={db} />}
        {tab === "published" && (
          <CandidateBucketList
            db={db}
            statuses={BUCKETS.published.statuses}
            title={BUCKETS.published.label}
            description={BUCKETS.published.description}
          />
        )}
        {tab === "attention" && (
          <CandidateBucketList
            db={db}
            statuses={BUCKETS.attention.statuses}
            title={BUCKETS.attention.label}
            description={BUCKETS.attention.description}
          />
        )}
        {tab === "rejected" && (
          <CandidateBucketList
            db={db}
            statuses={BUCKETS.rejected.statuses}
            title={BUCKETS.rejected.label}
            description={BUCKETS.rejected.description}
          />
        )}
        {tab === "sources" && <Sources db={db} excluded={config.excludedDomains} />}
        {tab === "jobs" && <Jobs db={db} />}
        {tab === "reports" && <Reports db={db} />}
        {tab === "config" && <Config config={config} />}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- tabs ---- */

async function Overview({ stats, db }: { stats: EngineStats; db: Db }) {
  const usage = await getUsage(db, 3);
  const today = usage[0]?.providers as Record<string, { requests?: number; costDollars?: number; promptTokens?: number; errors?: number }> | undefined;

  return (
    <div className="tw-mt-8">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <div>
          <h2 className="tw-m-0 tw-text-lg tw-font-medium">Today at a glance</h2>
          <p className="tw-mb-0 tw-mt-1 tw-text-[12px] tw-text-white/40">
            The engine runs by itself: on the daily schedule, and whenever the site or this page is opened.
          </p>
        </div>
        <form action={runEngineNow}>
          <button className="btn btn--secondary tw-h-9 tw-px-4 tw-text-[12px]" type="submit">
            Force a run now
          </button>
        </form>
      </div>

      <div className="tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-2 md:tw-grid-cols-4">
        <Stat label="Live now" value={stats.liveNow} hint="what a visitor can open" />
        <Stat label="Published total" value={stats.published} hint="ever published, incl. closed" />
        <Stat label="Pages discovered" value={stats.totalDiscoveries} hint="URLs seen, not listings" />
        <Stat label="Pages found today" value={stats.discoveriesToday} />
        <Stat
          label="Waiting"
          value={stats.queued + stats.inFlight}
          hint={stats.queued + stats.inFlight > 0 ? "queued or being checked" : undefined}
        />
        <Stat label="Quarantined" value={stats.quarantined} hint="held, not accused" />
        <Stat label="Rejected" value={stats.rejected} hint="expired or not a competition" />
        <Stat label="Failed" value={stats.failed} hint="page would not load or parse" />
        <Stat label="Duplicates merged" value={stats.duplicates} />
        <Stat label="Average score" value={stats.averageScore || "—"} hint="across judged candidates" />
      </div>

      <p className="tw-mb-0 tw-mt-3 tw-text-[12px] tw-leading-relaxed tw-text-white/40">
        {stats.totalDiscoveries} pages seen · {stats.rejected} rejected · {stats.quarantined} held ·{" "}
        {stats.failed} failed · {stats.queued + stats.inFlight} waiting → {stats.published} published →{" "}
        <span className="tw-text-lime">{stats.liveNow} live on the site</span>. Most pages are expired calls
        from earlier in the year; they are rejected on the deadline check, not published.
      </p>

      {stats.published === 0 && (
        <div className="tw-mt-6 tw-rounded-xl tw-border tw-border-amber-400/25 tw-bg-amber-400/[0.06] tw-p-4">
          <p className="tw-m-0 tw-text-[13px] tw-font-medium tw-text-amber-200">The public directory is empty</p>
          <p className="tw-mb-0 tw-mt-1 tw-text-[12.5px] tw-leading-relaxed tw-text-white/60">
            {stats.totalDiscoveries === 0
              ? "Nothing has been discovered yet. Run the engine below, or wait for the scheduled discovery run (every 6 hours). Discovery needs EXA_API_KEY; extraction needs AI_API_KEY."
              : stats.queued > 0 || stats.inFlight > 0
                ? `${stats.queued + stats.inFlight} candidate${stats.queued + stats.inFlight === 1 ? " is" : "s are"} still waiting to be processed (${stats.queued} queued, ${stats.inFlight} in flight). Run a processing pass, or wait for the 15-minute extraction job. If this number never moves, extraction is failing — check /api/health.`
                : stats.quarantined > 0
                  ? `${stats.quarantined} candidate${stats.quarantined === 1 ? " is" : "s are"} quarantined rather than published. Open “Needs attention” to read the evidence, publish a good one by hand, or lower the publish threshold in configuration.`
                  : `${stats.rejected} rejected and ${stats.duplicates} merged as duplicates. Open “Rejected” to see the exact blocking reason for each.`}
          </p>
        </div>
      )}

      <div className="tw-mt-8 tw-grid tw-gap-6 lg:tw-grid-cols-2">
        <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h3 className="tw-m-0 tw-text-base tw-font-medium">Recent publishing</h3>
          <div className="tw-mt-3 tw-grid tw-gap-2">
            {stats.recentPublishes.length === 0 && (
              <p className="tw-m-0 tw-text-sm tw-text-white/40">Nothing published yet.</p>
            )}
            {stats.recentPublishes.map((event) => (
              <div key={event.code} className="tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-border-b tw-border-white/5 tw-pb-2">
                <Link href={`/event/${event.code}`} className="tw-truncate tw-text-[13.5px] tw-text-white/80 hover:tw-text-lime">
                  {event.title}
                </Link>
                <span className="tw-flex-none tw-text-[11px] tw-text-white/35">{formatWhen(event.at)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h3 className="tw-m-0 tw-text-base tw-font-medium">Upcoming deadlines</h3>
          <div className="tw-mt-3 tw-grid tw-gap-2">
            {stats.upcomingDeadlines.length === 0 && (
              <p className="tw-m-0 tw-text-sm tw-text-white/40">No open deadlines in the directory.</p>
            )}
            {stats.upcomingDeadlines.map((event) => (
              <div key={event.code} className="tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-border-b tw-border-white/5 tw-pb-2">
                <Link href={`/event/${event.code}`} className="tw-truncate tw-text-[13.5px] tw-text-white/80 hover:tw-text-lime">
                  {event.title}
                </Link>
                <span className="tw-flex-none tw-font-mono tw-text-[11px] tw-text-white/35">
                  {event.daysLeft}d · {event.deadline}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
        <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-3">
          <h3 className="tw-m-0 tw-text-base tw-font-medium">API consumption today</h3>
          <span className="tw-text-[11.5px] tw-text-white/35">free tiers only; nothing bills automatically</span>
        </div>
        <div className="tw-mt-3 tw-grid tw-grid-cols-2 tw-gap-2 md:tw-grid-cols-4">
          <Stat label="Exa requests" value={today?.exa?.requests ?? 0} hint="search" />
          <Stat label="Gemini calls" value={today?.gemini?.requests ?? 0} hint="extraction + vision" />
          <Stat label="Gemini tokens" value={today?.gemini?.promptTokens ?? 0} hint="prompt tokens" />
          <Stat label="Provider cost" value={`$${round1(Number(today?.exa?.costDollars ?? 0))}`} hint="reported by Exa" />
        </div>
      </section>

      <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
        <h3 className="tw-m-0 tw-text-base tw-font-medium">Recent runs</h3>
        <RunsTable runs={stats.lastRuns} />
      </section>
    </div>
  );
}

async function CandidateBucketList({
  db,
  statuses,
  title,
  description,
}: {
  db: Db;
  statuses: CandidateStatus[];
  title: string;
  description: string;
}) {
  const candidates = await listCandidates(db, statuses, 40);

  return (
    <div className="tw-mt-8">
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-3">
        <div>
          <h2 className="tw-m-0 tw-text-lg tw-font-medium">{title}</h2>
          <p className="tw-mb-0 tw-mt-1 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/45">{description}</p>
        </div>
        <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-text-xs tw-text-white/45">
          {candidates.length} shown
        </span>
      </div>

      <div className="tw-mt-4 tw-grid tw-gap-3">
        {candidates.length === 0 && (
          <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-6 tw-text-sm tw-text-white/40">
            Nothing here. That is the good outcome.
          </p>
        )}
        {candidates.map((candidate) => (
          <CandidateRow key={candidate.id} candidate={candidate} />
        ))}
      </div>
    </div>
  );
}

async function Sources({ db, excluded }: { db: Db; excluded: string[] }) {
  const sources = await listSourceStats(db);

  return (
    <div className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-medium">Discovery sources</h2>
      <p className="tw-mb-0 tw-mt-1 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
        Which domains the engine is actually reading. A domain with many candidates and no publishes is spending
        budget without earning it — exclude it.
      </p>

      <div className="tw-mt-4 tw-overflow-hidden tw-rounded-2xl tw-border tw-border-white/10">
        <table className="tw-w-full tw-border-collapse tw-text-left tw-text-[13px]">
          <thead className="tw-bg-white/[0.03] tw-text-[11px] tw-uppercase tw-tracking-[0.08em] tw-text-white/40">
            <tr>
              <th className="tw-px-4 tw-py-3">Domain</th>
              <th className="tw-px-3 tw-py-3">Seen</th>
              <th className="tw-px-3 tw-py-3">Published</th>
              <th className="tw-px-3 tw-py-3">Quarantined</th>
              <th className="tw-px-3 tw-py-3">Rejected</th>
              <th className="tw-px-3 tw-py-3">Last seen</th>
              <th className="tw-px-3 tw-py-3" />
            </tr>
          </thead>
          <tbody>
            {sources.length === 0 && (
              <tr>
                <td className="tw-px-4 tw-py-4 tw-text-white/40" colSpan={7}>
                  No discoveries yet. The first scheduled run will fill this in.
                </td>
              </tr>
            )}
            {sources.map((source) => {
              const isExcluded = excluded.includes(source.domain);
              return (
                <tr key={source.domain} className="tw-border-t tw-border-white/5">
                  <td className="tw-max-w-[280px] tw-truncate tw-px-4 tw-py-2.5 tw-text-white/80">{source.domain}</td>
                  <td className="tw-px-3 tw-py-2.5">{source.total}</td>
                  <td className="tw-px-3 tw-py-2.5 tw-text-lime">{source.published}</td>
                  <td className="tw-px-3 tw-py-2.5 tw-text-amber-300">{source.quarantined}</td>
                  <td className="tw-px-3 tw-py-2.5 tw-text-white/45">{source.rejected}</td>
                  <td className="tw-px-3 tw-py-2.5 tw-text-[11.5px] tw-text-white/35">{formatWhen(source.lastSeen)}</td>
                  <td className="tw-px-3 tw-py-2.5 tw-text-right">
                    {isExcluded ? (
                      <span className="tw-text-[11px] tw-text-white/30">excluded</span>
                    ) : (
                      <form action={excludeDomain}>
                        <input type="hidden" name="domain" value={source.domain} />
                        <button className="tw-text-[11.5px] tw-text-white/45 tw-underline hover:tw-text-red-300" type="submit">
                          Exclude
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function Jobs({ db }: { db: Db }) {
  const [jobs, runs] = await Promise.all([listJobs(db), listJobRuns(db, 20)]);

  return (
    <div className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-medium">Scheduled jobs</h2>
      <p className="tw-mb-0 tw-mt-1 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
        GitHub Actions calls these protected endpoints. A lock stops two runs overlapping, and a crashed run
        releases on its own after the lease expires.
      </p>

      <div className="tw-mt-4 tw-grid tw-gap-2 md:tw-grid-cols-2">
        {jobs.length === 0 && (
          <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-5 tw-text-sm tw-text-white/40">
            No job has run yet.
          </p>
        )}
        {jobs.map((job) => (
          <div key={job.kind} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-4">
            <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-3">
              <p className="tw-m-0 tw-font-mono tw-text-[12px] tw-text-white/80">{job.kind}</p>
              <span
                className={`tw-rounded-full tw-px-2 tw-py-0.5 tw-text-[10.5px] ${
                  job.lastStatus === "ok"
                    ? "tw-bg-lime/10 tw-text-lime"
                    : job.lastStatus
                      ? "tw-bg-red-400/10 tw-text-red-300"
                      : "tw-bg-white/5 tw-text-white/35"
                }`}
              >
                {job.lockedUntil ? "running" : job.lastStatus ?? "idle"}
              </span>
            </div>
            <p className="tw-mb-0 tw-mt-1 tw-text-[11.5px] tw-text-white/35">last run {formatWhen(job.lastRunAt)}</p>
          </div>
        ))}
      </div>

      <h3 className="tw-mb-0 tw-mt-8 tw-text-base tw-font-medium">Run history</h3>
      <RunsTable runs={runs} />
    </div>
  );
}

function RunsTable({ runs }: { runs: JobRun[] }) {
  if (!runs.length) {
    return <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-white/40">No runs logged yet.</p>;
  }
  return (
    <div className="tw-mt-3 tw-overflow-hidden tw-rounded-xl tw-border tw-border-white/10">
      <table className="tw-w-full tw-border-collapse tw-text-left tw-text-[12.5px]">
        <thead className="tw-bg-white/[0.03] tw-text-[10.5px] tw-uppercase tw-tracking-[0.08em] tw-text-white/40">
          <tr>
            <th className="tw-px-3 tw-py-2">Job</th>
            <th className="tw-px-3 tw-py-2">Finished</th>
            <th className="tw-px-3 tw-py-2">Duration</th>
            <th className="tw-px-3 tw-py-2">Result</th>
            <th className="tw-px-3 tw-py-2">Counters</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run, index) => (
            <tr key={`${run.kind}-${run.finishedAt}-${index}`} className="tw-border-t tw-border-white/5">
              <td className="tw-px-3 tw-py-2 tw-font-mono tw-text-[11.5px] tw-text-white/70">{run.kind}</td>
              <td className="tw-px-3 tw-py-2 tw-text-white/45">{formatWhen(run.finishedAt)}</td>
              <td className="tw-px-3 tw-py-2 tw-text-white/45">{Math.round((run.budgetUsed ?? 0) / 100) / 10}s</td>
              <td className={`tw-px-3 tw-py-2 ${run.ok ? "tw-text-lime" : "tw-text-red-300"}`}>
                {run.ok ? "ok" : "error"}
              </td>
              <td className="tw-px-3 tw-py-2 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                {Object.entries(run.counters ?? {})
                  .filter(([, value]) => value > 0)
                  .map(([key, value]) => `${key} ${value}`)
                  .join(" · ") || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Reports({ db }: { db: Db }) {
  const reports = await listRecentVerifications(db, 40);

  return (
    <div className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-medium">Verification reports</h2>
      <p className="tw-mb-0 tw-mt-1 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
        Every candidate the engine judged, with the score it earned and the checks that produced it.
      </p>

      <div className="tw-mt-4 tw-grid tw-gap-2">
        {reports.length === 0 && (
          <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-6 tw-text-sm tw-text-white/40">
            No verification runs yet.
          </p>
        )}
        {reports.map((report) => {
          const decision = report.decision?.decision ?? "unknown";
          return (
            <div
              key={report.id}
              className="tw-flex tw-flex-col tw-gap-2 tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-4 md:tw-flex-row md:tw-items-center md:tw-justify-between"
            >
              <div className="tw-min-w-0">
                <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                  {formatWhen(report.ranAt)} · {decision}
                </p>
                <Link
                  href={`/admin/engine/candidate/${report.candidateId}`}
                  className="tw-mt-1 tw-block tw-truncate tw-text-[13.5px] tw-text-white/80 hover:tw-text-lime"
                >
                  {String(report.url ?? "candidate")}
                </Link>
              </div>
              <div className="tw-flex tw-flex-none tw-items-center tw-gap-3">
                <span className={`tw-font-display tw-text-[18px] ${scoreTone(report.decision?.score)}`}>
                  {typeof report.decision?.score === "number" ? round1(report.decision.score) : "—"}
                </span>
                <Link
                  href={`/admin/engine/candidate/${report.candidateId}`}
                  className="tw-text-[12px] tw-text-white/45 tw-underline hover:tw-text-lime"
                >
                  Evidence
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Config({ config }: { config: Awaited<ReturnType<typeof getEngineConfig>> }) {
  const weightTotal = SCORE_CRITERIA.reduce((sum, criterion) => sum + (config.weights[criterion] ?? 0), 0);
  const weightsValid = Math.abs(weightTotal - 100) < 0.001;

  return (
    <div className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-medium">Engine configuration</h2>
      <p className="tw-mb-0 tw-mt-1 tw-max-w-[70ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
        Thresholds and weights apply to the next run. The kill switch stops automatic publishing without
        disabling discovery.
      </p>

      <form action={saveEngineSettings} className="tw-mt-5 tw-grid tw-gap-5">
        <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h3 className="tw-m-0 tw-text-base tw-font-medium">Thresholds</h3>
          <div className="tw-mt-3 tw-grid tw-gap-3 sm:tw-grid-cols-2">
            <label className="tw-grid tw-gap-1.5 tw-text-[12px] tw-text-white/60">
              Publish at or above
              <input
                name="publishThreshold"
                type="number"
                min={1}
                max={100}
                defaultValue={config.publishThreshold}
                className="tw-h-10 tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-text-sm tw-text-white"
              />
            </label>
            <label className="tw-grid tw-gap-1.5 tw-text-[12px] tw-text-white/60">
              Hold (quarantine) at or above
              <input
                name="reviewThreshold"
                type="number"
                min={0}
                max={100}
                defaultValue={config.reviewThreshold}
                className="tw-h-10 tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-sm tw-text-white"
              />
            </label>
            <label className="tw-grid tw-gap-1.5 tw-text-[12px] tw-text-white/60">
              Queries per run
              <input
                name="maxQueriesPerRun"
                type="number"
                min={1}
                max={24}
                defaultValue={config.maxQueriesPerRun}
                className="tw-h-10 tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-text-sm tw-text-white"
              />
            </label>
            <label className="tw-grid tw-gap-1.5 tw-text-[12px] tw-text-white/60">
              Candidates per run
              <input
                name="maxCandidatesPerRun"
                type="number"
                min={1}
                max={40}
                defaultValue={config.maxCandidatesPerRun}
                className="tw-h-10 tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-text-sm tw-text-white"
              />
            </label>
          </div>

          <label className="tw-mt-4 tw-flex tw-items-center tw-gap-3 tw-text-[13px] tw-text-white/70">
            <input name="autoPublish" type="checkbox" defaultChecked={config.autoPublish} className="tw-accent-lime" />
            Publish qualifying candidates automatically
          </label>
        </section>

        <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-3">
            <h3 className="tw-m-0 tw-text-base tw-font-medium">Scoring weights</h3>
            <span className={`tw-font-mono tw-text-[11.5px] ${weightsValid ? "tw-text-white/35" : "tw-text-red-300"}`}>
              total {round1(weightTotal)} / 100
            </span>
          </div>
          <div className="tw-mt-3 tw-grid tw-gap-3 sm:tw-grid-cols-2">
            {SCORE_CRITERIA.map((criterion) => (
              <label key={criterion} className="tw-grid tw-gap-1.5 tw-text-[12px] tw-text-white/60">
                {CRITERION_LABELS[criterion]}
                <input
                  name={`weight_${criterion}`}
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={config.weights[criterion]}
                  className="tw-h-10 tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-text-sm tw-text-white"
                />
              </label>
            ))}
          </div>
          <p className="tw-mb-0 tw-mt-3 tw-text-[11.5px] tw-text-white/30">
            Weights must total 100. A high score never overrides a critical verification failure.
          </p>
        </section>

        <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h3 className="tw-m-0 tw-text-base tw-font-medium">Excluded domains</h3>
          <p className="tw-mb-2 tw-mt-1 tw-text-[12.5px] tw-text-white/40">
            One per line or comma separated. Existing listings are not removed.
          </p>
          <textarea
            name="excludedDomains"
            rows={3}
            defaultValue={config.excludedDomains.join("\n")}
            className="tw-w-full tw-rounded-lg tw-border tw-border-white/12 tw-bg-[#141614] tw-p-3 tw-font-mono tw-text-[12.5px] tw-text-white"
          />
        </section>

        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
          <button className="btn btn--primary tw-h-10 tw-px-5 tw-text-[13px]" type="submit">
            Save configuration
          </button>
          <span className="tw-text-[11.5px] tw-text-white/35">
            Changes take effect on the next scheduled run, not retroactively.
          </span>
        </div>
      </form>
    </div>
  );
}
