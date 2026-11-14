-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Module 1, Step 1
-- Client & Care Recipient Profile Management
-- 
-- DESCRIPTION:
-- 1. Creates care_recipients table with constraints on relationship, gender,
--    approximate age, and DOB/age mutual exclusivity.
-- 2. Extends bookings with care_recipient_id (VARCHAR(64) ON DELETE RESTRICT).
-- 3. Extends users with client profile columns (address, emergency contact).
-- 4. Creates indexes for client_id, is_active, and care_recipient_id.
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - Validates current_database() = 'AponBond_Dev'.
-- - Uses CREATE TABLE IF NOT EXISTS and information_schema column existence guards.
-- - Foreign keys enforce ON DELETE RESTRICT to protect audit & booking integrity.
-- - Completely non-destructive: existing records, unique IDs, and roles are preserved.
-- ============================================================================

BEGIN;

-- Safety check: ensure targeting AponBond_Dev
DO $$
BEGIN
  IF current_database() != 'AponBond_Dev' THEN
    RAISE EXCEPTION 'Safety check failed: Current database is %, expected AponBond_Dev', current_database();
  END IF;
END $$;

-- 1. Create care_recipients table
CREATE TABLE IF NOT EXISTS care_recipients (
  id VARCHAR(64) PRIMARY KEY,
  client_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  full_name VARCHAR(100) NOT NULL,
  relationship VARCHAR(30) NOT NULL,
  gender VARCHAR(20) NOT NULL,
  date_of_birth DATE,
  approximate_age INTEGER,
  primary_phone VARCHAR(20),
  address TEXT NOT NULL,
  emergency_contact_name VARCHAR(100),
  emergency_contact_phone VARCHAR(20),
  special_instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_care_recipients_relationship CHECK (
    relationship IN ('SELF', 'FATHER', 'MOTHER', 'SPOUSE', 'CHILD', 'GRANDPARENT', 'OTHER')
  ),
  CONSTRAINT chk_care_recipients_gender CHECK (
    gender IN ('MALE', 'FEMALE', 'OTHER')
  ),
  CONSTRAINT chk_care_recipients_approximate_age CHECK (
    approximate_age IS NULL OR (approximate_age >= 0 AND approximate_age <= 125)
  ),
  CONSTRAINT chk_care_recipients_dob_age CHECK (
    NOT (date_of_birth IS NOT NULL AND approximate_age IS NOT NULL)
  )
);

-- Indexes for care_recipients
CREATE INDEX IF NOT EXISTS idx_care_recipients_client_id ON care_recipients(client_id);
CREATE INDEX IF NOT EXISTS idx_care_recipients_is_active ON care_recipients(is_active);

-- 2. Extend bookings with care_recipient_id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'bookings' AND column_name = 'care_recipient_id'
  ) THEN
    ALTER TABLE bookings ADD COLUMN care_recipient_id VARCHAR(64) REFERENCES care_recipients(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bookings_care_recipient ON bookings(care_recipient_id);

-- 3. Extend users with client profile columns
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'address'
  ) THEN
    ALTER TABLE users ADD COLUMN address TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'emergency_contact_name'
  ) THEN
    ALTER TABLE users ADD COLUMN emergency_contact_name VARCHAR(100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'emergency_contact_phone'
  ) THEN
    ALTER TABLE users ADD COLUMN emergency_contact_phone VARCHAR(20);
  END IF;
END $$;

COMMIT;
