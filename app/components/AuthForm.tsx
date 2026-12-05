"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GithubAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { firebaseConfigured, getFirebaseAuth } from "@/lib/firebase/client";

type Mode = "login" | "signup";

const errorFor = (code: string) => {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email or password is wrong.";
    case "auth/email-already-in-use":
      return "That email already has an account. Sign in instead.";
    case "auth/weak-password":
      return "Use at least 8 characters.";
    case "auth/invalid-email":
      return "That email address is not valid.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a minute and try again.";
    case "auth/account-exists-with-different-credential":
      return "That email already uses another sign-in method.";
    case "auth/popup-blocked":
      return "Allow pop-ups for this site, then try again.";
    default:
      return "That did not work. Try again.";
  }
};

export default function AuthForm({ next, mode = "login" }: { next: string; mode?: Mode }) {
  const router = useRouter();
  const [auth, setAuth] = useState<Auth | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastUsed, setLastUsed] = useState<"google" | "github" | "password" | null>(null);
  const [handle, setHandle] = useState("");
  const [handleStatus, setHandleStatus] = useState<
    "idle" | "checking" | "ok" | "taken" | "reserved" | "invalid"
  >("idle");
  const [handleNote, setHandleNote] = useState<string | null>(null);

  /* Ask the server whether the username is free, once typing pauses. */
  useEffect(() => {
    if (mode !== "signup") return;
    const candidate = handle.trim().toLowerCase();

    if (!candidate) {
      setHandleStatus("idle");
      setHandleNote(null);
      return;
    }
    if (!/^[a-z0-9][a-z0-9-]{2,23}$/.test(candidate)) {
      setHandleStatus("invalid");
      setHandleNote("3–24 characters: letters, numbers and hyphens, starting with a letter or number.");
      return;
    }

    let cancelled = false;
    setHandleStatus("checking");
    setHandleNote(null);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/handles/available/?handle=${encodeURIComponent(candidate)}`, {
          cache: "no-store",
        });
        if (cancelled) return;
        if (!res.ok) {
          setHandleStatus("idle");
          return;
        }
        const body = (await res.json()) as { available?: boolean; reason?: string };
        if (cancelled) return;
        if (body.available) {
          setHandleStatus("ok");
          setHandleNote(null);
        } else if (body.reason === "reserved") {
          setHandleStatus("reserved");
          setHandleNote("That username is reserved. Pick another.");
        } else if (body.reason === "taken") {
          setHandleStatus("taken");
          setHandleNote("That username is already taken.");
        } else if (body.reason === "unavailable") {
          setHandleStatus("idle");
          setHandleNote("Could not check that username just now. Try again.");
        } else {
          setHandleStatus("invalid");
          setHandleNote("Pick a valid username.");
        }
      } catch {
        if (!cancelled) setHandleStatus("idle");
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [handle, mode]);

  useEffect(() => {
    setAuth(getFirebaseAuth());
    try {
      const stored = window.localStorage.getItem("hackeralLastAuth");
      if (stored === "google" || stored === "github" || stored === "password") setLastUsed(stored);
    } catch {
      /* ignore */
    }
  }, []);

  const remember = (method: "google" | "github" | "password") => {
    try {
      window.localStorage.setItem("hackeralLastAuth", method);
    } catch {
      /* ignore */
    }
    setLastUsed(method);
  };

  const describe = (err: unknown, fallbackMode: Mode) => {
    const e = err as { code?: string; message?: string };
    if (e.code) return errorFor(e.code);
    if (e.message && e.message !== "session") return e.message;
    return fallbackMode === "signup"
      ? "Your account was created, but the session could not start. Check the Firebase service account."
      : "Signed in, but the session could not start. Check the Firebase service account.";
  };

  const finish = async (
    user: User,
    destination = next,
    method?: "google" | "github" | "password",
    handleToClaim?: string,
  ) => {
    const res = await fetch("/api/auth/session/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        idToken: await user.getIdToken(true),
        ...(handleToClaim ? { handle: handleToClaim } : {}),
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? "session");
    }
    const body = (await res.json().catch(() => ({}))) as {
      handleRejected?: string | null;
      verificationEmailSent?: boolean;
    };
    if (method) remember(method);
    /* The name was free seconds ago but someone else claimed it first. The account exists,
     * so send them to settings where they can pick another. */
    router.push(body.handleRejected ? "/dashboard/settings?error=taken" : destination);
    router.refresh();
    return body;
  };

  const social = async (provider: "google" | "github") => {
    if (!auth) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const p = provider === "google" ? new GoogleAuthProvider() : new GithubAuthProvider();
      const result = await signInWithPopup(auth, p);
      await finish(result.user, next, provider);
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setError(describe(err, mode));
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "signup") {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(result.user, { displayName: name.trim() });
        const body = await finish(result.user, "/verify-email", "password", handle.trim().toLowerCase());
        /* Our own branded confirmation is already on its way from the server. Only fall
         * back to Firebase's template when that failed, so nobody gets two mails. */
        if (!body?.verificationEmailSent) {
          await sendEmailVerification(result.user).catch(() => undefined);
        }
      } else {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        await finish(result.user, next, "password");
      }
    } catch (err) {
      setError(describe(err, mode));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!auth) return;
    if (!email.trim()) {
      setError("Type your email first, then request the reset.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice("Reset link sent. Check your inbox.");
    } catch (err) {
      setError(describe(err, mode));
    } finally {
      setBusy(false);
    }
  };

  const handleBorder =
    handleStatus === "ok"
      ? "tw-border-lime/45"
      : handleStatus === "taken" || handleStatus === "reserved" || handleStatus === "invalid"
        ? "tw-border-[#f28b82]/45"
        : "tw-border-white/[0.12]";
  const handleNoteTone =
    handleStatus === "ok"
      ? "tw-text-lime"
      : handleStatus === "taken" || handleStatus === "reserved" || handleStatus === "invalid"
        ? "tw-text-[#f28b82]"
        : "tw-text-white/35";
  const handleMessage = handleStatus === "checking" ? "Checking availability…" : handleNote;

  if (!firebaseConfigured) {
    return (
      <p className="tw-m-0 tw-text-sm tw-leading-relaxed tw-text-white/55">
        Firebase sign-in is not configured on this deployment.
      </p>
    );
  }

  return (
    <div>
      <div className="tw-grid tw-grid-cols-2 tw-gap-2">
        <button
          type="button"
          onClick={() => social("google")}
          disabled={busy || !auth}
          className="tw-relative tw-flex tw-h-12 tw-items-center tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-white/[0.14] tw-bg-white/[0.04] tw-text-[13px] tw-font-medium tw-text-white/85 tw-transition-colors hover:tw-border-white/30 hover:tw-bg-white/[0.07] disabled:tw-opacity-50"
        >
          <svg viewBox="0 0 24 24" className="tw-h-4 tw-w-4" aria-hidden="true">
            <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3 .8 3.7 1.5l2.5-2.4C16.6 3.5 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.5H12z" />
          </svg>
          Google
          {lastUsed === "google" && (
            <span
              style={{ position: "absolute", top: -9, right: 8 }}
              className="tw-rounded-full tw-border tw-border-white/10 tw-bg-[#242424] tw-px-1.5 tw-py-0.5 tw-text-[9px] tw-font-normal tw-text-white/55"
            >
              Last used
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => social("github")}
          disabled={busy || !auth}
          className="tw-relative tw-flex tw-h-12 tw-items-center tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-white/[0.14] tw-bg-white/[0.04] tw-text-[13px] tw-font-medium tw-text-white/85 tw-transition-colors hover:tw-border-white/30 hover:tw-bg-white/[0.07] disabled:tw-opacity-50"
        >
          <svg viewBox="0 0 24 24" className="tw-h-4 tw-w-4 tw-fill-current" aria-hidden="true">
            <path d="M12 .5A11.5 11.5 0 0 0 .5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5z" />
          </svg>
          GitHub
          {lastUsed === "github" && (
            <span
              style={{ position: "absolute", top: -9, right: 8 }}
              className="tw-rounded-full tw-border tw-border-white/10 tw-bg-[#242424] tw-px-1.5 tw-py-0.5 tw-text-[9px] tw-font-normal tw-text-white/55"
            >
              Last used
            </span>
          )}
        </button>
      </div>

      <div className="tw-my-5 tw-flex tw-items-center tw-gap-3 tw-text-[11px] tw-text-white/35">
        <span className="tw-h-px tw-flex-1 tw-bg-white/10" />
        or with email
        <span className="tw-h-px tw-flex-1 tw-bg-white/10" />
      </div>

      {error && (
        <p role="alert" className="tw-mb-4 tw-mt-0 tw-rounded-lg tw-border tw-border-[#f5c76e]/30 tw-bg-[#f5c76e]/10 tw-px-3 tw-py-2 tw-text-sm tw-text-[#f5c76e]">
          {error}
        </p>
      )}
      {notice && (
        <p className="tw-mb-4 tw-mt-0 tw-rounded-lg tw-border tw-border-lime/25 tw-bg-lime/[0.07] tw-px-3 tw-py-2 tw-text-sm tw-text-lime">
          {notice}
        </p>
      )}

      <form onSubmit={submit} className="tw-grid tw-gap-3">
        {mode === "signup" && (
          <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
            Full name
            <input
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Abdulqoyum Amuda"
              className="tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-font-normal tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none"
            />
          </label>
        )}
        {mode === "signup" && (
          <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
            Username
            <span
              className={`tw-flex tw-h-12 tw-items-center tw-rounded-xl tw-border tw-bg-[#141614] tw-pl-4 ${handleBorder}`}
            >
              <span className="tw-font-mono tw-text-[13px] tw-text-white/30">/u/</span>
              <input
                type="text"
                name="handle"
                required
                autoComplete="username"
                spellCheck={false}
                pattern="[a-z0-9][a-z0-9-]{2,23}"
                maxLength={24}
                value={handle}
                onChange={(event) => setHandle(event.target.value.toLowerCase().replace(/\s+/g, ""))}
                placeholder="yourname"
                className="tw-h-full tw-w-full tw-border-0 tw-bg-transparent tw-px-1 tw-text-[15px] tw-font-normal tw-text-white placeholder:tw-text-white/30 focus:tw-outline-none"
              />
              {handleStatus === "ok" && (
                <span className="tw-flex-none tw-pr-4 tw-text-[11px] tw-text-lime">available</span>
              )}
            </span>
            <span className={`tw-text-[11.5px] tw-font-normal ${handleNoteTone}`}>
              {handleMessage ?? "Yours alone, like GitHub — it becomes your public profile."}
            </span>
          </label>
        )}
        <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-font-normal tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none"
          />
        </label>
        <label className="tw-grid tw-gap-1.5 tw-text-[13px] tw-font-medium tw-text-white/70">
          <span className="tw-flex tw-items-center tw-justify-between">
            Password
            {lastUsed === "password" && (
              <span className="tw-rounded-full tw-border tw-border-white/10 tw-bg-white/[0.05] tw-px-1.5 tw-py-0.5 tw-text-[9px] tw-font-normal tw-text-white/55">
                Last used
              </span>
            )}
          </span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
            className="tw-h-12 tw-w-full tw-rounded-xl tw-border tw-border-white/[0.12] tw-bg-[#141614] tw-px-4 tw-text-[15px] tw-font-normal tw-text-white placeholder:tw-text-white/30 focus:tw-border-white/35 focus:tw-outline-none"
          />
        </label>

        <button
          className="btn btn--primary tw-mt-1 tw-w-full"
          type="submit"
          disabled={busy || !auth || (mode === "signup" && handleStatus !== "ok")}
        >
          {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>

      <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-text-[12px]">
        {mode === "login" ? (
          <button type="button" onClick={reset} disabled={busy} className="tw-border-0 tw-bg-transparent tw-p-0 tw-text-white/45 tw-underline tw-underline-offset-4 hover:tw-text-white/75">
            Forgot password?
          </button>
        ) : (
          <span className="tw-text-white/30">Check your inbox to verify your email.</span>
        )}
        <Link
          href={`${mode === "login" ? "/signup" : "/login"}?next=${encodeURIComponent(next)}`}
          className="tw-text-white/60 tw-underline tw-underline-offset-4 hover:tw-text-lime"
        >
          {mode === "login" ? "Create an account" : "Already have an account?"}
        </Link>
      </div>
    </div>
  );
}
