// Shared row/shape types for the KYS platform.

export type Role = "admin" | "viewer";

export type SupplierStatus =
  | "prospect"
  | "in_negotiation"
  | "active"
  | "under_review";

export type MatchType = "full" | "partial_component" | "none";

export type JobType = "kys_extraction" | "product_matching" | "scorecard_scoring";
export type JobStatus = "pending" | "processing" | "done" | "failed";

export interface Profile {
  id: string;
  full_name: string | null;
  role: Role;
  created_at: string;
}

export interface Supplier {
  id: string;
  legal_name: string;
  country: string | null;
  status: SupplierStatus | null;
  evaluator: string | null;
  evaluated_at: string | null;
  year_incorporated: string | null;
  website: string | null;
  registered_address: string | null;
  parent_company: string | null;
  peps_flag: boolean | null;
  product_categories: string | null;
  manufacturing_type: string | null;
  facilities_count: number | null;
  facilities_cities: string | null;
  export_countries: string | null;
  turnover_global: number | null;
  turnover_export: number | null;
  turnover_domestic: number | null;
  current_ca_distributor: string | null;
  regulatory: Record<string, unknown> | null;
  technical: Record<string, unknown> | null;
  commercial: Record<string, unknown> | null;
  ethics: Record<string, unknown> | null;
  attachments: Record<string, unknown> | null;
  red_flags: string | null;
  outstanding_info: string | null;
  preliminary_recommendation: string | null;
  source_file_path: string | null;
  raw_extraction: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierContact {
  id: string;
  supplier_id: string;
  role: string | null;
  name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
}

export interface PriorityProduct {
  id: string;
  product_name: string;
  molecule: string | null;
  strength: string | null;
  form: string | null;
  pack_presentation: string | null;
  priority_tier: "high" | "medium" | "low" | null;
  prospective_suppliers: string | null;
  action_taken: string | null;
  created_at: string;
}

export interface SupplierOfferedProduct {
  id: string;
  supplier_id: string;
  product_name: string | null;
  pharma_form: string | null;
  pack_size: string | null;
  composition: string | null;
  reference_product: string | null;
  be_reference_product: string | null;
  moq: string | null;
  batch_size: string | null;
  source_file_path: string | null;
  created_at: string;
}

export interface MatchRow {
  id: string;
  priority_product_id: string | null;
  supplier_offered_product_id: string | null;
  supplier_id: string | null;
  match_type: MatchType | null;
  dossier_status: string | null;
  price_fob: string | null;
  remarks: string | null;
  ai_reasoning: string | null;
  confidence: string | null;
  gemini_model_used: string | null;
  created_at: string;
}

export interface ScorecardCategory {
  id: string;
  sort_order: number;
  key: string;
  label: string;
  weight: number;
}

export interface SupplierScorecardScore {
  id: string;
  supplier_id: string;
  category_id: string;
  score: number | null;
  ai_suggested_score: number | null;
  ai_reasoning: string | null;
  remarks: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface SupplierScorecardSummary {
  supplier_id: string;
  total_weighted_score: number;
  categories_scored: number;
  categories_total: number;
  tier: string;
}

export interface GeminiJob {
  id: string;
  job_type: JobType;
  status: JobStatus;
  input_ref: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  error: string | null;
  attempts: number;
  created_at: string;
  processed_at: string | null;
}
