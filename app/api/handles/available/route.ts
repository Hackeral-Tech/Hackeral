import { NextResponse } from "next/server";
import { isHandleAvailable } from "@/lib/profile";

export const dynamic = "force-dynamic";

/**
 * Is this username free?
 *
 * Used while someone types on the signup form. It reveals whether a public username exists,
 * which is the same information a profile URL already carries.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("handle") ?? "";
  if (!raw.trim()) {
    return NextResponse.json({ handle: "", available: false, reason: "invalid" }, { status: 200 });
  }

  const result = await isHandleAvailable(raw);
  return NextResponse.json(result, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}
