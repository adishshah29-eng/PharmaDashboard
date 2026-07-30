import type { SupabaseClient } from "@supabase/supabase-js";
import { SchemaType, type ResponseSchema } from "@google/generative-ai";
import { z } from "zod";
import { generateJson, MODEL_MATCHING } from "./client";
import type { GeminiJob, PriorityProduct, SupplierOfferedProduct } from "@/lib/types";

const matchResponseSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    matches: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          priority_product_id: { type: SchemaType.STRING },
          supplier_offered_product_id: { type: SchemaType.STRING },
          match_type: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["full", "partial_component"],
          },
          confidence: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["high", "medium", "low"],
            nullable: true,
          },
          ai_reasoning: { type: SchemaType.STRING },
          remarks: { type: SchemaType.STRING, nullable: true },
        },
        required: ["priority_product_id", "supplier_offered_product_id", "match_type", "ai_reasoning"],
      },
    },
  },
  required: ["matches"],
};

const matchSchema = z.object({
  matches: z.array(
    z.object({
      priority_product_id: z.string(),
      supplier_offered_product_id: z.string(),
      match_type: z.enum(["full", "partial_component"]),
      confidence: z.enum(["high", "medium", "low"]).nullish(),
      ai_reasoning: z.string(),
      remarks: z.string().nullish(),
    }),
  ),
});

const SYSTEM = `You match a supplier's offered pharmaceutical products against a
priority product list, reproducing this three-bucket logic:
- FULL: every active ingredient AND strength aligns (a combination product only
  fully matches another combination with the same APIs + strengths).
- PARTIAL_COMPONENT: the offered product covers some but not all components of a
  combination priority product (e.g. offers only one API of a two-API combo).
- NONE: no meaningful overlap.

Rules:
- Only return FULL and PARTIAL_COMPONENT matches. Omit NONE entirely.
- Treat combination products and single-API products as distinct unless every
  active ingredient + strength aligns.
- Flag salt/spelling variants (e.g. "Bilastina" = "Bilastine") as matches.
- Reference items ONLY by the exact id values provided. Never invent ids.
- Give a one-line ai_reasoning per match explaining the call.`;

/**
 * Match one supplier's offered products against the priority list and write
 * FULL / PARTIAL matches. Uncovered priority products are represented by their
 * absence (the coverage matrix left-joins to matches).
 */
export async function matchSupplierProducts(
  admin: SupabaseClient,
  job: GeminiJob,
): Promise<Record<string, unknown>> {
  const ref = job.input_ref as { supplier_id: string };
  const supplierId = ref.supplier_id;

  const [{ data: offered }, { data: priority }] = await Promise.all([
    admin
      .from("supplier_offered_products")
      .select("id, product_name, composition, pharma_form, reference_product, be_reference_product")
      .eq("supplier_id", supplierId),
    admin
      .from("priority_products")
      .select("id, product_name, molecule, strength, form, priority_tier"),
  ]);

  const offeredList = (offered as SupplierOfferedProduct[] | null) ?? [];
  const priorityList = (priority as PriorityProduct[] | null) ?? [];

  // Always clear prior matches for this supplier so re-runs are idempotent.
  await admin.from("matches").delete().eq("supplier_id", supplierId);

  if (offeredList.length === 0 || priorityList.length === 0) {
    return { supplier_id: supplierId, matches: 0, reason: "nothing to match" };
  }

  const prompt = `PRIORITY PRODUCTS (id, name, molecule, strength, form, tier):
${JSON.stringify(priorityList)}

SUPPLIER OFFERED PRODUCTS (id, name, composition, form, reference):
${JSON.stringify(offeredList)}

Return the matches.`;

  const raw = await generateJson<unknown>({
    model: MODEL_MATCHING,
    system: SYSTEM,
    prompt,
    schema: matchResponseSchema,
  });

  const parsed = matchSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`matching failed schema validation: ${parsed.error.message}`);
  }

  const validPriority = new Set(priorityList.map((p) => p.id));
  const validOffered = new Set(offeredList.map((o) => o.id));

  const rows = parsed.data.matches
    .filter(
      (m) =>
        validPriority.has(m.priority_product_id) &&
        validOffered.has(m.supplier_offered_product_id),
    )
    .map((m) => ({
      priority_product_id: m.priority_product_id,
      supplier_offered_product_id: m.supplier_offered_product_id,
      supplier_id: supplierId,
      match_type: m.match_type,
      confidence: m.confidence ?? null,
      ai_reasoning: m.ai_reasoning,
      remarks: m.remarks ?? null,
      gemini_model_used: MODEL_MATCHING,
    }));

  if (rows.length > 0) {
    await admin.from("matches").insert(rows);
  }

  return { supplier_id: supplierId, matches: rows.length };
}
