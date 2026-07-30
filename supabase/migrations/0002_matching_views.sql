-- ============================================================================
-- Phase 3/4 — reporting views for matches and cross-supplier coverage.
-- security_invoker = on so the querying user's RLS applies (Postgres 15+).
-- ============================================================================

-- Flat, export-friendly view of matches joined to product + supplier.
create or replace view match_export_view
with (security_invoker = on) as
select
  m.id,
  m.priority_product_id,
  m.supplier_offered_product_id,
  m.supplier_id,
  pp.product_name,
  pp.molecule,
  pp.priority_tier,
  s.legal_name as supplier,
  m.match_type,
  m.dossier_status,
  m.price_fob,
  m.remarks,
  m.confidence,
  m.ai_reasoning,
  m.gemini_model_used,
  m.created_at
from matches m
left join priority_products pp on pp.id = m.priority_product_id
left join suppliers s on s.id = m.supplier_id;

-- Cross-supplier coverage matrix (plan §4.3). One row per priority product ×
-- supplier match; priority products with no match still appear (left join).
create or replace view coverage_matrix
with (security_invoker = on) as
select
  pp.id as priority_product_id,
  pp.product_name,
  pp.priority_tier,
  pp.molecule,
  s.legal_name as supplier,
  m.match_type,
  m.dossier_status
from priority_products pp
left join matches m on m.priority_product_id = pp.id
left join suppliers s on s.id = m.supplier_id;
