import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import EventRow from "@/app/components/EventRow";
import { runSearch } from "@/lib/search";

export const metadata: Metadata = {
  title: "Ask Hackeral · search the calendar",
  description: "Search Nigerian hackathons in plain English: city, track, remote or closing soon.",
};

const examples = [
  "remote AI hackathons this month",
  "fintech in Lagos",
  "anything in Kano",
];

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const result = query ? await runSearch(query) : null;

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <div className="tw-mx-auto tw-w-full tw-max-w-[880px]">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/45">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              Ask Hackeral
            </p>
            <h1 className="tw-mb-3 tw-mt-3 tw-font-display tw-text-[clamp(38px,4.8vw,60px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              Say what you want to build
            </h1>
            <p className="tw-m-0 max-w-[52ch] tw-text-base tw-leading-relaxed tw-text-white/55">
              City, track, remote, closing soon. Plain English works.
            </p>

            <form action="/search" className="tw-mt-7 tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row">
              <label htmlFor="q" className="tw-sr-only">
                Search hackathons
              </label>
              <input
                id="q"
                name="q"
                defaultValue={query}
                autoComplete="off"
                placeholder="Try “remote AI hackathons this month”"
                className="tw-h-12 tw-flex-1 tw-rounded-full tw-border tw-border-white/[0.12] tw-bg-white/[0.03] tw-px-5 tw-text-[15px] tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none"
              />
              <button className="btn btn--primary" type="submit">
                Ask
              </button>
            </form>

            {!query && (
              <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                <span className="tw-text-xs tw-text-white/35">Try</span>
                {examples.map((example) => (
                  <Link
                    key={example}
                    href={`/search?q=${encodeURIComponent(example)}`}
                    className="tw-rounded-full tw-border tw-border-white/10 tw-px-3 tw-py-1.5 tw-text-[12.5px] tw-text-white/55 tw-no-underline hover:tw-border-white/30 hover:tw-text-white"
                  >
                    {example}
                  </Link>
                ))}
              </div>
            )}

            {result && (
              <div className="tw-mt-10">
                <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-border-b tw-border-white/10 tw-pb-4">
                  <span className="tw-font-mono tw-text-[11px] tw-text-white/35">Read as</span>
                  {result.filters.city && <Chip label={result.filters.city} />}
                  {result.filters.track && <Chip label={result.filters.track} />}
                  {result.filters.format && <Chip label={result.filters.format.replace("_", " ")} />}
                  {result.filters.year && <Chip label={String(result.filters.year)} />}
                  {result.filters.q && <Chip label={`“${result.filters.q}”`} />}
                  {!result.filters.city && !result.filters.track && !result.filters.format && !result.filters.year && !result.filters.q && (
                    <span className="tw-text-sm tw-text-white/45">Everything open</span>
                  )}
                  <span className="tw-ml-auto tw-text-xs tw-text-white/35">
                    {result.results.length} {result.results.length === 1 ? "call" : "calls"}
                  </span>
                </div>

                {result.results.length > 0 ? (
                  <div className="tw-border-t tw-border-white/10">
                    {result.results.map((e) => (
                      <EventRow event={e} key={e.code} />
                    ))}
                  </div>
                ) : (
                  <div className="tw-py-14">
                    <p className="tw-m-0 tw-text-base tw-text-white/60">Nothing matches that yet.</p>
                    <p className="tw-mb-5 tw-mt-2 tw-text-sm tw-text-white/40">
                      Try a broader city or track, or browse the full calendar.
                    </p>
                    <Link href="/hackathons" className="btn btn--secondary">
                      All hackathons
                    </Link>
                  </div>
                )}

                <p className="tw-mb-0 tw-mt-6 tw-text-[11.5px] tw-text-white/30">
                  {result.ai ? "Parsed with AI, then matched against the listings." : "Matched by keywords."} Only published calls are searched.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <span className="tw-rounded-full tw-border tw-border-lime/25 tw-bg-lime/[0.07] tw-px-2.5 tw-py-1 tw-text-[11.5px] tw-text-lime">
      {label}
    </span>
  );
}
