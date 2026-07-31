## Goal
Ensure that the bulk KYS import pathway (`importKysDatabase`) logs changes to the `supplier_status_history` table in the exact same way as the single-document extraction pathway (`processKysExtraction`).

## Subtasks
1. **Extract diffing logic to a shared utility**
   - **Changes:** Create `src/lib/supplier-diff.ts`. Move `DIFF_FIELDS` and `diffSupplier` out of `src/lib/jobs.ts` and into this new file, making them exported functions/constants. Update `src/lib/jobs.ts` to import them from the new file.
   - **Acceptance criteria:** `src/lib/jobs.ts` successfully imports and uses the extracted logic.
   - **Depends on:** none
   - **Risk:** low

2. **Add audit logging to bulk import**
   - **Changes:** In `src/app/dashboard/import/actions.ts`:
     - Modify the `existing` query for suppliers to select all columns `*` rather than just `id`.
     - Import and use `diffSupplier`.
     - Before updating an existing supplier, if `diffSupplier` returns changes, `insert` a row into `supplier_status_history` capturing the `status`, `changed_fields`, and `source_file_path`.
   - **Acceptance criteria:** Re-importing a bulk spreadsheet with changes creates a diff record in `supplier_status_history`.
   - **Depends on:** 1
   - **Risk:** medium (involves bulk data mutation logic)

## Explicitly out of scope
- We are not addressing the JSONB shrinking issue during re-imports in this task (that is a separate P1).
- We are not building a UI to view these audit logs beyond what is already on the supplier detail page.

## Guardrail checklist
- **RLS:** N/A (inserts use existing admin-enabled mutation logic; no new tables).
- **Gemini calls:** N/A.
- **Export pattern:** N/A.
- **Secrets:** N/A.

## Open questions
- None.
