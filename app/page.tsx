export const dynamic = "force-dynamic";


import Link from "next/link";
import SiteHeader from "./components/SiteHeader";
import Intro from "./components/Intro";
import SiteFooter from "./components/SiteFooter";
import HeroAtmosphere from "./components/HeroAtmosphere";
import EngineTick from "./components/EngineTick";
import NearMe from "./components/NearMe";
import { listEvents } from "@/lib/db";
import { dateRange, eventState, parts, shortDate } from "@/lib/events";

const faqs = [
  { q: "Who can enter?", a: "Students, graduates and self-taught builders. Each call lists who is eligible." },
  { q: "Can I enter alone?", a: "Yes. Post the role you need, or enter solo when the organiser allows it." },
  { q: "What counts as a hackathon?", a: "A timed build with a brief and judges, from 12 hours to two weeks." },
  { q: "How are projects judged?", a: "On the organiser's rubric, published before the clock starts." },
  { q: "Does Hackeral run hackathons?", a: "No. Organisers post and judge; Hackeral holds the listing and the submission." },
  { q: "What does it cost?", a: "Free for builders. Organisers post a call at no cost." },
];

const monthDays = Array.from({ length: 28 }, (_, i) => i + 1);

export default async function Page() {
  const calls = (await listEvents())
    .filter((event) => ["open", "closing", "live"].includes(eventState(event).kind))
    .map((event) => {
      const start = parts(event.start);
      const place =
        event.format === "Remote"
          ? "Remote"
          : !event.state || event.state === "Nigeria" || event.state === event.city
            ? event.city
            : `${event.city}, ${event.state}`;
      return {
        code: event.code,
        year: Number(event.start.slice(0, 4)),
        day: start.d,
        month: start.m,
        name: event.title,
        city: event.city,
        citySlug: event.citySlug,
        state: event.state,
        summary: event.summary,
        format: event.format,
        location: place,
        dates: dateRange(event.start, event.end),
        deadline: event.deadline,
        createdAt: event.createdAt || "",
        coverUrl: event.coverUrl ?? null,
        sample: event.sample ?? false,
        meta: `${event.format} \u00b7 Teams of ${event.teamSize}`,
        track: event.tracks[0],
        tracks: event.tracks.slice(0, 3),
        closes: `Closes ${shortDate(event.deadline)}`,
      };
    });

  /* Latest first when the engine stamped a publish time; otherwise keep the deadline order
     the directory already uses. */
  const latest = [...calls]
    .sort((a, b) => (a.createdAt && b.createdAt ? b.createdAt.localeCompare(a.createdAt) : 0))
    .slice(0, 6);

  /* The season is read from the listings, never assumed. One year is a season;
     two or more become a span, the way organisers talk about them. */
  const years = [...new Set(calls.map((c) => c.year))].sort((a, b) => a - b);
  const season =
    years.length === 0
      ? String(new Date().getFullYear())
      : years.length === 1
        ? String(years[0])
        : `${years[0]}\u2013${String(years[years.length - 1]).slice(2)}`;

  return (
    <>
      <Intro />
      <EngineTick />
      <SiteHeader />

      <main id="top">
        <section className="hero hero--centred" data-enter aria-labelledby="hero-h">
        <HeroAtmosphere />
          <div className="wrap">
            <div className="hero-text">
              <div className="hero__c">
                <Link className="pill" href="/hackathons">
                  <span>{season} season</span>
                  <span className="muted">See what&rsquo;s open</span>
                </Link>
                <h1 id="hero-h">Every hackathon in <span className="hero__accent">Nigeria</span></h1>
                <p className="hero__lead">
                  Find what&rsquo;s open, near you, and apply before the deadline closes.
                </p>
                <div className="btn-row">
                  <Link className="btn btn--primary" href="/hackathons">
                    Find a hackathon
                    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                      <path className="m-arrow__stem" d="M1 6h8" />
                      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                    </svg>
                  </Link>
                  <Link className="btn btn--secondary" href="/submit">
                    Host a hackathon
                  </Link>
                </div>
              </div>

              <div
                className="hero__window"
                role="img"
                aria-label="Hackeral's open calls, from Lagos to Port Harcourt, with the dates and deadlines of each hackathon"
              >
                <div className="sky" aria-hidden="true">
                  <span className="sky__sun" />
                  <span className="sky__moon" />
                  <span className="sky__ring" />
                </div>
                <div className="glass-app" aria-hidden="true">
                  <div className="glass-app__bar">
                    <span className="glass-app__dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="glass-app__brand">
                      <img className="brand-logo brand-logo--sm" src="/hackeral-logo.png" alt="" width={16} height={16} />
                      Hackeral
                    </span>
                    <span className="glass-app__search">Search your city</span>
                    <span className="glass-app__me">H</span>
                  </div>
                  <div className="glass-app__filters">
                    <span className="gchip is-on">All</span>
                    <span className="gchip">Lagos</span>
                    <span className="gchip">Abuja</span>
                    <span className="gchip">Remote</span>
                    <span className="gchip">Fintech</span>
                    <span className="gchip">Health</span>
                    <span className="glass-app__count">{calls.length} open</span>
                  </div>
                  <div className="glass-app__head">
                    <span>Call</span>
                    <span>City</span>
                    <span>Deadline</span>
                  </div>
                  <div className="glass-app__list">
                    {calls.map((c) => (
                      <div className="grow" key={c.name}>
                        <span className="grow__date">
                          <b>{c.day}</b>
                          {c.month}
                        </span>
                        <span className="grow__name">{c.name}</span>
                        <span className="grow__city">{c.city}</span>
                        <span className="grow__closes">{c.closes}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="latest" aria-labelledby="latest-h">
          <div className="wrap">
            <div className="section-head section-head--split">
              <div>
                <h2 id="latest-h">
                  Latest open calls. <span className="muted">Physical in Nigeria, or remote.</span>
                </h2>
              </div>
              <div className="tw-flex tw-flex-col tw-items-start tw-gap-3 sm:tw-items-end">
                <NearMe />
                <Link className="btn btn--secondary" href="/hackathons">
                  All open hackathons
                  <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                    <path className="m-arrow__stem" d="M1 6h8" />
                    <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                  </svg>
                </Link>
              </div>
            </div>

            {latest.some((c) => c.sample) && (
              <p className="tw-mb-4 tw-mt-0 tw-rounded-lg tw-border tw-border-amber-400/25 tw-bg-amber-400/[0.06] tw-px-3 tw-py-2 tw-text-[12.5px] tw-text-amber-200">
                Some calls below are sample listings, shown while the engine fills the directory.
                They are marked <span className="tw-font-mono tw-text-[11px]">SAMPLE</span>.
              </p>
            )}

            {latest.length === 0 ? (
              <div className="tw-rounded-2xl tw-border tw-border-white/10 tw-bg-white/[0.02] tw-p-8">
                <p className="tw-m-0 tw-text-lg tw-text-white/75">The engine is mapping the first calls.</p>
                <p className="tw-mb-5 tw-mt-2 tw-max-w-[56ch] tw-text-sm tw-leading-relaxed tw-text-white/45">
                  Every listing is verified before it appears.
                </p>
                <Link href="/submit" className="btn btn--secondary">
                  Post a call yourself
                </Link>
              </div>
            ) : (
              <>
                <div className="tw-grid tw-grid-cols-1 tw-gap-3 md:tw-grid-cols-2 lg:tw-grid-cols-3">
                  {latest.map((c) => (
                    <Link
                      key={c.code}
                      href={`/event/${c.code}`}
                      className="tw-group tw-flex tw-flex-col tw-gap-4 tw-rounded-2xl tw-border tw-border-white/[0.1] tw-bg-gradient-to-br tw-from-white/[0.05] tw-to-white/[0.015] tw-p-5 tw-no-underline tw-transition-colors hover:tw-border-lime/30"
                    >
                      {c.coverUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={c.coverUrl}
                          alt=""
                          loading="lazy"
                          className="tw-h-[136px] tw-w-full tw-rounded-xl tw-object-cover"
                        />
                      )}

                      <div className="tw-flex tw-items-start tw-justify-between tw-gap-3">
                        <span className="tw-inline-flex tw-items-center tw-gap-1.5 tw-rounded-full tw-border tw-border-white/10 tw-bg-white/[0.04] tw-px-2.5 tw-py-1 tw-text-[11px] tw-text-white/65">
                          <svg viewBox="0 0 16 16" className="tw-h-3 tw-w-3" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                            <path d="M8 14.5s5-4.4 5-8.2A5 5 0 0 0 3 6.3c0 3.8 5 8.2 5 8.2z" />
                            <circle cx="8" cy="6.2" r="1.8" />
                          </svg>
                          {c.location}
                        </span>
                        <span className="tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.12em] tw-text-white/30">
                          {c.sample ? "SAMPLE" : c.format}
                        </span>
                      </div>

                      <div>
                        <p className="tw-m-0 tw-text-[18px] tw-font-medium tw-leading-snug tw-text-white tw-transition-colors group-hover:tw-text-lime">
                          {c.name}
                        </p>
                        <p className="tw-mb-0 tw-mt-1.5 tw-line-clamp-2 tw-text-[13px] tw-leading-relaxed tw-text-white/45">
                          {c.summary}
                        </p>
                      </div>

                      <div className="tw-mt-auto tw-flex tw-items-center tw-justify-between tw-gap-3 tw-border-t tw-border-white/10 tw-pt-3">
                        <span className="tw-text-[12px] tw-text-white/45">{c.dates}</span>
                        <span className="tw-text-[11.5px] tw-text-lime">{c.closes}</span>
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="tw-mt-8 tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-4">
                  <Link href="/hackathons" className="btn btn--primary">
                    See all {calls.length} open {calls.length === 1 ? "hackathon" : "hackathons"}
                    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                      <path className="m-arrow__stem" d="M1 6h8" />
                      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                    </svg>
                  </Link>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="section" id="hackathons" aria-labelledby="calls-h">
          <div className="wrap">
            <div className="section-head">
              <h2 id="calls-h">
                Open hackathons. <span className="muted">Sorted by deadline.</span>
              </h2>
            </div>
            <div className="grid grid--top calls-grid">
              <div className="span-8">
                <div className="calls">
                  {calls.map((c) => (
                    <Link className="call" href={`/event/${c.code}`} key={c.name}>
                      <span className="call__date">
                        <b>{c.day}</b>
                        <span>{c.month}</span>
                      </span>
                      <div className="call__main" data-edge-free>
                        <p className="call__name">{c.name}</p>
                        <p>{c.meta}</p>
                        <p className="call__mobile">
                          {c.city} · {c.track}
                        </p>
                      </div>
                      <span className="call__city">{c.city}</span>
                      <span className="call__track">{c.track}</span>
                      <span className="call__closes">
                        <i aria-hidden="true" />
                        {c.closes}
                      </span>
                    </Link>
                  ))}
                </div>
                {calls.length === 0 && (
                  <p className="calls__note">No approved listings yet.</p>
                )}
                <p className="calls__note">
                  Dates and deadlines come from each organiser.{" "}
                  <a className="link" href="#how">
                    How a call is listed
                  </a>
                </p>
              </div>
              {calls.some((c) => c.code === "402917") && (
              <aside
                className="span-4 start-9 call-feature"
                role="img"
                aria-label="The next deadline: Lagos Build Weekend on 12 February, applications closing 22 January"
              >
                <div className="cf" aria-hidden="true">
                  <div className="cf__head">
                    <span className="cf__label">Closing soon</span>
                    <span className="cf__badge">9 days</span>
                  </div>
                  <p className="cf__date">
                    <b>12</b>
                    <span>February 2027</span>
                  </p>
                  <p className="cf__name">Lagos Build Weekend</p>
                  <p className="cf__meta">Lagos · 48 hours · Teams of 2–4</p>
                  <div className="cf__tracks">
                    <span>Fintech</span>
                    <span>Payments</span>
                    <span>Identity</span>
                  </div>
                  <div className="cf__cal">
                    <div className="calendar__head">
                      <span className="calendar__month">February</span>
                      <span className="calendar__count">3 calls</span>
                    </div>
                    <div className="calendar__days">
                      {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                        <span key={i}>{d}</span>
                      ))}
                    </div>
                    <div className="calendar__grid">
                      {monthDays.map((d) => (
                        <span
                          key={d}
                          className={
                            d === 12 ? "is-on" : [12, 20, 26].includes(d) ? "has-call" : undefined
                          }
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="cf__foot">
                    <span>Applications close</span>
                    <b>22 Jan, 23:59 WAT</b>
                  </div>
                </div>
              </aside>
              )}
            </div>
          </div>
        </section>

        <section className="section" id="how" data-moment="pinned-chapters" aria-labelledby="how-h">
          <div className="wrap mo-pc__grid">
            <div className="mo-pc__text">
              <h2 id="how-h">From open call to submission</h2>
              <ol className="mo-pc__steps">
                <li className="mo-pc__step">
                  <h3>Find the brief</h3>
                  <p>
                    Filter by city, track and date. Every call shows its real deadline and what judges score.
                  </p>
                  <figure className="mo-pc__visual mock-frame" role="img" aria-label="Filtering open calls by track and city">
                    <div className="mock" aria-hidden="true">
                      <div className="mock__bar">
                        <span className="mock__dots">
                          <i />
                          <i />
                          <i />
                        </span>
                        Open calls
                        <span className="mock__bar-r">5</span>
                      </div>
                      <div className="mock__search">
                        <span>Search calls</span>
                        <kbd>⌘ K</kbd>
                      </div>
                      <div className="mock__chips">
                        <span className="is-on">All</span>
                        <span>Lagos</span>
                        <span>Kano</span>
                        <span>Health</span>
                        <span>Agri</span>
                      </div>
                      <div className="mock__list">
                        <div className="mock__row">
                          <span className="mock__name">Agri call</span>
                          <span className="mock__meta">Kano · 20 Feb</span>
                          <span className="mock__tag">Agri</span>
                        </div>
                        <div className="mock__row">
                          <span className="mock__name">Health call</span>
                          <span className="mock__meta">Abuja · 26 Feb</span>
                          <span className="mock__tag">Health</span>
                        </div>
                        <div className="mock__row">
                          <span className="mock__name">Build weekend</span>
                          <span className="mock__meta">Lagos · 12 Feb</span>
                          <span className="mock__tag">Fintech</span>
                        </div>
                      </div>
                    </div>
                  </figure>
                </li>
                <li className="mo-pc__step">
                  <h3>Build the team</h3>
                  <p>
                    Post the role you need — a backend, a designer, a translator — and join a team before the clock
                    starts.
                  </p>
                  <figure className="mo-pc__visual mock-frame" role="img" aria-label="A team for the Agri call with three roles filled">
                    <div className="mock" aria-hidden="true">
                      <div className="mock__bar">
                        <span className="mock__dots">
                          <i />
                          <i />
                          <i />
                        </span>
                        Agri call
                        <span className="mock__bar-r">Team</span>
                      </div>
                      <div className="mock__team">
                        <div className="mock__person">
                          <i className="av av--a">A</i>
                          <span>
                            Amaka
                            <small>Backend</small>
                          </span>
                          <b>In</b>
                        </div>
                        <div className="mock__person">
                          <i className="av av--b">T</i>
                          <span>
                            Tunde
                            <small>Design</small>
                          </span>
                          <b>In</b>
                        </div>
                        <div className="mock__person">
                          <i className="av av--c">+</i>
                          <span>
                            Open
                            <small>Data / ML</small>
                          </span>
                          <b className="is-open">Join</b>
                        </div>
                      </div>
                      <div className="mock__msg">
                        <i className="av av--a">A</i>
                        <span>Need someone for the yield model before Friday.</span>
                      </div>
                    </div>
                  </figure>
                </li>
                <li className="mo-pc__step">
                  <h3>Send one link</h3>
                  <p>
                    Repo, demo and write-up on one page. Judges open it without an account, and it stays on your
                    profile.
                  </p>
                  <figure className="mo-pc__visual mock-frame" role="img" aria-label="A submission page with the repository, demo video and write-up complete">
                    <div className="mock" aria-hidden="true">
                      <div className="mock__bar">
                        <span className="mock__dots">
                          <i />
                          <i />
                          <i />
                        </span>
                        Submission
                        <span className="mock__bar-r">Draft</span>
                      </div>
                      <div className="mock__checks">
                        <div className="mock__check">
                          <i className="tick" />
                          <span>
                            Repository<small>agri-yield</small>
                          </span>
                        </div>
                        <div className="mock__check">
                          <i className="tick" />
                          <span>
                            Demo video<small>2:14</small>
                          </span>
                        </div>
                        <div className="mock__check">
                          <i className="tick" />
                          <span>
                            Write-up<small>1,200 words</small>
                          </span>
                        </div>
                      </div>
                      <div className="mock__cta">Submit project</div>
                    </div>
                  </figure>
                </li>
              </ol>
            </div>
            <div className="mo-pc__visuals frame" />
          </div>
        </section>

        <section className="section ground-inverse" id="organisers" aria-labelledby="org-h">
          <div className="wrap">
            <div className="grid grid--top org-grid">
              <div className="span-5">
                <h2 id="org-h">
                  Run the weekend without the spreadsheet.{" "}
                  <span className="muted">Publish, collect and score in one console.</span>
                </h2>
                <ol className="org-steps">
                  <li>
                    <span>01</span>
                    <div>
                      <h3>Publish the call</h3>
                      <p>Dates, tracks, eligibility and one link to share.</p>
                    </div>
                  </li>
                  <li>
                    <span>02</span>
                    <div>
                      <h3>Collect the work</h3>
                      <p>Repo, demo and write-up in a page judges can open.</p>
                    </div>
                  </li>
                  <li>
                    <span>03</span>
                    <div>
                      <h3>Score and publish</h3>
                      <p>Your rubric, every judge&rsquo;s notes, results on one screen.</p>
                    </div>
                  </li>
                </ol>
                <a
                  className="link org-link"
                  href="mailto:hello@hackeral.tech?subject=Hosting%20on%20Hackeral"
                >
                  Talk to me about hosting
                </a>
              </div>
              <div className="span-6 start-7 org-console" role="img" aria-label="The organiser console: submissions scored against a rubric, with results published">
                <div className="console" aria-hidden="true">
                  <div className="console__bar">
                    <span className="console__dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>Agri call · judging</span>
                    <span className="console__pill">Rubric v2</span>
                  </div>
                  <div className="console__stats">
                    <div>
                      <b>128</b>
                      <span>Submissions</span>
                    </div>
                    <div>
                      <b>6</b>
                      <span>Judges</span>
                    </div>
                    <div>
                      <b>4</b>
                      <span>Criteria</span>
                    </div>
                  </div>
                  <div className="console__head">
                    <span>Team</span>
                    <span>Track</span>
                    <span>Score</span>
                  </div>
                  {[
                    ["Kano Grid", "Agri", "9.1"],
                    ["Ajo Labs", "Fintech", "8.7"],
                    ["Sahel Data", "Agri", "8.4"],
                    ["Lagos Loop", "Health", "7.9"],
                  ].map(([team, track, score], i) => (
                    <div className="console__row" key={team}>
                      <span>
                        <i className={`av av--${["a", "b", "c", "d"][i]}`}>{team.charAt(0)}</i>
                        {team}
                      </span>
                      <span>{track}</span>
                      <span className="console__score">{score}</span>
                    </div>
                  ))}
                  <div className="console__rubric">
                    <span>Problem fit</span>
                    <i>
                      <b style={{ width: "86%" }} />
                    </i>
                    <span>Execution</span>
                    <i>
                      <b style={{ width: "72%" }} />
                    </i>
                    <span>Demo</span>
                    <i>
                      <b style={{ width: "91%" }} />
                    </i>
                  </div>
                  <div className="console__cta">Publish results</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="questions" aria-labelledby="faq-h">
          <div className="wrap">
            <div className="section-head">
              <h2 id="faq-h">Questions</h2>
            </div>
            <div className="grid grid--top faq-grid">
              <div className="span-7 faq">
                {faqs.map((f) => (
                  <div className="faq__item" key={f.q} data-edge-free>
                    <h3>{f.q}</h3>
                    <p>{f.a}</p>
                  </div>
                ))}
              </div>
              <aside
                className="span-4 start-9 faq-card"
                role="img"
                aria-label="What every listing carries: the deadline, eligibility, tracks and the judging rubric"
              >
                <div className="qcard" aria-hidden="true">
                  <p className="qcard__label">Every listing carries</p>
                  <ul>
                    <li>
                      <i className="tick" />
                      <span>
                        Deadline
                        <small>Set by the organiser</small>
                      </span>
                    </li>
                    <li>
                      <i className="tick" />
                      <span>
                        Eligibility
                        <small>Who can enter</small>
                      </span>
                    </li>
                    <li>
                      <i className="tick" />
                      <span>
                        Tracks
                        <small>What to build</small>
                      </span>
                    </li>
                    <li>
                      <i className="tick" />
                      <span>
                        Rubric
                        <small>How it is scored</small>
                      </span>
                    </li>
                  </ul>
                  <p className="qcard__note">No account needed to read a brief.</p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section className="section contact" id="contact" aria-labelledby="contact-h">
          <div className="wrap">
            <h2 id="contact-h" className="contact__h">
              Got a hackathon? <span className="muted">Tell us.</span>
            </h2>
            <p className="contact__lead">
              Feedback, partnerships, press, a call we missed, or a deadline that moved. Your note goes to us.
            </p>
            <div className="contact__actions">
              <a className="btn btn--primary" href="mailto:hello@hackeral.tech?subject=Hi%20Hackeral">
                Say hi
                <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                  <path className="m-arrow__stem" d="M1 6h8" />
                  <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                </svg>
              </a>
              <a className="btn btn--secondary" href="mailto:hello@hackeral.tech">
                hello@hackeral.tech
                <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                  <path className="m-arrow__stem" d="M1 6h8" />
                  <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                </svg>
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}

