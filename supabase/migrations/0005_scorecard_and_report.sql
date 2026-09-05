-- ============================================================================
-- Score card + per-supplier match report support (Phase 5)
-- Apply by pasting into the Supabase SQL editor (no CLI in this repo).
-- ============================================================================

-- Requested-pack column for priority products, needed by the HIMedLow
-- priority list ("SKU - Pack Presentation") and the match report's
-- "Requested Pack" column.
alter table priority_products add column if not exists pack_presentation text;

-- Add the scorecard job type to the queue.
alter table gemini_jobs drop constraint if exists gemini_jobs_job_type_check;
alter table gemini_jobs add constraint gemini_jobs_job_type_check
  check (job_type in ('kys_extraction','product_matching','scorecard_scoring'));

-- ---------------------------------------------------------------------------
-- SCORE CARD RUBRIC (fixed categories + weights, from the ADIUVO rubric)
-- ---------------------------------------------------------------------------
create table if not exists scorecard_categories (
  id uuid primary key default gen_random_uuid(),
  sort_order int not null,
  key text not null unique,
  label text not null,
  weight numeric not null,
  created_at timestamptz default now()
);

insert into scorecard_categories (sort_order, key, label, weight) values
  (1, 'regulatory_strength', 'Regulatory Strength (EU GMP, US FDA, WHO GMP, LATAM approvals)', 15),
  (2, 'product_portfolio_fit', 'Product Portfolio Fit (High/Medium/Low priority products)', 15),
  (3, 'manufacturing_capability', 'Manufacturing Capability (Own / CMO Facilities, dosage forms, capacity)', 15),
  (4, 'technical_regulatory_support', 'Technical & Regulatory Support (CTD, BE, Stability)', 10),
  (5, 'ca_latam_experience', 'Central America & LATAM Experience', 10),
  (6, 'export_turnover', 'Export Turnover (USD Million)', 10),
  (7, 'commercial_competitiveness', 'Commercial Competitiveness (MOQ, Lead Time, Payment Terms)', 10),
  (8, 'overall_quality_compliance', 'Overall quality, compliance history, financial stability, responsiveness', 5),
  (9, 'integration', 'Integration (F & D, API, CRO)', 10)
on conflict (key) do nothing;

create table if not exists supplier_scorecard_scores (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers(id) on delete cascade,
  category_id uuid not null references scorecard_categories(id) on delete cascade,
  score int check (score between 0 and 5),
  ai_suggested_score int check (ai_suggested_score between 0 and 5),
  ai_reasoning text,
  remarks text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz default now(),
  unique (supplier_id, category_id)
);

create index if not exists idx_scorecard_scores_supplier
  on supplier_scorecard_scores (supplier_id);

-- Weighted total + tier per supplier. Unscored categories count as 0, so the
-- total reflects the true (possibly partial) state of review at any time.
create or replace view supplier_scorecard_summary
  with (security_invoker = on) as
select
  s.supplier_id,
  sum(c.weight * coalesce(s.score, 0) / 5.0) as total_weighted_score,
  count(*) filter (where s.score is not null) as categories_scored,
  count(*) as categories_total,
  case
    when sum(c.weight * coalesce(s.score, 0) / 5.0) >= 45 then 'Strategic Partner'
    when sum(c.weight * coalesce(s.score, 0) / 5.0) >= 35 then 'Preferred'
    when sum(c.weight * coalesce(s.score, 0) / 5.0) >= 30 then 'Conditional approval'
    else 'Reject / re-evaluate'
  end as tier
from supplier_scorecard_scores s
join scorecard_categories c on c.id = s.category_id
group by s.supplier_id;

alter table scorecard_categories       enable row level security;
alter table supplier_scorecard_scores  enable row level security;

create policy "team read" on scorecard_categories
  for select using (is_team_member());
create policy "admin write" on scorecard_categories
  for all using (is_admin()) with check (is_admin());

create policy "team read" on supplier_scorecard_scores
  for select using (is_team_member());
create policy "admin write" on supplier_scorecard_scores
  for all using (is_admin()) with check (is_admin());
