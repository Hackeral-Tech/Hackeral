"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isSignInWithEmailLink, signInWithEmailLink } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

function safeNext(value: string | null) {
  return value && value.startsWith("/") ? value : "/dashboard";
}

export default function CallbackPage() {
  const router = useRouter();
  const [state, setState] = useState<"working" | "email" | "error">("working");
  const [email, setEmail] = useState("");
  const [next, setNext] = useState("/dashboard");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNext(safeNext(params.get("next")));
    const auth = getFirebaseAuth();
    if (!auth || !isSignInWithEmailLink(auth, window.location.href)) {
      setState("error");
      return;
    }
    const stored = window.localStorage.getItem("hackeralEmail") ?? "";
    setEmail(stored);
    if (!stored) {
      setState("email");
      return;
    }

    (async () => {
      try {
        const result = await signInWithEmailLink(auth, stored, window.location.href);
        const res = await fetch("/api/auth/session/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ idToken: await result.user.getIdToken() }),
        });
        if (!res.ok) throw new Error("session");
        window.localStorage.removeItem("hackeralEmail");
        router.replace(safeNext(params.get("next")));
        router.refresh();
      } catch {
        setState("error");
      }
    })();
  }, [router]);

  const complete = async (event: React.FormEvent) => {
    event.preventDefault();
    const auth = getFirebaseAuth();
    if (!auth) return;
    setState("working");
    try {
      const result = await signInWithEmailLink(auth, email.trim(), window.location.href);
      const res = await fetch("/api/auth/session/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken: await result.user.getIdToken() }),
      });
      if (!res.ok) throw new Error("session");
      window.localStorage.removeItem("hackeralEmail");
      router.replace(next);
      router.refresh();
    } catch {
      setState("error");
    }
  };

  return (
    <main className="tw-flex tw-min-h-[100svh] tw-items-center tw-justify-center tw-bg-[#0f0f0f] tw-px-6">
      <div className="tw-w-full tw-max-w-[420px] tw-rounded-2xl tw-border tw-border-white/[0.12] tw-bg-white/[0.04] tw-p-7">
        <p className="tw-m-0 tw-font-mono tw-text-xs tw-text-white/45">Hackeral</p>
        {state === "working" && (
          <p className="tw-mb-0 tw-mt-3 tw-text-base tw-text-white/75">Signing you in…</p>
        )}
        {state === "email" && (
          <form onSubmit={complete} className="tw-mt-4 tw-grid tw-gap-3">
            <p className="tw-m-0 tw-text-sm tw-text-white/60">Confirm the email this link was sent to.</p>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-text-white focus:tw-outline-none"
            />
            <button className="btn btn--primary tw-w-full" type="submit">
              Continue
            </button>
          </form>
        )}
        {state === "error" && (
          <div className="tw-mt-3">
            <p className="tw-m-0 tw-text-base tw-text-white">That link did not work.</p>
            <p className="tw-mb-4 tw-mt-2 tw-text-sm tw-text-white/55">It may have expired. Request a new one.</p>
            <a className="btn btn--primary" href="/login">
              Back to sign in
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
