import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { adminAuth } from "@/lib/firebase/admin";
import { clearSessions } from "@/lib/profile";

export async function POST(request: Request) {
  const { user } = await getSession();
  if (user) {
    try {
      await adminAuth()?.revokeRefreshTokens(user.uid);
    } catch {
      /* the cookie is cleared below regardless */
    }
    await clearSessions(user.uid).catch(() => undefined);
  }

  const host = request.headers.get("host")?.split(":")[0] ?? "";
  const domain = host === "hackeral.tech" || host.endsWith(".hackeral.tech") ? ".hackeral.tech" : undefined;

  const response = NextResponse.redirect(new URL("/login?signout=all", request.url), { status: 303 });
  response.cookies.set("__session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0, domain });
  response.cookies.set("__session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
