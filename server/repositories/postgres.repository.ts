import { getPool } from "../db/client.js";
import type {
  Booking,
  ContactMessage,
  IBookingRepository,
  IContactRepository,
  IUserRepository,
  Role,
  User,
} from "./types.js";

function normalizeBDPhone(phone: string): string {
  let cleaned = phone.replace(/[\s-]/g, "");
  if (cleaned.startsWith("+880")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("880") && cleaned.length === 13) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

function mapUserRow(row: any): User {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email || undefined,
    passwordHash: row.password_hash,
    role: row.role as Role,
    createdAt: new Date(row.created_at),
  };
}

function mapBookingRow(row: any): Booking {
  return {
    id: row.id,
    userId: row.user_id || null,
    referenceCode: row.reference_code,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    serviceTitle: row.service_title,
    preferredDate:
      row.preferred_date instanceof Date
        ? row.preferred_date.toISOString().slice(0, 10)
        : String(row.preferred_date).slice(0, 10),
    area: row.area,
    status: row.status,
    createdAt: new Date(row.created_at),
  };
}

function mapContactRow(row: any): ContactMessage {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    message: row.message || undefined,
    createdAt: new Date(row.created_at),
  };
}

export class PostgresUserRepository implements IUserRepository {
  async create(data: Omit<User, "id" | "createdAt">): Promise<User> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = normalizeBDPhone(data.phone);
    const email = data.email ? data.email.toLowerCase().trim() : null;

    const res = await pool.query(
      `INSERT INTO users (id, full_name, phone, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *;`,
      [id, data.fullName, phone, email, data.passwordHash, data.role || "PATIENT"],
    );

    return mapUserRow(res.rows[0]);
  }

  async findByPhone(phone: string): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const normalized = normalizeBDPhone(phone);
    const res = await pool.query(
      `SELECT * FROM users WHERE phone = $1 LIMIT 1;`,
      [normalized],
    );

    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async findByEmail(email: string): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const normalized = email.toLowerCase().trim();
    const res = await pool.query(
      `SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1;`,
      [normalized],
    );

    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const trimmed = identifier.trim();
    if (trimmed.includes("@")) {
      return this.findByEmail(trimmed);
    }
    return this.findByPhone(trimmed);
  }

  async findById(id: string): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM users WHERE id = $1 LIMIT 1;`, [id]);
    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }
}

export class PostgresBookingRepository implements IBookingRepository {
  async create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = normalizeBDPhone(data.patientPhone);

    const res = await pool.query(
      `INSERT INTO bookings (id, user_id, reference_code, patient_name, patient_phone, service_title, preferred_date, area, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING')
       RETURNING *;`,
      [
        id,
        data.userId || null,
        data.referenceCode,
        data.patientName,
        phone,
        data.serviceTitle,
        data.preferredDate,
        data.area,
      ],
    );

    return mapBookingRow(res.rows[0]);
  }

  async findByReference(referenceCode: string): Promise<Booking | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM bookings WHERE UPPER(reference_code) = UPPER($1) LIMIT 1;`,
      [referenceCode.trim()],
    );

    if (res.rows.length === 0) return null;
    return mapBookingRow(res.rows[0]);
  }

  async listAll(): Promise<Booking[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM bookings ORDER BY created_at DESC;`);
    return res.rows.map(mapBookingRow);
  }
}

export class PostgresContactRepository implements IContactRepository {
  async create(data: Omit<ContactMessage, "id" | "createdAt">): Promise<ContactMessage> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = normalizeBDPhone(data.phone);

    const res = await pool.query(
      `INSERT INTO contact_messages (id, name, phone, message)
       VALUES ($1, $2, $3, $4)
       RETURNING *;`,
      [id, data.name, phone, data.message || null],
    );

    return mapContactRow(res.rows[0]);
  }

  async listAll(): Promise<ContactMessage[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM contact_messages ORDER BY created_at DESC;`);
    return res.rows.map(mapContactRow);
  }
}

export const postgresUserRepository = new PostgresUserRepository();
export const postgresBookingRepository = new PostgresBookingRepository();
export const postgresContactRepository = new PostgresContactRepository();
