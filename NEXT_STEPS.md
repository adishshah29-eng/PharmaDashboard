# Next Steps — Implementation Plan

What's left to fix, in priority order. Written from the actual code state as
of commit `cc1c82e` (2026-07-31), not from the original design doc — see
[`Implementation_Plan_KYS_Platform_v2.md`](./Implementation_Plan_KYS_Platform_v2.md)
for that, and [`DECISIONS.md`](./DECISIONS.md) for decisions already resolved.

Update this file as items get fixed — check them off or delete them, and add
new ones as they surface. It's meant to be edited by hand.

---

## P0 — blocking real use

- [x] **Verify the Gemini model IDs are still current.** *(2026-08)* Checked
      against the real `/v1beta/models` list for a live key —
      `gemini-2.0-flash-lite` / `gemini-2.0-flash` (the old hardcoded
      defaults) are no longer served at all. `src/lib/gemini/client.ts` now
      defaults to Google's rolling `gemini-flash-lite-latest` /
      `gemini-flash-latest` aliases instead of a dated model, specifically so
      this doesn't silently go stale again. Re-verify if you ever pin a
      specific dated model here.
- [ ] **Gemini pipeline has never run through the actual app.** *(2026-08:
      partially resolved)* `GEMINI_API_KEY` is now set and verified — a live
      key was tested both via raw `generateContent` (200 OK) and via the
      exact schema-enforced JSON-mode call `generateJson()` uses (correctly
      extracted `legal_name`/`country`/`gmp_valid` from a natural-language
      sentence). What's still unverified: the **full app flow** — upload a
      real KYS `.docx` through `/dashboard/upload`, let the job queue run
      `processKysExtraction`, confirm a real `suppliers` row gets written
      correctly; then a real product-list match through `matchSupplierProducts`
      end to end.
- [ ] **Validate matching quality against a known-good answer set**, per the
      original plan's Phase 3 checkpoint — does the model reproduce something
      like the Centaur ground truth (X Full / Y Partial / rest None) on your
      real priority list + a real supplier's product list? Tune the prompt in
      `src/lib/gemini/matching.ts` from real misses, not assumptions.
- [ ] **Rotate the Supabase service_role key and DB password.** Both were
      pasted in this chat session and must be treated as compromised —
      Settings → API → reset service_role key; Settings → Database → reset
      password. Update `.env.local` after rotating.
- [ ] **Decide and configure the production deployment target.**
      `vercel.json` schedules `/api/cron/process-jobs`, implying Vercel, but
      nothing is actually deployed yet. Set `CRON_SECRET` to a real secret
      there (currently a placeholder in `.env.local`) and confirm the cron
      fires.

## P1 — correctness gaps

- [ ] **Matches/Coverage/Offered-products exports are still curated, not
      full-column.** Only the Suppliers export was fixed to include every
      column (this session). `matches` (in `src/lib/export/query.ts`) is
      missing `remarks` and `gemini_model_used`; there's no dedicated
      Offered-products list/export page at all (only visible per-supplier on
      the detail page, with no export button there). Apply the same
      "curated table view, full export" pattern used for Suppliers.
- [ ] **Bulk KYS import doesn't write a status-history audit row.**
      `importKysDatabase` (`src/app/dashboard/import/actions.ts`) updates
      `suppliers` directly with no diff logged to `supplier_status_history`.
      The single-`.docx` extraction path (`src/lib/jobs.ts`
      `processKysExtraction`) *does* diff and log. Since bulk import is the
      primary way data is actually loaded right now, re-importing an updated
      spreadsheet currently leaves no change trail — inconsistent with the
      single-upload path and a gap for anyone auditing what changed between
      versions.
- [ ] **Re-importing a KYS spreadsheet can silently shrink a jsonb detail
      group.** In `kys-import.ts`, each jsonb group (`regulatory`,
      `technical`, `commercial`, `ethics`, `attachments`) is built fresh from
      whatever cells are non-empty in the *new* file and then the whole
      column is overwritten via `.update()`. If a re-imported sheet has fewer
      populated detail cells than before (partial re-export, a column
      renamed/dropped upstream), previously captured detail in that group is
      lost, not merged. Scalar fields don't have this problem (nulls are
      skipped, not written) — only the jsonb groups. Fix: merge new keys into
      the existing jsonb object instead of replacing it wholesale, or make
      the loss explicit with a confirmation step.
- [ ] **Priority products have no de-dup.** `addPriorityProduct` and
      `importPriorityProducts` (`src/app/dashboard/priority/actions.ts`)
      always `insert`, never upsert. Re-importing the same priority list (or
      adding overlapping entries) creates duplicate rows, which then
      double-count in the coverage matrix and get matched against twice.
      Needs either a uniqueness constraint (e.g. on
      `product_name + strength + form`) with upsert semantics, or an explicit
      "replace the whole list" import mode.
- [ ] **Job queue has a race condition.** `processPendingJobs`
      (`src/lib/jobs.ts`) selects `status = 'pending'` rows and only flips a
      row to `'processing'` once it starts working on it — there's no
      atomic claim. If the cron and someone's manual "Process pending" click
      overlap (very possible at a 2-minute cron interval), both can select
      and process the same job, double-charging the Gemini call and
      potentially writing conflicting output. Fix with a claim pattern (e.g.
      `UPDATE ... SET status='processing' WHERE status='pending' ... RETURNING`
      in one statement) instead of select-then-update.

## P2 — polish / scaling

- [ ] **No in-app team management.** Admins add users and set roles via raw
      SQL in the Supabase dashboard (see README §3). The original plan's
      "admin Add-user form" option was never built — only the manual-SQL path
      exists. Low priority while the team is small, but worth building once
      more than 2–3 people need accounts.
- [ ] **No self-service or admin-triggered password reset.** Per
      `DECISIONS.md` §4, this was an accepted v1 gap — still true.
- [ ] **No molecule/synonym normalization table.** Per `DECISIONS.md` §3,
      matching relies purely on the Gemini prompt to catch salt/spelling
      variants (e.g. Bilastina/Bilastine). Revisit if repeat-run variance on
      matching turns out to be a real problem once tested against real data.
- [ ] **No "re-match all suppliers" bulk action.** `DECISIONS.md` §2 made
      on-demand re-matching (per-supplier) the deliberate choice, but there's
      currently no batch action for "the priority list changed materially,
      re-match everyone" — an admin has to click Re-match on each supplier
      one at a time.
- [ ] **`xlsx` (SheetJS) npm package carries known advisories.** Mitigated
      today by admin-only, server-side reads in array mode (avoids the
      object-key prototype-pollution path) — see the commit that introduced
      it. Consider vendoring a patched build from SheetJS's own CDN if this
      needs to be airtight.
- [ ] **Zero automated tests.** Nothing covers the header-fuzzy-matching
      parsers (`xlsx.ts`, `kys-import.ts`), the Gemini schema validation, RLS
      policies, or job-queue retry logic — all of which are fragile to real
      -world header wording changes. This is the single largest risk given
      how much of this app is "parse a spreadsheet someone typed by hand."
  - No pagination anywhere (Suppliers, Matches, Coverage). Fine at ~21
      suppliers; the Coverage heatmap in particular does a full client-side
      pivot that will get slow at hundreds of suppliers × hundreds of
      priority products.
- [ ] **No file-attachment storage for Section H.** "Required attachments"
      columns just capture whatever text was in the cell (often "Yes" or "can
      be provided") — there's no actual PDF/certificate upload tied to a
      supplier, unlike the KYS `.docx` / product `.xlsx` uploads which do use
      Storage buckets. Build this if actual certificate files need to live in
      the app.
- [ ] **No failure alerting.** Failed jobs just sit with `status = 'failed'`
      on the Jobs page — nothing proactively notifies an admin. Fine at
      current volume; revisit if job failures become common enough to miss.

---

## How to use this file

Pick the top unchecked P0 item, fix it, check it off, commit. When a section
empties out, delete it. If you find a new gap while working on something
else, add it here rather than fixing it inline unless it's small.
