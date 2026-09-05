import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExportDataset, ExportFilters } from "./types";

export interface DatasetConfig {
  source: string; // table or view
  columns: string[]; // default/allowed export columns, in order
  searchColumns: string[]; // ilike'd for the free-text box
  inFilters: string[]; // columns that accept multi-select (.in)
  eqFilters: string[]; // columns that accept a single value (.eq)
  dateColumn?: string; // column for dateFrom/dateTo range
  defaultSort: { column: string; dir: "asc" | "desc" };
  hasId?: boolean; // fetch `id` for row links (never in the export columns)
}

/** Per-dataset config — the single place that knows each dataset's shape. */
export const DATASETS: Record<ExportDataset, DatasetConfig> = {
  suppliers: {
    source: "suppliers",
    // Every column on the suppliers table — the on-screen table and the
    // export column picker both start from this full set, so "Reset to all"
    // in the export picker genuinely means everything, not a curated subset.
    columns: [
      "legal_name",
      "country",
      "status",
      "evaluator",
      "evaluated_at",
      "year_incorporated",
      "website",
      "registered_address",
      "parent_company",
      "peps_flag",
      "product_categories",
      "manufacturing_type",
      "facilities_count",
      "facilities_cities",
      "export_countries",
      "turnover_global",
      "turnover_export",
      "turnover_domestic",
      "current_ca_distributor",
      "regulatory",
      "technical",
      "commercial",
      "ethics",
      "attachments",
      "red_flags",
      "outstanding_info",
      "preliminary_recommendation",
      "source_file_path",
      "created_at",
      "updated_at",
    ],
    searchColumns: ["legal_name", "country", "product_categories"],
    inFilters: ["status"],
    eqFilters: ["country", "evaluator"],
    dateColumn: "created_at",
    defaultSort: { column: "legal_name", dir: "asc" },
    hasId: true,
  },
  supplier_contacts: {
    source: "supplier_contacts",
    columns: ["role", "name", "title", "email", "phone"],
    searchColumns: ["name", "email"],
    inFilters: ["role"],
    eqFilters: ["supplier_id"],
    defaultSort: { column: "name", dir: "asc" },
    hasId: true,
  },
  offered_products: {
    source: "supplier_offered_products",
    columns: [
      "product_name",
      "pharma_form",
      "pack_size",
      "composition",
      "reference_product",
      "be_reference_product",
      "moq",
      "batch_size",
      "created_at",
    ],
    searchColumns: ["product_name", "composition"],
    inFilters: [],
    eqFilters: ["supplier_id", "pharma_form"],
    dateColumn: "created_at",
    defaultSort: { column: "product_name", dir: "asc" },
    hasId: true,
  },
  matches: {
    source: "match_export_view",
    columns: [
      "product_name",
      "molecule",
      "priority_tier",
      "supplier",
      "match_type",
      "dossier_status",
      "price_fob",
      "remarks",
      "confidence",
      "ai_reasoning",
      "gemini_model_used",
      "created_at",
    ],
    searchColumns: ["product_name", "supplier", "molecule"],
    inFilters: ["match_type", "priority_tier"],
    eqFilters: ["supplier_id", "priority_product_id"],
    dateColumn: "created_at",
    defaultSort: { column: "product_name", dir: "asc" },
  },
  priority_products: {
    source: "priority_products",
    columns: [
      "product_name",
      "molecule",
      "strength",
      "form",
      "pack_presentation",
      "priority_tier",
      "prospective_suppliers",
      "action_taken",
      "created_at",
    ],
    searchColumns: ["product_name", "molecule", "prospective_suppliers"],
    inFilters: ["priority_tier"],
    eqFilters: [],
    dateColumn: "created_at",
    defaultSort: { column: "product_name", dir: "asc" },
    hasId: true,
  },
  coverage: {
    source: "coverage_matrix",
    columns: [
      "product_name",
      "priority_tier",
      "molecule",
      "supplier",
      "match_type",
      "dossier_status",
      "price_fob",
      "remarks",
      "confidence",
      "ai_reasoning",
      "gemini_model_used",
    ],
    searchColumns: ["product_name", "supplier", "molecule"],
    inFilters: ["match_type", "priority_tier"],
    eqFilters: ["supplier"],
    defaultSort: { column: "product_name", dir: "asc" },
  },
};

const MAX_ROWS = 50_000;

/**
 * Turn an ExportFilters payload into one Supabase query and run it under RLS.
 * Returns the rows plus the resolved column list.
 */
export async function buildQuery(
  supabase: SupabaseClient,
  filters: ExportFilters,
): Promise<{ rows: Record<string, unknown>[]; columns: string[] }> {
  const config = DATASETS[filters.dataset];
  if (!config) throw new Error(`unknown dataset: ${filters.dataset}`);

  const columns =
    filters.columns && filters.columns.length > 0
      ? filters.columns.filter((c) => config.columns.includes(c))
      : config.columns;

  // Fetch `id` alongside the export columns for row links, but never expose it
  // as an export column.
  const selectCols = config.hasId ? ["id", ...columns] : columns;
  let query = supabase.from(config.source).select(selectCols.join(","));

  // Structured where clauses.
  for (const [key, value] of Object.entries(filters.where ?? {})) {
    if (value === null || value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      if (config.inFilters.includes(key) && value.length > 0) {
        query = query.in(key, value);
      }
    } else if (config.eqFilters.includes(key) || config.inFilters.includes(key)) {
      query = query.eq(key, value);
    }
  }

  // Date range.
  if (config.dateColumn) {
    if (filters.dateFrom) query = query.gte(config.dateColumn, filters.dateFrom);
    if (filters.dateTo) query = query.lte(config.dateColumn, filters.dateTo);
  }

  // Free-text search across the configured columns (OR of ilike).
  if (filters.search && config.searchColumns.length > 0) {
    const term = filters.search.replace(/[%,()]/g, "");
    const or = config.searchColumns
      .map((c) => `${c}.ilike.%${term}%`)
      .join(",");
    query = query.or(or);
  }

  const sort = filters.sort ?? config.defaultSort;
  if (columns.includes(sort.column)) {
    query = query.order(sort.column, { ascending: sort.dir === "asc" });
  }

  query = query.limit(MAX_ROWS);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return { rows: (data as unknown as Record<string, unknown>[]) ?? [], columns };
}
