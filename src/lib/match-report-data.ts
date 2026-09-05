import type { SupabaseClient } from "@supabase/supabase-js";
import type { MatchReportRow, MatchReportSummary } from "@/lib/export/match-report";
import { fitPercentToScore, portfolioFitPercent } from "@/lib/portfolio-fit";

const TIER_LABELS: Record<number, string> = {
  1: "1 point (<5%)",
  2: "2 points (5-15%)",
  3: "3 points (15-30%)",
  4: "4 points (30-50%)",
  5: "5 points (>50%)",
};

export interface SupplierMatchReport {
  company: string;
  fullMatches: MatchReportRow[];
  partialMatches: MatchReportRow[];
  summary: MatchReportSummary;
}

/**
 * Builds the full/partial match rows + summary stats for one supplier's
 * match report, shared by the report page and its export route.
 */
export async function loadSupplierMatchReport(
  supabase: SupabaseClient,
  supplierId: string,
): Promise<SupplierMatchReport | null> {
  const { data: supplier } = await supabase
    .from("suppliers")
    .select("id, legal_name")
    .eq("id", supplierId)
    .maybeSingle();
  if (!supplier) return null;

  const [{ data: matches }, { data: offeredAgg }, { data: totalPriorityAgg }] =
    await Promise.all([
      supabase
        .from("matches")
        .select(
          "match_type, dossier_status, remarks, priority_product_id, supplier_offered_product_id," +
            "priority_products(product_name, priority_tier, form, pack_presentation)," +
            "supplier_offered_products(product_name, pharma_form, pack_size)",
        )
        .eq("supplier_id", supplierId),
      supabase
        .from("supplier_offered_products")
        .select("id, created_at")
        .eq("supplier_id", supplierId)
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase.from("priority_products").select("id"),
    ]);

  type JoinedMatch = {
    match_type: string | null;
    dossier_status: string | null;
    remarks: string | null;
    priority_products: {
      product_name: string | null;
      priority_tier: string | null;
      form: string | null;
      pack_presentation: string | null;
    } | null;
    supplier_offered_products: {
      product_name: string | null;
      pharma_form: string | null;
      pack_size: string | null;
    } | null;
  };

  const matchRows = (matches as unknown as JoinedMatch[] | null) ?? [];

  function toRow(m: JoinedMatch): MatchReportRow {
    return {
      priority_tier: m.priority_products?.priority_tier ?? null,
      requested_product: m.priority_products?.product_name ?? null,
      requested_form: m.priority_products?.form ?? null,
      requested_pack: m.priority_products?.pack_presentation ?? null,
      matched_product: m.supplier_offered_products?.product_name ?? null,
      matched_form_pack: [
        m.supplier_offered_products?.pharma_form,
        m.supplier_offered_products?.pack_size,
      ]
        .filter(Boolean)
        .join(" | "),
      dossier_status: m.dossier_status,
      remarks: m.remarks,
    };
  }

  const fullMatches = matchRows.filter((m) => m.match_type === "full").map(toRow);
  const partialMatches = matchRows
    .filter((m) => m.match_type === "partial_component")
    .map(toRow);

  const totalProducts = (offeredAgg ?? []).length;
  const totalPriority = (totalPriorityAgg ?? []).length;
  const productListDate =
    (offeredAgg as { created_at: string }[] | null)?.[0]?.created_at ?? null;

  const fitPercent = portfolioFitPercent(fullMatches.length, totalPriority);
  const tierScore = fitPercentToScore(fitPercent);

  return {
    company: supplier.legal_name as string,
    fullMatches,
    partialMatches,
    summary: {
      company: supplier.legal_name as string,
      productListDate,
      totalProducts,
      exactMatches: fullMatches.length,
      portfolioFitPercent: fitPercent,
      rubricTier: TIER_LABELS[tierScore] ?? `${tierScore} point(s)`,
    },
  };
}
