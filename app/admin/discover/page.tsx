import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { BASE_QUERY, plannedQueries, providerStatus } from "@/lib/discovery";
import { ignoreCandidate, queueCandidate, runDiscovery, runSweep } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discover · Hackeral admin" };

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{
    found?: string;
    saved?: string;
    sweep?: string;
    queued?: string;
    error?: string;
  }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;
  const sp = await searchParams;

  const snap = await db.collection("discoveryCandidates").where("status", "==", "new").limit(40).get();
  const candidates = (snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, any>>).sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0));

  const providers = providerStatus();
  const anyProvider = providers.some((p) => p.on);
  const plan = plannedQueries();

  const notice = sp.found
    ? sp.sweep
      ? `Swept ${sp.sweep} queries: ${sp.found} results, ${sp.saved ?? 0} new. Queue the ones worth extracting.`
      : `Found ${sp.found} candidates (${sp.saved ?? 0} new). Queue the ones worth extracting.`
    : sp.queued
      ? "Queued. Review it in the moderation queue."
      : sp.error === "providers"
        ? "No discovery provider key is set. Add EXA_API_KEY, TAVILY_API_KEY, FIRECRAWL_API_KEY or BRAVE_API_KEY."
        : sp.error === "empty"
          ? "The provider returned nothing usable. Try a narrower query."
          : sp.error === "extract"
            ? "Could not extract an event from that page."
            : sp.error
              ? `Something failed: ${decodeURIComponent(sp.error)}`
              : null;

  return (
    <div className="tw-relative">
        <div className="wrap">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
            <div>
              <Link href="/admin" className="tw-text-[13px] tw-text-white/45 hover:tw-text-lime">← Moderation</Link>
              <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(34px,4vw,50px)] tw-font-normal tw-leading-[1.03] tw-tracking-[-0.04em]">
                Discover
              </h1>
              <p className="tw-m-0 tw-max-w-[62ch] tw-text-sm tw-leading-relaxed tw-text-white/50">
                The engine discovers, verifies and publishes on its own. Search below only when you want to queue
                candidates by hand.
              </p>
            </div>
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {providers.map((p) => (
                <span
                  key={p.id}
                  className={`tw-rounded-full tw-border tw-px-2.5 tw-py-1 tw-text-[11px] ${
                    p.on ? "tw-border-lime/30 tw-bg-lime/[0.07] tw-text-lime" : "tw-border-white/10 tw-text-white/30"
                  }`}
                >
                  {p.label} {p.on ? "on" : "off"}
                </span>
              ))}
            </div>
          </div>

          {notice && (
            <p className="tw-mt-6 tw-rounded-lg tw-border tw-border-white/10 tw-bg-white/[0.03] tw-px-3 tw-py-2 tw-text-sm tw-text-white/70">
              {notice}
            </p>
          )}

          <section className="tw-mt-7 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4 tw-rounded-2xl tw-border tw-border-lime/20 tw-bg-lime/[0.04] tw-p-5">
            <div>
              <p className="tw-m-0 tw-font-mono tw-text-[10px] tw-uppercase tw-tracking-[0.16em] tw-text-lime/70">
                Engine
              </p>
              <h2 className="tw-mb-1 tw-mt-2 tw-text-lg tw-font-medium">The engine publishes on its own</h2>
              <p className="tw-m-0 tw-max-w-[64ch] tw-text-sm tw-leading-relaxed tw-text-white/50">
                Discovery, extraction, verification and publishing run without a reviewer. This page is only for a
                hand-picked candidate; the engine dashboard has the runs, scores and configuration.
              </p>
            </div>
            <Link href="/admin/engine" className="btn btn--primary tw-h-10 tw-px-4 tw-text-[13px]">
              Engine dashboard
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </Link>
          </section>

          <form action={runDiscovery} className="tw-mt-7 tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row">
            <input
              name="query"
              required
              defaultValue={BASE_QUERY}
              className="tw-h-11 tw-flex-1 tw-rounded-full tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-sm tw-text-white placeholder:tw-text-white/30 focus:tw-outline-none"
            />
            <button className="btn btn--primary" type="submit" disabled={!anyProvider}>Search the web</button>
          </form>

          <section className="tw-mt-5 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-3">
              <div>
                <h2 className="tw-m-0 tw-text-lg tw-font-medium">Broad sweep</h2>
                <p className="tw-mb-0 tw-mt-1 tw-max-w-[62ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                  The finder asks only what is open, never which year. Run the timeless queries together, map every
                  result, and let the directory filters pick the season.
                </p>
              </div>
              <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-2.5 tw-py-1 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                up to 6 queries
              </span>
            </div>

            <form action={runSweep} className="tw-mt-4">
              <fieldset className="tw-m-0 tw-border-0 tw-p-0">
                <legend className="tw-sr-only">Queries to sweep</legend>
                <div className="tw-flex tw-flex-wrap tw-gap-2">
                  {plan.map((q) => (
                    <label
                      key={q.id}
                      title={q.query}
                      className="tw-inline-flex tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-white/10 tw-bg-white/[0.03] tw-px-3 tw-py-1.5 tw-text-[12.5px] tw-text-white/60 tw-transition-colors hover:tw-border-white/25 hover:tw-text-white has-[:checked]:tw-border-lime/40 has-[:checked]:tw-bg-lime/[0.08] has-[:checked]:tw-text-lime"
                    >
                      <input
                        type="checkbox"
                        name="queries"
                        value={q.query}
                        defaultChecked={q.group === "core" || q.group === "deadline"}
                        className="tw-accent-lime"
                      />
                      {q.label}
                      {q.group === "platform" && (
                        <span className="tw-font-mono tw-text-[10px] tw-text-white/30">site</span>
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                <button className="btn btn--secondary" type="submit" disabled={!anyProvider}>Run sweep</button>
                <span className="tw-text-[11.5px] tw-text-white/35">
                  Each query bills the provider. Core and deadline are selected by default; add cities or platforms for coverage.
                </span>
              </div>
            </form>
          </section>

          {!anyProvider && (
            <p className="tw-mt-3 tw-text-xs tw-text-white/35">
              Add one provider key to the environment, then restart. No key means no discovery.
            </p>
          )}

          <div className="tw-mt-9 tw-grid tw-gap-3">
            {candidates.length === 0 && (
              <p className="tw-rounded-xl tw-border tw-border-white/10 tw-p-6 tw-text-sm tw-text-white/40">
                No candidates yet. Run a query above.
              </p>
            )}
            {candidates.map((c) => (
              <article key={c.id} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-4">
                <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row sm:tw-items-start sm:tw-justify-between">
                  <div className="tw-min-w-0">
                    <p className="tw-m-0 tw-font-mono tw-text-[10px] tw-text-white/35">
                      {c.domain} · {c.provider} · score {Number(c.score).toFixed(2)}
                    </p>
                    <a href={c.url} target="_blank" rel="noreferrer" className="tw-mt-1 tw-block tw-text-[15px] tw-font-medium tw-text-white/85 hover:tw-text-lime">
                      {c.title || c.url}
                    </a>
                    {c.snippet && (
                      <p className="tw-mb-0 tw-mt-1 tw-line-clamp-2 tw-text-xs tw-leading-relaxed tw-text-white/45">{c.snippet}</p>
                    )}
                    {c.query && (
                      <p className="tw-mb-0 tw-mt-1 tw-line-clamp-1 tw-font-mono tw-text-[10px] tw-text-white/30">
                        via {c.query}
                        {Array.isArray(c.queries) && c.queries.length > 1 ? ` +${c.queries.length - 1}` : ""}
                      </p>
                    )}
                    <p className="tw-mb-0 tw-mt-1 tw-break-all tw-text-[10.5px] tw-text-white/25">{c.url}</p>
                  </div>
                  <div className="tw-flex tw-flex-none tw-gap-2">
                    <form action={queueCandidate}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="btn btn--primary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Queue</button>
                    </form>
                    <form action={ignoreCandidate}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">Ignore</button>
                    </form>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
  );
}
