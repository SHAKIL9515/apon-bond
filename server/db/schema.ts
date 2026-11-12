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
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        admin_notes TEXT,
        reviewed_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_status ON nurse_profiles(status);
      CREATE INDEX IF NOT EXISTS idx_nurse_profiles_user_id ON nurse_profiles(user_id);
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
