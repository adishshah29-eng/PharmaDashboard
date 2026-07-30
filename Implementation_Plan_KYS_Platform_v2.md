# Implementation Plan (v2) — Supplier KYS & Product Matching Platform
**Stack:** Next.js · Supabase (Postgres + Auth + Storage) · Gemini API (free tier)

> **What changed in v2**
> 1. **Authentication simplified** — plain **email + password** only (Supabase Auth). No magic links, no OAuth, no OTP, nothing fancy. A person is either an `admin` or a `viewer`.
> 2. **New feature: Filtered Data Export** — any table view (suppliers, matches, coverage) can be filtered in the UI and exported to **CSV or Excel**, respecting the exact filters on screen. Full section added (§5) and wired into the workflows, schema notes, and build phases.

---

## 1. Critical Constraints to Design Around (read this first)

Before any architecture, two hard facts from the Gemini free tier change how this must be built:

1. **Pro models are not on the free tier.** As of 2026, the free tier only serves **Gemini Flash and Flash-Lite** models — Gemini Pro requires billing. Your matching logic (combo-drug detection, salt/spelling variants, dossier judgment) needs to be validated on Flash, not assumed to work like Pro.
2. **Free tier data usage.** On the free tier, Google may use submitted prompts/data to improve their products (no data-privacy guarantee, unlike the paid tier). Your KYS forms contain confidential pharma commercial terms, contact details, and compliance data. **This is a real decision point, not a technicality** — you should explicitly decide (and I'd recommend documenting the decision) whether KYS/supplier data going through the free tier is acceptable, or whether at least that specific call should later move to a low-cost paid tier once volume justifies it. Everything below still works either way — it's a config change, not an architecture change.
3. **Rate limits are tight for a real workflow:** roughly 15 requests/minute and ~1,500 requests/day on Flash. For your volume (tens of suppliers/month) this is more than enough — but the *architecture* must never call Gemini directly from the browser or in a tight loop; it needs a queue.

---

## 2. High-Level Architecture

```
┌─────────────┐      ┌──────────────────┐      ┌─────────────────┐
│  Next.js UI │─────▶│  Next.js API /   │─────▶│  Gemini API      │
│  (dashboard,│      │  Server Actions  │      │  (Flash model)   │
│  upload,    │◀─────│  (queue + logic) │◀─────│                  │
│  review,    │      │                  │      └─────────────────┘
│  EXPORT)    │      │  + Export routes │
└─────────────┘      └──────────────────┘
                               │
                               ▼
                      ┌──────────────────┐
                      │  Supabase         │
                      │  - Postgres (data)│
                      │  - Storage (files)│
                      │  - Auth (email/pw)│
                      └──────────────────┘
```

- **Next.js** — single app, using the App Router. Server Actions / Route Handlers do all Gemini calls (never client-side — keeps your API key server-only and lets you control rate limiting centrally).
- **Supabase Postgres** — the single source of truth (suppliers, products, matches, actions).
- **Supabase Storage** — stores the original uploaded KYS docx/xlsx files (so you can always re-process or audit against the source document).
- **Supabase Auth** — **simple email + password login only** (see §3). A `role` column drives `admin` vs `viewer`.
- **A job queue table** (not a separate service) — since free-tier rate limits mean requests can't always fire immediately, we queue them in Postgres and process with a lightweight worker/cron rather than external infra like Redis.
- **Export layer** — server-side export endpoints that take the same filter parameters the dashboard uses, run one query, and stream back a CSV or XLSX file (see §5).

---

## 3. Authentication — Simple Email + Password (revised)

**Design goal: the least amount of auth possible that still keeps the data private to your team.** No magic links, no OAuth providers, no OTP, no password-reset email flows to build in v1.

### 3.1 How it works
- Supabase Auth is configured with **only the Email provider**, using **password sign-in**. In the Supabase dashboard: disable magic-link / OTP, disable all third-party OAuth providers, and (for an internal tool) turn **off public sign-up** so random people can't register.
- **Accounts are created by an admin**, not self-service. Two easy options — pick one:
  1. **Supabase dashboard** — Authentication → Users → "Add user", type the email + a temporary password, hand it to the teammate. Simplest; zero code.
  2. **A tiny in-app "Add user" form** (admin-only) that calls `supabase.auth.admin.createUser()` from a server action with the service-role key. Slightly more work, but keeps everything inside your dashboard.
- Login screen is a single form: **email + password → sign in.** That's it.

> **"Username" instead of email?** Supabase Auth is built around email as the identifier, so pure username/password would mean maintaining a `username → email` lookup and is *more* work, not less. To honour "no fancy thing," we use **email + password** as the login. If you specifically want a display *username* (e.g. "Rekha" shown in the corner instead of the email), that's just a `full_name` text column on the profile — cosmetic, not a second login system.

### 3.2 Roles (kept minimal)
A single `profiles` table mirrors `auth.users` and carries the role:

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'viewer' check (role in ('admin','viewer')),
  created_at timestamptz default now()
);
```

- **`admin`** — can upload files, edit records, add users, and export.
- **`viewer`** — can view and export, but not upload or edit.
- A row here *is* the allow-list: if you don't have a `profiles` row, you can't see data (enforced by RLS below). This replaces the separate `team_members` table from v1 — one table, one job.

### 3.3 Row-Level Security (unchanged in spirit, simpler in wiring)
Enable RLS on every data table. Baseline policy = "must be a signed-in user who has a `profiles` row":

```sql
-- reusable helper
create or replace function is_team_member() returns boolean
language sql stable as $$
  select exists (select 1 from profiles where id = auth.uid());
$$;

-- example on suppliers (repeat pattern on each table)
alter table suppliers enable row level security;

create policy "team can read"   on suppliers for select using ( is_team_member() );
create policy "admins can write" on suppliers for all
  using ( exists (select 1 from profiles where id = auth.uid() and role = 'admin') )
  with check ( exists (select 1 from profiles where id = auth.uid() and role = 'admin') );
```

That's the whole auth story: email/password in, role decides read-vs-write, RLS enforces it at the database.

---

## 4. Database Schema (Supabase / Postgres)

Same core schema as v1. Changes: `team_members` → `profiles` (see §3.2), and `actions_log.created_by` / `raw_extraction` etc. unchanged.

```sql
-- ===== SUPPLIERS (from KYS forms) =====
create table suppliers (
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
  -- Section C: Manufacturing
  product_categories text,
  manufacturing_type text,
  facilities_count int,
  facilities_cities text,
  export_countries text,
  turnover_global numeric,
  turnover_export numeric,
  turnover_domestic numeric,
  current_ca_distributor text,
  -- Section D: Regulatory (store as jsonb - many Y/N + detail pairs)
  regulatory jsonb,        -- {gmp_valid: true, gmp_detail: "...", who_pq: false, ...}
  -- Section E: Technical docs
  technical jsonb,         -- {ctd_format: true, be_studies: true, stability_ivb: false, ...}
  -- Section F: Commercial terms
  commercial jsonb,        -- {model: "...", incoterms: "...", payment_terms: "...", ...}
  -- Section G: Ethics/sanctions
  ethics jsonb,            -- {sanctions_match: false, anti_bribery_policy: true, ...}
  -- Section H: Attachments (store storage paths)
  attachments jsonb,       -- {gmp_cert: "storage/path.pdf", cpp: "storage/path.pdf", ...}
  -- Section I: Internal assessment
  red_flags text,
  outstanding_info text,
  preliminary_recommendation text,
  source_file_path text,   -- original KYS docx in Supabase Storage
  raw_extraction jsonb,    -- full Gemini JSON output, kept for audit
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ===== SUPPLIER CONTACTS (Section B — one-to-many) =====
create table supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  role text,               -- 'commercial','regulatory','director','signatory'
  name text,
  title text,
  email text,
  phone text
);

-- ===== STATUS HISTORY (so KYS updates don't overwrite silently) =====
create table supplier_status_history (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  status text,
  changed_fields jsonb,    -- diff of what changed vs previous version
  source_file_path text,
  created_at timestamptz default now()
);

-- ===== YOUR PRIORITY PRODUCT LIST =====
create table priority_products (
  id uuid primary key default gen_random_uuid(),
  product_name text not null,      -- e.g. "Dapagliflozin 10mg + Metformin 1000mg XR"
  molecule text,                   -- normalized, e.g. "Dapagliflozin+Metformin"
  strength text,
  form text,
  priority_tier text check (priority_tier in ('high','medium','low')),
  prospective_suppliers text,      -- free text, as in your current doc
  action_taken text,
  created_at timestamptz default now()
);

-- ===== SUPPLIER'S OFFERED PRODUCTS (raw, as they send it) =====
create table supplier_offered_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id) on delete cascade,
  product_name text,
  pharma_form text,
  pack_size text,
  composition text,
  reference_product text,          -- RLD reference
  be_reference_product text,
  moq text,
  batch_size text,
  source_file_path text,
  created_at timestamptz default now()
);

-- ===== MATCHES (the AI's output — this is the core of the whole system) =====
create table matches (
  id uuid primary key default gen_random_uuid(),
  priority_product_id uuid references priority_products(id),
  supplier_offered_product_id uuid references supplier_offered_products(id),
  supplier_id uuid references suppliers(id),
  match_type text check (match_type in ('full','partial_component','none')),
  dossier_status text,
  price_fob text,
  remarks text,
  ai_reasoning text,        -- WHY Gemini called it this way — critical for audit
  confidence text,          -- e.g. 'high'/'medium'/'low' as self-reported by the model
  gemini_model_used text,
  created_at timestamptz default now()
);

-- ===== ACTIONS LOG (status/follow-up tracking) =====
create table actions_log (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references suppliers(id),
  priority_product_id uuid references priority_products(id),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);

-- ===== JOB QUEUE (for rate-limit-safe Gemini processing) =====
create table gemini_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text check (job_type in ('kys_extraction','product_matching')),
  status text check (status in ('pending','processing','done','failed')) default 'pending',
  input_ref jsonb,          -- pointers to source file(s)/supplier id
  output jsonb,
  error text,
  attempts int default 0,
  created_at timestamptz default now(),
  processed_at timestamptz
);

-- ===== EXPORT AUDIT (optional but recommended — who exported what) =====
create table export_log (
  id uuid primary key default gen_random_uuid(),
  exported_by uuid references auth.users(id),
  dataset text,             -- 'suppliers' | 'matches' | 'coverage' | 'offered_products'
  format text,              -- 'csv' | 'xlsx'
  filters jsonb,            -- the exact filter payload used
  row_count int,
  created_at timestamptz default now()
);
```

Row-Level Security: enable RLS on all tables (see §3.3). `profiles` is the allow-list.

---

## 5. Filtered Data Export (NEW)

**Goal:** from any list view, the user narrows the data with filters, sees the filtered rows on screen, then clicks **Export** and gets a **CSV or Excel** file containing exactly those filtered rows — nothing more, nothing less.

### 5.1 What can be exported
Four datasets, each with its own sensible filter set:

| Dataset | Typical filters | Example columns in export |
|---|---|---|
| **Suppliers** | country, status, evaluator, GMP-valid (Y/N), WHO-PQ (Y/N), red-flags present, date range | legal_name, country, status, turnover_export, gmp_valid, evaluated_at … |
| **Matches** | match_type (full/partial/none), supplier, priority tier, dossier status, confidence | product_name, supplier, match_type, dossier_status, price_fob, ai_reasoning … |
| **Coverage matrix** | priority tier, "uncovered only" toggle, supplier | product_name, tier, covered_by_count, best_match_type … |
| **Offered products** | supplier, form, has BE reference (Y/N) | supplier, product_name, composition, moq, batch_size … |

### 5.2 One filter model, shared by the table and the export
The key design rule: **the export uses the same filter object as the on-screen table.** The table and the export button both post the same JSON, so the file always matches what the user is looking at.

```ts
// shared type used by both the list query and the export route
type ExportFilters = {
  dataset: 'suppliers' | 'matches' | 'coverage' | 'offered_products';
  where: Record<string, string | string[] | boolean | null>; // e.g. { country: 'India', status: ['active','under_review'] }
  dateFrom?: string;   // ISO date
  dateTo?: string;     // ISO date
  search?: string;     // free-text search box
  sort?: { column: string; dir: 'asc' | 'desc' };
  columns?: string[];  // optional: let the user choose which columns to include
};
```

### 5.3 Server-side export endpoint
Export runs **on the server**, not in the browser, so RLS applies, the API key/service logic stays server-side, and large result sets don't choke the client.

```
POST /api/export
  body: ExportFilters + { format: 'csv' | 'xlsx' }
  →  builds ONE Supabase query from `filters`
  →  streams file back with Content-Disposition: attachment
```

Implementation sketch:

```ts
// app/api/export/route.ts  (Route Handler, server-only)
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase-server';
import { buildQuery } from '@/lib/export/query';      // turns ExportFilters -> supabase query
import { toCsv } from '@/lib/export/csv';             // rows -> CSV string
import { toXlsx } from '@/lib/export/xlsx';           // rows -> XLSX buffer (exceljs)

export async function POST(req: NextRequest) {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await req.json();                       // { ...ExportFilters, format }
  const { rows, columns } = await buildQuery(supabase, body); // RLS-filtered rows

  // audit
  await supabase.from('export_log').insert({
    exported_by: user.id, dataset: body.dataset,
    format: body.format, filters: body, row_count: rows.length,
  });

  if (body.format === 'xlsx') {
    const buf = await toXlsx(rows, columns);
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${body.dataset}-${Date.now()}.xlsx"`,
      },
    });
  }

  const csv = toCsv(rows, columns);
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${body.dataset}-${Date.now()}.csv"`,
    },
  });
}
```

- **CSV**: hand-rolled or via a tiny helper (`papaparse`'s `unparse`, or a 20-line writer). Escape quotes/commas/newlines; prepend a UTF-8 BOM so Excel opens accented pharma names correctly.
- **XLSX**: use **`exceljs`** (pure JS, no native build) — lets you set a header row, freeze the top row, auto-size columns, and format dates/numbers. `xlsx`/SheetJS is an alternative but `exceljs` gives nicer formatting control.
- **`buildQuery`** is the one place that maps a `dataset` + `where`/date/search into a Supabase `select().eq()/.in()/.gte()/.ilike()` chain. For the **coverage** dataset it selects from the `coverage_matrix` view (§6.3) instead of a base table.

### 5.4 UI
- Every list page (Suppliers, Matches, Coverage, Offered Products) has a **filter bar** (dropdowns + date range + search box) and an **Export ▾** button offering **CSV** / **Excel**.
- Clicking Export posts the current filter state to `/api/export` and triggers a file download. A small spinner while the file builds; a toast if zero rows match.
- Optional niceties (fast follow, not v1-blocking): a **column picker** (`columns` in the filter type) and "export selected rows only" via checkboxes.

### 5.5 Guardrails
- **RLS still applies** — a `viewer` can only export rows they can read; nothing leaks.
- **Row cap** — cap a single export (e.g. 50k rows) to protect memory; for your data volume this is never hit, but it stops accidents.
- **Audit** — every export writes an `export_log` row (who, which dataset, which filters, how many rows). Useful given the data is commercially sensitive.

---

## 6. Core Workflows

### 6.1 KYS Intake
1. User uploads KYS `.docx` via the Next.js UI → file goes to Supabase Storage.
2. A row is inserted into `gemini_jobs` (`job_type = 'kys_extraction'`).
3. Worker picks up the job, extracts text from the docx (using a library like `mammoth` server-side), sends it to Gemini Flash with a prompt that returns **strict JSON** matching the `suppliers` schema above.
4. Response is parsed and validated (schema check before insert — reject/flag if Gemini's JSON doesn't match expected shape).
5. If the supplier already exists (match on `legal_name`): insert a `supplier_status_history` row capturing the diff, then update `suppliers`. If new: insert fresh row.
6. Original file path + raw Gemini output are kept for audit (`source_file_path`, `raw_extraction`).

### 6.2 Product Matching
1. User uploads a supplier's product/quotation list (`.xlsx`) → parsed into `supplier_offered_products` rows (structured extraction, same Gemini-JSON pattern, since it's mostly tabular so this step is close to deterministic).
2. A `gemini_jobs` row (`job_type = 'product_matching'`) is created, referencing that supplier + the current `priority_products` table.
3. Worker sends Gemini: (a) the full priority list (molecule, strength, form, tier) and (b) this supplier's offered products, with a prompt that mirrors the logic in your Centaur grid — explicitly instructing it to distinguish Full Match / Partial-Component-only / No Match, to flag salt/spelling variants, and to return reasoning per match.
4. Results parsed into `matches` rows, linked to both the `priority_products` and `supplier_offered_products` tables.
5. Dashboard renders this instantly as the two-tab (Full / Partial) view + summary counts — same shape as your existing Centaur Match Grid, just generated automatically per supplier now.

### 6.3 Cross-Supplier Matrix
- Pure SQL/query over the `matches` table — no Gemini call needed here. A view like:
```sql
create view coverage_matrix as
select pp.product_name, pp.priority_tier, s.legal_name as supplier,
       m.match_type, m.dossier_status
from priority_products pp
left join matches m on m.priority_product_id = pp.id
left join suppliers s on s.id = m.supplier_id;
```
- Dashboard pivots this into the heatmap and the "still uncovered" gap list.
- **This view is also a first-class export target** (§5.1) — "give me every uncovered high-tier product as Excel" is one filter + one click.

### 6.4 Worker / Queue Processing (handling free-tier rate limits)
- A scheduled route (`/api/cron/process-jobs`, triggered by Vercel Cron or a simple `setInterval` if self-hosted) picks up pending `gemini_jobs`, processes them **one at a time with a small delay** between calls (e.g., every 5–10 seconds), well under the ~15 requests/minute ceiling.
- On a 429 (rate limit) response: mark job `failed` with a backoff, retry automatically after a delay, increment `attempts`, cap retries (e.g., 5) before flagging for manual look.
- This queue approach means your team can upload 10 supplier files back-to-back without anything breaking — they just process in order over the next few minutes.

---

## 7. Gemini Integration Specifics

- **Model:** Gemini Flash (or current equivalent) for both extraction and matching — free tier gives access to Flash/Flash-Lite. Recommend testing Flash-Lite for the simple tabular extraction (product lists) to conserve quota, and Flash for the matching-with-reasoning step, since that needs more judgment.
- **Structured output:** use Gemini's JSON mode / response schema feature so outputs are enforced to valid JSON matching your table shape — avoids fragile regex-parsing of free text.
- **Prompting for matching:** the prompt should explicitly encode the three-bucket logic your own Centaur grid already demonstrated works (Full / Partial-component / None), ask for a one-line `ai_reasoning`, and instruct it to treat combination products and single-API products as distinct unless every active ingredient + strength aligns.
- **Caching:** since the priority list (166 products) is reused on every matching call, structure prompts so the priority list is the "cached"/static portion — even without paid context caching, keeping this content byte-identical across calls reduces variability in results and keeps prompts simple to test.

---

## 8. Build Phases

**Phase 1 — Foundation (week 1)**
- Next.js app scaffold, Supabase project + schema above.
- **Auth: email + password only** — Email provider on, everything else off, public sign-up off, `profiles` table + RLS helper (§3).
- Basic file upload UI (KYS docx, product list xlsx) → Supabase Storage.

**Phase 2 — KYS Extraction (week 2)**
- Gemini prompt + JSON schema for KYS → `suppliers` table.
- Validation layer + status-history diffing.
- Supplier list/detail view in dashboard **with filter bar + Export button** (first use of §5).

**Phase 3 — Product Matching (week 3)**
- Product list ingestion (xlsx parsing).
- Gemini matching prompt, tested against your existing Centaur grid as ground truth (does it reproduce 6 Full / 2 Partial / 169 None?).
- Match results view (mirrors your two-tab format) **+ filtered export**.

**Phase 4 — Cross-Supplier Dashboard + Export polish (week 4)**
- Coverage matrix view/heatmap + gap list (uncovered priority products), **exportable**.
- Actions log / follow-up tracker.
- Export enhancements: column picker, XLSX formatting, `export_log` audit surfaced to admins.

**Phase 5 — Hardening**
- Job queue + rate-limit handling, retry logic.
- RLS policies, role-based access (`admin`/`viewer`) verified end-to-end, including that `viewer` exports are read-only and RLS-bounded.
- Decide on free vs. paid tier for confidential data (per Section 1).

---

## 9. Open Decisions Before Building

1. **Free tier data policy** — acceptable for KYS/supplier data, or should that call path be paid-tier only from day one?
2. **Re-matching on priority list changes** — when you edit `priority_products`, should all existing suppliers auto-rematch, or only new uploads?
3. **Molecule normalization** — rely purely on Gemini's judgment, or maintain a small internal synonym table (e.g., "Bilastina" = "Bilastine") that gets checked before calling the AI, to reduce variance on repeat runs?
4. **Password resets** — v1 assumes admins set/reset passwords manually (dashboard or the admin "Add user" form). If you later want self-service "forgot password" email, that's a small add-on, not a redesign.
5. **Export defaults** — default export format (CSV vs Excel), and whether viewers may export at all or only admins.

---

*v2 supersedes v1. Ready to start scaffolding the Next.js + Supabase project (Phase 1: email/password auth + schema + upload), or to validate the matching prompt against your Centaur data first as a lower-effort sanity check.*
