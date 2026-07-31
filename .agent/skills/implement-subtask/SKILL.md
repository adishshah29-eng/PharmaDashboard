---
name: implement-subtask
description: Implements the next unverified subtask from an approved .agent/loop/plan.md, one subtask at a time, then stops for independent verification. Use only after all four review skills have returned APPROVE (or APPROVE WITH CHANGES already folded into the plan) — never implement against an unreviewed plan.
---

# Implement Subtask

Read `MULTI_AGENT_LOOP.md` first. Before writing any code, confirm all of
`.agent/loop/review-correctness.md`, `review-architecture.md`,
`review-security.md`, and `review-scope.md` say `VERDICT: APPROVE` or
`APPROVE WITH CHANGES`, and that any requested changes are already folded
into `.agent/loop/plan.md`. If any say `REJECT`, or a requested change
hasn't been folded in, stop and say so — do not implement.

## Your job

Find the earliest subtask in `.agent/loop/plan.md` that doesn't yet have a
`.agent/loop/subtask-<n>-verify.md` containing `VERDICT: PASS`. Implement
**only that one subtask**.

1. Make the change.
2. Run typecheck and build. Both must pass before you consider it done —
   don't report success on a hunch.
3. Don't silently expand scope beyond what that subtask's plan entry says.
   If you discover mid-implementation that it needs something the plan
   didn't anticipate, stop and flag it rather than improvising past what
   was approved.
4. Follow `SUPER_CONTEXT.md`'s conventions — Server Actions for mutations,
   RLS on any new table, the job-queue pattern for any Gemini call, the
   curated-table/full-export split for any export-facing change.
5. Write `.agent/loop/subtask-<n>-report.md` (matching the subtask's number
   in the plan) describing what changed, against that subtask's acceptance
   criteria, in enough detail for an independent Verifier — who has not
   seen your work-in-progress — to check it without re-deriving your
   reasoning.

Stop after this one subtask. Do not continue to the next one, and do not
verify your own work — that's the `verify-subtask` skill's job.
