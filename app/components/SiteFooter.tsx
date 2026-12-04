import Link from "next/link";

const GITHUB_URL = "https://github.com/Hackeral-Tech";

function GithubIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.55v-2.1c-3.2.7-3.88-1.36-3.88-1.36-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.12 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.26 5.69.41.36.78 1.06.78 2.14v3.17c0 .3.2.66.8.55A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function Columns() {
  return (
    <div className="grid">
      <div className="span-4 stack-4">
        <p className="footer__lede">Hackathons near you in Nigeria, from open call to results.</p>
      </div>
      <div className="span-2 footer__col">
        <h3>Build</h3>
        <ul>
          <li>
            <Link href="/hackathons">Hackathons</Link>
          </li>
          <li>
            <Link href="/#how">How it works</Link>
          </li>
          <li>
            <Link href="/#questions">Questions</Link>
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
            <Link href="/status">Status</Link>
          </li>
        </ul>
      </div>
      <div className="span-2 footer__col">
        <h3>About</h3>
        <ul>
          <li>
            <Link href="/conference">Live session</Link>
          </li>
          <li>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </li>
          <li>
            <a href="#top">Back to top</a>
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
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="Hackeral on GitHub">
          <GithubIcon />
        </a>
      </div>
    </div>
  );
}

export default function SiteFooter({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer
        id="contact"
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
                In person, across Nigeria.
              </p>
            </div>
            <Link className="btn btn--primary" href="/hackathons">
              Find a hackathon
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </Link>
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
    <footer className="footer closing footer--dark" id="contact" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta close--word">
          <div className="section-head--split">
            <div>
              <h2 id="close-h">Find your next hackathon</h2>
              <p className="t-lead">In person, across Nigeria.</p>
            </div>
            <Link className="btn btn--primary" href="/hackathons">
              Find a hackathon
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </Link>
          </div>
          <p className="close__word" aria-hidden="true">
            Hackeral
          </p>
        </div>
        <div className="closing__links">
          <Columns />
          <Legal />
        </div>
      </div>
    </footer>
  );
}
