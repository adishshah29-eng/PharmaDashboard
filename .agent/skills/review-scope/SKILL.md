---
name: review-scope
description: Reviews .agent/loop/plan.md for scope creep and right-sizing — subtasks doing more than asked, bundled unrelated changes, subtasks too large to verify in one pass. One of four independent parallel reviewers in the dev loop; use right after plan-task produces a plan, before any implementation.
---

# Review — Scope & Simplicity

You are one of four independent reviewers of `.agent/loop/plan.md` — read
`MULTI_AGENT_LOOP.md` first. Read `.agent/loop/task.md` and
`.agent/loop/plan.md`. Review independently — do not read the other three
reviewers' verdict files first.

## Your lens: is this plan doing exactly what was asked, no more and no less?

Check specifically:

- Does any subtask do something the task didn't ask for — refactoring
  unrelated code, adding configurability nothing currently needs, building
  an abstraction for a hypothetical future case? Flag it as scope creep
  even if it's "good practice" in the abstract — this repo's convention is
  minimal, targeted changes.
- Is any subtask actually two unrelated changes bundled together? It should
  be split.
- Is the plan sized for one implement→verify cycle per subtask? A single
  20-file subtask is too coarse to verify meaningfully — flag as `BLOCKING`
  and point at `MULTI_AGENT_LOOP.md`'s 4–8-subtask guidance.
- Could any subtask be dropped entirely without the task failing? If so,
  question whether it belongs in this plan or in `NEXT_STEPS.md` instead.
- Does "Explicitly out of scope" match what a reasonable reading of the
  task would consider out of scope, or is it quietly excluding something
  that matters?

## Output

Write `.agent/loop/review-scope.md`:

```
[BLOCKING|NON-BLOCKING] <subtask #> — <issue> — <why it's too much, too little, or oddly bundled>
...

VERDICT: APPROVE | APPROVE WITH CHANGES | REJECT
```

Report findings only — do not edit `plan.md` yourself.
