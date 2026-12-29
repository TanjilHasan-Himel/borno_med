# বিডি ডায়াগনস্টিক সেন্টার (BD Diagnostic Center)

Multi-branch healthcare & diagnostic center platform built for the **Borno Code Full Stack Developer Technical Assessment**.

- **Live Web App (Vercel):** https://borno-med.vercel.app
- **Live Backend API (Render):** https://borno-med.onrender.com
- **API Docs (Swagger UI):** https://borno-med.vercel.app/api/docs *(OpenAPI JSON at `/api/docs.json`)*
- **Submission Write-Up:** [docs/SUBMISSION_DOC.md](docs/SUBMISSION_DOC.md)

---

## System Flow Chart

```mermaid
flowchart TD
    classDef startNode fill:#0C4E46,stroke:#083832,stroke-width:2px,color:#FFFFFF,font-weight:bold
    classDef patientNode fill:#E6F4F1,stroke:#0F766E,stroke-width:1.5px,color:#0F2A26
    classDef doctorNode fill:#EFF6FF,stroke:#1D4ED8,stroke-width:1.5px,color:#1E3A8A
    classDef labNode fill:#FEF3C7,stroke:#B45309,stroke-width:1.5px,color:#78350F
    classDef billingNode fill:#F3E8FF,stroke:#7E22CE,stroke-width:1.5px,color:#581C87
    classDef guardNode fill:#FEE2E2,stroke:#B91C1C,stroke-width:1.5px,color:#7F1D1D
    classDef liveNode fill:#DCFCE7,stroke:#15803D,stroke-width:1.5px,color:#14532D

    A["Patient / Staff Entry (/login or /reception)"]:::startNode
    A --> B{"Auth & Role Check\n(JWT HttpOnly Cookie + RBAC)"}:::guardNode

    B -- "PATIENT" --> P1["Global MRN Profile (CB-YYYY-NNNN)\nPhone Link Across 3 Branches + QR & Barcode"]:::patientNode
    B -- "ADMIN / RECEPTIONIST" --> R1["Cross-Branch Lookup & Walk-In\nOnboard Doctors (/reception) & Staff (/profile)"]:::billingNode

    P1 --> C["Pick Branch or All Specialists\n(Medicine, Cardiology, Pediatrics, Neurology, Neurosurgeon)"]:::patientNode
    R1 --> C

    C --> D["POST /api/appointments\nBEGIN Transaction + SELECT ... FOR UPDATE"]:::startNode
    D --> DCheck{"Slot OPEN?\n(ux_appointments_active_slot)"}:::guardNode
    DCheck -- "Race / Already Taken" --> D409["409 SLOT_UNAVAILABLE\nNo Double Booking"]:::guardNode
    DCheck -- "Available" --> DCommit["Auto NEW vs FOLLOW-UP (30 days)\nCreate Appointment + Invoice + Alert + Audit Log\nCOMMIT"]:::liveNode

    DCommit --> SSE1["Live SSE Push (/api/events/queue)\nZero-PII TV Board (/queue) + Patient ETA"]:::liveNode
    DCommit --> DOC1["Doctor Console (/doctor)\nCall In + Vitals + Clinical Advice / Rx"]:::doctorNode

    DOC1 --> EMG["Emergency Delay / Cancel\nAtomic Bulk Shift + Queue Patient Alerts"]:::guardNode
    DOC1 --> SLIP["Visit & Rx Sheet (A4 / 1-Click jsPDF)\nTracking No + Code-39 Barcode + QR + Booth Routing"]:::doctorNode
    DOC1 --> LAB0["Multi-Test Order (testIds[])\nAuto Invoices + Booth Routing\n(Sample Booth 1 / X-Ray 105 / ECG 108)"]:::doctorNode

    LAB0 --> LAB1["Lab Pipeline (/lab)\nORDERED -> SAMPLE_COLLECTED -> PROCESSING"]:::labNode
    LAB1 --> LVer{"Optimistic Lock Check\n(WHERE version = $v)"}:::guardNode
    LVer -- "Stale Edit" --> L409["409 VERSION_CONFLICT\nReload Latest Server Row"]:::guardNode
    LVer -- "Valid" --> LAB2["PENDING_REVIEW\n(Draft Values Hidden From Patient)"]:::labNode

    LAB1 --> SSE2["Live SSE 'lab_update'\nUpdates Patient 5-Step Progress Bar"]:::liveNode
    LAB2 --> PATH{"PATHOLOGIST Only?\n(last_edited_by != reviewer)"}:::guardNode
    PATH -- "Tech / Self-Approve" --> P403["403 SELF_APPROVAL_BLOCKED"]:::guardNode
    PATH -- "Approved (Single or Batch)" --> LAB3["APPROVED Report\nSSE 'report_ready' + Patient PDF Download"]:::liveNode

    DCommit --> INV["Append-Only Billing Ledger (/reception)\nPartial Pay / Discount Cap (20%) / Refund\n(Invoices Blocked From Doctor & Lab: 403)"]:::billingNode
    INV --> AUD["Immutable DB Triggers\n(payment_transactions & audit_logs)"]:::guardNode
    LAB3 --> AUD
    R1 --> AUD
    AUD --> PROF["Isolated /profile & Admin KPIs\n(Own Audit Trail: /api/audit-logs/me)"]:::startNode
```

---

## Entity Relationship Diagram (ERD)

*(Full schema invariants documented in [docs/ERD.md](docs/ERD.md) and `supabase/migrations/`.)*

```mermaid
erDiagram
  branches ||--o{ users : assigns
  branches ||--o{ doctors : hosts
  branches ||--o{ patients : home_branch
  branches ||--o{ appointment_slots : schedules
  branches ||--o{ appointments : serves
  branches ||--o{ lab_orders : processes
  branches ||--o{ invoices : bills

  users ||--o| patients : owns_portal
  users ||--o| doctors : doctor_profile
  users ||--o{ payment_transactions : records
  users ||--o{ audit_logs : actor

  doctors ||--o{ appointment_slots : has
  doctors ||--o{ appointments : consults
  doctors ||--o{ lab_orders : orders

  patients ||--o{ appointments : books
  patients ||--o{ lab_orders : undergoes
  patients ||--o{ invoices : billed
  patients ||--o{ notification_outbox : receives

  appointment_slots ||--o| appointments : active_unique_slot
  appointments ||--o| invoices : generates

  lab_tests ||--o{ lab_orders : catalog_item
  lab_orders ||--o| invoices : generates

  invoices ||--o{ payment_transactions : append_only_ledger
```

---

## Demo Credentials (Password: `Demo@1234`)

| Role | Email | Password | Branch |
|---|---|---|---|
| **Admin** | `admin@haspataltech.demo` | `Demo@1234` | All branches (KPIs, Audit Log, Onboard Doctor) |
| **Receptionist** | `reception@haspataltech.demo` | `Demo@1234` | Panthapath (Lookup, Walk-in, Billing, Outbox) |
| **Doctor** | `doctor@haspataltech.demo` | `Demo@1234` | Panthapath (Live Queue, Rx PDF, Multi-test Order) |
| **Lab Tech** | `lab@haspataltech.demo` | `Demo@1234` | Panthapath (Collect Sample, Result Presets, 409 Lock) |
| **Pathologist** | `pathologist@haspataltech.demo` | `Demo@1234` | Panthapath (Review & Single/Batch Approve) |
| **Patient** | `patient@haspataltech.demo` | `Demo@1234` | Panthapath (Profile QR/Barcode, Booking, Live Sample Progress, PDFs) |

*(Additional seeded specialists: Pediatrics `doctor2@haspataltech.demo`, Neurology `doctor3@haspataltech.demo`, Cardiology `doctor4@haspataltech.demo`, Neurosurgeon `doctor5@haspataltech.demo`.)*

---

## What It Solves (Focused High-Depth Scope)

1. **Multi-branch unified patient identity** — Global `MRN` (`CB-YYYY-NNNN`) + normalized phone prevents duplicate re-registration across Panthapath, Dhanmondi, and Uttara.
2. **Double-booking-proof appointments + atomic invoicing** — Row-level lock (`SELECT ... FOR UPDATE`) plus partial unique index (`ux_appointments_active_slot`) inside one PostgreSQL transaction.
3. **Real-time live queue (SSE) + emergency schedule changes** — Zero-PII waiting-room TV board (`/queue`), dynamic rolling ETA, live 5-step Patient lab progress updates (`lab_update`), atomic bulk delay/cancel with queued patient notifications.
4. **Diagnostic lab workflow + optimistic locking + separation of duties** — `ORDERED → SAMPLE_COLLECTED → PROCESSING → PENDING_REVIEW → APPROVED`, multi-test consultation orders routed to booths (`Sample Booth 1`, `X-Ray Room 105`, `ECG Room 108`), `version` conflict protection (`409`), pathologist-only single/batch approval, draft values hidden from patients.
5. **Append-only billing ledger, Rx/Lab PDFs & doctor onboarding** — Integer BDT, server-derived balances, capped discounts with reason, validated refunds, DB triggers blocking `UPDATE`/`DELETE` on `payment_transactions` and `audit_logs`, 1-click downloadable A4 PDFs with Code-39 1D Barcodes + QR codes, and Admin doctor onboarding with public `/doctors/[id]` pages.

## Tech Stack

- **Frontend:** Next.js 15 (App Router, TypeScript), Tailwind CSS, `lucide-react`, `qrcode.react`, `jsPDF`
- **Backend:** Express.js 4 (TypeScript), Zod, `pg` (node-postgres), `bcryptjs`, `jsonwebtoken`, Swagger UI (`/api/docs`)
- **Database:** PostgreSQL (Supabase hosted, IPv4 Session Pooler) with RLS locked down
- **Tests:** Vitest + Supertest hitting real PostgreSQL

## Local Setup

1. **Configure environment files** (never commit `.env` files):
   - Copy `backend/.env.example` → `backend/.env` and set `DATABASE_URL` + `JWT_SECRET`.
   - Copy `frontend/.env.example` → `frontend/.env.local` (`BACKEND_INTERNAL_URL=http://127.0.0.1:4000`).
2. **Install & seed:**
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   npm --prefix backend run migrate
   npm --prefix backend run seed
   ```
3. **Run locally:**
   ```bash
   npm --prefix backend run dev   # http://localhost:4000 (Swagger at /api/docs)
   npm --prefix frontend run dev  # http://localhost:3000
   ```

## Running Automated Tests

Requires `DATABASE_URL` in `backend/.env` pointing to PostgreSQL with migrations applied:

```bash
cd backend
npm test
```

## Disclaimer

All patient records, doctors, and diagnostic reports in this application are fictional.
