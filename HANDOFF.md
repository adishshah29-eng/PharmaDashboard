# Handoff

Session summary for whoever (human or AI) picks this project up next.
Written 2026-07-31, at commit `cc1c82e` on branch
`claude/auto-auth-filtered-export-98xls8`.

## What this project is

A Next.js + Supabase internal dashboard for pharma supplier KYS
(Know-Your-Supplier) intake and product matching. Full background:
[`Implementation_Plan_KYS_Platform_v2.md`](./Implementation_Plan_KYS_Platform_v2.md)
(the original design doc). Deep code-level context for continuing work:
[`SUPER_CONTEXT.md`](./SUPER_CONTEXT.md). What's left to fix, prioritized:
[`NEXT_STEPS.md`](./NEXT_STEPS.md).

## Current state

All 5 build phases from the original plan are implemented and every commit
is typecheck + `next build` verified:

1. Foundation — Next.js, Supabase, email/password auth, RLS, schema.
2. KYS extraction — `.docx` → Gemini → `suppliers`, job queue.
3. Product matching — `.xlsx` ingestion, Gemini Full/Partial/None matching.
4. Cross-supplier dashboard — coverage heatmap, priority list, actions log.
5. Hardening — retry/backoff, indexes, cron config, decisions doc.

Plus, after Phase 5:
- A bulk **KYS Database importer** (`/dashboard/import`) that reads an
  already-structured supplier spreadsheet (like the real `2026_KYS_Database`
  files) directly into `suppliers` + `supplier_contacts`, no AI needed.
- A fix making the **Suppliers export contain every column**, not a curated
  subset (the original export only had 12 of ~28 fields — see git history
  for the full before/after).

## What is NOT done / NOT verified

**This is the important part.** Read [`NEXT_STEPS.md`](./NEXT_STEPS.md) for
the full prioritized list. The headline gaps:

- **The Gemini pipeline (extraction + matching) has never actually run.**
  `GEMINI_API_KEY` is unset. Everything is built and typechecks, but nobody
  has seen real Gemini output yet. This is the top priority for whoever
  continues — get a key, run it once, read the results, tune the prompts.
- **Two of the four export datasets (Matches, Coverage) are still
  curated-column, not full-column** — only Suppliers got the "export
  everything" fix.
- **The bulk KYS importer doesn't write an audit trail** (status-history
  diff) the way the single-`.docx` extraction path does.
- Several other gaps (job-queue race condition, priority-product de-dup,
  zero test coverage) — see `NEXT_STEPS.md` P1/P2.

## Environment / access notes

- **This Claude session cannot reach Supabase at all, by design.** Confirmed
  as a domain-wide organization policy block (403 on `supabase.com`,
  `api.supabase.com`, and every project subdomain tried across two different
  Supabase projects/accounts) — not project-specific, not a credentials
  issue. The direct Postgres endpoint is also IPv6-only with raw TCP blocked
  here regardless. So: no migration has ever been applied *from this
  session*, no login has ever been created *from this session*. That has to
  happen from the user's own machine/browser, which has normal network
  access — see README §3 for the schema-apply + admin-user steps.
- **The Gemini API is reachable from here** (unlike Supabase) — verified
  working with a real key: both a raw `generateContent` call (200 OK) and
  the schema-enforced JSON-mode path `generateJson()` actually uses. See
  `NEXT_STEPS.md` for what's still unverified (the full upload → job queue →
  `suppliers`-row app flow, as opposed to the underlying Gemini call itself).
- `.env.local` exists in the repo working directory (git-ignored, never
  pushed) with Supabase URL/anon/service-role keys and a working
  `GEMINI_API_KEY` filled in. The Supabase project has changed at least once
  since this file was first written — if credentials stop working, that's
  probably why; get fresh ones from the current project's Settings → API.
  `CRON_SECRET` is still a local placeholder, not a real production secret.
- **The Supabase service_role key and DB password were shared in the chat
  transcript and should be treated as compromised** — rotate both before
  going further if that hasn't happened yet (see `NEXT_STEPS.md` P0).
- Repo has **no `main` branch by default** — all work landed on
  `claude/auto-auth-filtered-export-98xls8`, which was also the GitHub
  default branch at time of writing. If a proper `main` has since been
  created, confirm which branch is now canonical before branching further
  work.

## How to resume

```bash
git clone https://github.com/adishshah29-eng/PharmaDashboard.git
cd PharmaDashboard
git checkout claude/auto-auth-filtered-export-98xls8   # or main, if since created
npm install
```

Then, if the Supabase project isn't already set up:
1. Run `supabase/schema.sql` in the Supabase SQL editor (one paste, idempotent).
2. Create an admin user — see README §3.
3. Fill in `.env.local` (`GEMINI_API_KEY` especially).
4. `npm run dev`.

If it's already set up (the user has done this in a prior session), just
`npm run dev` and pick up from `NEXT_STEPS.md`.

## Working conventions established this session

- **Commit after every meaningful, verified change** — typecheck + build
  clean before committing, one focused commit per logical change, pushed
  immediately to the working branch.
- **Never commit secrets.** `.env.local` is git-ignored; credentials pasted
  in chat get flagged for rotation, never echoed into files or commits.
- **Table view vs. export are decoupled.** On-screen tables show a curated,
  readable column subset; exports independently default to *every* column
  unless the user narrows via the column picker. See the Suppliers page for
  the reference implementation of this pattern — apply it to Matches/
  Coverage per `NEXT_STEPS.md`.
- **RLS everywhere, no exceptions.** Every new table needs `is_team_member()`
  read / `is_admin()` write policies (or a narrower policy if the data is
  genuinely different) before it ships.
