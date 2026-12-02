export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import EventRow from "@/app/components/EventRow";
import { eventsByCity, getCity, listCities } from "@/lib/db";

type Props = { params: Promise<{ city: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city: slug } = await params;
  const city = await getCity(slug);
  if (!city) return { title: "City not found · Hackeral" };
  const title =
    city.slug === "remote" ? "Remote hackathons · Hackeral" : `Hackathons in ${city.name} · Hackeral`;
  return {
    title,
    description: `Open hackathon calls in ${city.name}, Nigeria, sorted by deadline.`,
  };
}

export default async function Page({ params }: Props) {
  const { city: slug } = await params;
  const city = await getCity(slug);
  if (!city) notFound();
  const [list, cities] = await Promise.all([eventsByCity(city.slug), listCities()]);
  const heading = city.slug === "remote" ? "Remote hackathons" : `Hackathons in ${city.name}`;

  return (
    <>
      <SiteHeader />
      <main
        id="top"
        className="tw-relative tw-pt-[calc(var(--nav)+96px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+128px)]"
      >
        <div className="wrap">
          <nav className="tw-mb-8 tw-flex tw-items-center tw-gap-2 tw-text-[13px] tw-text-white/45">
            <Link href="/hackathons" className="tw-no-underline hover:tw-text-white">
              Hackathons
            </Link>
            <span className="tw-opacity-50">/</span>
            <span className="tw-text-white/70">{city.name}</span>
          </nav>

          <header className="tw-mb-10 tw-grid tw-max-w-[780px] tw-gap-3">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]" />
              {city.state}
            </p>
            <h1 className="tw-m-0 tw-font-display tw-text-[clamp(40px,5vw,64px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
              {heading}
            </h1>
            <p className="tw-m-0 tw-max-w-[54ch] tw-text-[20px] tw-leading-relaxed tw-text-white/70">
              {list.length} open {list.length === 1 ? "call" : "calls"}, sorted by deadline.
            </p>
          </header>

          <div className="tw-border-t tw-border-white/10">
            {list.map((e) => (
              <EventRow event={e} key={e.code} />
            ))}
          </div>

          <div className="tw-mt-16 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-5 tw-gap-y-2 tw-border-t tw-border-white/10 tw-pt-5">
            <span className="tw-font-mono tw-text-[11px] tw-text-white/40">City</span>
            {cities
              .filter((c) => c.slug !== city.slug)
              .map((c) => (
                <Link
                  key={c.slug}
                  href={`/cities/${c.slug}`}
                  className="tw-text-sm tw-text-white/70 tw-no-underline hover:tw-text-lime"
                >
                  {c.name}
                </Link>
              ))}
            <Link
              href="/hackathons"
              className="tw-ml-auto tw-text-sm tw-text-white/70 tw-no-underline hover:tw-text-lime"
            >
              All hackathons →
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
