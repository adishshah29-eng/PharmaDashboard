# Supplier KYS & Product Matching Platform

Internal dashboard for supplier Know-Your-Supplier (KYS) intake and product
matching. **Stack:** Next.js (App Router) · Supabase (Postgres + Auth + Storage)
· Gemini API (from Phase 2).

See [`Implementation_Plan_KYS_Platform_v2.md`](./Implementation_Plan_KYS_Platform_v2.md)
for the full plan.

## Status — all phases implemented

- [x] **Phase 1 — Foundation:** Next.js + Supabase, email/password auth,
      `profiles` (admin/viewer) + RLS, schema, private Storage, upload UI.
- [x] **Phase 2 — KYS extraction:** docx → Gemini (schema-enforced JSON) →
      `suppliers` with status-history diffing; rate-limit-safe job queue;
      suppliers list/detail with filtered export.
- [x] **Phase 3 — Product matching:** xlsx ingestion, Gemini Full/Partial/None
      matching, matches view + export.
- [x] **Phase 4 — Cross-supplier dashboard:** priority-list management,
      coverage heatmap + gap list, actions log, export column picker + audit.
- [x] **Phase 5 — Hardening:** retry/backoff, indexes, cron config, RLS review,
      free-vs-paid decision (see `DECISIONS.md`).

Data flow: upload KYS `.docx` → job queue extracts it into a supplier →
import a supplier's product `.xlsx` → job queue matches it against the priority
list → review on the supplier, Matches, and Coverage pages → export anything.

Design notes and resolved open decisions are in [`DECISIONS.md`](./DECISIONS.md).

## Setup

### 1. Create a Supabase project

Then apply the migrations in order — either:

- **CLI:** `supabase link` → `supabase db push`, or
- **Dashboard:** paste each file in `supabase/migrations/` (`0001` → `0003`)
  into the SQL editor in order.

This creates all tables, RLS policies, the reporting views, indexes, and the
two private Storage buckets (`kys-documents`, `product-lists`).

### 2. Configure auth (email + password only)

In the Supabase dashboard → **Authentication → Providers**:

- Enable **Email**, with **password** sign-in.
- Disable magic-link / OTP and all OAuth providers.
- Turn **off** public sign-up (this is an internal tool).

### 3. Create user accounts

No self-service sign-up. Create accounts as an admin:

1. **Authentication → Users → Add user** — set an email + temporary password.
2. Add a matching row to `profiles`:
   ```sql
   insert into profiles (id, full_name, role)
   values ('<auth-user-uuid>', 'Rekha Shah', 'admin');
   ```
   A user with **no** `profiles` row cannot see any data (enforced by RLS).

### 4. Environment variables

Copy `.env.example` to `.env.local` and fill in your Supabase keys:

```bash
cp .env.example .env.local
```

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API (server only) |
| `GEMINI_API_KEY` | Google AI Studio (used from Phase 2) |

### 5. Run

```bash
npm install
npm run dev
```

Open http://localhost:3000 — you'll be redirected to `/login`. Sign in with an
account created in step 3.

### 6. Processing the job queue

Uploads enqueue Gemini jobs; they don't run inline (rate-limit safety).

- **In dev:** open **Jobs** and click **Process pending** (admin).
- **In production:** `vercel.json` schedules `/api/cron/process-jobs` every
  2 minutes. Set `CRON_SECRET` so the endpoint is protected — Vercel Cron sends
  it automatically. Any scheduler works: `GET` the route with
  `Authorization: Bearer $CRON_SECRET`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | Type-check without emitting |
| `npm run lint` | Lint |
