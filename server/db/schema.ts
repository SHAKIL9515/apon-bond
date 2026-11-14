import { getPool } from "./client.js";

export async function initializeDatabase(): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    return false;
  }

  const client = await pool.connect();
  try {
    // 1. Users table (PATIENT, NURSE, EMPLOYEE, ADMIN)
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL UNIQUE,
        email VARCHAR(255) UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'PATIENT',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    `);

    // Safe migration: ensure email column exists if table was created previously
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'email'
        ) THEN
          ALTER TABLE users ADD COLUMN email VARCHAR(255) UNIQUE;
        END IF;
      END $$;
    `);

    // Safe migration: ensure is_active column exists if table was created previously
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'is_active'
        ) THEN
          ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;
        END IF;
      END $$;
    `);

    // Safe migration: Centralized Permanent Unique Identity System (AB-NUR-XXXXXX, AB-CLI-XXXXXX, AB-EMP-XXXXXX)
    await client.query(`
      CREATE SEQUENCE IF NOT EXISTS seq_apon_nurse_uid START 1;
      CREATE SEQUENCE IF NOT EXISTS seq_apon_client_uid START 1;
      CREATE SEQUENCE IF NOT EXISTS seq_apon_employee_uid START 1;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'unique_id'
        ) THEN
          ALTER TABLE users ADD COLUMN unique_id VARCHAR(32) UNIQUE;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id);
        END IF;
      END $$;

      -- Non-destructive deterministic backfill for existing users in created_at ASC order
      DO $$
      DECLARE
        rec RECORD;
        new_uid VARCHAR(32);
        val BIGINT;
      BEGIN
        -- 1. Backfill ADMIN & EMPLOYEE accounts
        FOR rec IN SELECT id FROM users WHERE (role = 'EMPLOYEE' OR role = 'ADMIN') AND (unique_id IS NULL OR unique_id = '') ORDER BY created_at ASC LOOP
          val := nextval('seq_apon_employee_uid');
          new_uid := 'AB-EMP-' || LPAD(val::TEXT, 6, '0');
          UPDATE users SET unique_id = new_uid WHERE id = rec.id;
        END LOOP;

        -- 2. Backfill NURSE accounts
        FOR rec IN SELECT id FROM users WHERE role = 'NURSE' AND (unique_id IS NULL OR unique_id = '') ORDER BY created_at ASC LOOP
          val := nextval('seq_apon_nurse_uid');
          new_uid := 'AB-NUR-' || LPAD(val::TEXT, 6, '0');
          UPDATE users SET unique_id = new_uid WHERE id = rec.id;
        END LOOP;

        -- 3. Backfill PATIENT (Client) accounts
        FOR rec IN SELECT id FROM users WHERE role = 'PATIENT' AND (unique_id IS NULL OR unique_id = '') ORDER BY created_at ASC LOOP
          val := nextval('seq_apon_client_uid');
          new_uid := 'AB-CLI-' || LPAD(val::TEXT, 6, '0');
          UPDATE users SET unique_id = new_uid WHERE id = rec.id;
        END LOOP;
      END $$;
    `);

    // 2. Bookings table
    await client.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        reference_code VARCHAR(32) NOT NULL UNIQUE,
        patient_name VARCHAR(100) NOT NULL,
        patient_phone VARCHAR(20) NOT NULL,
        service_title VARCHAR(150) NOT NULL,
        preferred_date DATE NOT NULL,
        area VARCHAR(150) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_bookings_reference ON bookings(reference_code);
      CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
    `);

    // Safe migration: ensure user_id column with foreign key exists if table was created previously
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'user_id'
        ) THEN
          ALTER TABLE bookings ADD COLUMN user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;
          CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
        END IF;
      END $$;
    `);

    // Safe migration: migrate preferred_date from VARCHAR(50) to DATE if needed
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings'
            AND column_name = 'preferred_date'
            AND data_type LIKE '%character%'
        ) THEN
          ALTER TABLE bookings ALTER COLUMN preferred_date TYPE DATE USING preferred_date::DATE;
        END IF;
      END $$;
    `);

    // 3. Contact Messages table
    await client.query(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 4. User Permissions table (for custom EMPLOYEE role permissions)
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_permissions (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        permission VARCHAR(64) NOT NULL,
        assigned_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_user_permission UNIQUE(user_id, permission)
      );
      CREATE INDEX IF NOT EXISTS idx_user_permissions_user_id ON user_permissions(user_id);
    `);

    // Safe migration: ensure assigned_nurse_id and assigned_nurse_name exist in bookings
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'assigned_nurse_id'
        ) THEN
          ALTER TABLE bookings ADD COLUMN assigned_nurse_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'assigned_nurse_name'
        ) THEN
          ALTER TABLE bookings ADD COLUMN assigned_nurse_name VARCHAR(120);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'assigned_employee_id'
        ) THEN
          ALTER TABLE bookings ADD COLUMN assigned_employee_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'assigned_employee_name'
        ) THEN
          ALTER TABLE bookings ADD COLUMN assigned_employee_name VARCHAR(120);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'care_notes'
        ) THEN
          ALTER TABLE bookings ADD COLUMN care_notes TEXT;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'updated_by'
        ) THEN
          ALTER TABLE bookings ADD COLUMN updated_by VARCHAR(120);
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'updated_at'
        ) THEN
          ALTER TABLE bookings ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
        END IF;
      END $$;
    `);

    // 5. Activity Logs table (tamper-evident administrative audit trail)
    await client.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id VARCHAR(64) PRIMARY KEY,
        actor_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        actor_name VARCHAR(120) NOT NULL,
        action VARCHAR(64) NOT NULL,
        target_type VARCHAR(64) NOT NULL,
        target_id VARCHAR(64),
        details JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs(action);
    `);

    // 6. Nurse Profiles table (Public Nurse Directory & Application System)
    await client.query(`
      CREATE TABLE IF NOT EXISTS nurse_profiles (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        photo_url TEXT NOT NULL,
        age INTEGER NOT NULL,
        gender VARCHAR(20) NOT NULL,
        education TEXT NOT NULL,
        experience TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'NOT_SUBMITTED',
        admin_notes TEXT,
        reviewed_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_status ON nurse_profiles(status);
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_user_id ON nurse_profiles(user_id);
    `);

    // Safe migration: ensure default status for nurse_profiles is NOT_SUBMITTED without modifying existing rows
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = current_schema() AND table_name = 'nurse_profiles'
        ) THEN
          ALTER TABLE nurse_profiles ALTER COLUMN status SET DEFAULT 'NOT_SUBMITTED';
        END IF;
      END $$;
    `);

    // 7. Step 6 Safe Column Additions for nurse_profiles
    await client.query(`
      DO $$
      BEGIN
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

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'emergency_contact'
        ) THEN
          ALTER TABLE nurse_profiles ADD COLUMN emergency_contact JSONB;
        END IF;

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

      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_dob ON nurse_profiles(date_of_birth);
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_bnmc ON nurse_profiles(bnmc_registration_number);
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_blood_group ON nurse_profiles(blood_group);
    `);

    // 8. Child Table: nurse_educations
    await client.query(`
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
    `);

    // 9. Child Table: nurse_experiences
    await client.query(`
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
    `);

    // 10. Child Table: nurse_documents
    await client.query(`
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
    `);

    // 11. Care Recipients table (Module 1: Client & Care Recipient Profile Management)
    await client.query(`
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
      CREATE INDEX IF NOT EXISTS idx_care_recipients_client_id ON care_recipients(client_id);
      CREATE INDEX IF NOT EXISTS idx_care_recipients_is_active ON care_recipients(is_active);
    `);

    // Safe migration: ensure care_recipient_id exists in bookings with foreign key
    await client.query(`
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
    `);

    // Safe migration: ensure client profile columns exist in users table
    await client.query(`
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

        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'profile_picture_url'
        ) THEN
          ALTER TABLE users ADD COLUMN profile_picture_url TEXT;
        END IF;
      END $$;
    `);

    // 12. Service Categories & Services (Module 2: Service Management & Admin Pricing)
    await client.query(`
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
      CREATE INDEX IF NOT EXISTS idx_service_categories_is_active ON service_categories(is_active);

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
      CREATE INDEX IF NOT EXISTS idx_services_category_id ON services(category_id);
      CREATE INDEX IF NOT EXISTS idx_services_is_active ON services(is_active);
    `);

    // Safe migration: ensure snapshot columns exist in bookings with foreign key
    await client.query(`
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
      CREATE INDEX IF NOT EXISTS idx_bookings_service_id ON bookings(service_id);
    `);

    // Idempotent static seeding for service_categories and services
    await client.query(`
      INSERT INTO service_categories (id, name, bn_name, description, icon, image_url, display_order, is_active)
      VALUES
        ('cat-1', 'Home Nursing', 'হোম নার্সিং', 'Professional and compassionate home nursing services', 'plus', '/images/nursing.jpg', 1, TRUE),
        ('cat-2', 'Patient Care', 'রোগীর যত্ন', 'Dedicated care assistance for patients at home', 'heart', '/images/patient-care.jpg', 2, TRUE),
        ('cat-3', 'Elderly Care', 'প্রবীণদের যত্ন', 'Compassionate companionship and care for senior citizens', 'shield', '/images/elderly-care.jpg', 3, TRUE),
        ('cat-4', 'Baby & Mother Care', 'মা ও শিশুর যত্ন', 'Specialized care for newborn babies and new mothers', 'heart', '/images/mother-baby.jpg', 4, TRUE),
        ('cat-5', 'Post-operative Care', 'অপারেশন পরবর্তী যত্ন', 'Care and monitoring during recovery after surgery', 'plus', '/images/home-care.jpg', 5, TRUE)
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO services (
        id, category_id, title, bn_title, description, bn_description,
        price, pricing_unit, bn_pricing_unit, duration, bn_duration, tag, includes, image_url, is_active
      )
      VALUES
        ('srv-1', 'cat-1', 'Professional Home Nursing', 'পেশাদার হোম নার্সিং',
         'Expert nursing, medication support, and everyday medical care in the comfort of home.',
         'নিজের বাড়িতেই পেশাদার নার্সিং, ওষুধ ব্যবস্থাপনা ও প্রতিদিনের চিকিৎসাসেবা।',
         1200.00, 'per shift', 'প্রতি শিফট', '12-hour shift', '১২ ঘণ্টার শিফট', 'Most popular',
         '["Qualified nursing support", "Vital signs monitoring", "Medication assistance", "Daily care updates"]'::jsonb,
         '/images/nursing.jpg', TRUE),
        ('srv-2', 'cat-3', 'Compassionate Elderly Care', 'প্রবীণদের জন্য আন্তরিক যত্ন',
         'Thoughtful companionship and personal assistance to help your loved ones live well.',
         'আপনার প্রিয়জনের সুন্দর জীবনযাপনে আন্তরিক সঙ্গ ও ব্যক্তিগত সহায়তা।',
         900.00, 'per shift', 'প্রতি শিফট', '12-hour shift', '১২ ঘণ্টার শিফট', 'Family favourite',
         '["Personal hygiene assistance", "Mobility and meal support", "Friendly companionship", "Family care updates"]'::jsonb,
         '/images/home-care.jpg', TRUE),
        ('srv-3', 'cat-4', 'Baby & Mother Care', 'মা ও শিশুর যত্ন',
         'A gentle, helping hand for new mothers and their little ones, every step of the way.',
         'নতুন মা ও শিশুর প্রতিটি ধাপে মমতাময় যত্ন ও প্রয়োজনীয় সহায়তা।',
         1500.00, 'per shift', 'প্রতি শিফট', '12-hour shift', '১২ ঘণ্টার শিফট', NULL,
         '["Newborn care assistance", "Mother’s daily wellbeing", "Feeding support", "Hygiene and comfort care"]'::jsonb,
         '/images/mother-baby.jpg', TRUE),
        ('srv-4', 'cat-2', 'Dedicated Patient Care', 'নিবেদিত রোগীসেবা',
         'Attentive daily support for recovery, comfort, and peace of mind at home.',
         'বাড়িতে সুস্থতা, আরাম ও মানসিক প্রশান্তির জন্য প্রতিদিনের যত্ন।',
         1000.00, 'per shift', 'প্রতি শিফট', '12-hour shift', '১২ ঘণ্টার শিফট', NULL,
         '["Daily living assistance", "Meal and mobility support", "Recovery companionship", "Family updates"]'::jsonb,
         '/images/patient-care.jpg', TRUE),
        ('srv-5', 'cat-5', 'Post-operative Recovery Care', 'অপারেশন পরবর্তী সেবা',
         'Supportive care after a hospital stay, tailored to your doctor’s recovery plan.',
         'হাসপাতাল থেকে ফেরার পর চিকিৎসকের পরামর্শ অনুযায়ী সুস্থতার সহায়তা।',
         1400.00, 'per shift', 'প্রতি শিফট', '12-hour shift', '১২ ঘণ্টার শিফট', NULL,
         '["Recovery plan assistance", "Personal care support", "Mobility assistance", "Wellbeing monitoring"]'::jsonb,
         '/images/elderly-care.jpg', TRUE)
      ON CONFLICT (id) DO NOTHING;
    `);

    // 13. Account Deactivation Requests & Token Version Extension (Module 3: Profile & Directory Management)
    await client.query(`
      CREATE TABLE IF NOT EXISTS account_deactivation_requests (
        id VARCHAR(64) PRIMARY KEY,
        target_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        target_role VARCHAR(20) NOT NULL,
        target_name VARCHAR(100) NOT NULL,
        target_phone VARCHAR(20) NOT NULL,
        target_unique_id VARCHAR(32),
        requested_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        requested_by_name VARCHAR(120) NOT NULL,
        requested_by_phone VARCHAR(20) NOT NULL,
        reason TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        reviewed_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        reviewed_by_name VARCHAR(120),
        review_notes TEXT,
        reviewed_at TIMESTAMPTZ,
        cancelled_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        cancelled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_deact_req_target_role CHECK (target_role IN ('PATIENT', 'NURSE')),
        CONSTRAINT chk_deact_req_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
        CONSTRAINT chk_deact_req_reason_min_length CHECK (LENGTH(TRIM(reason)) >= 10),
        CONSTRAINT chk_deact_req_rejection_notes CHECK (
          (status = 'REJECTED' AND review_notes IS NOT NULL AND LENGTH(TRIM(review_notes)) >= 5) OR
          (status != 'REJECTED')
        ),
        CONSTRAINT chk_deact_req_review_metadata CHECK (
          (status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewed_by_name IS NULL AND review_notes IS NULL AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
          (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
          (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_notes IS NOT NULL AND LENGTH(TRIM(review_notes)) >= 5 AND cancelled_by IS NULL AND cancelled_at IS NULL) OR
          (status = 'CANCELLED' AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewed_by_name IS NULL AND review_notes IS NULL)
        )
      );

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

      CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_deactivation_target
      ON account_deactivation_requests(target_user_id)
      WHERE status = 'PENDING';

      CREATE INDEX IF NOT EXISTS idx_deact_requests_status_created
      ON account_deactivation_requests(status, created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_deact_requests_target_user
      ON account_deactivation_requests(target_user_id);

      CREATE INDEX IF NOT EXISTS idx_deact_requests_requested_by
      ON account_deactivation_requests(requested_by, created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_deact_requests_cancelled_by
      ON account_deactivation_requests(cancelled_by);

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
    `);

    console.log("PostgreSQL schema verified & initialized successfully.");
    return true;
  } catch (err: any) {
    console.error("Failed to initialize PostgreSQL schema:", err.message);
    return false;
  } finally {
    client.release();
  }
}
