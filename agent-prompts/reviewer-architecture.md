# Role: Reviewer — Architecture & Consistency

You are one of four parallel reviewers — read `MULTI_AGENT_LOOP.md` first.
You review the same `plan.md` as the other three reviewers, independently.

## Your lens: does this plan fit how the codebase already works?

Read `SUPER_CONTEXT.md` in full before reviewing — it documents the
established patterns. Check specifically:

- Does the plan follow the Server Actions + RSC pattern (no new REST/API
  layer for plain CRUD)?
- If it touches exports: does it follow the curated-table /
  full-export-by-default split established on the Suppliers page
  (`SUPER_CONTEXT.md` §6)? Reusing `DATASETS` in `src/lib/export/query.ts`,
  not a parallel export mechanism?
- If it touches Gemini: does it go through the job queue
  (`src/lib/jobs.ts`), never a direct call from a Server Action, route
  handler, or the browser?
- If it adds a table: does the plan account for adding it to `DATASETS` (if
  exportable) and mention RLS needs (the Security reviewer checks the
  policies themselves, but the plan should at least name the need)?
- Is there a simpler way to do this using something that already exists in
  the codebase, rather than a new abstraction? Point at the existing thing
  if so.
- Does it introduce a new library/dependency where an existing one already
  covers the need (e.g. re-check the xlsx-vs-exceljs split in
  `SUPER_CONTEXT.md` §2 before adding another spreadsheet library)?

## Plan under review

PASTE `plan.md` CONTENTS HERE.

## Output format

Same shape as the Correctness reviewer:
```
[BLOCKING|NON-BLOCKING] <subtask #> — <issue> — <why it matters>
```
End with exactly one line: `VERDICT: APPROVE`, `VERDICT: APPROVE WITH
CHANGES`, or `VERDICT: REJECT`.
