"use client";

import { useEffect, useState } from "react";
import { sendEmailVerification } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

export default function VerifyEmail() {
  const [state, setState] = useState<"checking" | "unverified" | "verified">("checking");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const user = auth?.currentUser;
    if (!user) {
      setState("unverified");
      return;
    }
    user
      .reload()
      .then(() => setState(user.emailVerified ? "verified" : "unverified"))
      .catch(() => setState("unverified"));
  }, []);

  const resend = async () => {
    const auth = getFirebaseAuth();
    const user = auth?.currentUser;
    if (!user) {
      setNotice("Sign in again to resend the verification email.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await sendEmailVerification(user);
      setNotice("Sent. Check your inbox and spam folder.");
    } catch (err) {
      const code = (err as { code?: string }).code;
      setNotice(
        code === "auth/too-many-requests"
          ? "Too many attempts. Wait a minute, then try again."
          : "Could not send the email. Try again shortly.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (state === "checking") {
    return <p className="tw-m-0 tw-text-sm tw-text-white/45">Checking your verification status…</p>;
  }

  if (state === "verified") {
    return (
      <div>
        <p className="tw-m-0 tw-rounded-lg tw-border tw-border-lime/25 tw-bg-lime/[0.07] tw-px-3 tw-py-2 tw-text-sm tw-text-lime">
          Your email is verified.
        </p>
        <a href="/dashboard" className="btn btn--primary tw-mt-5">
          Go to your dashboard
        </a>
      </div>
    );
  }

  return (
    <div>
      <p className="tw-m-0 tw-text-sm tw-leading-relaxed tw-text-white/55">
        We sent a verification link when you signed up. Open it to confirm your address, then come back.
      </p>
      {notice && (
        <p className="tw-mb-0 tw-mt-4 tw-rounded-lg tw-border tw-border-white/10 tw-bg-white/[0.04] tw-px-3 tw-py-2 tw-text-sm tw-text-white/70">
          {notice}
        </p>
      )}
      <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <button className="btn btn--secondary" type="button" onClick={resend} disabled={busy}>
          {busy ? "Sending…" : "Resend email"}
        </button>
        <a href="/dashboard" className="tw-text-[13px] tw-text-white/45 tw-underline tw-underline-offset-4 hover:tw-text-white/75">
          Continue to dashboard
        </a>
      </div>
    </div>
  );
}
