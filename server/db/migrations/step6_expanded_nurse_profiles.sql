-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Step 6
-- Expanded Nurse Application & Professional Profile System
-- 
-- DESCRIPTION:
-- Extends nurse_profiles with personal, address, emergency contact, BNMC,
-- clinical skills, social presence, and declaration fields.
-- Creates normalized child tables for multiple educations, past employments,
-- and uploaded credentials/identity documents.
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - All column additions verify information_schema.columns with current_schema().
-- - All table creations use CREATE TABLE IF NOT EXISTS.
-- - All foreign keys enforce ON DELETE CASCADE referencing parent records.
-- - Backward-compatible: retains legacy fields (age, education, experience).
-- ============================================================================

BEGIN;

-- 1. Extend nurse_profiles with expanded profile columns
DO $$
BEGIN
  -- Personal Information
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'father_name'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN father_name VARCHAR(120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'mother_name'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN mother_name VARCHAR(120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'date_of_birth'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN date_of_birth DATE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'blood_group'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN blood_group VARCHAR(10);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'nationality'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN nationality VARCHAR(60) DEFAULT 'Bangladeshi';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'secondary_phone'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN secondary_phone VARCHAR(20);
  END IF;

  -- Address Information
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'present_address'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN present_address JSONB;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'permanent_address'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN permanent_address JSONB;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'is_permanent_same_as_present'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN is_permanent_same_as_present BOOLEAN DEFAULT FALSE;
  END IF;

  -- Emergency Contact
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'emergency_contact'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN emergency_contact JSONB;
  END IF;

  -- BNMC Licensing & Registration
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'bnmc_registration_number'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN bnmc_registration_number VARCHAR(80);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'bnmc_registration_category'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN bnmc_registration_category VARCHAR(100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'license_expiry_date'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN license_expiry_date DATE;
  END IF;

  -- Clinical Skills & Trainings
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'clinical_skills'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN clinical_skills JSONB;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'specialized_trainings'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN specialized_trainings JSONB;
  END IF;

  -- Professional References & Social Media
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'references_info'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN references_info JSONB;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'social_links'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN social_links JSONB;
  END IF;

  -- Declarations & Stepper State
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'declaration_confirmed'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN declaration_confirmed BOOLEAN DEFAULT FALSE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'declaration_date'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN declaration_date TIMESTAMPTZ;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'submission_step'
  ) THEN
    ALTER TABLE nurse_profiles ADD COLUMN submission_step INTEGER DEFAULT 1;
  END IF;
END $$;

-- Indexes for nurse_profiles
CREATE INDEX IF NOT EXISTS idx_nurse_profiles_dob ON nurse_profiles(date_of_birth);
CREATE INDEX IF NOT EXISTS idx_nurse_profiles_bnmc ON nurse_profiles(bnmc_registration_number);
CREATE INDEX IF NOT EXISTS idx_nurse_profiles_blood_group ON nurse_profiles(blood_group);


-- 2. Child Table: Educational Qualifications
CREATE TABLE IF NOT EXISTS nurse_educations (
  id VARCHAR(64) PRIMARY KEY,
  nurse_profile_id VARCHAR(64) NOT NULL REFERENCES nurse_profiles(id) ON DELETE CASCADE,
  degree_name VARCHAR(150) NOT NULL,
  institute_name VARCHAR(200) NOT NULL,
  passing_year INTEGER NOT NULL,
  result_grade VARCHAR(50),
  is_highest BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nurse_educations_profile_id ON nurse_educations(nurse_profile_id);


-- 3. Child Table: Work Experiences & Past Employments
CREATE TABLE IF NOT EXISTS nurse_experiences (
  id VARCHAR(64) PRIMARY KEY,
  nurse_profile_id VARCHAR(64) NOT NULL REFERENCES nurse_profiles(id) ON DELETE CASCADE,
  organization_name VARCHAR(200) NOT NULL,
  department VARCHAR(120),
  designation VARCHAR(120) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  is_current BOOLEAN DEFAULT FALSE,
  responsibilities TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nurse_experiences_profile_id ON nurse_experiences(nurse_profile_id);


-- 4. Child Table: Supporting Documents & Certificates
CREATE TABLE IF NOT EXISTS nurse_documents (
  id VARCHAR(64) PRIMARY KEY,
  nurse_profile_id VARCHAR(64) NOT NULL REFERENCES nurse_profiles(id) ON DELETE CASCADE,
  document_category VARCHAR(60) NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  original_filename VARCHAR(200) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nurse_documents_profile_id ON nurse_documents(nurse_profile_id);
CREATE INDEX IF NOT EXISTS idx_nurse_documents_category ON nurse_documents(document_category);

COMMIT;
