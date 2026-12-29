# বিডি ডায়াগনস্টিক সেন্টার (BD Diagnostic Center) — Entity Relationship Diagram (ERD)

Matches migrations `supabase/migrations/20261229000100_init_carebridge.sql` through `20261229000300_rx_routing_profile.sql` cleanly.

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

## Key Database Invariants

1. **Double-booking prevention:** Partial unique index `ux_appointments_active_slot ON appointments (slot_id) WHERE status <> 'CANCELLED'`, combined with `SELECT ... FOR UPDATE OF s` inside the booking transaction.
2. **Global patient identity:** `patients.phone` is `UNIQUE` and `patients.mrn` is a globally unique sequence (`CB-YYYY-NNNN`), preventing duplicate registration across branches.
3. **Append-only immutability:** Trigger `prevent_immutable_mutation()` blocks `UPDATE` and `DELETE` on `audit_logs` and `payment_transactions`.
4. **Integer currency:** All BDT fields (`consultation_fee_bdt`, `subtotal_bdt`, `discount_bdt`, `amount_bdt`) are `INTEGER` with `CHECK` constraints (`discount_bdt <= subtotal_bdt`, `amount_bdt > 0`).
5. **Optimistic locking:** `version` integer columns on `appointment_slots`, `appointments`, `invoices`, and `lab_orders`.
7. **Clinical Rx, Booth Routing & Doctor Profiles (`20261229000300`):** `appointments.rx_advice` stores doctor clinical notes for A4 Visit/Rx printing; `lab_tests.room_label` maps tests to collection/imaging booths (e.g. `Sample Booth 1 (Blood)`, `X-Ray Room 105`, `ECG Room 108`); `doctors.qualifications` and `doctors.bio` power public shareable `/doctors/[id]` profiles.
