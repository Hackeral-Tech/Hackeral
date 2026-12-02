import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getCandidateDetail } from "@/lib/engine/admin";
import { getEngineConfig } from "@/lib/engine/store";
import { CRITERION_LABELS, round1 } from "@/lib/engine/config";
import { DECISION_COPY } from "@/lib/engine/decide";
import { MODULE_LABELS } from "@/lib/engine/verify";
import { EXTRACTED_FIELDS, type ExtractedOpportunity, type ScoreBreakdown, type VerificationModule } from "@/lib/engine/types";
import { overrideDuplicate, overridePublish, overrideReject, overrideRestore, recheckCandidate } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Candidate evidence · Hackeral admin" };

const FIELD_LABELS: Record<keyof ExtractedOpportunity, string> = {
  title: "Title",
  description: "Description",
  opportunityType: "Opportunity type",
  category: "Category",
  subcategory: "Subcategory",
  tracks: "Tracks",
  organiser: "Organiser",
  organiserWebsite: "Organiser website",
  prizeAmount: "Prize amount",
  prizeCurrency: "Prize currency",
  prizeDistribution: "Prize distribution",
  applicationFee: "Application fee",
  eligibility: "Eligibility",
  teamSize: "Team size",
  applicationOpens: "Applications open",
  applicationDeadline: "Application deadline",
  eventStart: "Event start",
  eventEnd: "Event end",
  eventFormat: "Format",
  venue: "Venue",
  city: "City",
  state: "State",
  country: "Country",
  applicationUrl: "Application URL",
  officialUrl: "Official URL",
  sourceUrl: "Source URL",
  flyerUrl: "Flyer URL",
  logoUrl: "Logo URL",
};

function tone(status: string): string {
  if (status === "pass") return "tw-text-lime";
  if (status === "warn") return "tw-text-amber-300";
  if (status === "fail") return "tw-text-red-300";
  return "tw-text-white/40";
}

function when(value: unknown): string {
  if (!value || typeof value !== "string") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
}

export default async function CandidateEvidencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { db } = await requireAdmin();
  if (!db) return null;

  const { id } = await params;
  const sp = await searchParams;
  const detail = await getCandidateDetail(db, id);
  if (!detail) notFound();

  const config = await getEngineConfig(db);
  const { candidate, verification, logs, event } = detail;
  const extracted = candidate.extracted;
  const breakdown = (verification?.breakdown ?? candidate.scoreBreakdown) as ScoreBreakdown | null;
  const modules = (verification?.modules ?? []) as VerificationModule[];
  const decision = candidate.decision;
  const canPublish = candidate.status !== "published" && Boolean(extracted) && Boolean(breakdown);

  return (
    <div className="tw-relative">
      <div className="wrap">
        <div className="tw-flex tw-flex-col tw-gap-4 tw-border-b tw-border-white/10 tw-pb-7 md:tw-flex-row md:tw-items-end md:tw-justify-between">
          <div className="tw-min-w-0">
            <Link href="/admin/engine?tab=attention" className="tw-text-[13px] tw-text-white/45 hover:tw-text-lime">
              ← Intelligence
            </Link>
            <h1 className="tw-mb-2 tw-mt-3 tw-font-display tw-text-[clamp(28px,3.6vw,44px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.035em]">
              {extracted?.title.value ?? candidate.title ?? "Candidate"}
            </h1>
            <p className="tw-m-0 tw-break-all tw-text-[12.5px] tw-text-white/45">{candidate.url}</p>
          </div>
          <div className="tw-flex tw-flex-none tw-flex-col tw-items-start tw-gap-2 md:tw-items-end">
            <span className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1 tw-font-mono tw-text-[11.5px] tw-text-white/55">
              {candidate.status}
            </span>
            <span className="tw-font-display tw-text-[34px] tw-leading-none">
              {candidate.score === null ? "—" : round1(candidate.score)}
              <span className="tw-text-[14px] tw-text-white/30"> / 100</span>
            </span>
            <span className="tw-text-[11.5px] tw-text-white/35">
              publish ≥ {config.publishThreshold} · review ≥ {config.reviewThreshold}
            </span>
          </div>
        </div>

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

        {decision && (
          <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-3">
              <h2 className="tw-m-0 tw-text-lg tw-font-medium">{DECISION_COPY[decision.decision]}</h2>
              <span className="tw-font-mono tw-text-[11px] tw-text-white/35">{when(decision.decidedAt)}</span>
            </div>
            <ul className="tw-mb-0 tw-mt-3 tw-list-disc tw-pl-5 tw-text-[13px] tw-leading-relaxed tw-text-white/65">
              {decision.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            {decision.blocking.length > 0 && (
              <p className="tw-mb-0 tw-mt-3 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                {decision.blocking.join(" · ")}
              </p>
            )}

            <div className="tw-mt-4 tw-flex tw-flex-wrap tw-gap-2">
              <form action={recheckCandidate}>
                <input type="hidden" name="id" value={candidate.id} />
                <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                  Recheck now
                </button>
              </form>

              {canPublish && (
                <form action={overridePublish}>
                  <input type="hidden" name="id" value={candidate.id} />
                  <button className="btn btn--primary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                    Publish anyway
                  </button>
                </form>
              )}

              {candidate.status !== "rejected" && (
                <form action={overrideReject} className="tw-flex tw-items-center tw-gap-2">
                  <input type="hidden" name="id" value={candidate.id} />
                  <input
                    name="reason"
                    placeholder="Reason (optional)"
                    className="tw-h-9 tw-w-[180px] tw-rounded-full tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-text-[12px] tw-text-white"
                  />
                  <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                    Reject
                  </button>
                </form>
              )}

              {candidate.status !== "discovered" && (
                <form action={overrideRestore}>
                  <input type="hidden" name="id" value={candidate.id} />
                  <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                    Restore to queue
                  </button>
                </form>
              )}

              <form action={overrideDuplicate} className="tw-flex tw-items-center tw-gap-2">
                <input type="hidden" name="id" value={candidate.id} />
                <input
                  name="eventId"
                  placeholder="Existing event id"
                  className="tw-h-9 tw-w-[160px] tw-rounded-full tw-border tw-border-white/12 tw-bg-[#141614] tw-px-3 tw-font-mono tw-text-[11px] tw-text-white"
                />
                <button className="btn btn--secondary tw-h-9 tw-px-3 tw-text-[12px]" type="submit">
                  Mark duplicate
                </button>
              </form>
            </div>

            {event && typeof event.code === "string" && (
              <p className="tw-mb-0 tw-mt-4 tw-text-[12.5px] tw-text-white/55">
                Live at{" "}
                <Link href={`/event/${event.code}`} className="tw-text-lime tw-underline">
                  /event/{event.code}
                </Link>
                {event.retracted ? " · retracted" : ""}
              </p>
            )}
          </section>
        )}

        <div className="tw-mt-6 tw-grid tw-gap-6 lg:tw-grid-cols-[1.4fr_1fr]">
          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <h2 className="tw-m-0 tw-text-base tw-font-medium">Score breakdown</h2>
            <p className="tw-mb-3 tw-mt-1 tw-text-[12px] tw-text-white/40">
              Deterministic: weights × verification results. The model contributes evidence, never the score.
            </p>
            {!breakdown && <p className="tw-m-0 tw-text-sm tw-text-white/40">No score recorded yet.</p>}
            {breakdown && (
              <table className="tw-w-full tw-border-collapse tw-text-left tw-text-[12.5px]">
                <thead className="tw-text-[10.5px] tw-uppercase tw-tracking-[0.08em] tw-text-white/40">
                  <tr>
                    <th className="tw-py-2">Criterion</th>
                    <th className="tw-py-2">Ratio</th>
                    <th className="tw-py-2">Points</th>
                    <th className="tw-py-2">Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdown.criteria.map((criterion) => (
                    <tr key={criterion.id} className="tw-border-t tw-border-white/5">
                      <td className="tw-py-2 tw-text-white/75">
                        {CRITERION_LABELS[criterion.id]}
                        <span className="tw-ml-2 tw-block tw-text-[10.5px] tw-text-white/30 md:tw-inline">{criterion.note}</span>
                      </td>
                      <td className="tw-py-2 tw-font-mono tw-text-[11.5px] tw-text-white/45">
                        {Math.round(criterion.ratio * 100)}%
                      </td>
                      <td className="tw-py-2 tw-font-mono tw-text-[12px] tw-text-white/80">{criterion.points}</td>
                      <td className="tw-py-2 tw-font-mono tw-text-[11.5px] tw-text-white/35">{criterion.weight}</td>
                    </tr>
                  ))}
                  <tr className="tw-border-t tw-border-white/15">
                    <td className="tw-py-2 tw-font-medium">Total</td>
                    <td />
                    <td className="tw-py-2 tw-font-display tw-text-[16px]">{round1(breakdown.total)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            )}
          </section>

          <section className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
            <h2 className="tw-m-0 tw-text-base tw-font-medium">Sources</h2>
            <div className="tw-mt-3 tw-grid tw-gap-3">
              {candidate.sources.length === 0 && <p className="tw-m-0 tw-text-sm tw-text-white/40">No page retrieved yet.</p>}
              {candidate.sources.map((source) => (
                <div key={source.url} className="tw-rounded-xl tw-border tw-border-white/10 tw-p-3">
                  <p className="tw-m-0 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                    {source.domain} · HTTP {source.httpStatus ?? "—"} · {when(source.retrievedAt)}
                  </p>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="tw-mt-1 tw-block tw-break-all tw-text-[12px] tw-text-white/70 tw-underline hover:tw-text-lime"
                  >
                    {source.url}
                  </a>
                  <p className="tw-mb-0 tw-mt-1 tw-break-all tw-font-mono tw-text-[10px] tw-text-white/25">
                    fingerprint {source.textFingerprint.slice(0, 16)}…
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h2 className="tw-m-0 tw-text-base tw-font-medium">Verification checks</h2>
          <p className="tw-mb-3 tw-mt-1 tw-text-[12px] tw-text-white/40">
            Eight independent modules. A critical failure blocks publishing at any score.
          </p>
          <div className="tw-grid tw-gap-3">
            {modules.length === 0 && <p className="tw-m-0 tw-text-sm tw-text-white/40">No checks recorded yet.</p>}
            {modules.map((module) => (
              <details key={module.id} className="tw-rounded-xl tw-border tw-border-white/10 tw-bg-black/20 tw-p-3" open={module.status === "fail"}>
                <summary className="tw-cursor-pointer tw-list-none">
                  <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                    <span className={`tw-font-mono tw-text-[11px] ${tone(module.status)}`}>{module.status}</span>
                    <span className="tw-text-[13.5px] tw-text-white/80">{MODULE_LABELS[module.id] ?? module.id}</span>
                    <span className="tw-font-mono tw-text-[10.5px] tw-text-white/30">
                      {Math.round(module.score * 100)}%{module.critical ? " · critical" : ""}
                    </span>
                  </span>
                </summary>
                <ul className="tw-mb-0 tw-mt-2 tw-grid tw-gap-1.5">
                  {module.findings.map((item) => (
                    <li key={`${module.id}-${item.code}`} className="tw-text-[12.5px] tw-leading-relaxed">
                      <span className={`tw-font-mono tw-text-[10.5px] ${tone(item.status)}`}>{item.code}</span>{" "}
                      <span className="tw-text-white/60">{item.message}</span>
                      {item.url && (
                        <a href={item.url} target="_blank" rel="noreferrer" className="tw-ml-1 tw-break-all tw-text-white/40 tw-underline">
                          source
                        </a>
                      )}
                      {item.evidence && (
                        <span className="tw-mt-0.5 tw-block tw-border-l tw-2 tw-border-white/15 tw-pl-2 tw-text-[11.5px] tw-italic tw-text-white/35">
                          “{item.evidence.slice(0, 240)}”
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>

        <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h2 className="tw-m-0 tw-text-base tw-font-medium">Extracted fields and evidence</h2>
          <p className="tw-mb-3 tw-mt-1 tw-text-[12px] tw-text-white/40">
            Every field carries where it was read and whether the page stated it or the model inferred it.
          </p>
          {!extracted && <p className="tw-m-0 tw-text-sm tw-text-white/40">Extraction has not run yet.</p>}
          {extracted && (
            <div className="tw-grid tw-gap-2">
              {EXTRACTED_FIELDS.filter((key) => extracted[key].value).map((key) => {
                const field = extracted[key];
                return (
                  <div key={key} className="tw-rounded-xl tw-border tw-border-white/8 tw-p-3">
                    <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2">
                      <span className="tw-font-mono tw-text-[10.5px] tw-text-white/35">{FIELD_LABELS[key]}</span>
                      <span className="tw-flex tw-gap-2">
                        <span
                          className={`tw-rounded-full tw-px-2 tw-py-0.5 tw-text-[10px] ${
                            field.kind === "explicit" ? "tw-bg-lime/10 tw-text-lime" : "tw-bg-amber-400/10 tw-text-amber-300"
                          }`}
                        >
                          {field.kind}
                        </span>
                        <span className="tw-rounded-full tw-bg-white/5 tw-px-2 tw-py-0.5 tw-text-[10px] tw-text-white/45">
                          {field.confidence}
                        </span>
                      </span>
                    </div>
                    <p className="tw-mb-0 tw-mt-1 tw-break-words tw-text-[13px] tw-text-white/80">{field.value}</p>
                    {field.evidenceText && (
                      <p className="tw-mb-0 tw-mt-1 tw-border-l tw-2 tw-border-white/15 tw-pl-2 tw-text-[11.5px] tw-italic tw-text-white/35">
                        “{field.evidenceText.slice(0, 300)}”
                      </p>
                    )}
                    {field.evidenceUrl && (
                      <a
                        href={field.evidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="tw-mt-1 tw-inline-block tw-break-all tw-text-[10.5px] tw-text-white/30 tw-underline"
                      >
                        {field.evidenceUrl}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="tw-mt-6 tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-5">
          <h2 className="tw-m-0 tw-text-base tw-font-medium">Audit log</h2>
          <div className="tw-mt-3 tw-grid tw-gap-2">
            {logs.length === 0 && <p className="tw-m-0 tw-text-sm tw-text-white/40">Nothing logged yet.</p>}
            {logs.map((entry) => (
              <div key={entry.id} className="tw-flex tw-flex-col tw-gap-1 tw-border-b tw-border-white/5 tw-pb-2 md:tw-flex-row md:tw-items-baseline md:tw-justify-between">
                <span className="tw-text-[12.5px] tw-text-white/65">
                  <span className="tw-mr-2 tw-font-mono tw-text-[10.5px] tw-text-white/35">
                    {String(entry.stage)}/{String(entry.status)}
                  </span>
                  {String(entry.message ?? "")}
                </span>
                <span className="tw-flex-none tw-text-[10.5px] tw-text-white/30">{when(entry.at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
