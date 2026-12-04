import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0];
  const path = request.nextUrl.pathname;

  if (host === "status.hackeral.tech" && path === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/status";
    return NextResponse.rewrite(url);
  }

  if (host === "mechseiko.hackeral.tech") {
    const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
    /* The people page at the short path: /users and /users/<uid> */
    if (clean === "/users" || clean.startsWith("/users/")) {
      const url = request.nextUrl.clone();
      const rest = clean === "/users" ? "" : clean.slice("/users/".length);
      url.pathname = `/admin/users/${rest}`;
      return NextResponse.rewrite(url);
    }
    const map: Record<string, string> = {
      "/": "/admin",
      "/events": "/admin/events/",
      "/discover": "/admin/discover/",
      "/engine": "/admin/engine/",
      "/engine/candidates": "/admin/engine/",
    };
    const destination = map[clean];
    if (destination) {
      const url = request.nextUrl.clone();
      url.pathname = destination;
      return NextResponse.rewrite(url);
    }
  }

  if (
    (host === "hackeral.tech" || host === "www.hackeral.tech") &&
    (path === "/admin" || path.startsWith("/admin/"))
  ) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = "mechseiko.hackeral.tech";
    const clean = path.replace(/\/$/, "");
    url.pathname = clean === "/admin" ? "/" : path;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/users", "/users/:path*", "/discover", "/discover/", "/events", "/events/", "/engine", "/engine/", "/engine/candidates", "/admin", "/admin/:path*"],
};
