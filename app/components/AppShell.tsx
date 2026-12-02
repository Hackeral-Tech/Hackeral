"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Area = "dashboard" | "admin";
type NavItem = { href: string; label: string; icon: string };

const WORKSPACE: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: "grid" },
  { href: "/dashboard/drafts", label: "Drafts", icon: "file" },
  { href: "/hackathons", label: "Hackathons", icon: "compass" },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/submit", label: "Submit a call", icon: "plus" },
];

const ADMIN: NavItem[] = [
  { href: "/admin", label: "Moderation", icon: "shield" },
  { href: "/admin/events", label: "Draft events", icon: "layers" },
  { href: "/admin/discover", label: "Discovery", icon: "spark" },
];

function Icon({ name, className = "tw-h-4 tw-w-4" }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    file: (
      <>
        <path d="M6 2.75h7l5 5v13.5H6z" />
        <path d="M13 2.75v5h5" />
      </>
    ),
    compass: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
    shield: (
      <>
        <path d="M12 2.75 20 6v6c0 5-3.5 8-8 9.25C7.5 20 4 17 4 12V6z" />
        <path d="m8.5 12 2.5 2.5 4.5-5" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    spark: (
      <>
        <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9z" />
      </>
    ),
  };

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name] ?? paths.grid}
    </svg>
  );
}

function NavGroup({
  title,
  items,
  current,
  onNavigate,
}: {
  title: string;
  items: NavItem[];
  current: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="tw-mb-6">
      <p className="tw-mb-2 tw-mt-0 tw-px-2 tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/30">
        {title}
      </p>
      <div className="tw-grid tw-gap-0.5">
        {items.map((item) => {
          const active =
            item.href === "/admin" || item.href === "/dashboard"
              ? current === item.href
              : current === item.href || current.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`tw-flex tw-h-9 tw-items-center tw-gap-2.5 tw-rounded-lg tw-px-2.5 tw-text-[13px] tw-transition-colors ${
                active
                  ? "tw-bg-lime/[0.09] tw-font-medium tw-text-lime"
                  : "tw-text-white/60 hover:tw-bg-white/[0.04] hover:tw-text-white"
              }`}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function SidebarContent({
  area,
  isAdmin,
  userName,
  userEmail,
  current,
  onNavigate,
}: {
  area: Area;
  isAdmin: boolean;
  userName: string;
  userEmail: string;
  current: string;
  onNavigate?: () => void;
}) {
  const initials = (userName || userEmail || "H")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="tw-flex tw-h-full tw-flex-col">
      <div className="tw-flex tw-h-16 tw-flex-none tw-items-center tw-justify-between tw-border-b tw-border-white/[0.08] tw-px-4">
        <Link href="/dashboard" onClick={onNavigate} className="tw-flex tw-items-center tw-gap-2.5">
          <img src="/hackeral-logo.png" alt="" width={28} height={28} className="tw-rounded-md" />
          <span className="tw-font-display tw-text-[17px] tw-tracking-[-0.02em] tw-text-white">Hackeral</span>
        </Link>
        <span className="tw-rounded-full tw-border tw-border-white/[0.1] tw-px-2 tw-py-0.5 tw-font-mono tw-text-[9px] tw-uppercase tw-tracking-[0.12em] tw-text-white/40">
          {area === "admin" ? "Admin" : "App"}
        </span>
      </div>

      <nav aria-label={area === "admin" ? "Admin navigation" : "Workspace navigation"} className="tw-flex-1 tw-overflow-y-auto tw-px-2.5 tw-py-5">
        <NavGroup title="Workspace" items={WORKSPACE} current={current} onNavigate={onNavigate} />
        {isAdmin && <NavGroup title="Admin" items={ADMIN} current={current} onNavigate={onNavigate} />}
      </nav>

      <div className="tw-border-t tw-border-white/[0.08] tw-p-3">
        <div className="tw-mb-3 tw-flex tw-items-center tw-gap-2.5 tw-rounded-lg tw-bg-white/[0.03] tw-p-2">
          <span className="tw-flex tw-h-8 tw-w-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-bg-lime tw-font-mono tw-text-[11px] tw-font-semibold tw-text-[#0f0f0f]">
            {initials || "H"}
          </span>
          <span className="tw-min-w-0">
            <span className="tw-block tw-truncate tw-text-[12px] tw-font-medium tw-text-white/80">{userName || "Account"}</span>
            <span className="tw-block tw-truncate tw-text-[10.5px] tw-text-white/35">{userEmail}</span>
          </span>
        </div>
        <a
          href="https://hackeral.tech"
          className="tw-flex tw-h-9 tw-items-center tw-justify-between tw-rounded-lg tw-px-2.5 tw-text-[12px] tw-text-white/45 hover:tw-bg-white/[0.04] hover:tw-text-white"
        >
          View public site
          <span aria-hidden="true">↗</span>
        </a>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="tw-flex tw-h-9 tw-w-full tw-cursor-pointer tw-items-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-text-left tw-text-[12px] tw-text-white/45 hover:tw-bg-white/[0.04] hover:tw-text-white"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AppShell({
  area,
  isAdmin,
  name,
  email,
  children,
}: {
  area: Area;
  isAdmin: boolean;
  name: string;
  email: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  let current = pathname;
  if (area === "admin") {
    if (pathname === "/") current = "/admin";
    else if (pathname.startsWith("/discover")) current = "/admin/discover";
    else if (pathname.startsWith("/events")) current = "/admin/events";
  }

  const label =
    [...WORKSPACE, ...ADMIN].find((item) => item.href === current)?.label ??
    (area === "admin" ? "Admin" : "Workspace");

  return (
    <div className="tw-min-h-[100svh] tw-bg-[#0b0c0b] tw-text-white">
      <aside className="tw-fixed tw-inset-y-0 tw-left-0 tw-z-40 tw-hidden tw-w-[248px] tw-border-r tw-border-white/[0.08] tw-bg-[#0b0c0b] lg:tw-block">
        <SidebarContent
          area={area}
          isAdmin={isAdmin}
          userName={name}
          userEmail={email}
          current={current}
        />
      </aside>

      {open && (
        <div className="tw-fixed tw-inset-0 tw-z-50 lg:tw-hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="tw-absolute tw-inset-0 tw-cursor-pointer tw-border-0 tw-bg-black/70"
          />
          <div className="tw-absolute tw-inset-y-0 tw-left-0 tw-w-[280px] tw-border-r tw-border-white/[0.1] tw-bg-[#0b0c0b] tw-shadow-2xl">
            <SidebarContent
              area={area}
              isAdmin={isAdmin}
              userName={name}
              userEmail={email}
              current={current}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </div>
      )}

      <header className="tw-sticky tw-top-0 tw-z-30 tw-flex tw-h-16 tw-items-center tw-justify-between tw-gap-3 tw-border-b tw-border-white/[0.08] tw-bg-[#0b0c0b]/85 tw-px-4 tw-backdrop-blur-xl lg:tw-ml-[248px] lg:tw-px-8">
        <div className="tw-flex tw-items-center tw-gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            aria-expanded={open}
            className="tw-flex tw-h-9 tw-w-9 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-white/[0.1] tw-bg-transparent tw-text-white/70 lg:tw-hidden"
          >
            <svg viewBox="0 0 24 24" className="tw-h-4 tw-w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div>
            <p className="tw-m-0 tw-font-mono tw-text-[9.5px] tw-uppercase tw-tracking-[0.16em] tw-text-white/30">
              {area === "admin" ? "Admin console" : "Workspace"}
            </p>
            <p className="tw-m-0 tw-text-[14px] tw-font-medium tw-text-white/85">{label}</p>
          </div>
        </div>

        <div className="tw-flex tw-items-center tw-gap-2.5">
          <a
            href="https://hackeral.tech"
            className="tw-hidden tw-h-9 tw-items-center tw-rounded-full tw-border tw-border-white/[0.12] tw-px-3 tw-text-[12px] tw-text-white/55 hover:tw-border-white/25 hover:tw-text-white sm:tw-flex"
          >
            View site ↗
          </a>
          <span className="tw-flex tw-h-8 tw-w-8 tw-items-center tw-justify-center tw-rounded-full tw-bg-white/[0.06] tw-font-mono tw-text-[10px] tw-text-white/65">
            {(name || email || "H").slice(0, 1).toUpperCase()}
          </span>
        </div>
      </header>

      <main className="lg:tw-ml-[248px]">
        <div className="tw-px-4 tw-pb-16 tw-pt-6 md:tw-px-8 md:tw-pt-8">{children}</div>
      </main>
    </div>
  );
}
