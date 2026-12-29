-- CareBridge Diagnostics initial schema
-- Target: Supabase PostgreSQL (direct hosted via IPv4 Session Pooler)
-- Security: RLS enabled on all public tables with no anon policies;
--           all traffic goes through the Express API server role.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enum types
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM (
    'PATIENT',
    'RECEPTIONIST',
    'DOCTOR',
    'LAB_TECH',
    'PATHOLOGIST',
    'ADMIN'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE slot_status AS ENUM ('OPEN', 'BOOKED', 'DELAYED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM (
    'BOOKED',
    'WAITING',
    'IN_CONSULT',
    'COMPLETED',
    'SKIPPED',
    'DELAYED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE invoice_status AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_tx_type AS ENUM ('PAYMENT', 'REFUND');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('CASH', 'BKASH', 'CARD', 'BANK');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE lab_order_status AS ENUM (
    'ORDERED',
    'SAMPLE_COLLECTED',
    'PROCESSING',
    'PENDING_REVIEW',
    'APPROVED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_channel AS ENUM ('IN_APP', 'SMS_SIM', 'EMAIL_SIM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_status AS ENUM ('QUEUED', 'SENT', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Branches
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(8) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  address TEXT NOT NULL,
  phone VARCHAR(30) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Users (auth identities)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(140) NOT NULL,
  role user_role NOT NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Global patients shared across all branches (no duplicate re-registration)
CREATE SEQUENCE IF NOT EXISTS patient_mrn_seq START 1001;

CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  mrn VARCHAR(32) NOT NULL UNIQUE DEFAULT ('CB-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('patient_mrn_seq')::TEXT, 4, '0')),
  full_name VARCHAR(140) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,
  date_of_birth DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(8),
  home_branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_patients_phone ON patients (phone);
CREATE INDEX IF NOT EXISTS ix_patients_name_lower ON patients (LOWER(full_name));

-- Doctors
CREATE TABLE IF NOT EXISTS doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  specialty VARCHAR(100) NOT NULL,
  room_no VARCHAR(24) NOT NULL,
  consultation_fee_bdt INTEGER NOT NULL CHECK (consultation_fee_bdt > 0),
  avg_consult_min INTEGER NOT NULL DEFAULT 15 CHECK (avg_consult_min BETWEEN 5 AND 120),
  emergency_message TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_doctors_branch ON doctors (branch_id) WHERE active = TRUE;

-- Appointment slots
CREATE TABLE IF NOT EXISTS appointment_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  serial_no INTEGER NOT NULL CHECK (serial_no > 0),
  status slot_status NOT NULL DEFAULT 'OPEN',
  delay_minutes INTEGER NOT NULL DEFAULT 0 CHECK (delay_minutes >= 0),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_doctor_slot_time UNIQUE (doctor_id, slot_date, start_time),
  CONSTRAINT uq_doctor_slot_serial UNIQUE (doctor_id, slot_date, serial_no),
  CONSTRAINT chk_slot_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS ix_slots_branch_date_doctor
  ON appointment_slots (branch_id, slot_date, doctor_id);

-- Appointments
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id UUID NOT NULL REFERENCES appointment_slots(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  serial_no INTEGER NOT NULL CHECK (serial_no > 0),
  status appointment_status NOT NULL DEFAULT 'BOOKED',
  reason TEXT,
  notes TEXT,
  checked_in_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hard DB-level guard against double booking the same slot
CREATE UNIQUE INDEX IF NOT EXISTS ux_appointments_active_slot
  ON appointments (slot_id)
  WHERE status <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS ix_appointments_doctor_status
  ON appointments (doctor_id, status);

CREATE INDEX IF NOT EXISTS ix_appointments_patient_created
  ON appointments (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_appointments_branch_created
  ON appointments (branch_id, created_at DESC);

-- Diagnostic lab test catalog
CREATE TABLE IF NOT EXISTS lab_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(140) NOT NULL,
  department VARCHAR(80) NOT NULL,
  price_bdt INTEGER NOT NULL CHECK (price_bdt > 0),
  unit VARCHAR(40),
  reference_range VARCHAR(120),
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Lab orders & reports
CREATE SEQUENCE IF NOT EXISTS lab_order_seq START 2001;

CREATE TABLE IF NOT EXISTS lab_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no VARCHAR(32) NOT NULL UNIQUE DEFAULT ('LAB-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('lab_order_seq')::TEXT, 4, '0')),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  ordered_by UUID REFERENCES users(id) ON DELETE SET NULL,
  doctor_id UUID REFERENCES doctors(id) ON DELETE SET NULL,
  test_id UUID NOT NULL REFERENCES lab_tests(id) ON DELETE RESTRICT,
  status lab_order_status NOT NULL DEFAULT 'ORDERED',
  sample_code VARCHAR(40) UNIQUE,
  result_value TEXT,
  result_summary TEXT,
  last_edited_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_lab_orders_branch_status
  ON lab_orders (branch_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_lab_orders_patient_created
  ON lab_orders (patient_id, created_at DESC);

-- Invoices (integer BDT, never floats)
CREATE SEQUENCE IF NOT EXISTS invoice_no_seq START 3001;

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no VARCHAR(32) NOT NULL UNIQUE DEFAULT ('INV-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('invoice_no_seq')::TEXT, 4, '0')),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  appointment_id UUID UNIQUE REFERENCES appointments(id) ON DELETE SET NULL,
  lab_order_id UUID UNIQUE REFERENCES lab_orders(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  subtotal_bdt INTEGER NOT NULL CHECK (subtotal_bdt >= 0),
  discount_bdt INTEGER NOT NULL DEFAULT 0 CHECK (discount_bdt >= 0),
  discount_reason TEXT,
  status invoice_status NOT NULL DEFAULT 'UNPAID',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_discount_le_subtotal CHECK (discount_bdt <= subtotal_bdt),
  CONSTRAINT chk_invoice_source CHECK (appointment_id IS NOT NULL OR lab_order_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_invoices_patient_created
  ON invoices (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_invoices_branch_status
  ON invoices (branch_id, status, created_at DESC);

-- Append-only payment ledger (no mutable paid_amount column drift)
CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  type payment_tx_type NOT NULL,
  amount_bdt INTEGER NOT NULL CHECK (amount_bdt > 0),
  method payment_method NOT NULL DEFAULT 'CASH',
  reference VARCHAR(120),
  note TEXT,
  recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_payment_tx_invoice
  ON payment_transactions (invoice_id, created_at ASC);

-- Simulated notification outbox (SMS/Email/In-app)
CREATE TABLE IF NOT EXISTS notification_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  channel notification_channel NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL,
  status notification_status NOT NULL DEFAULT 'QUEUED',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ix_notifications_patient
  ON notification_outbox (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_notifications_status
  ON notification_outbox (status, created_at ASC);

-- Immutable audit log
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role VARCHAR(32) NOT NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id TEXT NOT NULL,
  action VARCHAR(80) NOT NULL,
  reason TEXT,
  before_json JSONB,
  after_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_audit_logs_entity
  ON audit_logs (entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_logs_created
  ON audit_logs (created_at DESC);

-- Prevent modification or deletion of append-only financial and audit records
CREATE OR REPLACE FUNCTION prevent_immutable_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_payment_tx_immutable ON payment_transactions;
CREATE TRIGGER trg_payment_tx_immutable
  BEFORE UPDATE OR DELETE ON payment_transactions
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

-- Lock down Supabase PostgREST public access (API mediates all access)
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
