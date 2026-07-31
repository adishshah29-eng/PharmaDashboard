# Super Context

Deep, comprehensive context on this codebase — for a new engineer or a fresh
AI session picking this up cold, with no memory of how it was built. Read
this before touching code. It's meant to be edited by hand as the project
evolves; keep it in sync with reality, not with the original plan.

For a quick "what's the current status" read [`HANDOFF.md`](./HANDOFF.md)
instead. For "what needs fixing" read [`NEXT_STEPS.md`](./NEXT_STEPS.md).
This file is for "how does this thing actually work and why."

---

## 1. What this is, in one paragraph

An internal Next.js + Supabase dashboard for a pharma company (internal
assessments in the source data are attributed to "ADIUVO," the evaluating
organization) to (a) vet and track prospective generic-drug suppliers
through a Know-Your-Supplier (KYS) process, and (b) match each supplier's
offered products against the company's own priority-product list — which
products can this supplier actually provide, at what confidence, with what
regulatory/commercial detail — surfaced as both a per-supplier view and a
cross-supplier coverage heatmap. Everything is exportable (CSV/XLSX) with
filters, since the end output most people actually want is a spreadsheet
they can forward.

## 2. Stack & why

- **Next.js 15 (App Router), React 19, TypeScript, Tailwind.** Server
  Components + Server Actions throughout — there is no separate API layer
  for CRUD; mutations are `"use server"` functions colocated with the pages
  that call them (e.g. `src/app/dashboard/suppliers/[id]/actions.ts`).
- **Supabase (Postgres + Auth + Storage).** Single source of truth. RLS does
  all authorization — there is no app-level permission-checking middleware
  beyond `isAdmin()` calls, which are a convenience wrapper *in addition to*
  RLS, not instead of it. Every table has RLS enabled; assume broken access
  control if you add a table without policies.
- **Google Gemini (`@google/generative-ai`)**, free tier by default. Chosen
  over other LLMs deliberately — see
  [`Implementation_Plan_KYS_Platform_v2.md`](./Implementation_Plan_KYS_Platform_v2.md)
  §1 for the free-tier rate-limit/data-retention tradeoffs that shaped the
  job-queue architecture (never call Gemini directly from the browser or in
  a tight loop).
- **xlsx reads via SheetJS (`xlsx` npm package), xlsx writes via
  `exceljs`.** These are deliberately different libraries for read vs.
  write: `exceljs` cannot read files containing Excel Tables (crashes) —
  real KYS/product spreadsheets people export from Excel commonly have
  these — so reads go through SheetJS (`src/lib/xlsx-read.ts`), array mode,
  to survive them. Writes (export files we generate ourselves) still use
  `exceljs` for its nicer formatting API (frozen headers, column widths).
  Don't "simplify" this to one library without checking both directions
  still work on a Table-containing file.

## 3. Repo layout

```
src/
  app/
    login/                     — email+password login page + server action
    dashboard/
      layout.tsx                — nav shell, loads the signed-in user's profile/role
      page.tsx                  — dashboard home (card grid)
      suppliers/                — list (filtered, curated columns) + [id] detail
      matches/                  — cross-supplier match list, filtered + exportable
      coverage/                 — product × supplier heatmap + gap list
      priority/                 — priority-product management (add / bulk import)
      upload/                   — single KYS .docx upload → extraction job
      import/                   — bulk KYS Database .xlsx → direct import (admin)
      jobs/                     — job-queue status + manual "Process pending" (admin)
      exports/                  — export audit log (admin)
    api/
      export/route.ts           — POST: filters in, CSV/XLSX file out
      cron/process-jobs/route.ts — GET: drains the Gemini job queue (cron target)
  components/
    export-button.tsx           — shared filter→export UI, column picker
  lib/
    supabase/                   — client.ts (browser), server.ts (RSC/actions,
                                   + createAdminClient() for service-role), middleware.ts
    gemini/
      client.ts                 — generateJson(): Gemini call + JSON-schema enforcement
      kys.ts                    — KYS extraction prompt + zod validation
      matching.ts                — product matching prompt + zod validation
    jobs.ts                     — the job queue: enqueue, process, retry/backoff
    xlsx-read.ts                — SheetJS array-mode reader (table-safe)
    xlsx.ts                     — fuzzy-header parsers: offered products, priority products
    kys-import.ts               — the bulk KYS-Database-spreadsheet parser (A–I sections)
    docx.ts                     — mammoth-based .docx → text
    export/
      query.ts                  — DATASETS config + buildQuery() (see §6)
      csv.ts / xlsx.ts / format.ts — file writers + jsonb-to-readable-text flattening
      types.ts                  — ExportFilters/ExportDataset/ExportFormat
    auth.ts                     — getProfile() / isAdmin() convenience wrappers
    types.ts                    — hand-written row types mirroring the DB schema
supabase/
  migrations/0001_init.sql       — full schema, RLS, storage buckets
  migrations/0002_matching_views.sql — match_export_view, coverage_matrix
  migrations/0003_indexes.sql    — perf indexes
  schema.sql                     — all three migrations concatenated, idempotent,
                                    for one-paste setup in the SQL editor
  seed_admin.sql                 — grant an existing auth user the admin role
```

## 4. Data model — the real shape, not the abstract plan

Core tables (`suppliers`, `supplier_contacts`, `supplier_status_history`,
`priority_products`, `supplier_offered_products`, `matches`, `actions_log`,
`gemini_jobs`, `export_log`) plus `profiles` (auth/role). Full DDL is
`supabase/migrations/0001_init.sql` — read it, it's the ground truth, not
this summary.

Things worth knowing that aren't obvious from the column list:

- **`suppliers` has five `jsonb` "detail group" columns**: `regulatory`,
  `technical`, `commercial`, `ethics`, `attachments`. Each holds a flat
  object of `{snake_case_question: answer_text}` pairs — this mirrors the
  A–I section structure of the source KYS spreadsheets (sections D, E, F, G,
  H respectively). There is no fixed schema for the *keys* inside these
  objects — they come from whatever the source spreadsheet's column headers
  slugify to (see `kys-import.ts` `slug()`). Don't assume a specific key
  exists; render/export defensively.
- **Two independent pathways write to `suppliers`, and they behave
  differently:**
  1. `src/lib/jobs.ts` `processKysExtraction` — triggered by uploading a
     single supplier's `.docx` via `/dashboard/upload`. Runs through
     Gemini, validates with zod, and **does** log a diff to
     `supplier_status_history` on update.
  2. `src/app/dashboard/import/actions.ts` `importKysDatabase` — triggered
     by uploading a full KYS Database `.xlsx` via `/dashboard/import`. Pure
     deterministic parsing (`kys-import.ts`), no Gemini, and currently
     **does not** log to `supplier_status_history` (tracked in
     `NEXT_STEPS.md` P1). Both match existing suppliers on
     case-insensitive `legal_name`.
- **`matches` only ever stores `full` and `partial_component` rows.** The
  schema's `match_type` check constraint also allows `'none'`, but the
  matching prompt (`src/lib/gemini/matching.ts`) is explicitly instructed to
  omit `none` matches entirely — "uncovered" is represented by *absence*, not
  by a stored row. This is why `coverage_matrix` (§5) is a `left join`, not
  an `inner join` — it's what makes uncovered priority products show up at
  all.
- **`gemini_jobs` is a generic queue**, not KYS/matching-specific in shape —
  `job_type` discriminates (`kys_extraction` | `product_matching`),
  `input_ref` carries whatever payload that job type needs (a storage path
  for extraction, a `supplier_id` for matching). If you add a third Gemini-
  backed operation, extend this enum + the `switch` in `jobs.ts`
  `processJob`, don't build a parallel queue.
- **`export_log`** is pure audit — nothing reads it back except the
  `/dashboard/exports` admin page. Every `/api/export` POST writes one row
  regardless of format or dataset.

## 5. Views

Two Postgres views, both `security_invoker = on` (so RLS applies as the
querying user, not the view owner) — see `0002_matching_views.sql`:

- **`match_export_view`** — `matches` flattened with `priority_products` and
  `suppliers` joined in, for the Matches page and its export.
- **`coverage_matrix`** — `priority_products LEFT JOIN matches LEFT JOIN
  suppliers`. One row per (priority product × matched supplier), plus one
  row per priority product with all-null match columns if *no* supplier
  covers it. The Coverage page (`src/app/dashboard/coverage/page.tsx`)
  pivots this client-side in JS into the heatmap grid — there's no SQL
  pivot, just a `Map` keyed by product with per-supplier cells.

## 6. The export subsystem — read this before touching any export

Every exportable "thing" (`suppliers`, `matches`, `coverage`,
`offered_products`, `supplier_contacts`) is a `DatasetConfig` entry in
`src/lib/export/query.ts`'s `DATASETS` map: source table/view, the full
column list, which columns support search/`.in()`/`.eq()` filters, default
sort. `buildQuery()` turns an `ExportFilters` payload (dataset + where +
search + date range + sort + optional column subset) into **one** Supabase
query — this is the single place that knows how to query each dataset.

**The pattern that matters:** on-screen list pages and the export button are
*intentionally decoupled*, even though they both go through `buildQuery()`.
A list page calls `buildQuery()` with its own curated `columns` override (a
short, readable set) for what renders in the `<table>`; the `ExportButton`
component separately POSTs to `/api/export` with the *un-narrowed* filters
object, so the export defaults to the dataset's *full* column list unless
the user explicitly picks columns via the picker. See
`src/app/dashboard/suppliers/page.tsx` for the reference implementation —
`LIST_COLUMNS` (local, curated, for the table) vs. `DATASETS.suppliers.
columns` (full, for the export default). **This pattern has only been
applied to Suppliers so far** — Matches/Coverage/Offered-products still use
the same curated list for both table and export (tracked in
`NEXT_STEPS.md`).

`jsonb` cells (the detail groups) are flattened to `"key: value | key:
value"` readable text on export (`src/lib/export/format.ts`), not raw JSON —
this was a deliberate fix (they used to dump as `{"a":"b"}` blobs, which is
what prompted this whole export-completeness pass). Reuse `flattenCell()`
rather than reintroducing `JSON.stringify()` for object cells.

## 7. The job queue & Gemini calls

`src/lib/jobs.ts` is the entire orchestration layer. `enqueueJob()` inserts
a row; `processPendingJobs()` (called by the cron route and the admin
"Process pending" button) selects up to 5 pending jobs oldest-first and
processes them **one at a time with a 6-second sleep between calls** — this
spacing exists specifically to stay under Gemini free-tier's ~15 req/min
ceiling, per the original plan's §1 constraint. Don't remove the sleep or
raise the batch size without re-reading that constraint.

Retry: on failure, `attempts` increments; under `MAX_ATTEMPTS` (5) the job
goes back to `pending` for the next queue drain; at the cap it's flagged
`failed` and sits there for manual review on `/dashboard/jobs`. **Known gap:
the select-then-update isn't atomic** — see `NEXT_STEPS.md` P1 for the race
condition if two drains overlap.

Gemini calls always go through `generateJson()`
(`src/lib/gemini/client.ts`), which forces `responseMimeType:
"application/json"` + a `responseSchema` (Gemini's structured-output mode) —
every call site (`kys.ts`, `matching.ts`) then re-validates the parsed JSON
with a `zod` schema before touching the database. Trust neither layer alone;
the pattern is "ask Gemini for shape X, then verify it really is shape X."

## 8. Auth & authorization

Email + password only (Supabase Auth), no magic links/OAuth/self-signup —
this was an explicit simplification request, not a limitation of Supabase.
See `Implementation_Plan_KYS_Platform_v2.md` §3 for the reasoning
(email-as-identifier is what Supabase Auth is built around; a real
"username" would be *more* work).

Every table's RLS follows one of two patterns, both defined as
`security definer` functions in `0001_init.sql`:
- `is_team_member()` — true if the current user has *any* `profiles` row.
  Used for `select` policies — the mere existence of a profile is the
  read-access allow-list.
- `is_admin()` — true if that `profiles` row has `role = 'admin'`. Used for
  `insert`/`update`/`delete` policies (`viewer`s are read-only everywhere).

`src/lib/auth.ts` `getProfile()`/`isAdmin()` are **UI convenience only** —
they gate which buttons/nav links render and return early with a friendly
error from server actions. They are not a substitute for RLS; if RLS is
wrong on a table, the UI gate doesn't save you. Always add both when you add
a table.

## 9. The two spreadsheet-ingestion pathways, explained

This trips people up, so it gets its own section.

**Path A — "I have one supplier's raw KYS form."** Upload the `.docx` at
`/dashboard/upload`. It goes to Storage, a `kys_extraction` job is queued,
and Gemini reads the free-text form and extracts it into the schema. Use
this for a form a supplier just sent you that hasn't been transcribed
anywhere yet.

**Path B — "I already have a structured spreadsheet with many suppliers."**
Upload the `.xlsx` at `/dashboard/import` (admin only). This is a
*deterministic* parser (`kys-import.ts`) that expects the specific two-row-
header, section-A-through-I layout the company's actual KYS Database files
use (verified against a real 21-supplier file during development — see git
history). No Gemini involved; it's a direct column-mapping exercise. Use
this to bulk-load or bulk-refresh the whole supplier list at once.

Both paths converge on the same `suppliers` + `supplier_contacts` tables and
match existing rows the same way (case-insensitive `legal_name`), but as
noted in §4, only Path A currently writes an audit trail. If someone asks
"why did this supplier's data change and there's no history for it," check
which path loaded it.

Product-list parsing (`parseOfferedProducts` in `xlsx.ts`) and priority-list
parsing (`parsePriorityProducts`, also `xlsx.ts`) are a third, simpler
pattern: fuzzy header-matching against a small set of regexes
(`OFFERED_HEADER_MAP` / `PRIORITY_HEADER_MAP`), no AI, tabular data doesn't
need it.

## 10. Things that will bite you if you don't know them

- **This dev environment (if you're an AI session) may not have network
  access to the live Supabase project.** Don't assume you can run migrations
  or hit the live DB — check first, and see `HANDOFF.md` for what that means
  for verification (typecheck/build only, no live testing, from here).
- **`.env.local` is git-ignored and exists locally but is never in any
  commit.** If you're starting fresh somewhere, you need the values from
  wherever they were last recorded (see `HANDOFF.md`) — they will not be in
  the repo.
- **Never assume a Gemini call has been tested.** As of this writing it
  hasn't (`GEMINI_API_KEY` unset) — everything downstream of `generateJson()`
  is unverified against real model output, only against the zod schemas
  compiling.
- **The suppliers `legal_name` match is case-insensitive but not fuzzy.**
  "Ajanta Pharma Limited" and "AJANTA PHARMA LIMITED" match; "Ajanta Pharma
  Ltd" does not. Both ingestion paths will create a *second* supplier row for
  a near-miss spelling rather than erroring — there's no dedup warning.
- **`suppliers.attachments` is a jsonb *text* column, not real file
  storage.** Don't confuse it with the `kys-documents`/`product-lists`
  Storage buckets — it just captures whatever the spreadsheet cell said
  about attachments (often "Yes" or a note), not an actual uploaded file.
