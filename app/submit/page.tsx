export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { submitCall } from "./actions";

export const metadata: Metadata = {
  title: "Host a hackathon · Hackeral",
  description:
    "Post a hackathon call on Hackeral. Send the dates, city, tracks and application link; the engine verifies and publishes open calls.",
};

const errors: Record<string, string> = {
  fields: "Check the fields. Every date and the application link are required.",
  config: "Submissions are not connected on this deployment yet.",
  save: "We could not save that call. Try again in a minute.",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; live?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const sent = sp.sent === "1";
  const live = sp.live ?? "";
  const error = sp.error ? errors[sp.error] ?? errors.save : null;

  return (
    <>
      <SiteHeader />
      <main
        id="top"
        className="tw-relative tw-pt-[calc(var(--nav)+96px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+128px)]"
      >
        <div className="wrap">
          <nav className="tw-mb-8 tw-flex tw-items-center tw-gap-2 tw-text-[13px] tw-text-white/45">
            <Link href="/" className="tw-no-underline hover:tw-text-white">
              Home
            </Link>
            <span className="tw-opacity-50">/</span>
            <span className="tw-text-white/70">Host</span>
          </nav>

          <div className="tw-grid tw-grid-cols-1 tw-gap-12 lg:tw-grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:tw-gap-16">
            <div className="tw-self-start">
              <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
                <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime tw-shadow-[0_0_8px_1px_rgba(218,250,156,0.5)]" />
                For organisers
              </p>
              <h1 className="tw-mb-5 tw-mt-4 tw-max-w-[11ch] tw-font-display tw-text-[clamp(42px,5vw,64px)] tw-font-normal tw-leading-[1.02] tw-tracking-[-0.04em]">
                Host a hackathon
              </h1>
              <p className="tw-m-0 tw-max-w-[46ch] tw-text-[20px] tw-leading-relaxed tw-text-white/70">
                Post the call. The engine checks it and publishes it the same minute.
              </p>
              <ul className="tw-m-0 tw-mt-8 tw-grid tw-list-none tw-gap-2.5 tw-p-0">
                {["Dates, city and format", "Tracks, team size and eligibility", "One link for applications"].map(
                  (item) => (
                    <li key={item} className="tw-flex tw-items-baseline tw-gap-2.5 tw-text-sm tw-text-white/50">
                      <i className="tw-h-1 tw-w-1 tw-flex-none tw-rounded-full tw-bg-lime" />
                      {item}
                    </li>
                  ),
                )}
              </ul>
              <p className="tw-mb-0 tw-mt-8 tw-text-[12.5px] tw-leading-relaxed tw-text-white/35">
                Open calls with real dates publish immediately. If a date or the link is off, a human checks it.
              </p>
            </div>

            <div className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-gradient-to-br tw-from-white/[0.06] tw-to-white/[0.02] tw-p-6 tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] tw-backdrop-blur-xl md:tw-p-8">
              {sent ? (
                <div className="tw-py-6">
                  <span className="tw-grid tw-h-11 tw-w-11 tw-place-items-center tw-rounded-full tw-border tw-border-lime/40 tw-bg-lime/10 tw-text-lime">
                    ✓
                  </span>
                  <h2 className="tw-mb-2 tw-mt-5 tw-text-2xl tw-font-medium">
                    {live ? "Your call is live" : "Call received"}
                  </h2>
                  <p className="tw-m-0 tw-max-w-[44ch] tw-text-base tw-leading-relaxed tw-text-white/55">
                    {live
                      ? "It is in the directory now, with its city, dates and apply link."
                      : "The dates or link need a second look, so a human will check it before it goes up."}
                  </p>
                  <div className="tw-mt-6 tw-flex tw-flex-wrap tw-gap-3">
                    {live ? (
                      <Link href={`/event/${live}`} className="btn btn--primary">
                        Open the listing
                      </Link>
                    ) : (
                      <Link href="/hackathons" className="btn btn--primary">
                        See the directory
                      </Link>
                    )}
                    <Link href="/dashboard" className="btn btn--secondary">
                      Your desk
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {error && (
                    <p
                      role="alert"
                      className="tw-mb-5 tw-mt-0 tw-rounded-lg tw-border tw-border-[#f5c76e]/30 tw-bg-[#f5c76e]/10 tw-px-3 tw-py-2 tw-text-sm tw-text-[#f5c76e]"
                    >
                      {error}
                    </p>
                  )}
                  <form className="form" action={submitCall}>
                    <div className="field">
                      <label htmlFor="f-org">Organiser</label>
                      <input id="f-org" name="organiser" type="text" autoComplete="organization" required />
                    </div>
                    <div className="field">
                      <label htmlFor="f-email">Email</label>
                      <input id="f-email" name="email" type="email" autoComplete="email" required />
                    </div>

                    <div className="field field--full">
                      <label htmlFor="f-name">Hackathon name</label>
                      <input id="f-name" name="hackathon" type="text" required />
                    </div>

                    <div className="field">
                      <label htmlFor="f-city">City</label>
                      <input id="f-city" name="city" type="text" autoComplete="address-level2" required />
                    </div>
                    <div className="field">
                      <label htmlFor="f-format">Format</label>
                      <select id="f-format" name="format" defaultValue="In person">
                        <option>In person</option>
                        <option>Remote</option>
                        <option>Hybrid</option>
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="f-start">Start date</label>
                      <input id="f-start" name="start" type="date" required />
                    </div>
                    <div className="field">
                      <label htmlFor="f-end">End date</label>
                      <input id="f-end" name="end" type="date" required />
                    </div>

                    <div className="field">
                      <label htmlFor="f-deadline">Applications close</label>
                      <input id="f-deadline" name="deadline" type="date" required />
                    </div>
                    <div className="field">
                      <label htmlFor="f-link">Application link</label>
                      <input id="f-link" name="link" type="url" placeholder="https://" required />
                    </div>

                    <div className="field field--full">
                      <label htmlFor="f-notes">Anything else</label>
                      <textarea id="f-notes" name="notes" rows={4} placeholder="Tracks, prize, who can enter." />
                    </div>

                    <div className="field field--full tw-hidden" aria-hidden="true">
                      <label htmlFor="f-website">Website</label>
                      <input id="f-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                    </div>

                    <div className="btn-row">
                      <button className="btn btn--primary" type="submit">
                        Send the call
                      </button>
                    </div>
                    <p className="tw-col-span-2 tw-m-0 tw-text-[12.5px] tw-leading-relaxed tw-text-white/45">
                      Real dates and an open deadline publish immediately; anything else is checked by hand.
                    </p>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
