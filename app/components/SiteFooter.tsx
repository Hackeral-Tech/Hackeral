import Link from "next/link";
import { WHATSAPP_COMMUNITY_URL } from "@/lib/community";

const COMMUNITY = WHATSAPP_COMMUNITY_URL;

function Columns() {
  return (
    <div className="grid">
      <div className="span-4 stack-4">
        <p className="footer__lede">Nigeria&rsquo;s hackathon calendar.</p>
      </div>
      <div className="span-2 footer__col">
        <h3>Build</h3>
        <ul>
          <li>
            <Link href="/hackathons">Hackathons</Link>
          </li>
          <li>
            <Link href="/#how">Teams</Link>
          </li>
          <li>
            <Link href="/#how">Submissions</Link>
          </li>
        </ul>
      </div>
      <div className="span-2 footer__col">
        <h3>Host</h3>
        <ul>
          <li>
            <Link href="/submit">Post a call</Link>
          </li>
          <li>
            <Link href="/#organisers">Judging</Link>
          </li>
          <li>
            <Link href="/#organisers">Results</Link>
          </li>
        </ul>
      </div>
      <div className="span-2 footer__col">
        <h3>About</h3>
        <ul>
          {COMMUNITY && (
            <li>
              <a href={COMMUNITY} target="_blank" rel="noreferrer">
                WhatsApp community
              </a>
            </li>
          )}
          <li>
            <Link href="/#questions">Questions</Link>
          </li>
          <li>
            <Link href="/#contact">Contact</Link>
          </li>
          <li>
            <a href="https://status.hackeral.tech">Status</a>
          </li>
        </ul>
      </div>
    </div>
  );
}

function Legal() {
  return (
    <div className="footer__legal">
      <span>&copy; {new Date().getFullYear()} Hackeral</span>
      <div className="socials">
        {COMMUNITY && (
          <a href={COMMUNITY} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

/** The name set edge to edge on the footer's last line: the page's sign-off. Decorative, so the
 *  brand is not read twice (the legal row already names it). */
function Wordmark() {
  return (
    <p className="footer__word" aria-hidden="true">
      Hackeral
    </p>
  );
}

function CommunityButton({ variant }: { variant: "primary" | "secondary" }) {
  if (!COMMUNITY) return null;
  return (
    <a
      className={`btn btn--${variant}`}
      href={COMMUNITY}
      target="_blank"
      rel="noreferrer"
    >
      Join the community
      <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
        <path className="m-arrow__stem" d="M1 6h8" />
        <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
      </svg>
    </a>
  );
}

export default function SiteFooter({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer
        id="footer"
        className="footer tw-border-t tw-border-white/10 tw-py-16 md:tw-py-20"
        aria-labelledby="close-h"
      >
        <div className="wrap">
          <div className="tw-mb-12 tw-flex tw-flex-col tw-gap-6 md:tw-flex-row md:tw-items-end md:tw-justify-between">
            <div>
              <h2 id="close-h" className="tw-m-0 tw-max-w-[18ch]">
                Find your next hackathon
              </h2>
              <p className="tw-mb-0 tw-mt-3 tw-text-[18px] tw-text-white/65">
                In your city, on your campus, or remote.
              </p>
            </div>
            <div className="tw-flex tw-flex-wrap tw-gap-3">
              <Link className="btn btn--primary" href="/hackathons">
                Find a hackathon
                <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                  <path className="m-arrow__stem" d="M1 6h8" />
                  <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                </svg>
              </Link>
              <CommunityButton variant="secondary" />
            </div>
          </div>
          <Columns />
          <div className="tw-mt-10">
            <Legal />
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="footer closing footer--dark" id="footer" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta">
          <div className="section-head--split">
            <div>
              <h2 id="close-h">Find your next hackathon</h2>
              <p className="t-lead">In your city, on your campus, or remote.</p>
            </div>
            <div className="tw-flex tw-flex-wrap tw-gap-3">
              <Link className="btn btn--primary" href="/hackathons">
                Find a hackathon
                <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                  <path className="m-arrow__stem" d="M1 6h8" />
                  <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                </svg>
              </Link>
              <CommunityButton variant="secondary" />
            </div>
          </div>
        </div>
        <div className="closing__links">
          <Columns />
          <Legal />
        </div>
        <Wordmark />
      </div>
    </footer>
  );
}
