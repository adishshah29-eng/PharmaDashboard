# Multi-Agent Development Loop

A repeatable loop for turning a task (usually a [`NEXT_STEPS.md`](./NEXT_STEPS.md)
item, sometimes a fresh ask) into shipped, verified code: **Plan → parallel
Review → Gate → Implement → Verify**, one subtask at a time.

This file is the source of truth every skill in the loop reads first. The
loop is implemented as real [Antigravity Agent
Skills](https://antigravity.google/docs/skills) under
[`.agent/skills/`](./.agent/skills/) — one skill per role — chained together
by the [`.agent/workflows/dev-loop.md`](./.agent/workflows/dev-loop.md)
workflow, invokable as `/dev-loop` in chat. Each skill is also independently
callable on its own (either by name/slash-command, or automatically when
your message matches its `description`).

Loop artifacts (`plan.md`, review verdicts, subtask reports) are real files
under `.agent/loop/`, not copy-pasted between chat turns — every skill reads
and writes them directly, so the current state of any in-progress task is
always just "open the file."

---

## The loop

```mermaid
flowchart TD
  A[Task: one NEXT_STEPS.md item or a fresh ask] --> B[plan-task -> .agent/loop/plan.md]
  B --> C1[review-correctness]
  B --> C2[review-architecture]
  B --> C3[review-security]
  B --> C4[review-scope]
  C1 & C2 & C3 & C4 --> D{Gate: all approve, all BLOCKING findings resolved?}
  D -- no --> B
  D -- yes, after 2 failed revision cycles --> Z[Escalate to human]
  D -- yes --> E[implement-subtask: one subtask at a time]
  E --> F[verify-subtask: independent check]
  F -- FAIL --> E
  F -- FAIL 3x on same subtask --> Z
  F -- PASS --> G[Commit. Check off NEXT_STEPS.md if applicable]
  G --> H{More subtasks in plan.md?}
  H -- yes --> E
  H -- no --> I[Task complete]
```

The four reviewer skills run **concurrently, independently** — each reads
the same `.agent/loop/plan.md`, none reads the others' verdict files before
writing its own. That's the point: four different lenses catching different
classes of problem without groupthink.

## Roles → skills

| Role | Skill | Reads | Writes | Writes code? |
|---|---|---|---|---|
| Planner | [`plan-task`](./.agent/skills/plan-task/SKILL.md) | task + `SUPER_CONTEXT.md` + `DECISIONS.md` | `.agent/loop/plan.md`, `.agent/loop/task.md` | No |
| Reviewer ×4 | [`review-correctness`](./.agent/skills/review-correctness/SKILL.md), [`review-architecture`](./.agent/skills/review-architecture/SKILL.md), [`review-security`](./.agent/skills/review-security/SKILL.md), [`review-scope`](./.agent/skills/review-scope/SKILL.md) | `.agent/loop/plan.md` only | `.agent/loop/review-<lens>.md`, independently | No |
| Gate | *(applied by whichever agent runs `/dev-loop`, not a separate skill)* | all 4 `review-*.md` | go / revise / escalate decision | No |
| Implementer | [`implement-subtask`](./.agent/skills/implement-subtask/SKILL.md) | approved `plan.md` | code + `.agent/loop/subtask-<n>-report.md` | Yes |
| Verifier | [`verify-subtask`](./.agent/skills/verify-subtask/SKILL.md) | one subtask's plan entry + report | `.agent/loop/subtask-<n>-verify.md` | No — checks only, never fixes |

## Gate rules

- **Approve** requires zero `REJECT` verdicts and every `BLOCKING` finding
  from every reviewer resolved (either fixed in a plan revision, or the
  reviewer who raised it explicitly downgrades it after re-reading the
  revision).
- `NON-BLOCKING` findings don't block approval — note them; if they're real
  but out of scope for this task, add them to `NEXT_STEPS.md` instead of
  gold-plating the current plan.
- **Max 2 revision cycles.** If the plan still isn't approved after
  `plan-task` has revised it twice in response to reviewer feedback, stop
  and escalate to a human with a summary of what the reviewers disagree
  about. Don't loop indefinitely chasing consensus.
- **`verify-subtask` FAIL** sends the *same* subtask back to
  `implement-subtask` with the specific failure. **Max 3 implement→verify
  retries per subtask** before escalating to a human — a subtask failing
  verification 3 times usually means the plan itself was wrong, not just
  the implementation.
- A subtask that touches **auth, RLS, migrations, or bulk data mutation** is
  high-risk by definition (see `review-security`'s checklist) — the gate
  should read those reviews personally rather than just checking for the
  word `APPROVE`.

## Artifact formats

All loop artifacts live under `.agent/loop/` and are overwritten per active
task (this is a working scratch area, not a history log — commit/archive
manually if you want to keep a past plan).

### `.agent/loop/plan.md` (`plan-task`'s output)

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

### `.agent/loop/review-<lens>.md` (each of the 4 reviewer skills)

```markdown
[BLOCKING|NON-BLOCKING] <subtask #> — <the problem> — <concrete scenario where it breaks>
...

VERDICT: APPROVE | APPROVE WITH CHANGES | REJECT
```

### `.agent/loop/subtask-<n>-verify.md` (`verify-subtask`)

```markdown
VERDICT: PASS | FAIL

<on FAIL: specific, actionable findings — "X on line Y doesn't handle Z,
causing W" — not "improve error handling">
```

## Project guardrails (every skill must know these)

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

## How to run this

**Full loop, one command:** type `/dev-loop` in Antigravity chat, followed
by the task (a `NEXT_STEPS.md` item, or a fresh ask). It runs the whole
sequence in [`.agent/workflows/dev-loop.md`](./.agent/workflows/dev-loop.md)
— plan, dispatch the 4 reviewers, apply the gate, implement one subtask,
verify it, repeat — stopping to report if it hits a revision/retry limit or
finishes.

**One step at a time:** call any individual skill directly — either by
typing its slash command (e.g. `/plan-task`, `/review-security`) or just
describing what you want in natural language; Antigravity matches your
message against each skill's `description` and loads the matching one
automatically. Useful for re-running a single reviewer after a plan
revision, or for kicking off `verify-subtask` on its own after manually
tweaking something `implement-subtask` produced.

Antigravity's exact chat/command mechanics may shift between versions —
what matters structurally is `.agent/skills/*/SKILL.md` (individual
capabilities, YAML `name` + `description` frontmatter) and
`.agent/workflows/*.md` (named pipelines invoked as slash commands that
chain skills together). If a future version changes the folder convention,
update the paths here and in each `SKILL.md`'s frontmatter — the loop logic
itself doesn't change.

## How to extend

- **Add a 5th reviewer lens:** create `.agent/skills/review-<lens>/SKILL.md`
  modeled on `review-scope/SKILL.md`, swap in the new checklist, add it to
  step 3 of `.agent/workflows/dev-loop.md` and to the Roles table above.
- **Change gate strictness:** edit the "Gate rules" section — e.g. require
  unanimous `APPROVE` (no `APPROVE WITH CHANGES`) for high-risk subtasks —
  and mirror the change in `dev-loop.md` step 4.
- **Change retry limits:** edit the "Max 2 revision cycles" / "Max 3
  implement→verify retries" numbers above and in `dev-loop.md` steps 4/6 if
  they're too tight or too loose in practice.
