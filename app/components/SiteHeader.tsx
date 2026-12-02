import Link from "next/link";
import { getSession } from "@/lib/auth";

export default async function SiteHeader() {
  const { user, profile } = await getSession();
  const profileHref = profile?.handle ? `/u/${profile.handle}` : "/dashboard";

  return (
    <header className="nav nav--centre">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          Skip to content
        </a>
        <Link className="nav__logo" href="/">
          <img className="brand-logo" src="/hackeral-logo.png" alt="" width={30} height={30} />
          Hackeral
        </Link>
        <nav className="nav__links" aria-label="Main">
          <div className="nav__item">
            <Link className="nav__link" href="/hackathons">
              Hackathons
            </Link>
          </div>
          <div className="nav__item">
            <Link className="nav__link" href="/#how">
              How it works
            </Link>
          </div>
          <div className="nav__item">
            <Link className="nav__link" href="/#organisers">
              Organisers
            </Link>
          </div>
          <div className="nav__item">
            <Link className="nav__link" href="/#questions">
              Questions
            </Link>
          </div>
        </nav>
        <div className="nav__actions">
          {user && (
            <Link className="nav__link" href={profileHref}>
              Profile
            </Link>
          )}
          <Link className="nav__link" href={user ? "/dashboard" : "/login"}>
            {user ? "Dashboard" : "Sign in"}
          </Link>
          <Link className="btn btn--primary" href="/hackathons">
            Find a hackathon
          </Link>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}
