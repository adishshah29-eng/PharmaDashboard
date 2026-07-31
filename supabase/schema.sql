-- ============================================================================
-- Consolidated schema for the Supplier KYS & Product Matching Platform.
-- Paste this whole file into the Supabase SQL editor and Run (once).
-- It is the concatenation of supabase/migrations/0001..0003, all idempotent.
-- ============================================================================

-- ============================================================================
-- Supplier KYS & Product Matching Platform — initial schema (Phase 1)
-- Auth: email + password (Supabase Auth). Roles: admin | viewer via profiles.
-- Apply with: supabase db push   (or paste into the SQL editor)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- PROFILES — the team allow-list. A row here == access; role drives read/write.
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'viewer' check (role in ('admin', 'viewer')),
  created_at timestamptz default now()
);

-- Helper: is the current user a team member (has a profile row)?
create or replace function is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;

-- Helper: is the current user an admin?
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------------------
-- SUPPLIERS (from KYS forms)
-- ---------------------------------------------------------------------------
create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  country text,
  status text check (status in ('prospect','in_negotiation','active','under_review')),
  evaluator text,
  evaluated_at date,
  year_incorporated text,
  website text,
  registered_address text,
  parent_company text,
  peps_flag boolean,
  product_categories text,
  manufacturing_type text,
  facilities_count int,
  facilities_cities text,
  export_countries text,
  turnover_global numeric,
  turnover_export numeric,
  turnover_domestic numeric,
  current_ca_distributor text,
  regulatory jsonb,
  technical jsonb,
  commercial jsonb,
  ethics jsonb,
  attachments jsonb,
  red_flags text,
  outstanding_info text,
  preliminary_recommendation text,
  source_file_path text,
  raw_extraction jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- SUPPLIER CONTACTS (Section B — one-to-many)
-- ---------------------------------------------------------------------------
create table if not exists supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  role text,
  name text,
  title text,
  email text,
  phone text
);

-- ---------------------------------------------------------------------------
-- STATUS HISTORY
-- ---------------------------------------------------------------------------
create table if not exists supplier_status_history (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  status text,
  changed_fields jsonb,
  source_file_path text,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- PRIORITY PRODUCT LIST
-- ---------------------------------------------------------------------------
create table if not exists priority_products (
  id uuid primary key default gen_random_uuid(),
  product_name text not null,
  molecule text,
  strength text,
  form text,
  priority_tier text check (priority_tier in ('high','medium','low')),
  prospective_suppliers text,
  action_taken text,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- SUPPLIER OFFERED PRODUCTS (raw)
-- ---------------------------------------------------------------------------
create table if not exists supplier_offered_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  product_name text,
  pharma_form text,
  pack_size text,
  composition text,
  reference_product text,
  be_reference_product text,
  moq text,
  batch_size text,
  source_file_path text,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- MATCHES (AI output — core of the system)
-- ---------------------------------------------------------------------------
create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  priority_product_id uuid references priority_products(id),
  supplier_offered_product_id uuid references supplier_offered_products(id),
  supplier_id uuid references suppliers(id),
  match_type text check (match_type in ('full','partial_component','none')),
  dossier_status text,
  price_fob text,
  remarks text,
  ai_reasoning text,
  confidence text,
  gemini_model_used text,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- ACTIONS LOG
-- ---------------------------------------------------------------------------
create table if not exists actions_log (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id),
  priority_product_id uuid references priority_products(id),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------------------
-- JOB QUEUE (rate-limit-safe Gemini processing)
-- ---------------------------------------------------------------------------
create table if not exists gemini_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text check (job_type in ('kys_extraction','product_matching')),
  status text check (status in ('pending','processing','done','failed')) default 'pending',
  input_ref jsonb,
  output jsonb,
  error text,
  attempts int default 0,
  created_at timestamptz default now(),
  processed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- EXPORT AUDIT (who exported what, with which filters)
-- ---------------------------------------------------------------------------
create table if not exists export_log (
  id uuid primary key default gen_random_uuid(),
  exported_by uuid references auth.users(id),
  dataset text,
  format text,
  filters jsonb,
  row_count int,
  created_at timestamptz default now()
);

-- ============================================================================
-- ROW-LEVEL SECURITY
-- Baseline: team members read; admins write. profiles is self-readable.
-- ============================================================================
alter table profiles                  enable row level security;
alter table suppliers                 enable row level security;
alter table supplier_contacts         enable row level security;
alter table supplier_status_history   enable row level security;
alter table priority_products         enable row level security;
alter table supplier_offered_products enable row level security;
alter table matches                   enable row level security;
alter table actions_log               enable row level security;
alter table gemini_jobs               enable row level security;
alter table export_log                enable row level security;

-- profiles: a user can read their own profile; admins can read/write all.
create policy "own profile readable" on profiles
  for select using (id = auth.uid() or is_admin());
create policy "admins manage profiles" on profiles
  for all using (is_admin()) with check (is_admin());

-- Reusable team-read + admin-write on each data table.
do $$
declare t text;
begin
  foreach t in array array[
    'suppliers','supplier_contacts','supplier_status_history',
    'priority_products','supplier_offered_products','matches',
    'actions_log','gemini_jobs'
  ]
  loop
    execute format('create policy "team read" on %I for select using (is_team_member());', t);
    execute format('create policy "admin write" on %I for all using (is_admin()) with check (is_admin());', t);
  end loop;
end $$;

-- export_log: any team member may write their own audit row and read the log.
create policy "team read export_log" on export_log
  for select using (is_team_member());
create policy "team insert own export_log" on export_log
  for insert with check (exported_by = auth.uid());

-- ============================================================================
-- STORAGE BUCKETS (private) for uploaded source documents
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('kys-documents', 'kys-documents', false),
       ('product-lists', 'product-lists', false)
on conflict (id) do nothing;

-- Team members can read; team members can upload into their own folder
-- (path prefix = their user id). Objects are never public.
create policy "team read source docs" on storage.objects
  for select using (
    bucket_id in ('kys-documents','product-lists') and is_team_member()
  );

create policy "team upload own source docs" on storage.objects
  for insert with check (
    bucket_id in ('kys-documents','product-lists')
    and is_team_member()
    and (storage.foldername(name))[1] = auth.uid()::text
  );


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
- -   U p d a t e   c o v e r a g e _ m a t r i x   t o   i n c l u d e   a l l   m a t c h - r e l a t e d   c o l u m n s   f o r   f u l l - c o l u m n   e x p o r t s .  
 c r e a t e   o r   r e p l a c e   v i e w   c o v e r a g e _ m a t r i x  
 w i t h   ( s e c u r i t y _ i n v o k e r   =   o n )   a s  
 s e l e c t  
     p p . i d   a s   p r i o r i t y _ p r o d u c t _ i d ,  
     p p . p r o d u c t _ n a m e ,  
     p p . p r i o r i t y _ t i e r ,  
     p p . m o l e c u l e ,  
     s . l e g a l _ n a m e   a s   s u p p l i e r ,  
     m . m a t c h _ t y p e ,  
     m . d o s s i e r _ s t a t u s ,  
     m . p r i c e _ f o b ,  
     m . r e m a r k s ,  
     m . c o n f i d e n c e ,  
     m . a i _ r e a s o n i n g ,  
     m . g e m i n i _ m o d e l _ u s e d  
 f r o m   p r i o r i t y _ p r o d u c t s   p p  
 l e f t   j o i n   m a t c h e s   m   o n   m . p r i o r i t y _ p r o d u c t _ i d   =   p p . i d  
 l e f t   j o i n   s u p p l i e r s   s   o n   s . i d   =   m . s u p p l i e r _ i d ;  
 