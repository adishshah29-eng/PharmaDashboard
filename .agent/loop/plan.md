## Goal
Fix the export functionality for Matches, Coverage, and Offered-products so they follow the same decoupled pattern as Suppliers: the on-screen views show a curated subset of columns for readability, while the export functionality defaults to the full dataset (every available column).

## Subtasks
1. **Fix Matches export**
   - **Changes:**
     - `src/lib/export/query.ts`: Add `remarks` and `gemini_model_used` to `DATASETS.matches.columns`.
     - `src/app/dashboard/matches/page.tsx`: Introduce a `LIST_COLUMNS` array (excluding `remarks`, `gemini_model_used`, and potentially other verbose AI fields) for the on-screen table. Pass `LIST_COLUMNS` to `buildQuery`, and update `ExportButton` to receive `DATASETS.matches.columns` as `availableColumns`.
   - **Acceptance criteria:** Matches page table only renders the curated columns, but clicking Export generates a file containing all columns including `remarks` and `gemini_model_used`.
   - **Depends on:** none
   - **Risk:** low

2. **Fix Coverage export**
   - **Changes:**
     - `supabase/migrations/0002_matching_views.sql`: Add missing match columns (`price_fob`, `remarks`, `confidence`, `ai_reasoning`, `gemini_model_used`) to the `coverage_matrix` view. (Since this requires a new migration or replacing the view, we must create a new migration `0004_update_coverage_view.sql` or update the schema SQL scripts).
     - `src/lib/export/query.ts`: Add these new columns to `DATASETS.coverage.columns`.
     - `src/app/dashboard/coverage/page.tsx`: Update `ExportButton` to receive `availableColumns={DATASETS.coverage.columns}`. (The UI is a pivot table heatmap and already doesn't show these columns, so decoupling is mostly about enriching the export).
   - **Acceptance criteria:** The Coverage export file includes the full set of match-related columns, not just `match_type` and `dossier_status`.
   - **Depends on:** none
   - **Risk:** medium (touches view definitions/migrations)

3. **Add Offered-Products export**
   - **Changes:**
     - `src/app/dashboard/suppliers/[id]/page.tsx`: Add an `<ExportButton>` next to the "Offered products" header. Pass `filters={{ dataset: 'offered_products', where: { supplier_id: s.id } }}` and `availableColumns={DATASETS.offered_products.columns}`.
     - `src/lib/export/query.ts`: Review `DATASETS.offered_products` to ensure it contains all columns from `supplier_offered_products` (it already appears to).
   - **Acceptance criteria:** A user can export the offered products directly from a supplier's detail page, and the export contains all columns (like `batch_size`, `created_at`, etc. which are not in the UI table).
   - **Depends on:** none
   - **Risk:** low

## Explicitly out of scope
- We are not building a dedicated cross-supplier "Offered Products" list page in the navigation. Adding the export button to the supplier detail page fulfills the requirement without adding unnecessary UI scope.
- We are not changing the export format (CSV/XLSX generation) or flattening logic.
- We are not touching the KYS extraction or Gemini matching logic.

## Guardrail checklist
- **RLS:** N/A — no new/changed tables, existing RLS on views applies.
- **Gemini calls:** N/A.
- **Export pattern:** This plan explicitly implements the decoupled curated-table/full-export pattern for all remaining datasets.
- **Secrets:** N/A.

## Open questions
- For Subtask 2, should we alter the existing `0002_matching_views.sql` and `schema.sql` directly (since this is pre-production and we can just re-push), or create a new `0004_update_coverage_view.sql` migration? Assuming standard practices, we should create a new migration and update `schema.sql`. Reviewers please weigh in.
