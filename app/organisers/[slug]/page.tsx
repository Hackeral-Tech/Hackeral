export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import EventRow from "@/app/components/EventRow";
import { eventsByOrganizer, getOrganizer } from "@/lib/db";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const org = await getOrganizer(slug);
  if (!org) return { title: "Organiser not found · Hackeral" };
  return {
    title: `${org.name} · Hackeral`,
    description: `${org.bio} Hackathon calls from ${org.name} in ${org.city}.`,
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const org = await getOrganizer(slug);
  if (!org) notFound();
  const list = await eventsByOrganizer(org.slug);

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
            <span className="tw-text-white/70">Organisers</span>
          </nav>

          <header className="tw-mb-12 tw-grid tw-max-w-[780px] tw-gap-3">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]" />
              Organiser · {org.city}
            </p>
            <h1 className="tw-m-0 tw-font-display tw-text-[clamp(40px,4.8vw,64px)] tw-font-normal tw-leading-[1.03] tw-tracking-[-0.04em]">
              {org.name}
            </h1>
            <p className="tw-m-0 tw-max-w-[56ch] tw-text-[20px] tw-leading-relaxed tw-text-white/70">
              {org.bio}
            </p>
            <div className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-[13px] tw-text-white/50">
              <span className="tw-inline-flex tw-items-center tw-gap-1.5 tw-text-white">
                <i className="tw-grid tw-h-3.5 tw-w-3.5 tw-place-items-center tw-rounded-full tw-bg-lime tw-text-[9px] tw-not-italic tw-text-ink">
                  ✓
                </i>
                Verified organiser
              </span>
              <span>
                {list.length} open {list.length === 1 ? "call" : "calls"}
              </span>
            </div>
          </header>

          <div className="tw-border-t tw-border-white/10">
            {list.map((e) => (
              <EventRow event={e} key={e.code} />
            ))}
          </div>

          <div className="tw-mt-12 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4">
            <Link
              href="/hackathons"
              className="tw-text-sm tw-text-white/70 tw-no-underline hover:tw-text-lime"
            >
              ← All hackathons
            </Link>
            <Link href="/submit" className="btn btn--secondary">
              Post a call
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
