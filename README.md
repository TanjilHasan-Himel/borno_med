# বিডি ডায়াগনস্টিক সেন্টার (BD Diagnostic Center)

Multi-branch healthcare & diagnostic center platform built for the **Borno Code Full Stack Developer Technical Assessment**.

## What It Solves (Focused High-Depth Scope)

1. **Multi-branch unified patient identity** — Global `MRN` (`CB-YYYY-NNNN`) + normalized phone prevents duplicate re-registration across Panthapath, Dhanmondi, and Uttara.
2. **Double-booking-proof appointments + atomic invoicing** — Row-level lock (`SELECT ... FOR UPDATE`) plus partial unique index (`ux_appointments_active_slot`) inside one PostgreSQL transaction.
3. **Real-time live queue (SSE) + emergency schedule changes** — Zero-PII waiting-room TV board (`/queue`), dynamic rolling ETA, atomic bulk delay/cancel with queued patient notifications.
4. **Diagnostic lab workflow + optimistic locking + separation of duties** — `ORDERED → SAMPLE_COLLECTED → PROCESSING → PENDING_REVIEW → APPROVED`, multi-test consultation orders routed to booths (`Sample Booth 1`, `X-Ray Room 105`, `ECG Room 108`), `version` conflict protection (`409`), pathologist-only single/batch approval, draft values hidden from patients.
5. **Append-only billing ledger, Rx slips & doctor onboarding** — Integer BDT, server-derived balances, capped discounts with reason, validated refunds, DB triggers blocking `UPDATE`/`DELETE` on `payment_transactions` and `audit_logs`, printable QR A4 Visit/Rx slips, and Admin doctor onboarding with public `/doctors/[id]` pages.

## Tech Stack

- **Frontend:** Next.js 15 (App Router, TypeScript), Tailwind CSS, `lucide-react`, `qrcode.react`
- **Backend:** Express.js 4 (TypeScript), Zod, `pg` (node-postgres), `bcryptjs`, `jsonwebtoken`, Swagger UI (`/api/docs`)
- **Database:** PostgreSQL (Supabase hosted, IPv4 Session Pooler) with RLS locked down
- **Tests:** Vitest + Supertest hitting real PostgreSQL

## Project Structure

```
supabase/migrations/   # SQL schema, indexes, immutability triggers, RLS lock
backend/               # Express TS API, SSE hub, OpenAPI docs, seed & tests
frontend/              # Next.js App Router UI (7 routes)
docs/                  # ERD.md, DEMO_ACCOUNTS.md, SUBMISSION_DOC.md
```

## Local Setup

1. **Configure environment files** (never commit `.env` files):
   - Copy `backend/.env.example` → `backend/.env` and set:
     - `DATABASE_URL` (PostgreSQL connection string; for Supabase on IPv4 networks use the **Session Pooler** URL on port `5432`)
     - `JWT_SECRET` (32+ random characters)
   - Copy `frontend/.env.example` → `frontend/.env.local` (defaults to `BACKEND_INTERNAL_URL=http://127.0.0.1:4000`).

2. **Install dependencies:**
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

3. **Apply schema & seed fictional demo data:**
   ```bash
   npm --prefix backend run migrate
   npm --prefix backend run seed
   ```
   *(Or push migrations via Supabase CLI: `npx supabase db push --dry-run --remote` then `npx supabase db push --remote`.)*

4. **Run locally:**
   ```bash
   npm run dev:api   # http://localhost:4000  (Swagger at /api/docs)
   npm run dev:web   # http://localhost:3000
   ```

## Running Automated Tests

Requires `DATABASE_URL` pointing to a PostgreSQL database with the schema applied:

```bash
cd backend
npm test
```

Tests create and clean up only their own run-prefixed synthetic rows. Covered invariants:
- 10 concurrent bookings on the same slot → `1 × 201`, `9 × 409`, 1 active DB row
- Mid-transaction failure rolls back slot mutation cleanly
- Lab optimistic lock (`409 VERSION_CONFLICT`), illegal transitions, self-approval block, hidden drafts
- Billing ledger partial payment, discount cap, overpayment (`400`), over-refund (`400`)
- Emergency schedule delay cascade & notification queueing
- Unauthenticated `401`, cross-patient IDOR `403`, RBAC `403`, zero PII in public queue

## Documentation

- **API Docs (Swagger):** `/api/docs` (raw JSON at `/api/docs.json`)
- **ERD:** [docs/ERD.md](docs/ERD.md)
- **Demo Credentials:** [docs/DEMO_ACCOUNTS.md](docs/DEMO_ACCOUNTS.md)
- **Assessment Write-Up (Google Doc draft):** [docs/SUBMISSION_DOC.md](docs/SUBMISSION_DOC.md)

## Disclaimer

All patient records, doctors, and diagnostic reports in this application are fictional.
