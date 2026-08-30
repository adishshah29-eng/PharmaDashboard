import {
  GoogleGenerativeAI,
  type GenerationConfig,
  type ResponseSchema,
} from "@google/generative-ai";

/**
 * Model selection — free tier serves Flash / Flash-Lite only (see plan §1).
 * Flash-Lite for cheap tabular extraction; Flash for the matching-with-reasoning
 * step. Uses Google's rolling "-latest" aliases rather than a dated model ID —
 * verified 2026-08 that gemini-2.0-flash/-flash-lite (the previous hardcoded
 * defaults) are no longer served at all; pinning a specific dated model here
 * risks the same silent staleness recurring. Overridable via env either way.
 */
export const MODEL_EXTRACTION =
  process.env.GEMINI_MODEL_EXTRACTION ?? "gemini-flash-lite-latest";
export const MODEL_MATCHING =
  process.env.GEMINI_MODEL_MATCHING ?? "gemini-flash-latest";

function getClient(): GoogleGenerativeAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenerativeAI(key);
}

/**
 * Runs a prompt and returns strict JSON parsed against `schema`.
 * Uses Gemini's JSON mode (responseSchema) so output is enforced to shape.
 */
export async function generateJson<T>(opts: {
  model: string;
  system?: string;
  prompt: string;
  schema: ResponseSchema;
}): Promise<T> {
  const generationConfig: GenerationConfig = {
    responseMimeType: "application/json",
    responseSchema: opts.schema,
    temperature: 0,
  };

  const model = getClient().getGenerativeModel({
    model: opts.model,
    systemInstruction: opts.system,
    generationConfig,
  });

  const result = await model.generateContent(opts.prompt);
  const text = result.response.text();

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Gemini returned non-JSON output: ${text.slice(0, 500)}`);
  }
}
