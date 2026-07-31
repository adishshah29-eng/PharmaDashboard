# Subtask 1 Report

## Changes Made
- Modified `src/lib/export/query.ts` to add `remarks` and `gemini_model_used` to `DATASETS.matches.columns`, ensuring they are available for export.
- Modified `src/app/dashboard/matches/page.tsx` to implement the curated-table vs full-export split:
  - Created a `LIST_COLUMNS` array representing a subset of columns (excluding verbose ones like `ai_reasoning`, `remarks`, `gemini_model_used`) to pass to `buildQuery`.
  - Updated `ExportButton` to still receive the full `DATASETS.matches.columns` dataset, ensuring clicking the button exports the complete set of columns.

## Verification
- Both `npm run build` and `tsc` succeeded.
- The change exactly aligns with the referenced "curated table, full export" pattern established on the Suppliers page.
