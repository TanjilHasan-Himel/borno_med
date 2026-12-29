# বিডি ডায়াগনস্টিক সেন্টার (BD Diagnostic Center) — Technical Assessment Submission

> **Evaluator Quick Links**
> - **Live Web App (Frontend on Vercel):** https://borno-med.vercel.app
> - **Live Backend API (Render):** https://borno-med.onrender.com
> - **Interactive API Docs (Swagger UI):** https://borno-med.vercel.app/api/docs *(OpenAPI JSON: `/api/docs.json`)*
> - **GitHub Repository (Frontend + Backend + Migrations + Tests):** https://github.com/TanjilHasan-Himel/borno_med
> - **Visual ERD (Rendered on GitHub):** https://github.com/TanjilHasan-Himel/borno_med/blob/main/docs/ERD.md

---

## 1. Understanding the Business Challenges

As a multi-branch diagnostic center grows from a single spreadsheet-driven clinic into multiple centers serving thousands of patients, manual coordination breaks down along five failure points:

1. **Booking contention & invisible wait times:** Multiple staff/patients claiming the same slot causes double-booking; patients crowd the reception desk because serial progress and delays are not visible remotely.
2. **Unannounced schedule disruptions:** Doctor emergencies force receptionists to phone patients one by one.
3. **Opaque, overwrite-prone diagnostic workflows:** Samples get stuck between collection, processing, and sign-off; concurrent edits silently overwrite results without accountability.
4. **Fragmented patient records across branches:** Visiting a second branch forces duplicate registration and hides past reports.
5. **Fragile manual finance & missing operational visibility:** Overwriting a single "paid" number loses history for partial payments, discounts, and refunds; management lacks branch-wise live metrics.

---

## 2. Problems Identified & Prioritized (Depth Over Breadth)

Rather than building a bloated hospital ERP in 24 hours, I prioritized **five high-impact operational problems** where real-world correctness, concurrency, and security matter most:

1. **Unified Global Patient Identity** — Single `MRN` (`CB-YYYY-NNNN`) + normalized phone across Panthapath, Dhanmondi, and Uttara, complete with a patient QR/Barcode Health Profile card.
2. **Race-Condition-Free Appointment Booking + Atomic Invoicing** — Slot reservation, `NEW` vs `FOLLOW_UP` detection (auto-detected within 30 days), serial assignment, and invoice creation succeed or roll back together.
3. **Real-Time Live Queue (SSE) + Atomic Emergency Schedule Changes** — Zero-PII waiting-room TV board (`/queue`), dynamic rolling ETA, live Patient Portal updates (`appointment`, `schedule_change`, `lab_update`, `report_ready`), and atomic bulk delay/cancel alerts.
4. **Diagnostic Sample-to-Report Pipeline with Optimistic Locking & Separation of Duties** — `ORDERED → SAMPLE_COLLECTED → PROCESSING → PENDING_REVIEW → APPROVED`, multi-test consultation orders routed to booths (`Sample Booth 1`, `X-Ray Room 105`, `ECG Room 108`), `version` conflict protection (`409`), pathologist-only single/batch sign-off, and hidden draft results for patients.
5. **Append-Only Billing Ledger, Immutable Audit Trail & Branch Ops Snapshot** — Integer BDT, server-derived balances, capped discounts with mandatory reason, validated refunds, immutable DB-triggered `audit_logs` & `payment_transactions`, plus Admin Doctor Onboarding with shareable `/doctors/[id]` QR profiles and downloadable A4 Rx/Lab PDFs with 1D Code-39 barcodes.

**Intentionally deferred:** Full MedEx medicine inventory database, separate per-patient physical databases (using single unified MRN database + row-scoped RBAC instead), sub-room multi-hop queue orchestration beyond booth routing slips, insurance claims, and paid SMS gateways (simulated via outbox preview cards).

---

## 3. Proposed Solution & End-to-End System Flow

### Architecture Stack
- **Frontend:** Next.js 15 (App Router, TypeScript), Tailwind CSS, `lucide-react`, `qrcode.react`, `jsPDF` (vector 1D Code-39 barcodes + QR PDFs), hosted on **Vercel** with `/api/*` rewrites keeping `HttpOnly` cookies first-party.
- **Backend:** Express.js 4 + TypeScript + Zod validation + parameterized `pg` (node-postgres), hosted on **Render**, Swagger UI at `/api/docs`.
- **Database:** PostgreSQL hosted on **Supabase** (`supabase/migrations/`), connected over IPv4 Session Pooler with Row Level Security (`RLS`) enabled and zero public policies.
- **Real-Time:** Server-Sent Events (SSE) with 25-second heartbeats and automatic polling fallback.

### Core End-to-End Flow Chart

```text
[1. Patient / Walk-In Onboarding]
   Register / Lookup by Mobile Phone or Global MRN (CB-YYYY-NNNN)
        │  (Auto-links walk-in records across Panthapath, Dhanmondi, Uttara)
        ▼
[2. Double-Booking-Proof Booking (Single PostgreSQL Transaction)]
   BEGIN
     -> SELECT slot ... FOR UPDATE OF s (row lock blocks concurrent racers)
     -> Check OPEN + Partial Unique Index (ux_appointments_active_slot)
     -> Auto-detect NEW vs FOLLOW_UP (same doctor within 30 days)
     -> INSERT appointment + INSERT invoice + queue outbox alert + write audit_logs
   COMMIT -> Emit SSE event to /queue TV Board (zero PII) & /patient Portal
        │
        ▼
[3. Doctor Consultation & Multi-Test Routing (/doctor)]
   Call In -> Record/View Vitals -> Write Clinical Advice / Rx
   -> Order Multiple Tests (testIds[]) -> Auto-generate Invoices + Booth Routing
   -> Download/Print A4 Visit & Rx PDF (Tracking No + 1D Barcode + QR Code)
        │
        ▼
[4. Diagnostic Lab Pipeline & Separation of Duties (/lab)]
   ORDERED -> SAMPLE_COLLECTED -> PROCESSING -> PENDING_REVIEW -> APPROVED
   (Each transition checks WHERE id=$id AND version=$v -> 409 on concurrent edit)
   (Live SSE 'lab_update' updates Patient Portal 5-step progress bar in real time)
   (Only PATHOLOGIST can Approve / Batch-Approve; SELF_APPROVAL_BLOCKED = 403)
        │
        ▼
[5. Verified Report, Append-Only Billing & Branch Ops (/patient & /reception)]
   Patient downloads verified Lab Report PDF (Tracking Barcode + Pathologist Sign-off)
   Reception records partial payments / capped discounts / refunds (immutable ledger)
   Admin views branch-wise KPIs, audit diff log, and onboards new doctors
```

---

## 4. Database Schema & Entity Relationship Diagram (ERD)

**Visual Mermaid ERD (renders directly on GitHub):**
https://github.com/TanjilHasan-Himel/borno_med/blob/main/docs/ERD.md

*(Migrations: `supabase/migrations/20261229000100_init_carebridge.sql`, `20261229000200_audit_geo.sql`, `20261229000300_rx_routing_profile.sql`)*

### Core Tables & Key Database Invariants (12 Tables)
1. **`branches`** (`id, code, name, address, phone, active`) — Center directory (`PAN`, `DHA`, `UTT`).
2. **`users`** (`id, email, password_hash, full_name, role, branch_id, active`) — Single auth identity across roles (`PATIENT`, `RECEPTIONIST`, `DOCTOR`, `LAB_TECH`, `PATHOLOGIST`, `ADMIN`).
3. **`patients`** (`id, user_id, mrn, full_name, phone, age_years, gender, blood_group, allergies, last_bp, last_pulse_bpm, last_weight_kg, home_branch_id`) — `UNIQUE(phone)` + sequence `mrn` (`CB-YYYY-NNNN`) stops cross-branch duplicates.
4. **`doctors`** (`id, user_id, branch_id, specialty, qualifications, bio, room_no, consultation_fee_bdt, avg_consult_min, emergency_message`) — Hosts shareable `/doctors/[id]` profiles.
5. **`appointment_slots`** (`id, doctor_id, branch_id, slot_date, start_time, end_time, serial_no, status, delay_minutes, version`) — Lockable schedule units.
6. **`appointments`** (`id, slot_id, patient_id, doctor_id, branch_id, serial_no, status, visit_type, reason, rx_advice, bp_reading, pulse_bpm, weight_kg, temp_f, version`) — Protected by **partial unique index** `ux_appointments_active_slot ON appointments (slot_id) WHERE status <> 'CANCELLED'`.
7. **`lab_tests`** (`id, code, name, department, room_label, price_bdt, unit, reference_range`) — Catalog mapped to collection booths/imaging rooms.
8. **`lab_orders`** (`id, order_no, patient_id, branch_id, ordered_by, doctor_id, test_id, status, sample_code, result_value, result_summary, last_edited_by, reviewed_by, approved_at, version`) — Optimistic-locked diagnostic state machine.
9. **`invoices`** (`id, invoice_no, patient_id, branch_id, appointment_id, lab_order_id, description, subtotal_bdt, discount_bdt, discount_reason, status, version`) — Integer BDT with `CHECK (discount_bdt <= subtotal_bdt)`.
10. **`payment_transactions`** (`id, invoice_id, tx_type, method, amount_bdt, recorded_by, note, created_at`) — **Append-only ledger** (`UPDATE`/`DELETE` blocked by DB trigger `prevent_immutable_mutation()`).
11. **`notification_outbox`** (`id, patient_id, event_type, channel, title, body, status`) — Async delivery queue processed via `FOR UPDATE SKIP LOCKED`.
12. **`audit_logs`** (`id, actor_id, actor_role, branch_id, entity_type, entity_id, action, reason, before_json, after_json, ip_hash_short, geo_country, geo_city, created_at`) — **Immutable** accountability trail (`UPDATE`/`DELETE` blocked by trigger).

---

## 5. Key Technical & Architectural Decisions

| Decision | Benefit | Trade-off / Alternative |
|---|---|---|
| **Partial unique index + `SELECT ... FOR UPDATE`** | Physically impossible to double-book the same slot even under 10+ concurrent requests | Slight lock wait on one hot slot, negligible at clinic scale |
| **Optimistic locking (`version`) on lab orders** | Prevents silent lost updates without holding long DB locks while staff type | Users see a `409 Conflict` banner and reload latest server values |
| **Append-only `payment_transactions` & `audit_logs` triggers** | Financial balances never drift; accountability cannot be bypassed even by bugs | Balances derived via indexed SQL `SUM` instead of a mutable column |
| **Integer BDT currency** | Zero floating-point rounding defects | Switch to minor units (paisa) if fractional currencies were needed |
| **Separation of duties (`LAB_TECH` vs `PATHOLOGIST`)** | Blocks self-approval (`403`) and hides draft results (`NULL`) from patients until approved | Requires distinct reviewer role during demo/operations |
| **Row-level RBAC on single PostgreSQL DB + SSE** | Every role only sees authorized rows without separate DBs; updates push without page reloads | Single-instance SSE; documented upgrade path to Postgres `LISTEN/NOTIFY` or Redis |
| **RLS enabled with zero public policies on Supabase** | Blocks direct `anon` PostgREST access; Express enforces all auth/RBAC | All API traffic funnels through Express + first-party Next.js proxy |

---

## 6. Business Assumptions & Edge-Case Handling

- **Fictional Data:** All patient records, doctors, and diagnostic reports are 100% fictional across Dhaka branches (`Panthapath`, `Dhanmondi`, `Uttara`).
- **Mid-Transaction Failures:** Booking + slot update + invoice + notification + audit run inside one `BEGIN/COMMIT/ROLLBACK` block; any failure rolls back the slot cleanly (`tested in critical.test.ts`).
- **Concurrent Editing:** Stale `version` on `/api/lab-orders/:id` rejects writes with `409 VERSION_CONFLICT` and returns current server state.
- **Overpayment, Discount Caps & Over-Refunds:** Receptionist discounts cap at `20%` (`MAX_DISCOUNT_PERCENT`, `ADMIN` up to `100%` with reason); payments exceeding net due or refunds exceeding net paid return `400`.
- **Zero-PII Waiting Room TV (`/queue`):** Public endpoints omit names, mobile numbers, and MRNs—exposing only serial numbers, room numbers, wait counts, and ETAs.

---

## 7. Demo Credentials (All Roles — Password: `Demo@1234`)

| Role | Email | Password | Primary Capabilities |
|---|---|---|---|
| **Admin** | `admin@haspataltech.demo` | `Demo@1234` | Cross-branch KPIs, Audit Log, Onboard New Doctor, full oversight |
| **Receptionist** | `reception@haspataltech.demo` | `Demo@1234` | Cross-branch phone/MRN lookup, walk-in booking, billing ledger, Email/SMS outbox |
| **Doctor** | `doctor@haspataltech.demo` | `Demo@1234` | Live serial control, Rx Notes + 1-click PDF/Barcode slip, Multi-test order, Emergency shift |
| **Lab Tech** | `lab@haspataltech.demo` | `Demo@1234` | Sample collection, preset/custom findings entry, submit for review, optimistic lock |
| **Pathologist** | `pathologist@haspataltech.demo` | `Demo@1234` | Review `PENDING_REVIEW` reports, single or batch **Approve & Publish** |
| **Patient** | `patient@haspataltech.demo` | `Demo@1234` | Patient QR/Barcode profile, slot booking, live 5-step sample progress, report PDFs & invoices |

*(Additional seeded accounts: `doctor2@haspataltech.demo`, `doctor3@haspataltech.demo`, and `patient2@haspataltech.demo` for cross-patient IDOR verification.)*

---

## 8. Local Setup & Running Automated Tests

### Local Setup
```bash
# 1. Clone repo & install dependencies
git clone https://github.com/TanjilHasan-Himel/borno_med.git
cd borno_med
npm --prefix backend install
npm --prefix frontend install

# 2. Configure environment variables (copy .env.example files, never commit .env)
# backend/.env: DATABASE_URL, JWT_SECRET, PORT=4000, FRONTEND_ORIGIN=http://localhost:3000
# frontend/.env.local: BACKEND_INTERNAL_URL=http://127.0.0.1:4000

# 3. Apply SQL migrations & fictional seed data
npm --prefix backend run migrate
npm --prefix backend run seed

# 4. Run locally
npm --prefix backend run dev     # API + Swagger (/api/docs) on http://localhost:4000
npm --prefix frontend run dev    # Web app on http://localhost:3000
```

### Running Automated Tests (12 Real-PostgreSQL Integration Tests)
```bash
cd backend
npm test
```
*Runs Vitest + Supertest (`tests/critical.test.ts` & `tests/acceptance.test.ts`) against PostgreSQL, verifying 10-way concurrent booking race prevention, mid-transaction rollback, lab optimistic lock (`409`), separation of duties (`403`), billing ledger math/guards, emergency delay cascades, doctor onboarding, multi-test batch approval, and zero-PII public queue compliance.*

---

## 9. Known Limitations & Future Improvements

- **Single-instance SSE:** Upgrade in-memory event fan-out to PostgreSQL `LISTEN/NOTIFY` or Redis Pub/Sub before horizontally scaling multiple API replicas.
- **Dedicated Background Worker:** Replace on-demand outbox processing with a scheduled queue worker + real SMS/Email providers (Twilio/SES).
- **Short-lived Checkout Holds:** Add a 5-minute TTL lock when patients pay via online payment gateways.
- **Signed Object Storage:** Archive generated PDF reports in private Supabase Storage buckets with time-limited signed URLs.
- **Free-Tier Cold Starts:** Render free tier sleeps after inactivity (~15–30s initial wake-up on the first request after idle).
