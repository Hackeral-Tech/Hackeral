import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import AuthForm from "@/app/components/AuthForm";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sign in · Hackeral",
  description: "Sign in to track hackathons, keep preparation checklists and draft submissions.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/") ? sp.next : "/dashboard";
  const session = await getSession();
  if (session.user) redirect(next);

  const configured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  );

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <div className="tw-mx-auto tw-w-full tw-max-w-[460px]">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              Account
            </p>
            <h1 className="tw-mb-3 tw-mt-3 tw-font-display tw-text-[clamp(36px,4vw,48px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.03em]">
              Sign in to Hackeral
            </h1>
            <p className="tw-m-0 tw-max-w-[44ch] tw-text-base tw-leading-relaxed tw-text-white/60">
              Track the calls you care about, keep a preparation checklist and draft your submission in one place.
            </p>

            <div className="tw-mt-8 tw-rounded-2xl tw-border tw-border-white/[0.12] tw-bg-gradient-to-br tw-from-white/[0.07] tw-to-white/[0.02] tw-p-6 tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] tw-backdrop-blur-xl">
              {!configured ? (
                <div>
                  <p className="tw-m-0 tw-text-base tw-font-medium tw-text-white">Sign-in is not connected yet.</p>
                  <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-leading-relaxed tw-text-white/55">
                    Add the{" "}
                    <code className="tw-rounded tw-bg-white/10 tw-px-1.5 tw-py-0.5 tw-text-[12px]">
                      NEXT_PUBLIC_FIREBASE_*
                    </code>{" "}
                    variables and the Firebase Admin service account, then reload. The public directory works without it.
                  </p>
                </div>
              ) : (
                <AuthForm next={next} />
              )}
            </div>

            <p className="tw-mb-0 tw-mt-6 tw-text-center tw-text-[12px] tw-text-white/35">
              Browsing stays open. An account is only needed to save and draft.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
