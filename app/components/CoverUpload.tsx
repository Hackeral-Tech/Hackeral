"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setCover } from "@/app/admin/events/actions";

export default function CoverUpload({ eventId, current }: { eventId: string; current: string | null }) {
  const router = useRouter();
  const [preview, setPreview] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Use a JPEG, PNG or WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Keep it under 5 MB.");
      return;
    }

    setBusy(true);
    try {
      const sign = await fetch("/api/uploads/presign/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentType: file.type }),
      });
      const signed = (await sign.json()) as { uploadUrl?: string; publicUrl?: string; error?: string };
      if (!sign.ok || !signed.uploadUrl || !signed.publicUrl) throw new Error(signed.error ?? "presign");

      const put = await fetch(signed.uploadUrl, {
        method: "PUT",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!put.ok) throw new Error("upload");

      const result = await setCover(eventId, signed.publicUrl);
      if (!result.ok) throw new Error(result.error);
      setPreview(signed.publicUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error && err.message !== "presign" ? "Upload failed. Check the B2 bucket and CORS." : "Could not start the upload.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tw-mt-3">
      <p className="tw-m-0 tw-font-mono tw-text-[10px] tw-text-white/35">Cover image · B2</p>
      <div className="tw-mt-1 tw-flex tw-items-center tw-gap-3">
        {preview ? (
          <img src={preview} alt="" className="tw-h-20 tw-w-28 tw-rounded-lg tw-border tw-border-white/10 tw-object-cover" />
        ) : (
          <div className="tw-flex tw-h-20 tw-w-28 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-dashed tw-border-white/15 tw-text-[10px] tw-text-white/30">
            No image
          </div>
        )}
        <div>
          <label className={`tw-cursor-pointer tw-rounded-full tw-border tw-border-white/15 tw-px-3 tw-py-1.5 tw-text-[11px] tw-text-white/70 hover:tw-border-white/35 ${busy ? "tw-opacity-50" : ""}`}>
            {busy ? "Uploading…" : preview ? "Replace" : "Upload"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="tw-hidden"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </label>
          <p className="tw-mb-0 tw-mt-1 tw-text-[10px] tw-text-white/30">≤5 MB · JPEG, PNG, WebP</p>
        </div>
      </div>
      {error && <p className="tw-mb-0 tw-mt-1 tw-text-[11px] tw-text-[#f5c76e]">{error}</p>}
    </div>
  );
}
