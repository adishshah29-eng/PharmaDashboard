---
name: plan-task
description: Breaks a development task into a reviewable, structured plan.md before any code is written. Use when starting work on a NEXT_STEPS.md item, or any new feature/fix request, before implementation begins.
---

# Plan Task

Read `MULTI_AGENT_LOOP.md` in full before doing anything else — it defines
the loop this skill is part of, the `plan.md` format below, and the project
guardrails you must plan around. Also read `SUPER_CONTEXT.md` (how the
codebase actually works) and `DECISIONS.md` (already-resolved decisions —
don't relitigate them).

## When this triggers

The user describes a task — a `NEXT_STEPS.md` item, or a new feature/fix ask
— and no current `.agent/loop/plan.md` exists for it, or they explicitly ask
to plan or re-plan.

## Your job

Produce exactly one file: `.agent/loop/plan.md`. Do not write or edit any
application code. Do not run migrations. Planning only.

Also write the task itself to `.agent/loop/task.md` so the review skills and
later steps don't have to guess what was asked.

## What `plan.md` must contain

1. **Restated goal** — one or two sentences, in your own words, so a
   reviewer can catch a misunderstood task before any work happens.
2. **Subtasks** — an ordered list. Each needs:
   - a short title
   - what changes (files/areas touched)
   - acceptance criteria — concrete and checkable ("the Matches export
     dataset includes `remarks` and `gemini_model_used`"), never vague
     ("works correctly")
   - dependencies on earlier subtasks, if any
   - risk level (low / medium / high — high = touches auth, RLS,
     migrations, or anything that can silently lose or leak data)
3. **Explicitly out of scope** — what you're deliberately not doing.
4. **Guardrail checklist** — one line per guardrail in
   `MULTI_AGENT_LOOP.md`'s "Project guardrails" section: how this plan
   respects it, or "N/A" with a reason.
5. **Open questions** for a human or reviewer to weigh in on.

Prefer 4–8 subtasks — one giant subtask can't be verified meaningfully,
twenty tiny ones create more review overhead than the task warrants.

When done, stop. Do not review your own plan, do not start implementing,
and do not invoke another skill yourself. Tell the user the plan is ready
for the four review skills (`review-correctness`, `review-architecture`,
`review-security`, `review-scope`) — or, if they ran `/dev-loop`, the
workflow will invoke those next.
