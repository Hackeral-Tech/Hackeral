export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import Directory from "@/app/components/Directory";
import EngineTick from "@/app/components/EngineTick";
import { listCities, listEvents } from "@/lib/db";

export const metadata: Metadata = {
  title: "Open hackathons in Nigeria · Hackeral",
  description:
    "Every open hackathon call in Nigeria, sorted by deadline. Filter by city or track, from Lagos to Kano and remote sprints.",
};

export default async function Page() {
  const [events, cities] = await Promise.all([listEvents(), listCities()]);

  return (
    <>
      <EngineTick />
      <SiteHeader />
      <main
        id="top"
        className="tw-relative tw-pt-[calc(var(--nav)+96px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+128px)]"
      >
        <div className="wrap">
          <header className="tw-mb-12 tw-grid tw-max-w-[780px] tw-gap-3">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]" />
              Directory
            </p>
            <h1 className="tw-m-0 tw-font-display tw-text-[clamp(44px,5.2vw,68px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              Open hackathons
            </h1>
            <p className="tw-m-0 tw-max-w-[58ch] tw-text-[20px] tw-leading-relaxed tw-text-white/70">
              Every open call in Nigeria, sorted by deadline. Search by name, city or track.
            </p>
            <Link
              href="/search"
              className="tw-mt-2 tw-inline-flex tw-w-fit tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-lime/30 tw-bg-lime/[0.07] tw-px-3.5 tw-py-2 tw-text-[13px] tw-font-medium tw-text-lime tw-no-underline tw-transition-colors hover:tw-border-lime/60 hover:tw-bg-lime/[0.12]"
            >
              <span aria-hidden="true">✦</span>
              Ask in plain English
            </Link>
          </header>

          <Directory
            events={events}
            cities={cities.map((c) => c.name)}
            tracks={["Fintech", "Agriculture", "Health", "Energy", "Open source"]}
          />

          <div className="tw-mt-16 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-5 tw-gap-y-2 tw-border-t tw-border-white/10 tw-pt-5">
            <span className="tw-font-mono tw-text-[11px] tw-text-white/40">City</span>
            {cities.map((c) => (
              <Link
                key={c.slug}
                href={`/cities/${c.slug}`}
                className="tw-text-sm tw-text-white/70 tw-no-underline hover:tw-text-lime"
              >
                {c.name}
              </Link>
            ))}
            <Link
              href="/submit"
              className="tw-ml-auto tw-text-sm tw-text-white/70 tw-no-underline hover:tw-text-lime"
            >
              Post a call →
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
