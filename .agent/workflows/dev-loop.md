---
description: Runs the full plan -> parallel review -> gate -> implement -> verify loop end-to-end for one task, chaining the plan-task, review-*, implement-subtask, and verify-subtask skills.
---

# /dev-loop

Runs this repo's full plan → parallel-review → gate → implement → verify
loop end-to-end for one task. Full rules and rationale: `MULTI_AGENT_LOOP.md`
at the repo root. Individual steps are also independently callable as
skills (`plan-task`, `review-correctness`, `review-architecture`,
`review-security`, `review-scope`, `implement-subtask`, `verify-subtask`) —
this workflow is just the pre-wired sequence through all of them.

## Steps

1. If the user gave a task in the same message as this command, use it.
   Otherwise ask what to work on — a `NEXT_STEPS.md` item, or a new ask.
   One task per run; don't bundle multiple unrelated tasks into one loop.

2. Invoke the `plan-task` skill for this task. Wait for
   `.agent/loop/plan.md` and `.agent/loop/task.md` to exist.

3. Invoke all four review skills against that same plan —
   `review-correctness`, `review-architecture`, `review-security`,
   `review-scope`. Run them independently: don't let one see another's
   verdict file before it writes its own.

4. Apply the gate — read all four `.agent/loop/review-*.md` files:
   - Any `VERDICT: REJECT`, or any unresolved `BLOCKING` finding → revise.
     Re-invoke `plan-task` with the consolidated feedback appended to the
     task, then repeat step 3. **Max 2 revision cycles** — after that, stop
     and report the disagreement to the human instead of looping again.
   - Otherwise → proceed to implementation.

5. Invoke `implement-subtask`. It implements exactly one subtask and stops.

6. Invoke `verify-subtask` for that same subtask. Give it only the plan
   entry and the implementer's report file — not the implementer's
   intermediate reasoning — so it reviews with genuinely independent eyes.
   - `FAIL` → go back to step 5 for the same subtask. **Max 3 retries per
     subtask** — after that, stop and report to the human rather than
     retrying again (repeated failure usually means the plan was wrong).
   - `PASS` → commit (typecheck + build already confirmed by the verifier),
     and check off the corresponding `NEXT_STEPS.md` item if this task
     tracks one.

7. If `.agent/loop/plan.md` has more subtasks without a passing
   `.agent/loop/subtask-<n>-verify.md`, go back to step 5. Otherwise report
   the task complete and summarize what changed across all subtasks.
