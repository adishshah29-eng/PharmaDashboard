# Decisions & operating notes

Resolves the open decisions from the implementation plan (§9) and records the
hardening posture (Phase 5).

## 1. Gemini free tier vs. paid tier for confidential data

**Status: decision pending — recommendation below.**

On the Gemini **free tier**, Google may use submitted prompts/data to improve
their products. KYS forms contain confidential commercial terms, contact
details, and compliance data.

- **Extraction & matching run server-side only** (never from the browser), so
  the API key is never exposed.
- The model is a **config change**, not an architecture change
  (`GEMINI_MODEL_EXTRACTION` / `GEMINI_MODEL_MATCHING`), so moving a specific
  call path to a paid tier later is a one-line change.

**Recommendation:** acceptable to start on the free tier for a pilot; move the
KYS-extraction call path (which sees the most sensitive text) to a low-cost
paid tier once volume justifies it. Revisit before onboarding real supplier
data at scale.

## 2. Re-matching when the priority list changes

**Decision: re-match on demand, not automatically.**

Editing `priority_products` does **not** auto-rematch every supplier (that
could fan out into hundreds of Gemini calls). Instead, each supplier detail
page exposes a **Re-match** action that enqueues a fresh `product_matching`
job. Matching is idempotent — it clears the supplier's prior matches before
writing new ones.

## 3. Molecule normalization

**Decision: rely on the model, with salt/spelling variants handled in-prompt.**

The matching prompt explicitly instructs the model to treat salt/spelling
variants as matches (e.g. "Bilastina" = "Bilastine"). A curated synonym table
can be added later if repeat-run variance proves a problem; the prompt keeps
the priority list byte-stable across calls to reduce variance in the meantime.

## 4. Auth & access control

- **Email + password only** (Supabase Auth). No magic links, OAuth, or public
  sign-up. Accounts are created by an admin; a `profiles` row is required for
  any access.
- **Roles:** `admin` (upload, edit, add users, export) and `viewer` (read +
  export). Enforced by RLS on every table via `is_team_member()` / `is_admin()`.
- **Storage** buckets are private; uploads are scoped to the uploader's folder.

## 5. Rate-limit safety

- Gemini calls go through a Postgres-backed job queue (`gemini_jobs`), never a
  tight loop or the browser.
- The queue drains **one job at a time with ~6s spacing**, well under the
  free-tier ~15 req/min ceiling.
- Failures retry automatically (back to `pending`) up to **5 attempts**, then
  flag `failed` for manual review.
- `/api/cron/process-jobs` is scheduled every 2 minutes (`vercel.json`) and is
  protected by `CRON_SECRET`.

## 6. Export safety

- Exports run server-side under the user's RLS, so a viewer can only export
  rows they can read.
- Single exports are capped at 50k rows.
- Every export writes an `export_log` audit row (who, dataset, filters, count),
  visible to admins at `/dashboard/exports`.
