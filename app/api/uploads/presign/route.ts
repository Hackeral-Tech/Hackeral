import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { presignImageUpload, storageConfigured } from "@/lib/storage";

const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  const session = await getSession();
  if (!session.user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (session.profile?.role !== "admin") return NextResponse.json({ error: "Admins only" }, { status: 403 });
  if (!storageConfigured()) return NextResponse.json({ error: "Backblaze B2 is not configured" }, { status: 500 });

  let body: { contentType?: string } = {};
  try {
    body = (await request.json()) as { contentType?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const contentType = body.contentType ?? "";
  const extension = TYPES[contentType];
  if (!extension) return NextResponse.json({ error: "Use JPEG, PNG or WebP" }, { status: 400 });

  try {
    const result = await presignImageUpload(contentType, extension);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Could not sign the upload" }, { status: 500 });
  }
}
