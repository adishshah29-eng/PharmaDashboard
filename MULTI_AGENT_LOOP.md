# Multi-Agent Development Loop

A repeatable loop for turning a task (usually a [`NEXT_STEPS.md`](./NEXT_STEPS.md)
item, sometimes a fresh ask) into shipped, verified code using multiple agent
sessions in Antigravity: **Plan → parallel Review → Gate → Implement →
Verify**, one subtask at a time.

This file is the source of truth every agent in the loop reads first. The
actual per-role instructions are in [`agent-prompts/`](./agent-prompts/) — one
self-contained file per role, meant to be pasted as the task/kickoff prompt
for a new Antigravity agent session. Start with
[`agent-prompts/orchestrator-kickoff.md`](./agent-prompts/orchestrator-kickoff.md).

---

## The loop

```mermaid
flowchart TD
  A[Task: one NEXT_STEPS.md item or a fresh ask] --> B[Planner: break into subtasks → plan.md]
  B --> C1[Reviewer: Correctness]
  B --> C2[Reviewer: Architecture]
  B --> C3[Reviewer: Security]
  B --> C4[Reviewer: Scope]
  C1 & C2 & C3 & C4 --> D{Gate: all approve, all BLOCKING findings resolved?}
  D -- no --> B
  D -- yes, after 2 failed revision cycles --> Z[Escalate to human]
  D -- yes --> E[Implementer: subtask 1..N, one at a time]
  E --> F[Verifier: independent check]
  F -- FAIL --> E
  F -- FAIL 3x on same subtask --> Z
  F -- PASS --> G[Commit. Check off NEXT_STEPS.md if applicable]
  G --> H{More subtasks in this plan?}
  H -- yes --> E
  H -- no --> I[Task complete]
```

The four reviewers run **concurrently, independently** — each reads the same
`plan.md`, none sees the others' findings before writing their own. That's
the point: four different lenses catching different classes of problem
without groupthink.

## Roles

| Role | Reads | Produces | Writes code? |
|---|---|---|---|
| Planner | task + `SUPER_CONTEXT.md` + `DECISIONS.md` | `plan.md` | No |
| Reviewer (×4) | `plan.md` only | one verdict file, independently | No |
| Gate | all 4 verdicts | go / revise / escalate decision | No |
| Implementer | approved `plan.md` | code, one subtask at a time | Yes |
| Verifier | one subtask's diff + its acceptance criteria | pass/fail verdict | No — checks only, never fixes |

The Gate isn't a separate agent session — it's a checklist you (or whichever
agent you designate) apply once all 4 reviews are in. See below.

## Gate rules

- **Approve** requires zero `REJECT` verdicts and every `BLOCKING` finding
  from every reviewer resolved (either fixed in a plan revision, or the
  reviewer who raised it explicitly downgrades it after re-reading the
  revision).
- `NON-BLOCKING` findings don't block approval — note them; if they're real
  but out of scope for this task, add them to `NEXT_STEPS.md` instead of
  gold-plating the current plan.
- **Max 2 revision cycles.** If the plan still isn't approved after the
  Planner has revised it twice in response to reviewer feedback, stop and
  escalate to a human with a summary of what the reviewers disagree about.
  Don't loop indefinitely chasing consensus.
- **Verifier `FAIL`** sends the *same* subtask back to the Implementer with
  the specific failure. **Max 3 implement→verify retries per subtask**
  before escalating to a human — a subtask failing verification 3 times
  usually means the plan itself was wrong, not just the implementation.
- A subtask that touches **auth, RLS, migrations, or bulk data mutation** is
  high-risk by definition (see the Security reviewer's checklist) — the Gate
  should read those reviews personally rather than just checking for the
  word `APPROVE`.

## Artifact formats

### `plan.md` (Planner's output)

```markdown
## Goal
<restated in your own words — catches misunderstood tasks early>

## Subtasks
1. **<title>** — <what changes, files/areas touched>
   - Acceptance criteria: <concrete, checkable — not "works correctly">
   - Depends on: <earlier subtask # or "none">
   - Risk: low | medium | high

## Explicitly out of scope
- <what you're deliberately not doing, and why>

## Guardrail checklist
- RLS: <how this plan handles it, or "N/A — no new/changed tables">
- Gemini calls: <goes through the job queue? or "N/A">
- Export pattern: <curated-table/full-export split respected? or "N/A">
- Secrets: <none introduced / how they're kept server-side>

## Open questions
- <anything a human or reviewer should weigh in on>
```

### Reviewer verdict (all 4 reviewers use this shape)

```markdown
[BLOCKING|NON-BLOCKING] <subtask #> — <the problem> — <concrete scenario where it breaks>
...

VERDICT: APPROVE | APPROVE WITH CHANGES | REJECT
```

### Verifier verdict

```markdown
VERDICT: PASS | FAIL

<on FAIL: specific, actionable findings — "X on line Y doesn't handle Z,
causing W" — not "improve error handling">
```

## Project guardrails (every role must know these)

Pulled from what's actually true about this codebase today — see
[`SUPER_CONTEXT.md`](./SUPER_CONTEXT.md) for the full explanation of each:

- **RLS on every table, no exceptions.** New table → `is_team_member()` read
  policy + `is_admin()` write policy (or an explicit, reviewed reason for
  something narrower/wider).
- **Gemini calls only through the job queue** (`src/lib/jobs.ts`) — never a
  direct call from a Server Action, route handler, or the browser. Keep the
  ~6s spacing between calls (free-tier rate limit).
- **Export pattern:** on-screen tables show a curated column subset;
  `/api/export` independently defaults to *every* column unless the user
  narrows via the column picker. Reference implementation: the Suppliers
  page. Add new datasets to `DATASETS` in `src/lib/export/query.ts`, don't
  build a parallel export mechanism.
- **Two KYS ingestion paths behave differently** — single-`.docx` upload
  (Gemini, logs to `supplier_status_history`) vs. bulk `.xlsx` import
  (deterministic parse, currently does *not* log history — a known gap in
  `NEXT_STEPS.md`, don't introduce a *third* inconsistent path).
- **Secrets never in code or commits.** `.env.local` only, git-ignored.
- **Server Actions for mutations, RSC for reads.** No parallel REST layer
  for plain CRUD.
- **No scope creep.** Implement exactly the subtask. A bug fix doesn't need
  surrounding cleanup; don't add abstractions for hypothetical future needs.
- **Typecheck + build clean before every commit.**
- **Check off `NEXT_STEPS.md`** when a tracked item is completed; add new
  items there (not inline TODOs) if something new surfaces mid-task.

## How to run this in Antigravity

1. Pick one task — a `NEXT_STEPS.md` item, or paste a fresh ask.
2. Open an agent session, paste
   [`agent-prompts/orchestrator-kickoff.md`](./agent-prompts/orchestrator-kickoff.md)
   with the task filled in. It acts as Planner and stops after producing
   `plan.md` — it will not start implementing.
3. Open **4 more agent sessions concurrently** (this is the "parallel
   reviewers" part) — one per file in `agent-prompts/reviewer-*.md`, each
   pasted with the `plan.md` content appended. Let them run at the same
   time; don't show one reviewer's output to another.
4. Apply the Gate rules above to the 4 verdicts. If revision is needed, go
   back to step 2 with the consolidated feedback appended to the task
   (bounded to 2 cycles).
5. Once approved, open an agent session with
   [`agent-prompts/implementer.md`](./agent-prompts/implementer.md) plus the
   approved `plan.md`. It works one subtask at a time and stops after each.
6. After each subtask, open a **fresh** agent session (separate context from
   the Implementer — independent eyes matter) with
   [`agent-prompts/verifier.md`](./agent-prompts/verifier.md), the subtask's
   plan entry, and the Implementer's diff/report.
7. On `PASS`: commit, check off `NEXT_STEPS.md` if applicable, move to the
   next subtask (back to step 5) or the next task (back to step 1).

Antigravity's exact menu/UI names may differ from version to version — what
matters is the mechanic (several concurrent agent sessions, artifact-based
review before proceeding), not precise button paths. Adapt step 3 in
particular to however your version of Antigravity dispatches parallel agent
work.

## How to extend

- **Add a 5th reviewer lens:** copy `agent-prompts/reviewer-scope.md`, swap
  in the new lens's checklist, add it to step 3 above and to the Roles table.
- **Change gate strictness:** edit the "Gate rules" section — e.g. require
  unanimous `APPROVE` (no `APPROVE WITH CHANGES`) for high-risk subtasks.
- **Change retry limits:** edit the "Max 2 revision cycles" / "Max 3
  implement→verify retries" numbers above if they're too tight or too loose
  in practice.
