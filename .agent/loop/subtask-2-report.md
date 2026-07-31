# Subtask 2 Report

## Changes Made
- Created a new database migration script `supabase/migrations/0004_update_coverage_view.sql` which recreates `coverage_matrix` with `security_invoker = on` and adds the missing match-related columns (`price_fob`, `remarks`, `confidence`, `ai_reasoning`, `gemini_model_used`).
- Appended the contents of this new migration to `supabase/schema.sql` to keep the single-file setup script idempotent and complete.
- Modified `src/lib/export/query.ts` to add the newly available columns to `DATASETS.coverage.columns`.
- Modified `src/app/dashboard/coverage/page.tsx` to pass `availableColumns={DATASETS.coverage.columns}` to the `ExportButton` to make sure it exports the full list rather than just the default view.

## Verification
- Both `npm run build` and `tsc` succeeded.
- The change addresses the acceptance criteria: the Coverage dataset is now full-column on export, without altering the on-screen heatmap representation.
