-- ============================================================================
-- Phase 5 — performance hardening. Indexes for the hot query paths:
-- supplier lookup on re-upload, matching joins, coverage, and queue draining.
-- ============================================================================

-- KYS re-upload matches suppliers case-insensitively on legal_name.
create index if not exists idx_suppliers_legal_name_lower
  on suppliers (lower(legal_name));

create index if not exists idx_supplier_contacts_supplier
  on supplier_contacts (supplier_id);

create index if not exists idx_status_history_supplier
  on supplier_status_history (supplier_id);

create index if not exists idx_offered_products_supplier
  on supplier_offered_products (supplier_id);

-- Matching + coverage joins.
create index if not exists idx_matches_supplier on matches (supplier_id);
create index if not exists idx_matches_priority on matches (priority_product_id);
create index if not exists idx_matches_type on matches (match_type);

create index if not exists idx_actions_log_supplier on actions_log (supplier_id);

-- Queue drain: fetch pending jobs oldest-first.
create index if not exists idx_gemini_jobs_status_created
  on gemini_jobs (status, created_at);

create index if not exists idx_export_log_created on export_log (created_at desc);
