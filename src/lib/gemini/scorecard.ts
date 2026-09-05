import { z } from "zod";
import { generateJson, MODEL_MATCHING } from "./client";
import type { Supplier } from "@/lib/types";

export const MODEL_SCORECARD =
  process.env.GEMINI_MODEL_SCORECARD ?? MODEL_MATCHING;

// Every rubric category except Product Portfolio Fit, which is computed from
// match data, not asked of Gemini (see src/lib/portfolio-fit.ts).
export const SCORECARD_AI_CATEGORY_KEYS = [
  "regulatory_strength",
  "manufacturing_capability",
  "technical_regulatory_support",
  "ca_latam_experience",
  "export_turnover",
  "commercial_competitiveness",
  "overall_quality_compliance",
  "integration",
] as const;

const scoreSchema = z.object({
  scores: z.array(
    z.object({
      category_key: z.enum(SCORECARD_AI_CATEGORY_KEYS),
      score: z.number().int().min(0).max(5).nullable(),
      reasoning: z.string(),
    }),
  ),
});

export type ScorecardScoreResult = z.infer<typeof scoreSchema>["scores"];

const SYSTEM = `You score a pharmaceutical supplier against a fixed evaluation
rubric, using only the KYS (Know-Your-Supplier) data provided. For each
category, give a 0-5 score (5 = excellent) and a one-line reasoning.

Categories:
- regulatory_strength: EU GMP, US FDA, WHO GMP, LATAM regulatory approvals.
- manufacturing_capability: own/CMO facilities, dosage forms, capacity.
- technical_regulatory_support: CTD/eCTD dossiers, bioequivalence studies, stability data.
- ca_latam_experience: prior registration/commercial experience in Central America & LATAM.
- export_turnover: export turnover in USD million (higher = higher score).
- commercial_competitiveness: MOQ, lead time, payment terms favorability.
- overall_quality_compliance: overall quality/compliance history, financial stability, responsiveness.
- integration: integration potential (formulation & development, API, CRO capability).

Rules:
- Base scores ONLY on evidence in the supplied data. If there is no evidence
  for a category, return score: null and say so in the reasoning — never guess.
- Return exactly one entry per category key listed, in any order.`;

export async function scoreSupplierCategories(
  supplier: Supplier,
): Promise<ScorecardScoreResult> {
  const evidence = {
    manufacturing_type: supplier.manufacturing_type,
    product_categories: supplier.product_categories,
    facilities_count: supplier.facilities_count,
    facilities_cities: supplier.facilities_cities,
    export_countries: supplier.export_countries,
    turnover_global: supplier.turnover_global,
    turnover_export: supplier.turnover_export,
    turnover_domestic: supplier.turnover_domestic,
    current_ca_distributor: supplier.current_ca_distributor,
    regulatory: supplier.regulatory,
    technical: supplier.technical,
    commercial: supplier.commercial,
    ethics: supplier.ethics,
    red_flags: supplier.red_flags,
    preliminary_recommendation: supplier.preliminary_recommendation,
  };

  const prompt = `SUPPLIER KYS DATA:\n${JSON.stringify(evidence)}\n\nScore every category.`;

  const result = await generateJson({
    model: MODEL_SCORECARD,
    system: SYSTEM,
    prompt,
    schema: scoreSchema,
  });

  return result.scores;
}
