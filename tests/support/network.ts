/* Network stand-in for the integration test.
 *
 * It answers the four kinds of request the pipeline makes — the page, the apply link, the
 * flyer image and the Gemini endpoint — and fails the test on anything else, so an
 * accidental call to a real service cannot slip through. */

/* eslint-disable @typescript-eslint/no-explicit-any */

import type { ExtractedOpportunity } from "../../lib/engine/types";

export type NetworkSpec = {
  pageUrl: string;
  pageHtml: string;
  applyUrl: string;
  applicationHtml: string;
  /** Status for the apply link; 200 unless a test wants a broken link. */
  applyStatus?: number;
  imageUrl?: string;
  extraction: ExtractedOpportunity;
  vision?: Record<string, unknown>;
  /** Pages that 404, e.g. a stale source. */
  notFound?: string[];
};

export type RecordedCall = { url: string; method: string; kind: "page" | "apply" | "image" | "gemini" };

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9];

function response(url: string, init: {
  status?: number;
  contentType?: string;
  body?: string;
  bytes?: number[];
  json?: unknown;
}): Response {
  const status = init.status ?? 200;
  const body = init.body ?? "";
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    redirected: false,
    headers: new Headers({ "content-type": init.contentType ?? "text/html; charset=utf-8" }),
    text: async () => body,
    json: async () => (init.json !== undefined ? init.json : JSON.parse(body || "{}")),
    arrayBuffer: async () => new Uint8Array(init.bytes ?? []).buffer,
    body: null,
  } as unknown as Response;
}

export function installNetwork(spec: NetworkSpec): { calls: RecordedCall[]; restore: () => void } {
  const original = globalThis.fetch;
  const calls: RecordedCall[] = [];

  const stub = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? "GET").toUpperCase();

    if (spec.notFound?.some((blocked) => url.startsWith(blocked))) {
      calls.push({ url, method, kind: "page" });
      return response(url, { status: 404, body: "Not found" });
    }

    // The apply URL is usually a child of the page URL, so it has to be matched first.
    if (url.startsWith(spec.applyUrl)) {
      calls.push({ url, method, kind: "apply" });
      const status = spec.applyStatus ?? 200;
      return method === "HEAD" ? response(url, { status }) : response(url, { status, body: spec.applicationHtml });
    }

    if (url.startsWith(spec.pageUrl)) {
      calls.push({ url, method, kind: "page" });
      return method === "HEAD" ? response(url, { status: 200 }) : response(url, { body: spec.pageHtml });
    }

    if (spec.imageUrl && url.startsWith(spec.imageUrl)) {
      calls.push({ url, method, kind: "image" });
      return response(url, { contentType: "image/jpeg", bytes: JPEG });
    }

    if (url.includes("generativelanguage.googleapis.com")) {
      calls.push({ url, method, kind: "gemini" });
      const payload = JSON.parse(String(init?.body ?? "{}")) as {
        contents?: Array<{ parts?: Array<{ text?: string; inlineData?: unknown }> }>;
      };
      const parts = payload.contents?.[0]?.parts ?? [];
      const isVision = parts.some((part) => Boolean(part.inlineData));

      const data = isVision
        ? spec.vision ?? {
            related: true,
            eventNameMatches: true,
            datesAgree: true,
            prizeAgrees: true,
            containsText: true,
            notes: "The flyer advertises the event.",
          }
        : spec.extraction;

      return response(url, {
        contentType: "application/json",
        json: {
          candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] }, finishReason: "STOP" }],
          usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 400, totalTokenCount: 1600 },
        },
      });
    }

    throw new Error(`unexpected network call in test: ${method} ${url}`);
  };

  globalThis.fetch = stub as unknown as typeof fetch;
  return {
    calls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}
