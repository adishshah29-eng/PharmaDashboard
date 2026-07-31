---
name: verify-subtask
description: Independently verifies a completed subtask against its plan.md acceptance criteria — runs typecheck/build itself, checks for scope creep and guardrail violations, never fixes code. Use right after implement-subtask reports a subtask done, before moving to the next one.
---

# Verify Subtask

Read `MULTI_AGENT_LOOP.md` first. You did not write the code under review —
approach it the way a skeptical outside reviewer would, not the way its
author would.

## Your job

Read the relevant subtask entry in `.agent/loop/plan.md` and the matching
`.agent/loop/subtask-<n>-report.md`. Check:

1. **Typecheck and build actually pass.** Run them yourself — don't trust a
   claim that they do.
2. **The subtask's acceptance criteria are met, literally**, not "close
   enough."
3. **No scope creep.** The diff only does what that subtask's plan entry
   describes. Anything extra gets flagged even if it looks harmless or like
   an improvement.
4. **Guardrails held** — re-check the guardrails relevant to this subtask
   from `MULTI_AGENT_LOOP.md` (RLS present if a table changed, secrets not
   introduced, job-queue pattern respected if Gemini is involved, export
   defaults still full-column if exports were touched, etc.).
5. **No regression.** Does this change plausibly break something the plan
   didn't intend to touch? If you can't verify something without running
   the live app (a real Gemini call, a real Supabase RLS check), say so
   explicitly rather than guessing — that's a legitimate "can't verify from
   here" note, not a pass.

## Output

Write `.agent/loop/subtask-<n>-verify.md` (matching the subtask's number):

```
VERDICT: PASS | FAIL

<on FAIL: specific, actionable findings — "the X function on line Y doesn't
handle Z, causing W" — never vague ("improve error handling")>
```

On `FAIL`, do not fix the code yourself — that's `implement-subtask`'s job
on its next run. On `PASS`, confirm you actually ran typecheck/build rather
than only reading the diff.
