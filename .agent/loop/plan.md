## Goal
Prevent JSONB detail groups (like `regulatory`, `technical`, `commercial`, `ethics`, `attachments`) from being fully overwritten and losing fields when a bulk KYS spreadsheet is re-imported.

## Subtasks
1. **Shallow merge JSONB fields on bulk update**
   - **Changes:** In `src/app/dashboard/import/actions.ts`, when updating an `existing` supplier:
     - Identify JSONB group fields (`"regulatory", "technical", "commercial", "ethics", "attachments"`).
     - For any group present in `row`, shallow merge it with the corresponding group in `existing` (`{ ...existing[g], ...row[g] }`) and update `row[g]`.
     - Do this *before* calling `diffSupplier` so the audit log accurately reflects the merged changes.
   - **Acceptance criteria:** Updating an existing supplier via bulk import merges JSONB groups instead of completely overwriting them.
   - **Depends on:** none
   - **Risk:** low

## Explicitly out of scope
- We are not changing the structure of the JSONB fields or adding deep merge (shallow merge is sufficient for these flat key-value pairs).
- We are not changing the Gemini extraction update logic (it currently just overwrites or creates, which is fine since Gemini produces a complete snapshot).

## Guardrail checklist
- **RLS:** N/A (mutations use admin).
- **Gemini calls:** N/A.
- **Export pattern:** N/A.
- **Secrets:** N/A.

## Open questions
- None.
