-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Module 3, Step 2
-- Profile & Directory Management: Dual-Custody Account Deactivation Requests
-- & User Token Version Architecture
--
-- DESCRIPTION:
-- 1. Creates `account_deactivation_requests` table to support staff-initiated
--    deactivation requests for PATIENT and NURSE accounts with admin dual-custody approval.
-- 2. Foreign keys use `ON DELETE SET NULL` on target_user_id, requested_by, and reviewed_by
--    to preserve immutable historical audit snapshots even if referenced accounts are purged.
-- 3. CHECK constraints enforce:
--    - Target role strictly in ('PATIENT', 'NURSE')
--    - Request status strictly in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')
--    - Minimum reason length: at least 10 non-whitespace characters
--    - Rejection notes: mandatory and at least 5 non-whitespace characters when status is REJECTED
--    - Review metadata consistency: PENDING requests must not have review metadata;
--      APPROVED/REJECTED must have reviewed_by and reviewed_at.
-- 4. Partial unique index `idx_unique_pending_deactivation_target` guarantees that a target
--    user can have at most ONE active PENDING request at any time.
-- 5. Query indexes optimize status queues, audit searches by target user, and requester history.
-- 6. Safely extends `users` table with `token_version INTEGER NOT NULL DEFAULT 1` for
--    instant session revocation and stateless JWT invalidation upon deactivation.
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - Validates `current_database() = 'AponBond_Dev'`.
-- - Uses `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and safe column addition guards.
-- - Completely non-destructive: existing users, bookings, nurse profiles, documents,
--   categories, services, and permissions are preserved 100%.
-- ============================================================================

BEGIN;

-- Safety check: ensure targeting AponBond_Dev
DO $$
BEGIN
  IF current_database() != 'AponBond_Dev' THEN
    RAISE EXCEPTION 'Safety check failed: Current database is %, expected AponBond_Dev', current_database();
  END IF;
END $$;

-- 1. Create account_deactivation_requests table
CREATE TABLE IF NOT EXISTS account_deactivation_requests (
  id VARCHAR(64) PRIMARY KEY,

  -- Target User & Authoritative Snapshot (Resolved from DB, never from client body)
  target_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  target_role VARCHAR(20) NOT NULL,
  target_name VARCHAR(100) NOT NULL,
  target_phone VARCHAR(20) NOT NULL,
  target_unique_id VARCHAR(32),

  -- Requester Context & Snapshot (Resolved from authenticated session req.user)
  requested_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  requested_by_name VARCHAR(120) NOT NULL,
  requested_by_phone VARCHAR(20) NOT NULL,
  reason TEXT NOT NULL,

  -- Lifecycle Status
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',

  -- Reviewer / Decision Metadata
  reviewed_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by_name VARCHAR(120),
  review_notes TEXT,
  reviewed_at TIMESTAMPTZ,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- --------------------------------------------------------------------------
  -- Database Integrity Constraints
  -- --------------------------------------------------------------------------
  -- 1. Valid Target Roles: Only PATIENT (Client) and NURSE can be requested
  CONSTRAINT chk_deact_req_target_role CHECK (target_role IN ('PATIENT', 'NURSE')),

  -- 2. Valid Request Statuses
  CONSTRAINT chk_deact_req_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),

  -- 3. Minimum Reason Length (at least 10 non-whitespace characters)
  CONSTRAINT chk_deact_req_reason_min_length CHECK (LENGTH(TRIM(reason)) >= 10),

  -- 4. Mandatory Rejection Notes (at least 5 characters if REJECTED)
  CONSTRAINT chk_deact_req_rejection_notes CHECK (
    (status = 'REJECTED' AND review_notes IS NOT NULL AND LENGTH(TRIM(review_notes)) >= 5) OR
    (status != 'REJECTED')
  ),

  -- 5. Review Metadata Consistency Check
  CONSTRAINT chk_deact_req_review_metadata CHECK (
    -- Pending: No review metadata
    (status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
    -- Approved: Mandatory reviewer and timestamp
    (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL) OR
    -- Rejected: Mandatory reviewer, notes, and timestamp
    (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_notes IS NOT NULL) OR
    -- Cancelled: Cancelled by requester, no admin reviewer required
    (status = 'CANCELLED')
  )
);

-- 2. Partial Unique Index: PREVENTS MULTIPLE PENDING REQUESTS PER TARGET USER
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_deactivation_target
ON account_deactivation_requests(target_user_id)
WHERE status = 'PENDING';

-- 3. Query Indexes
-- Queue index: Filter review queues by status and creation time
CREATE INDEX IF NOT EXISTS idx_deact_requests_status_created
ON account_deactivation_requests(status, created_at DESC);

-- Target user index: Audit lookups for a specific patient or nurse
CREATE INDEX IF NOT EXISTS idx_deact_requests_target_user
ON account_deactivation_requests(target_user_id);

-- Requester index: Staff tracking their own submitted requests
CREATE INDEX IF NOT EXISTS idx_deact_requests_requested_by
ON account_deactivation_requests(requested_by, created_at DESC);

-- 4. Safe Column Addition: users.token_version for instant JWT session invalidation
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'token_version'
  ) THEN
    ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;
  END IF;
END $$;

COMMIT;
