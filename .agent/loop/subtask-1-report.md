# Subtask 1 Report

## Changes Made
- Created `src/lib/supplier-diff.ts`.
- Extracted `DIFF_FIELDS` and `diffSupplier` from `src/lib/jobs.ts` into `src/lib/supplier-diff.ts`.
- Updated `src/lib/jobs.ts` to import `diffSupplier` from the newly created utility file instead of declaring it inline.

## Verification
- Both `npm run build` and `tsc` succeeded without type errors, confirming the extraction and imports are valid.
- The shared utility is now available for the bulk import route.
