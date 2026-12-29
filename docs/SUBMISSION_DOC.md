# বিডি ডায়াগনস্টিক সেন্টার (BD Diagnostic Center) — Technical Assessment Write-Up

*(Ready to copy and paste directly into Google Docs with public viewer access.)*

## 1. Understanding the Business Challenges

As a multi-branch diagnostic center grows from a single spreadsheet-driven clinic into multiple centers serving thousands of patients, manual coordination breaks down along five failure points:

1. **Booking contention & invisible wait times:** Multiple staff/patients claiming the same slot causes double-booking; patients crowd the reception desk because serial progress and delays are not visible remotely.
2. **Unannounced schedule disruptions:** Doctor emergencies force receptionists to phone patients one by one.
3. **Opaque, overwrite-prone diagnostic workflows:** Samples get stuck between collection, processing, and sign-off; concurrent edits silently overwrite results without accountability.
4. **Fragmented patient records across branches:** Visiting a second branch forces duplicate registration and hides past reports.
5. **Fragile manual finance & missing operational visibility:** Overwriting a single "paid" number loses history for partial payments, discounts, and refunds; management lacks branch-wise live metrics.

---

## 2. Problems Prioritized (Depth Over Breadth)

Rather than building a bloated hospital ERP in 24 hours, I prioritized **five high-impact operational problems** where real-world correctness, concurrency, and security matter most:

1. **Unified Global Patient Identity** (single `MRN` + normalized phone across Panthapath, Dhanmondi, and Uttara).
2. **Race-Condition-Free Appointment Booking + Atomic Invoicing** (slot reservation, serial assignment, and invoice creation succeed or roll back together).
3. **Real-Time Live Queue (SSE) + Atomic Emergency Schedule Changes** (zero-PII waiting-room TV board, dynamic rolling ETA, bulk delay/cancel with queued patient notifications).
4. **Diagnostic Sample-to-Report Pipeline with Optimistic Locking & Separation of Duties** (`ORDERED → SAMPLE_COLLECTED → PROCESSING → PENDING_REVIEW → APPROVED`), multi-test consultation ordering routed to booths (`Sample Booth 1`, `X-Ray Room 105`, `ECG Room 108`), pathologist-only single & batch sign-off, `version` conflict protection, and hidden draft results for patients.
5. **Append-Only Billing Ledger, Audit Trail & Branch Ops Snapshot** (integer BDT, derived balances, capped discounts with reason, validated refunds, immutable DB-triggered audit log, plus Admin doctor onboarding + shareable `/doctors/[id]` QR profiles and A4 Visit/Rx slips).

**Intentionally deferred:** Full MedEx medicine inventory database, separate per-patient physical databases (using single unified MRN database + scoped patient portal views instead), full sub-room multi-step physical queue hops beyond booth routing slips, insurance claims, and paid live SMS gateways (simulated via Email/SMS preview cards).

---

## 3. Proposed Solution & Reasoning

- **Frontend:** Next.js (App Router, TypeScript) + Tailwind CSS (`lucide-react`, `qrcode.react`). Clean daylight clinical design with role-specific workspaces (`/patient`, `/reception`, `/doctor`, `/lab`), shareable public doctor profiles (`/doctors/[id]`), printable QR A4 Visit/Rx + lab routing slips, a public TV-ready live queue screen (`/queue`), and Next.js `/api/*` rewrites so `HttpOnly` auth cookies stay first-party.
- **Backend:** Express.js 4 + TypeScript + Zod validation + parameterized `pg` (node-postgres). Using raw parameterized SQL instead of a heavy ORM eliminates pooler/codegen friction and makes explicit row locks (`SELECT ... FOR UPDATE`), partial unique indexes, and transactions transparent.
- **Database:** PostgreSQL hosted on Supabase (`medtest`, connected over the IPv4 Session Pooler). Migrations live in `supabase/migrations/`.
- **Real-Time:** Server-Sent Events (SSE) with 25-second heartbeats and automatic polling fallback when disconnected. SSE was chosen over WebSockets because queue updates and report alerts are server-to-client, auto-reconnect natively in browsers, and pass cleanly through standard HTTP proxies.
- **API Docs:** OpenAPI 3.0 specification served via Swagger UI at `/api/docs`.

---

## 4. Key Technical & Architectural Decisions

| Decision | Benefit | Trade-off / Alternative |
|---|---|---|
| **Partial unique index + `SELECT ... FOR UPDATE`** | Physically impossible to double-book the same slot even across concurrent workers | Slight lock contention on a single hot slot, negligible at clinic scale |
| **Optimistic locking (`version`) on lab orders** | Prevents lost updates without holding long DB locks while staff type | Users see a `409 Conflict` banner and must review/reload latest server state |
| **Append-only `payment_transactions` & `audit_logs` + DB triggers** | Financial balances never drift; accountability cannot be bypassed even by app bugs | Requires SQL `SUM` aggregation instead of reading one mutable column (indexed & fast) |
| **Integer BDT currency** | Zero floating-point rounding defects | Would switch to minor units (paisa) if fractional currencies were required |
| **Separation of duties (`LAB_TECH` vs `PATHOLOGIST`)** | Blocks self-approval and hides draft values from patients until approved | Requires distinct reviewer accounts during workflows |
| **SSE in-memory fan-out** | Minimal complexity, zero extra broker cost | Single backend instance; documented upgrade path to Postgres `LISTEN/NOTIFY` or Redis Pub/Sub |
| **RLS enabled with zero public policies on Supabase** | Locks down Supabase's public PostgREST `anon` endpoint; Express enforces all auth/RBAC | All data access routes through the Express server |
| **Simulated outbox with `FOR UPDATE SKIP LOCKED`** | Demonstrates safe async retry queue semantics without paid SMS providers | Delivery is triggered on-demand via `/api/notifications/process` rather than a dedicated cron worker |

---

## 5. Business Assumptions

- All patient records, doctors, and diagnostic findings are **100% fictional** (Dhaka branches: Panthapath, Dhanmondi, Uttara).
- Normalized Bangladesh mobile numbers (`01XXXXXXXXX`) uniquely identify a patient across branches; walk-in records link automatically when a patient later creates a portal account with the same phone.
- Receptionist discounts are capped at `20%` (`MAX_DISCOUNT_PERCENT`), while `ADMIN` can waive up to `100%` with a mandatory reason.
- Public waiting-room TV screens (`/queue`) must **never** expose patient names, phones, or MRNs — only serial numbers, statuses, room numbers, and estimated wait times.

---

## 6. How the Solution Addresses the Selected Challenges

- **Simultaneous double-booking:** Proven with a 10-way concurrent booking test (`1 × 201 Created`, `9 × 409 Conflict`, exactly 1 active DB row).
- **Halfway operation failures:** Booking + serial allocation + invoice + notification + audit execute inside a single `BEGIN/COMMIT/ROLLBACK` transaction.
- **No-refresh updates:** Doctor calls `Call In` / `Complete` / `Emergency Delay` → SSE immediately updates `/queue` and `/patient`.
- **Concurrent editing & accountability:** Editing a stale lab order version returns `409 VERSION_CONFLICT` with the latest server row; every state change writes `before_json → after_json` to `audit_logs`.
- **Privacy & security:** `HttpOnly` JWT cookies (HS256 pinned), bcrypt password hashing, server-side RBAC, strict branch scoping, patient IDOR checks (`403`), rate-limited login, and zero PII in public queue payloads.

---

## 7. Known Limitations & Future Improvements

- **Single-instance SSE:** Upgrade in-memory `EventEmitter` to PostgreSQL `LISTEN/NOTIFY` or Redis Pub/Sub before running multiple API replicas.
- **Background worker & dead-letter queue:** Move simulated outbox processing into a scheduled worker with exponential backoff and real SMS/email providers (e.g., Twilio/SES).
- **Slot hold expiry:** Add a 5-minute temporary hold TTL when patients begin online checkout payments.
- **PDF report generation & object storage:** Generate signed downloadable PDF lab reports stored in Supabase Storage with expiring links.
- **Observability:** Add structured JSON request logging, correlation IDs, Prometheus metrics, and slow-query alerting.
- **Free-tier hosting cold starts:** Backend hosted on a free tier may wake up after idle periods (first request can take a few seconds).
