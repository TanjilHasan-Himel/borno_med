-- Add department room routing label, doctor clinical Rx advice, and public profile fields

ALTER TABLE lab_tests
  ADD COLUMN IF NOT EXISTS room_label VARCHAR(80) NOT NULL DEFAULT 'Sample Booth 1';

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS rx_advice TEXT;

ALTER TABLE doctors
  ADD COLUMN IF NOT EXISTS qualifications VARCHAR(160) NOT NULL DEFAULT 'MBBS, FCPS',
  ADD COLUMN IF NOT EXISTS bio TEXT;
