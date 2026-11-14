-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Module 1
-- Client Profile Picture Feature
-- 
-- DESCRIPTION:
-- Extends the existing users table with an optional profile_picture_url column.
-- When NULL or empty, the application falls back to the default client avatar.
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - Validates current_database() = 'AponBond_Dev'.
-- - Uses information_schema column existence guard.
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

-- 1. Ensure profile_picture_url column exists on users table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'profile_picture_url'
  ) THEN
    ALTER TABLE users ADD COLUMN profile_picture_url TEXT;
  END IF;
END $$;

COMMIT;
