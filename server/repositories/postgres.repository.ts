import { getPool } from "../db/client.js";
import type {
  ActivityLog,
  Booking,
  ContactMessage,
  IActivityLogRepository,
  IBookingRepository,
  IContactRepository,
  IPermissionRepository,
  IUserRepository,
  Permission,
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
    isActive: row.is_active !== false,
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
    assignedNurseId: row.assigned_nurse_id || null,
    assignedNurseName: row.assigned_nurse_name || null,
    assignedEmployeeId: row.assigned_employee_id || null,
    assignedEmployeeName: row.assigned_employee_name || null,
    careNotes: row.care_notes || null,
    updatedBy: row.updated_by || null,
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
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
  async create(data: Omit<User, "id" | "createdAt" | "isActive"> & { isActive?: boolean }): Promise<User> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = normalizeBDPhone(data.phone);
    const email = data.email ? data.email.toLowerCase().trim() : null;
    const isActive = data.isActive !== false;

    const res = await pool.query(
      `INSERT INTO users (id, full_name, phone, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *;`,
      [id, data.fullName, phone, email, data.passwordHash, data.role || "PATIENT", isActive],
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

  async updateStatus(id: string, isActive: boolean): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `UPDATE users SET is_active = $1 WHERE id = $2 RETURNING *;`,
      [isActive, id],
    );
    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async listByRole(role: Role): Promise<User[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC;`,
      [role],
    );
    return res.rows.map(mapUserRow);
  }

  async update(
    id: string,
    data: Partial<Pick<User, "fullName" | "phone" | "email">>,
  ): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const existing = await this.findById(id);
    if (!existing) return null;

    const fullName = data.fullName !== undefined ? data.fullName : existing.fullName;
    const phone = data.phone !== undefined ? normalizeBDPhone(data.phone) : existing.phone;
    const email = data.email !== undefined ? data.email.toLowerCase().trim() : existing.email;

    const res = await pool.query(
      `UPDATE users SET full_name = $1, phone = $2, email = $3 WHERE id = $4 RETURNING *;`,
      [fullName, phone, email || null, id],
    );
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

  async findById(id: string): Promise<Booking | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM bookings WHERE id = $1 LIMIT 1;`, [id]);
    if (res.rows.length === 0) return null;
    return mapBookingRow(res.rows[0]);
  }

  async listByUserId(userId: string): Promise<Booking[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM bookings WHERE user_id = $1 ORDER BY created_at DESC;`,
      [userId],
    );
    return res.rows.map(mapBookingRow);
  }

  async listByNurseId(nurseId: string): Promise<Booking[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM bookings WHERE assigned_nurse_id = $1 ORDER BY created_at DESC;`,
      [nurseId],
    );
    return res.rows.map(mapBookingRow);
  }

  async listAll(): Promise<Booking[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM bookings ORDER BY created_at DESC;`);
    return res.rows.map(mapBookingRow);
  }

  async updateStatus(
    id: string,
    status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
    assignedNurseId?: string | null,
    assignedNurseName?: string | null,
    assignedEmployeeId?: string | null,
    assignedEmployeeName?: string | null,
    careNotes?: string | null,
    updatedBy?: string | null,
  ): Promise<Booking | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `UPDATE bookings 
       SET status = COALESCE($1, status), 
           assigned_nurse_id = CASE WHEN $2::text IS NOT NULL THEN $2 ELSE assigned_nurse_id END, 
           assigned_nurse_name = CASE WHEN $3::text IS NOT NULL THEN $3 ELSE assigned_nurse_name END
       WHERE id = $4 RETURNING *;`,
      [status || null, assignedNurseId ?? null, assignedNurseName ?? null, id],
    );
    if (res.rows.length === 0) return null;
    return mapBookingRow(res.rows[0]);
  }

  async updateCareRecord(
    id: string,
    data: {
      status?: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
      assignedNurseId?: string | null;
      assignedNurseName?: string | null;
      assignedEmployeeId?: string | null;
      assignedEmployeeName?: string | null;
      careNotes?: string | null;
      updatedBy?: string | null;
    },
  ): Promise<Booking | null> {
    return this.updateStatus(
      id,
      data.status as any,
      data.assignedNurseId,
      data.assignedNurseName,
      data.assignedEmployeeId,
      data.assignedEmployeeName,
      data.careNotes,
      data.updatedBy,
    );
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

export class PostgresPermissionRepository implements IPermissionRepository {
  async getUserPermissions(userId: string): Promise<Permission[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT permission FROM user_permissions WHERE user_id = $1 ORDER BY permission ASC;`,
      [userId],
    );
    return res.rows.map((r: any) => r.permission as Permission);
  }

  async assignPermissions(
    userId: string,
    permissions: Permission[],
    assignedBy?: string,
  ): Promise<Permission[]> {
    if (!permissions || permissions.length === 0) {
      return this.getUserPermissions(userId);
    }
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    for (const perm of permissions) {
      const id = `perm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await pool.query(
        `INSERT INTO user_permissions (id, user_id, permission, assigned_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, permission) DO NOTHING;`,
        [id, userId, perm, assignedBy || null],
      );
    }
    return this.getUserPermissions(userId);
  }

  async revokePermissions(userId: string, permissions: Permission[]): Promise<void> {
    if (!permissions || permissions.length === 0) return;
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    await pool.query(
      `DELETE FROM user_permissions WHERE user_id = $1 AND permission = ANY($2::text[]);`,
      [userId, permissions],
    );
  }

  async setUserPermissions(
    userId: string,
    permissions: Permission[],
    assignedBy?: string,
  ): Promise<Permission[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");
      await client.query(`DELETE FROM user_permissions WHERE user_id = $1;`, [userId]);
      for (const perm of permissions) {
        const id = `perm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        await client.query(
          `INSERT INTO user_permissions (id, user_id, permission, assigned_by)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, permission) DO NOTHING;`,
          [id, userId, perm, assignedBy || null],
        );
      }
      await client.query("COMMIT;");
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }

    return this.getUserPermissions(userId);
  }
}

export class PostgresActivityLogRepository implements IActivityLogRepository {
  async create(data: Omit<ActivityLog, "id" | "createdAt">): Promise<ActivityLog> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const res = await pool.query(
      `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *;`,
      [
        id,
        data.actorId || null,
        data.actorName,
        data.action,
        data.targetType,
        data.targetId || null,
        data.details ? JSON.stringify(data.details) : null,
      ],
    );
    const row = res.rows[0];
    return {
      id: row.id,
      actorId: row.actor_id || null,
      actorName: row.actor_name,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id || null,
      details: row.details || undefined,
      createdAt: new Date(row.created_at),
    };
  }

  async listAll(limit = 100): Promise<ActivityLog[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT $1;`,
      [limit],
    );
    return res.rows.map((row: any) => ({
      id: row.id,
      actorId: row.actor_id || null,
      actorName: row.actor_name,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id || null,
      details: row.details || undefined,
      createdAt: new Date(row.created_at),
    }));
  }
}

export const postgresUserRepository = new PostgresUserRepository();
export const postgresBookingRepository = new PostgresBookingRepository();
export const postgresContactRepository = new PostgresContactRepository();
export const postgresPermissionRepository = new PostgresPermissionRepository();
export const postgresActivityLogRepository = new PostgresActivityLogRepository();
