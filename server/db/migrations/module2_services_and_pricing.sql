-- ============================================================================
-- Apon Bond Healthcare — Database Migration: Module 2, Step 1
-- Service Management & Admin-controlled Pricing Foundations
--
-- DESCRIPTION:
-- 1. Creates service_categories table with id, name (UNIQUE), bn_name,
--    description, icon, image_url, display_order, is_active, and timestamps.
-- 2. Creates services table with id, category_id (FK ON DELETE RESTRICT),
--    title (UNIQUE), bn_title, description, bn_description, price NUMERIC(10,2) CHECK (price >= 0),
--    pricing_unit, bn_pricing_unit, duration, bn_duration, tag, includes JSONB,
--    image_url, is_active, and timestamps.
-- 3. Safely adds nullable price snapshot columns to bookings:
--    service_id (FK ON DELETE SET NULL), service_price NUMERIC(10,2), pricing_unit VARCHAR(50).
-- 4. Creates indexes for category_id, is_active, and bookings.service_id.
-- 5. Seeds existing static categories (cat-1..cat-5) and services (srv-1..srv-5)
--    with an idempotent strategy (ON CONFLICT DO NOTHING).
--
-- SAFETY & IDEMPOTENCY:
-- - All operations run within a single transaction (BEGIN ... COMMIT).
-- - Validates current_database() = 'AponBond_Dev'.
-- - Uses CREATE TABLE IF NOT EXISTS and information_schema column existence guards.
-- - Foreign keys enforce ON DELETE RESTRICT for categories and ON DELETE SET NULL for bookings.
-- - Completely non-destructive: existing bookings, users, unique IDs, and roles are preserved.
-- ============================================================================

BEGIN;

-- Safety check: ensure targeting AponBond_Dev
DO $$
BEGIN
  IF current_database() != 'AponBond_Dev' THEN
    RAISE EXCEPTION 'Safety check failed: Current database is %, expected AponBond_Dev', current_database();
  END IF;
END $$;

-- 1. Create service_categories table
CREATE TABLE IF NOT EXISTS service_categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  bn_name VARCHAR(100) NOT NULL,
  description TEXT,
  icon VARCHAR(50),
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index on service_categories.is_active
CREATE INDEX IF NOT EXISTS idx_service_categories_is_active ON service_categories(is_active);

-- 2. Create services table
CREATE TABLE IF NOT EXISTS services (
  id VARCHAR(64) PRIMARY KEY,
  category_id VARCHAR(64) NOT NULL REFERENCES service_categories(id) ON DELETE RESTRICT,
  title VARCHAR(150) NOT NULL UNIQUE,
  bn_title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  bn_description TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  pricing_unit VARCHAR(50) NOT NULL,
  bn_pricing_unit VARCHAR(50) NOT NULL,
  duration VARCHAR(100) NOT NULL,
  bn_duration VARCHAR(100) NOT NULL,
  tag VARCHAR(50) NULL,
  includes JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes on services
CREATE INDEX IF NOT EXISTS idx_services_category_id ON services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_is_active ON services(is_active);

-- 3. Safely add nullable price snapshot columns to bookings table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'bookings' AND column_name = 'service_id'
  ) THEN
    ALTER TABLE bookings ADD COLUMN service_id VARCHAR(64) REFERENCES services(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'bookings' AND column_name = 'service_price'
  ) THEN
    ALTER TABLE bookings ADD COLUMN service_price NUMERIC(10,2);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = current_schema() AND table_name = 'bookings' AND column_name = 'pricing_unit'
  ) THEN
    ALTER TABLE bookings ADD COLUMN pricing_unit VARCHAR(50);
  END IF;
END $$;

-- Index on bookings.service_id
CREATE INDEX IF NOT EXISTS idx_bookings_service_id ON bookings(service_id);

-- 4. Idempotent static data migration: service_categories
INSERT INTO service_categories (id, name, bn_name, description, icon, image_url, display_order, is_active)
VALUES
  ('cat-1', 'Home Nursing', 'হোম নার্সিং', 'Professional and compassionate home nursing services', 'plus', '/images/nursing.jpg', 1, TRUE),
  ('cat-2', 'Patient Care', 'রোগীর যত্ন', 'Dedicated care assistance for patients at home', 'heart', '/images/patient-care.jpg', 2, TRUE),
  ('cat-3', 'Elderly Care', 'প্রবীণদের যত্ন', 'Compassionate companionship and care for senior citizens', 'shield', '/images/elderly-care.jpg', 3, TRUE),
  ('cat-4', 'Baby & Mother Care', 'মা ও শিশুর যত্ন', 'Specialized care for newborn babies and new mothers', 'heart', '/images/mother-baby.jpg', 4, TRUE),
  ('cat-5', 'Post-operative Care', 'অপারেশন পরবর্তী যত্ন', 'Care and monitoring during recovery after surgery', 'plus', '/images/home-care.jpg', 5, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 5. Idempotent static data migration: services
INSERT INTO services (
  id,
  category_id,
  title,
  bn_title,
  description,
  bn_description,
  price,
  pricing_unit,
  bn_pricing_unit,
  duration,
  bn_duration,
  tag,
  includes,
  image_url,
  is_active
)
VALUES
  (
    'srv-1',
    'cat-1',
    'Professional Home Nursing',
    'পেশাদার হোম নার্সিং',
    'Expert nursing, medication support, and everyday medical care in the comfort of home.',
    'নিজের বাড়িতেই পেশাদার নার্সিং, ওষুধ ব্যবস্থাপনা ও প্রতিদিনের চিকিৎসাসেবা।',
    1200.00,
    'per shift',
    'প্রতি শিফট',
    '12-hour shift',
    '১২ ঘণ্টার শিফট',
    'Most popular',
    '["Qualified nursing support", "Vital signs monitoring", "Medication assistance", "Daily care updates"]'::jsonb,
    '/images/nursing.jpg',
    TRUE
  ),
  (
    'srv-2',
    'cat-3',
    'Compassionate Elderly Care',
    'প্রবীণদের জন্য আন্তরিক যত্ন',
    'Thoughtful companionship and personal assistance to help your loved ones live well.',
    'আপনার প্রিয়জনের সুন্দর জীবনযাপনে আন্তরিক সঙ্গ ও ব্যক্তিগত সহায়তা।',
    900.00,
    'per shift',
    'প্রতি শিফট',
    '12-hour shift',
    '১২ ঘণ্টার শিফট',
    'Family favourite',
    '["Personal hygiene assistance", "Mobility and meal support", "Friendly companionship", "Family care updates"]'::jsonb,
    '/images/home-care.jpg',
    TRUE
  ),
  (
    'srv-3',
    'cat-4',
    'Baby & Mother Care',
    'মা ও শিশুর যত্ন',
    'A gentle, helping hand for new mothers and their little ones, every step of the way.',
    'নতুন মা ও শিশুর প্রতিটি ধাপে মমতাময় যত্ন ও প্রয়োজনীয় সহায়তা।',
    1500.00,
    'per shift',
    'প্রতি শিফট',
    '12-hour shift',
    '১২ ঘণ্টার শিফট',
    NULL,
    '["Newborn care assistance", "Mother’s daily wellbeing", "Feeding support", "Hygiene and comfort care"]'::jsonb,
    '/images/mother-baby.jpg',
    TRUE
  ),
  (
    'srv-4',
    'cat-2',
    'Dedicated Patient Care',
    'নিবেদিত রোগীসেবা',
    'Attentive daily support for recovery, comfort, and peace of mind at home.',
    'বাড়িতে সুস্থতা, আরাম ও মানসিক প্রশান্তির জন্য প্রতিদিনের যত্ন।',
    1000.00,
    'per shift',
    'প্রতি শিফট',
    '12-hour shift',
    '১২ ঘণ্টার শিফট',
    NULL,
    '["Daily living assistance", "Meal and mobility support", "Recovery companionship", "Family updates"]'::jsonb,
    '/images/patient-care.jpg',
    TRUE
  ),
  (
    'srv-5',
    'cat-5',
    'Post-operative Recovery Care',
    'অপারেশন পরবর্তী সেবা',
    'Supportive care after a hospital stay, tailored to your doctor’s recovery plan.',
    'হাসপাতাল থেকে ফেরার পর চিকিৎসকের পরামর্শ অনুযায়ী সুস্থতার সহায়তা।',
    1400.00,
    'per shift',
    'প্রতি শিফট',
    '12-hour shift',
    '১২ ঘণ্টার শিফট',
    NULL,
    '["Recovery plan assistance", "Personal care support", "Mobility assistance", "Wellbeing monitoring"]'::jsonb,
    '/images/elderly-care.jpg',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
