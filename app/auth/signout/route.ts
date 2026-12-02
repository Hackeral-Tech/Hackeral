import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/", request.url), { status: 303 });
  response.cookies.set("__session", "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}
