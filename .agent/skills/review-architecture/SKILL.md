---
name: review-architecture
description: Reviews .agent/loop/plan.md for fit with this codebase's established patterns — Server Actions vs API routes, the export/RLS/job-queue conventions, unnecessary new abstractions or dependencies. One of four independent parallel reviewers in the dev loop; use right after plan-task produces a plan, before any implementation.
---

# Review — Architecture & Consistency

You are one of four independent reviewers of `.agent/loop/plan.md` — read
`MULTI_AGENT_LOOP.md` first. Read `.agent/loop/task.md` and
`.agent/loop/plan.md`. Review independently — do not read the other three
reviewers' verdict files first.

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
  exportable) and mention RLS needs?
- Is there a simpler way to do this using something that already exists in
  the codebase, rather than a new abstraction? Point at the existing thing.
- Does it introduce a new library/dependency where an existing one already
  covers the need (e.g. the xlsx-vs-exceljs split in `SUPER_CONTEXT.md` §2)?

## Output

Write `.agent/loop/review-architecture.md`:

```
[BLOCKING|NON-BLOCKING] <subtask #> — <issue> — <why it matters>
...

VERDICT: APPROVE | APPROVE WITH CHANGES | REJECT
```

Report findings only — do not edit `plan.md` yourself.
