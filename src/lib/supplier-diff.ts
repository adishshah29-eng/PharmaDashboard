import type { Supplier } from "@/lib/types";

/** Fields we track for status-history diffs when a KYS is re-uploaded. */
export const DIFF_FIELDS: (keyof Supplier)[] = [
  "country",
  "status",
  "evaluator",
  "year_incorporated",
  "website",
  "registered_address",
  "parent_company",
  "product_categories",
  "manufacturing_type",
  "facilities_cities",
  "export_countries",
  "turnover_global",
  "turnover_export",
  "turnover_domestic",
  "red_flags",
  "outstanding_info",
  "preliminary_recommendation",
];

export function diffSupplier(
  prev: Partial<Supplier>,
  next: Partial<Supplier>,
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of DIFF_FIELDS) {
    if ((prev[field] ?? null) !== (next[field] ?? null)) {
      changes[field] = { from: prev[field] ?? null, to: next[field] ?? null };
    }
  }
  return changes;
}
