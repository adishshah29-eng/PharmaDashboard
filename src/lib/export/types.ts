export type ExportDataset =
  | "suppliers"
  | "matches"
  | "coverage"
  | "offered_products"
  | "supplier_contacts"
  | "priority_products";

export type ExportFormat = "csv" | "xlsx";

/**
 * One filter model, shared by the on-screen table and the export endpoint, so
 * the file always matches what the user is looking at (plan §5.2).
 */
export interface ExportFilters {
  dataset: ExportDataset;
  where?: Record<string, string | string[] | boolean | null>;
  dateFrom?: string; // ISO date, inclusive, on created_at
  dateTo?: string; // ISO date, inclusive, on created_at
  search?: string; // free-text search box
  sort?: { column: string; dir: "asc" | "desc" };
  columns?: string[]; // optional column subset
}

export interface ExportRequest extends ExportFilters {
  format: ExportFormat;
}
