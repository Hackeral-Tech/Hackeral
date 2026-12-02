import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import VerifyEmail from "@/app/components/VerifyEmail";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verify your email · Hackeral",
  description: "Confirm your email address to finish setting up your Hackeral account.",
};

export default async function VerifyEmailPage() {
  const session = await getSession();
  if (!session.user) redirect("/login?next=/dashboard");

  return (
    <>
      <SiteHeader />
      <main className="tw-relative tw-pt-[calc(var(--nav)+72px)] tw-pb-24 md:tw-pt-[calc(var(--nav)+104px)]">
        <div className="wrap">
          <div className="tw-mx-auto tw-w-full tw-max-w-[520px]">
            <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-font-mono tw-text-xs tw-text-white/55">
              <i className="tw-h-1 tw-w-1 tw-rounded-full tw-bg-lime" />
              One last step
            </p>
            <h1 className="tw-mb-3 tw-mt-3 tw-font-display tw-text-[clamp(36px,4vw,48px)] tw-font-normal tw-leading-[1.05] tw-tracking-[-0.03em]">
              Check your inbox
            </h1>
            <p className="tw-m-0 tw-max-w-[46ch] tw-text-base tw-leading-relaxed tw-text-white/60">
              Confirm <span className="tw-text-white/85">{session.user.email}</span> so we can send you
              submission and deadline emails.
            </p>

            <div className="tw-mt-8 tw-rounded-2xl tw-border tw-border-white/[0.12] tw-bg-gradient-to-br tw-from-white/[0.07] tw-to-white/[0.02] tw-p-6 tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] tw-backdrop-blur-xl">
              <VerifyEmail />
            </div>

            <p className="tw-mb-0 tw-mt-6 tw-text-[12px] tw-leading-relaxed tw-text-white/35">
              The link expires after a while. If it does, use Resend email. Check spam if it is not in your inbox.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter compact />
    </>
  );
}
