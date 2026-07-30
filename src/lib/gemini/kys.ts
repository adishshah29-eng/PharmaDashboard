import { SchemaType, type ResponseSchema } from "@google/generative-ai";
import { z } from "zod";
import { generateJson, MODEL_EXTRACTION } from "./client";

/**
 * KYS extraction — turn raw KYS-form text into structured supplier JSON.
 * Output is enforced to this shape by Gemini's responseSchema, then validated
 * again with zod before we trust it enough to write to the DB.
 */
const kysResponseSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    legal_name: { type: SchemaType.STRING },
    country: { type: SchemaType.STRING },
    status: { type: SchemaType.STRING, nullable: true },
    evaluator: { type: SchemaType.STRING, nullable: true },
    year_incorporated: { type: SchemaType.STRING, nullable: true },
    website: { type: SchemaType.STRING, nullable: true },
    registered_address: { type: SchemaType.STRING, nullable: true },
    parent_company: { type: SchemaType.STRING, nullable: true },
    product_categories: { type: SchemaType.STRING, nullable: true },
    manufacturing_type: { type: SchemaType.STRING, nullable: true },
    facilities_cities: { type: SchemaType.STRING, nullable: true },
    export_countries: { type: SchemaType.STRING, nullable: true },
    turnover_global: { type: SchemaType.NUMBER, nullable: true },
    turnover_export: { type: SchemaType.NUMBER, nullable: true },
    turnover_domestic: { type: SchemaType.NUMBER, nullable: true },
    regulatory: { type: SchemaType.STRING, nullable: true, description: "JSON string of regulatory Y/N + details" },
    technical: { type: SchemaType.STRING, nullable: true, description: "JSON string of technical-docs status" },
    commercial: { type: SchemaType.STRING, nullable: true, description: "JSON string of commercial terms" },
    ethics: { type: SchemaType.STRING, nullable: true, description: "JSON string of ethics/sanctions answers" },
    red_flags: { type: SchemaType.STRING, nullable: true },
    outstanding_info: { type: SchemaType.STRING, nullable: true },
    preliminary_recommendation: { type: SchemaType.STRING, nullable: true },
    contacts: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          role: { type: SchemaType.STRING, nullable: true },
          name: { type: SchemaType.STRING, nullable: true },
          title: { type: SchemaType.STRING, nullable: true },
          email: { type: SchemaType.STRING, nullable: true },
          phone: { type: SchemaType.STRING, nullable: true },
        },
      },
    },
  },
  required: ["legal_name"],
};

// jsonb groups arrive as JSON strings from the model; parse leniently.
const jsonString = z
  .string()
  .nullish()
  .transform((s) => {
    if (!s) return null;
    try {
      return JSON.parse(s) as Record<string, unknown>;
    } catch {
      return { raw: s };
    }
  });

const contactSchema = z.object({
  role: z.string().nullish(),
  name: z.string().nullish(),
  title: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
});

export const kysExtractionSchema = z.object({
  legal_name: z.string().min(1),
  country: z.string().nullish(),
  status: z
    .enum(["prospect", "in_negotiation", "active", "under_review"])
    .nullish()
    .catch(null),
  evaluator: z.string().nullish(),
  year_incorporated: z.string().nullish(),
  website: z.string().nullish(),
  registered_address: z.string().nullish(),
  parent_company: z.string().nullish(),
  product_categories: z.string().nullish(),
  manufacturing_type: z.string().nullish(),
  facilities_cities: z.string().nullish(),
  export_countries: z.string().nullish(),
  turnover_global: z.number().nullish(),
  turnover_export: z.number().nullish(),
  turnover_domestic: z.number().nullish(),
  regulatory: jsonString,
  technical: jsonString,
  commercial: jsonString,
  ethics: jsonString,
  red_flags: z.string().nullish(),
  outstanding_info: z.string().nullish(),
  preliminary_recommendation: z.string().nullish(),
  contacts: z.array(contactSchema).nullish().default([]),
});

export type KysExtraction = z.infer<typeof kysExtractionSchema>;

const SYSTEM = `You extract structured data from pharmaceutical Supplier KYS
(Know-Your-Supplier) forms. Return ONLY the fields defined in the schema.
Rules:
- Use null for anything not present in the document — never invent values.
- The jsonb group fields (regulatory, technical, commercial, ethics) must be
  returned as compact JSON strings capturing the relevant Y/N answers and any
  detail text found in that section.
- Turnover figures are numeric (strip currency symbols and commas).
- "status" must be one of: prospect, in_negotiation, active, under_review — or null.`;

/**
 * Extract a supplier record from KYS-form text. Throws on invalid output.
 */
export async function extractKys(text: string): Promise<KysExtraction> {
  const raw = await generateJson<unknown>({
    model: MODEL_EXTRACTION,
    system: SYSTEM,
    prompt: `KYS form text:\n\n${text}`,
    schema: kysResponseSchema,
  });

  const parsed = kysExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `KYS extraction failed schema validation: ${parsed.error.message}`,
    );
  }
  return parsed.data;
}
