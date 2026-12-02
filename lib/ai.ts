import { z } from "zod";

const provider = () =>
  (process.env.AI_PROVIDER as "gemini" | "openai" | undefined) ??
  (process.env.GEMINI_API_KEY ? "gemini" : "openai");

export function aiConfigured() {
  return Boolean(process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
}

function apiKey() {
  return process.env.AI_API_KEY ?? process.env.GEMINI_API_KEY ?? process.env.OPENAI_API_KEY ?? "";
}

function model() {
  if (process.env.AI_MODEL) return process.env.AI_MODEL;
  return provider() === "gemini" ? "gemini-2.0-flash" : "gpt-4o-mini";
}

/** Ask the model for JSON and validate it. Returns null on any failure. */
export async function aiJson<T>(system: string, user: string, schema: z.ZodType<T>): Promise<T | null> {
  const key = apiKey();
  if (!key) return null;

  try {
    let text = "";
    if (provider() === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
              maxOutputTokens: 2048,
            },
          }),
        },
      );
      if (!res.ok) return null;
      const json: any = await res.json();
      text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else {
      const base = (process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        cache: "no-store",
        body: JSON.stringify({
          model: model(),
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) return null;
      const json: any = await res.json();
      text = json?.choices?.[0]?.message?.content ?? "";
    }

    if (!text) return null;
    return schema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

const draftSchema = z.object({
  summary: z.string().max(600),
  writeup: z.string().max(6000),
});

export async function generateDraftOutline(input: {
  title: string;
  summary?: string | null;
  eventTitle?: string | null;
  notes?: string | null;
}): Promise<{ summary: string; writeup: string } | null> {
  const fallback = {
    summary: input.summary?.trim() || `${input.title}: a project drafted for a Hackeral call.`,
    writeup: [
      "## The problem",
      "",
      input.notes?.trim() || "Describe the problem in one paragraph. Who has it, and what does it cost them?",
      "",
      "## What we built",
      "",
      `${input.title} is the working prototype. Keep this to three sentences and one concrete detail.`,
      "",
      "## How it works",
      "",
      "One line for the stack, one line for the flow, one line for what was hard.",
      "",
      "## Demo",
      "",
      "Paste the demo link and the two moments the judges should look at.",
    ].join("\n"),
  };

  const result = await aiJson(
    "You help a hackathon team write a submission. Return JSON only: summary (max 60 words) and writeup (markdown, 250-450 words) with sections: The problem, What we built, How it works, Demo, What is next. Be concrete, no marketing language, no invented metrics.",
    JSON.stringify(input),
    draftSchema,
  );

  return result ?? fallback;
}
