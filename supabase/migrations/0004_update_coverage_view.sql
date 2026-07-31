-- Update coverage_matrix to include all match-related columns for full-column exports.
create or replace view coverage_matrix
with (security_invoker = on) as
select
  pp.id as priority_product_id,
  pp.product_name,
  pp.priority_tier,
  pp.molecule,
  s.legal_name as supplier,
  m.match_type,
  m.dossier_status,
  m.price_fob,
  m.remarks,
  m.confidence,
  m.ai_reasoning,
  m.gemini_model_used
from priority_products pp
left join matches m on m.priority_product_id = pp.id
left join suppliers s on s.id = m.supplier_id;
