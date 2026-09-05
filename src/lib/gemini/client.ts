import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';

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

const google = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY,
});

/**
 * Runs a prompt and returns strict JSON parsed against `schema`.
 * Uses Vercel AI SDK's generateObject for structured extraction.
 */
export async function generateJson<T>(opts: {
  model: string;
  system?: string;
  prompt: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  const { object } = await generateObject({
    model: google(opts.model),
    system: opts.system,
    prompt: opts.prompt,
    schema: opts.schema,
    temperature: 0,
  });

  return object;
}
