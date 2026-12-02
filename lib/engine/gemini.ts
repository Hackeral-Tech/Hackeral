/* Gemini, with the guard rails the engine needs.
 *
 * `lib/ai.ts` stays as it is for the existing draft/search features. This client adds what
 * extraction and image verification require: a response schema, token accounting, retry on
 * rate limits, and a result object instead of a silent null.
 *
 * Prompt injection: every user message is built by the caller from *untrusted page text*.
 * The system instruction says so explicitly, and the text is fenced so the model can tell
 * data from instruction. Nothing from a page is ever executed or treated as a URL to follow
 * automatically. */

export type GeminiUsage = { promptTokens: number; outputTokens: number; totalTokens: number };

export type GeminiResult<T> =
  | { ok: true; data: T; usage: GeminiUsage; model: string; ms: number }
  | { ok: false; error: string; retryable: boolean; status: number | null; usage: GeminiUsage | null };

export type GeminiJsonSchema = Record<string, unknown>;

export type GeminiCall = {
  system: string;
  user: string;
  /** A JSON schema for Gemini's structured-output mode. Optional: zod still validates. */
  responseSchema?: GeminiJsonSchema;
  temperature?: number;
  maxOutputTokens?: number;
  /** Inline images for the vision checks. */
  images?: Array<{ mimeType: string; base64: string }>;
  timeoutMs?: number;
  /** Overrides for tests. */
  fetchImpl?: typeof fetch;
};

export function geminiConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY || process.env.GEMINI_API_KEY);
}

export function geminiModel(): string {
  return process.env.AI_MODEL || "gemini-2.0-flash";
}

function apiKey(): string {
  return process.env.AI_API_KEY ?? process.env.GEMINI_API_KEY ?? "";
}

const ZERO_USAGE: GeminiUsage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Models sometimes wrap JSON in a fence even in JSON mode. */
export function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed.replace(/^```[a-zA-Z]*\s*/, "").replace(/```$/, "").trim();
}

type RawResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  error?: { code?: number; message?: string; status?: string };
};

/**
 * One structured call. Returns a result union so callers can log *why* extraction failed
 * instead of treating every failure as "no data".
 */
export async function geminiJson<T = unknown>(call: GeminiCall): Promise<GeminiResult<T>> {
  const key = apiKey();
  if (!key) return { ok: false, error: "AI_API_KEY is not set", retryable: false, status: null, usage: null };

  const model = geminiModel();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const doFetch = call.fetchImpl ?? fetch;
  const started = Date.now();

  const parts: Array<Record<string, unknown>> = [{ text: call.user }];
  for (const image of call.images ?? []) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.base64 } });
  }

  const body = (withSchema: boolean) => ({
    systemInstruction: { parts: [{ text: call.system }] },
    contents: [{ role: "user", parts }],
    safetySettings: [],
    generationConfig: {
      responseMimeType: "application/json",
      ...(withSchema && call.responseSchema ? { responseSchema: call.responseSchema } : {}),
      temperature: call.temperature ?? 0.1,
      maxOutputTokens: call.maxOutputTokens ?? 4096,
    },
  });

  let withSchema = Boolean(call.responseSchema);
  let lastError = "unknown error";
  let lastStatus: number | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), call.timeoutMs ?? 30_000);

    let response: Response;
    try {
      response = await doFetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body(withSchema)),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (error) {
      clearTimeout(timer);
      const message = controller.signal.aborted ? "Gemini request timed out" : error instanceof Error ? error.message : "network error";
      lastError = message;
      if (attempt < 2) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      return { ok: false, error: lastError, retryable: true, status: null, usage: null };
    }
    clearTimeout(timer);

    lastStatus = response.status;

    if (!response.ok) {
      let detail = "";
      try {
        const payload = (await response.json()) as RawResponse;
        detail = payload.error?.message ?? "";
      } catch {
        /* body was not JSON */
      }

      // A schema the model rejects must not disable extraction for good: retry plainly.
      if (response.status === 400 && withSchema && /schema/i.test(detail)) {
        withSchema = false;
        lastError = `response schema rejected, retried without it: ${detail}`;
        continue;
      }

      lastError = `Gemini HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`;
      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 750 * 2 ** attempt);
        continue;
      }
      return { ok: false, error: lastError, retryable, status: response.status, usage: null };
    }

    const payload = (await response.json()) as RawResponse;
    const usage: GeminiUsage = {
      promptTokens: payload.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: payload.usageMetadata?.candidatesTokenCount ?? 0,
      totalTokens: payload.usageMetadata?.totalTokenCount ?? 0,
    };

    if (payload.promptFeedback?.blockReason) {
      return {
        ok: false,
        error: `blocked by safety filter: ${payload.promptFeedback.blockReason}`,
        retryable: false,
        status: response.status,
        usage,
      };
    }

    const candidate = payload.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("");
    if (!text.trim()) {
      return {
        ok: false,
        error: `empty response (finishReason: ${candidate?.finishReason ?? "unknown"})`,
        retryable: true,
        status: response.status,
        usage,
      };
    }

    try {
      const parsed = JSON.parse(stripJsonFence(text)) as T;
      return { ok: true, data: parsed, usage, model, ms: Date.now() - started };
    } catch {
      return {
        ok: false,
        error: "response was not valid JSON",
        retryable: true,
        status: response.status,
        usage,
      };
    }
  }

  return { ok: false, error: lastError, retryable: true, status: lastStatus, usage: null };
}

export const NO_USAGE = ZERO_USAGE;
