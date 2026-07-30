# Supplier KYS & Product Matching Platform

Internal dashboard for supplier Know-Your-Supplier (KYS) intake and product
matching. **Stack:** Next.js (App Router) · Supabase (Postgres + Auth + Storage)
· Gemini API (from Phase 2).

See [`Implementation_Plan_KYS_Platform_v2.md`](./Implementation_Plan_KYS_Platform_v2.md)
for the full plan.

## Status — Phase 1 (Foundation)

- [x] Next.js + TypeScript + Tailwind scaffold
- [x] Supabase clients (browser / server / service-role)
- [x] Email + password auth, route-protection middleware
- [x] `profiles` table (`admin` / `viewer`) + RLS on all tables
- [x] Database schema migration (`supabase/migrations/0001_init.sql`)
- [x] Upload UI: KYS `.docx` + product `.xlsx` → private Storage buckets

Later phases (KYS extraction, product matching, cross-supplier dashboard,
filtered export) are described in the implementation plan.

## Setup

### 1. Create a Supabase project

Then apply the schema — either:

- **CLI:** `supabase link` → `supabase db push`, or
- **Dashboard:** paste `supabase/migrations/0001_init.sql` into the SQL editor.

This creates all tables, RLS policies, and the two private Storage buckets
(`kys-documents`, `product-lists`).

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

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | Type-check without emitting |
| `npm run lint` | Lint |
