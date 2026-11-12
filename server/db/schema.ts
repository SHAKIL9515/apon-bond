import { getPool } from "./client.js";

export async function initializeDatabase(): Promise<boolean> {
  const pool = getPool();
  if (!pool) {
    return false;
  }

  const client = await pool.connect();
  try {
    // 1. Users table (PATIENT, NURSE, ADMIN)
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL UNIQUE,
        email VARCHAR(255) UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'PATIENT',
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

    console.log("PostgreSQL schema verified & initialized successfully.");
    return true;
  } catch (err: any) {
    console.error("Failed to initialize PostgreSQL schema:", err.message);
    return false;
  } finally {
    client.release();
  }
}
