"use client";

import { useState } from "react";

export default function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the browser refused the clipboard: leave the label alone */
    }
  };

  return (
    <button type="button" onClick={copy} className="btn btn--secondary tw-mt-2 tw-w-full">
      {copied ? "Link copied" : "Copy link"}
    </button>
  );
}
