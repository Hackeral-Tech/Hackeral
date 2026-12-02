import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";

export async function POST(request: Request) {
  const auth = adminAuth();
  if (!auth) return NextResponse.json({ error: "Firebase is not configured" }, { status: 500 });

  let idToken = "";
  try {
    const body = (await request.json()) as { idToken?: string };
    idToken = body.idToken ?? "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!idToken) return NextResponse.json({ error: "Missing token" }, { status: 400 });

  try {
    const decoded = await auth.verifyIdToken(idToken);
    const expiresIn = 60 * 60 * 24 * 5 * 1000;
    const cookie = await auth.createSessionCookie(idToken, { expiresIn });

    const db = adminDb();
    if (db) {
      const ref = db.collection("profiles").doc(decoded.uid);
      const existing = await ref.get();
      if (!existing.exists) {
        await ref.set({
          email: decoded.email ?? null,
          fullName: decoded.name ?? "",
          role: "builder",
          createdAt: new Date().toISOString(),
        });
      }
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set("__session", cookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: expiresIn / 1000,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Could not verify the sign-in" }, { status: 401 });
  }
}
