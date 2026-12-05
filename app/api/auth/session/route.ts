import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { sendEmail, verifyEmail, welcomeEmail } from "@/lib/email";
import { claimHandle, ensureHandle, normalizeHandle, recordSession } from "@/lib/profile";

export async function POST(request: Request) {
  const auth = adminAuth();
  if (!auth) {
    return NextResponse.json(
      { error: "Firebase Admin is not configured. Add FIREBASE_SERVICE_ACCOUNT_KEY and redeploy." },
      { status: 500 },
    );
  }

  let idToken = "";
  let requestedHandle = "";
  try {
    const body = (await request.json()) as { idToken?: string; handle?: string };
    idToken = body.idToken ?? "";
    requestedHandle = normalizeHandle(body.handle ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!idToken) return NextResponse.json({ error: "Missing token." }, { status: 400 });

  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken);
  } catch (error) {
    console.error("session: verifyIdToken failed", (error as { code?: string }).code);
    return NextResponse.json({ error: "Could not verify the sign-in. Try again." }, { status: 401 });
  }

  let cookie: string;
  try {
    cookie = await auth.createSessionCookie(idToken, { expiresIn: 60 * 60 * 24 * 5 * 1000 });
  } catch (error) {
    console.error("session: createSessionCookie failed", (error as { code?: string }).code);
    return NextResponse.json({ error: "Could not start the session. Check the Firebase service account." }, { status: 500 });
  }

  const db = adminDb();
  /** The username this session ends up with, and why a requested one was refused. */
  let assignedHandle = "";
  let handleRejected: string | null = null;
  let verificationEmailSent = false;

  if (db) {
    try {
      const ref = db.collection("profiles").doc(decoded.uid);
      const existing = await ref.get();
      const currentHandle = existing.exists
        ? String((existing.data() as { handle?: unknown } | undefined)?.handle ?? "")
        : "";

      if (!existing.exists) {
        await ref.set({
          email: decoded.email ?? null,
          fullName: decoded.name ?? "",
          avatarUrl: typeof decoded.picture === "string" ? decoded.picture : "",
          lastProvider: decoded.firebase?.sign_in_provider ?? "password",
          role: "builder",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (decoded.email) {
          /* Both mails go out from our own domain: Firebase's verification template
           * arrives from a firebaseapp.com sender with no branding, which is what lands
           * in spam. Generate the link ourselves and send it through Resend instead. */
          try {
            const link = await auth.generateEmailVerificationLink(decoded.email);
            const sent = await sendEmail({
              to: decoded.email,
              subject: "Confirm your email — Hackeral",
              html: verifyEmail(link, decoded.name ?? ""),
            });
            verificationEmailSent = sent;
          } catch {
            /* fall back to Firebase's own mail */
          }

          if (!verificationEmailSent) {
            await sendEmail({
              to: decoded.email,
              subject: "Welcome to Hackeral",
              html: welcomeEmail(decoded.name ?? ""),
            }).catch(() => undefined);
          }
        }
      }
      /* A username chosen at signup wins. Only when it was not chosen — a provider
       * sign-in, or a lost race for the same name — is one derived from the name. */
      if (requestedHandle) {
        const claim = await claimHandle(decoded.uid, requestedHandle).catch(() => null);
        if (claim?.ok) assignedHandle = claim.handle;
        else handleRejected = claim?.reason ?? "taken";
      }
      if (!assignedHandle) {
        /* Pass the handle they already own. Without it, a returning user who renamed
         * themselves would be quietly reset to a name derived from their email. */
        assignedHandle = await ensureHandle(decoded.uid, {
          fullName: decoded.name,
          email: decoded.email,
          handle: currentHandle,
        }).catch(() => "");
      }

      await ref.set(
        { lastProvider: decoded.firebase?.sign_in_provider ?? "password", lastLoginAt: new Date().toISOString() },
        { merge: true },
      );
      await recordSession(db, decoded.uid, request).catch(() => undefined);
    } catch (error) {
      console.error("session: profile write failed", (error as { code?: string }).code);
    }
  }

  const host = request.headers.get("host")?.split(":")[0] ?? "";
  const domain = host === "hackeral.tech" || host.endsWith(".hackeral.tech") ? ".hackeral.tech" : undefined;

  const response = NextResponse.json({
    ok: true,
    handle: assignedHandle || null,
    handleRejected,
    verificationEmailSent,
  });
  response.cookies.set("__session", cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    domain,
    maxAge: 60 * 60 * 24 * 5,
  });
  return response;
}
