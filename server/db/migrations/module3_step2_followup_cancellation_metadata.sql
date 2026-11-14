-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Module 3, Step 2 Follow-up
-- Account Deactivation Requests: Cancellation Metadata & Strengthened Review Constraints
--
-- DESCRIPTION:
-- 1. Adds `cancelled_by VARCHAR(64)` with FK to `users(id)` ON DELETE SET NULL.
-- 2. Adds `cancelled_at TIMESTAMPTZ`.
-- 3. Strengthens `chk_deact_req_review_metadata` constraint:
--    - PENDING: reviewed_by, reviewed_at, reviewed_by_name, review_notes, cancelled_by, and cancelled_at must be NULL.
--    - APPROVED: reviewed_by and reviewed_at must be present; cancelled_by and cancelled_at must be NULL.
--    - REJECTED: reviewed_by, reviewed_at, and valid review_notes (>= 5 chars) must be present; cancelled_by and cancelled_at must be NULL.
--    - CANCELLED: cancelled_by and cancelled_at must be present; reviewed_by, reviewed_at, reviewed_by_name, and review_notes must remain NULL.
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - Validates `current_database() = 'AponBond_Dev'`.
-- - Completely non-destructive: existing table records and baseline counts preserved.
-- ============================================================================

BEGIN;

-- Safety check: ensure targeting AponBond_Dev
DO $$
BEGIN
  IF current_database() != 'AponBond_Dev' THEN
    RAISE EXCEPTION 'Safety check failed: Current database is %, expected AponBond_Dev', current_database();
  END IF;
END $$;

-- 1. Add cancellation metadata columns
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'account_deactivation_requests'
      AND column_name = 'cancelled_by'
  ) THEN
    ALTER TABLE account_deactivation_requests
      ADD COLUMN cancelled_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'account_deactivation_requests'
      AND column_name = 'cancelled_at'
  ) THEN
    ALTER TABLE account_deactivation_requests
      ADD COLUMN cancelled_at TIMESTAMPTZ;
  END IF;
END $$;

-- 2. Index on cancelled_by for audit lookups
CREATE INDEX IF NOT EXISTS idx_deact_requests_cancelled_by
ON account_deactivation_requests(cancelled_by);

-- 3. Replace review metadata constraint with strengthened lifecycle metadata constraint
ALTER TABLE account_deactivation_requests
  DROP CONSTRAINT IF EXISTS chk_deact_req_review_metadata;

ALTER TABLE account_deactivation_requests
  ADD CONSTRAINT chk_deact_req_review_metadata CHECK (
    -- Pending: No review metadata and no cancellation metadata
    (status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewed_by_name IS NULL AND review_notes IS NULL AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
    -- Approved: Admin reviewer and timestamp present, no cancellation metadata
    (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
    -- Rejected: Admin reviewer, timestamp, and review notes present, no cancellation metadata
    (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_notes IS NOT NULL AND LENGTH(TRIM(review_notes)) >= 5 AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
    -- Cancelled: Requester cancellation metadata present, Admin review metadata must remain NULL
    (status = 'CANCELLED' AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewed_by_name IS NULL AND review_notes IS NULL)
  );

COMMIT;
