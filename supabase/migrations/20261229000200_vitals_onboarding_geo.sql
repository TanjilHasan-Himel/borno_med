-- Add patient vitals, visit type (NEW / FOLLOW_UP), and privacy-safe geo audit columns

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS age_years INTEGER CHECK (age_years IS NULL OR age_years BETWEEN 0 AND 130),
  ADD COLUMN IF NOT EXISTS last_bp VARCHAR(16),
  ADD COLUMN IF NOT EXISTS last_pulse_bpm INTEGER CHECK (last_pulse_bpm IS NULL OR last_pulse_bpm BETWEEN 25 AND 260),
  ADD COLUMN IF NOT EXISTS last_weight_kg NUMERIC(5,1) CHECK (last_weight_kg IS NULL OR last_weight_kg BETWEEN 0.5 AND 400),
  ADD COLUMN IF NOT EXISTS allergies TEXT;

DO $$ BEGIN
  CREATE TYPE visit_type_enum AS ENUM ('NEW', 'FOLLOW_UP');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS visit_type visit_type_enum NOT NULL DEFAULT 'NEW',
  ADD COLUMN IF NOT EXISTS bp_reading VARCHAR(16),
  ADD COLUMN IF NOT EXISTS pulse_bpm INTEGER CHECK (pulse_bpm IS NULL OR pulse_bpm BETWEEN 25 AND 260),
  ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(5,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 0.5 AND 400),
  ADD COLUMN IF NOT EXISTS temp_f NUMERIC(4,1) CHECK (temp_f IS NULL OR temp_f BETWEEN 90 AND 112);

-- Server-side geo headers + SHA-256 hashed IP (no raw IP stored, no browser GPS popup)
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS ip_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS geo_country VARCHAR(64),
  ADD COLUMN IF NOT EXISTS geo_region VARCHAR(80),
  ADD COLUMN IF NOT EXISTS geo_city VARCHAR(80),
  ADD COLUMN IF NOT EXISTS user_agent VARCHAR(200);

CREATE INDEX IF NOT EXISTS ix_audit_logs_action_created
  ON audit_logs (action, created_at DESC);
