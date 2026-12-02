import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const host = request.headers.get("host")?.split(":")[0] ?? "";
  const domain = host === "hackeral.tech" || host.endsWith(".hackeral.tech") ? ".hackeral.tech" : undefined;
  const response = NextResponse.redirect(new URL(domain ? "https://hackeral.tech/" : "/", request.url), {
    status: 303,
  });
  response.cookies.set("__session", "", { httpOnly: true, path: "/", maxAge: 0, domain });
  response.cookies.set("__session", "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}
