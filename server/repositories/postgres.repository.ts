import { getPool } from "../db/client.js";
import type {
  ActivityLog,
  Booking,
  ContactMessage,
  CreateNurseProfileDTO,
  IActivityLogRepository,
  IBookingRepository,
  IContactRepository,
  INurseProfileRepository,
  IPermissionRepository,
  IUserRepository,
  NurseApplicationDetail,
  NurseApplicationStatus,
  NurseDocument,
  NurseEducation,
  NurseExperience,
  NurseProfile,
  Permission,
  PublicNurseCard,
  Role,
  User,
} from "./types.js";
import { calculateAgeFromDob } from "./types.js";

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

function mapNurseProfileRow(row: any): NurseProfile {
  const dynamicAge = row.date_of_birth
    ? calculateAgeFromDob(row.date_of_birth)
    : row.age !== undefined && row.age !== null
    ? parseInt(row.age, 10)
    : 0;

  return {
    id: row.id,
    userId: row.user_id,
    photoUrl: row.photo_url,
    age: dynamicAge,
    gender: row.gender,
    education: row.education,
    experience: row.experience,
    status: row.status as NurseApplicationStatus,
    adminNotes: row.admin_notes || null,
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    fatherName: row.father_name || undefined,
    motherName: row.mother_name || undefined,
    dateOfBirth: row.date_of_birth
      ? typeof row.date_of_birth === "string"
        ? row.date_of_birth.slice(0, 10)
        : row.date_of_birth.toISOString().slice(0, 10)
      : undefined,
    bloodGroup: row.blood_group || undefined,
    nationality: row.nationality || undefined,
    secondaryPhone: row.secondary_phone || undefined,
    presentAddress: row.present_address || undefined,
    permanentAddress: row.permanent_address || undefined,
    isPermanentSameAsPresent: row.is_permanent_same_as_present ?? false,
    emergencyContact: row.emergency_contact || undefined,
    bnmcRegistrationNumber: row.bnmc_registration_number || undefined,
    bnmcRegistrationCategory: row.bnmc_registration_category || undefined,
    licenseExpiryDate: row.license_expiry_date
      ? typeof row.license_expiry_date === "string"
        ? row.license_expiry_date.slice(0, 10)
        : row.license_expiry_date.toISOString().slice(0, 10)
      : undefined,
    clinicalSkills: row.clinical_skills || undefined,
    specializedTrainings: row.specialized_trainings || undefined,
    referencesInfo: row.references_info || undefined,
    socialLinks: row.social_links || undefined,
    declarationConfirmed: row.declaration_confirmed ?? false,
    declarationDate: row.declaration_date ? new Date(row.declaration_date) : undefined,
    submissionStep: row.submission_step ?? 1,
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

export class PostgresNurseProfileRepository implements INurseProfileRepository {
  private hasExpandedSchema: boolean | null = null;
  private hasChildTables: boolean | null = null;

  private async checkSchema(client: any): Promise<boolean> {
    if (this.hasExpandedSchema !== null) return this.hasExpandedSchema;
    try {
      const res = await client.query(
        `SELECT 1 FROM information_schema.columns 
         WHERE table_schema = current_schema() AND table_name = 'nurse_profiles' AND column_name = 'date_of_birth' LIMIT 1;`,
      );
      this.hasExpandedSchema = res.rows.length > 0;
      return this.hasExpandedSchema;
    } catch {
      return false;
    }
  }

  private async checkChildTables(client: any): Promise<boolean> {
    if (this.hasChildTables !== null) return this.hasChildTables;
    try {
      const res = await client.query(
        `SELECT 1 FROM information_schema.tables 
         WHERE table_schema = current_schema() AND table_name = 'nurse_educations' LIMIT 1;`,
      );
      this.hasChildTables = res.rows.length > 0;
      return this.hasChildTables;
    } catch {
      return false;
    }
  }

  private async enrichProfile(clientOrPool: any, profile: NurseProfile): Promise<NurseProfile> {
    const hasChildren = await this.checkChildTables(clientOrPool);
    if (!hasChildren) {
      return {
        ...profile,
        educations: [],
        experiences: [],
        documents: [],
      };
    }

    try {
      const [eduRes, expRes, docRes] = await Promise.all([
        clientOrPool.query(
          `SELECT * FROM nurse_educations WHERE nurse_profile_id = $1 ORDER BY passing_year DESC;`,
          [profile.id],
        ),
        clientOrPool.query(
          `SELECT * FROM nurse_experiences WHERE nurse_profile_id = $1 ORDER BY start_date DESC;`,
          [profile.id],
        ),
        clientOrPool.query(
          `SELECT * FROM nurse_documents WHERE nurse_profile_id = $1 ORDER BY created_at DESC;`,
          [profile.id],
        ),
      ]);

      const educations: NurseEducation[] = eduRes.rows.map((r: any) => ({
        id: r.id,
        nurseProfileId: r.nurse_profile_id,
        degreeName: r.degree_name,
        instituteName: r.institute_name,
        passingYear: parseInt(r.passing_year, 10),
        resultGrade: r.result_grade || undefined,
        isHighest: r.is_highest === true,
        createdAt: new Date(r.created_at),
      }));

      const experiences: NurseExperience[] = expRes.rows.map((r: any) => ({
        id: r.id,
        nurseProfileId: r.nurse_profile_id,
        organizationName: r.organization_name,
        department: r.department || undefined,
        designation: r.designation,
        startDate: r.start_date ? new Date(r.start_date).toISOString().slice(0, 10) : "",
        endDate: r.end_date ? new Date(r.end_date).toISOString().slice(0, 10) : undefined,
        isCurrent: r.is_current === true,
        responsibilities: r.responsibilities || undefined,
        createdAt: new Date(r.created_at),
      }));

      const documents: NurseDocument[] = docRes.rows.map((r: any) => ({
        id: r.id,
        nurseProfileId: r.nurse_profile_id,
        documentCategory: r.document_category,
        storageKey: r.storage_key,
        originalFilename: r.original_filename,
        mimeType: r.mime_type,
        fileSizeBytes: parseInt(r.file_size_bytes, 10),
        createdAt: new Date(r.created_at),
      }));

      return {
        ...profile,
        educations,
        experiences,
        documents,
      };
    } catch {
      return profile;
    }
  }

  async createOrUpdate(data: CreateNurseProfileDTO): Promise<NurseProfile> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");
      const hasExpanded = await this.checkSchema(client);
      const computedAge = data.dateOfBirth
        ? calculateAgeFromDob(data.dateOfBirth)
        : data.age !== undefined
        ? data.age
        : 25;

      const id = `np_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let profileRow: any;

      if (hasExpanded) {
        const res = await client.query(
          `INSERT INTO nurse_profiles (
            id, user_id, photo_url, age, gender, education, experience, status, reviewed_by, reviewed_at, updated_at,
            father_name, mother_name, date_of_birth, blood_group, nationality, secondary_phone,
            present_address, permanent_address, is_permanent_same_as_present, emergency_contact,
            bnmc_registration_number, bnmc_registration_category, license_expiry_date,
            clinical_skills, specialized_trainings, references_info, social_links,
            declaration_confirmed, declaration_date, submission_step
          )
          VALUES (
            $1, $2, $3, $4, $5, $6, $7, 'PENDING', NULL, NULL, NOW(),
            $8, $9, $10, $11, $12, $13,
            $14, $15, $16, $17,
            $18, $19, $20,
            $21, $22, $23, $24,
            $25, $26, $27
          )
          ON CONFLICT (user_id) DO UPDATE SET
            photo_url = EXCLUDED.photo_url,
            age = EXCLUDED.age,
            gender = EXCLUDED.gender,
            education = EXCLUDED.education,
            experience = EXCLUDED.experience,
            status = 'PENDING',
            reviewed_by = NULL,
            reviewed_at = NULL,
            updated_at = NOW(),
            father_name = COALESCE(EXCLUDED.father_name, nurse_profiles.father_name),
            mother_name = COALESCE(EXCLUDED.mother_name, nurse_profiles.mother_name),
            date_of_birth = COALESCE(EXCLUDED.date_of_birth, nurse_profiles.date_of_birth),
            blood_group = COALESCE(EXCLUDED.blood_group, nurse_profiles.blood_group),
            nationality = COALESCE(EXCLUDED.nationality, nurse_profiles.nationality),
            secondary_phone = COALESCE(EXCLUDED.secondary_phone, nurse_profiles.secondary_phone),
            present_address = COALESCE(EXCLUDED.present_address, nurse_profiles.present_address),
            permanent_address = COALESCE(EXCLUDED.permanent_address, nurse_profiles.permanent_address),
            is_permanent_same_as_present = COALESCE(EXCLUDED.is_permanent_same_as_present, nurse_profiles.is_permanent_same_as_present),
            emergency_contact = COALESCE(EXCLUDED.emergency_contact, nurse_profiles.emergency_contact),
            bnmc_registration_number = COALESCE(EXCLUDED.bnmc_registration_number, nurse_profiles.bnmc_registration_number),
            bnmc_registration_category = COALESCE(EXCLUDED.bnmc_registration_category, nurse_profiles.bnmc_registration_category),
            license_expiry_date = COALESCE(EXCLUDED.license_expiry_date, nurse_profiles.license_expiry_date),
            clinical_skills = COALESCE(EXCLUDED.clinical_skills, nurse_profiles.clinical_skills),
            specialized_trainings = COALESCE(EXCLUDED.specialized_trainings, nurse_profiles.specialized_trainings),
            references_info = COALESCE(EXCLUDED.references_info, nurse_profiles.references_info),
            social_links = COALESCE(EXCLUDED.social_links, nurse_profiles.social_links),
            declaration_confirmed = COALESCE(EXCLUDED.declaration_confirmed, nurse_profiles.declaration_confirmed),
            declaration_date = CASE WHEN EXCLUDED.declaration_confirmed = TRUE THEN NOW() ELSE nurse_profiles.declaration_date END,
            submission_step = COALESCE(EXCLUDED.submission_step, nurse_profiles.submission_step)
          RETURNING *;`,
          [
            id,
            data.userId,
            data.photoUrl,
            computedAge,
            data.gender,
            data.education,
            data.experience,
            data.fatherName || null,
            data.motherName || null,
            data.dateOfBirth || null,
            data.bloodGroup || null,
            data.nationality || "Bangladeshi",
            data.secondaryPhone || null,
            data.presentAddress ? JSON.stringify(data.presentAddress) : null,
            data.permanentAddress ? JSON.stringify(data.permanentAddress) : null,
            data.isPermanentSameAsPresent ?? false,
            data.emergencyContact ? JSON.stringify(data.emergencyContact) : null,
            data.bnmcRegistrationNumber || null,
            data.bnmcRegistrationCategory || null,
            data.licenseExpiryDate || null,
            data.clinicalSkills ? JSON.stringify(data.clinicalSkills) : null,
            data.specializedTrainings ? JSON.stringify(data.specializedTrainings) : null,
            data.referencesInfo ? JSON.stringify(data.referencesInfo) : null,
            data.socialLinks ? JSON.stringify(data.socialLinks) : null,
            data.declarationConfirmed ?? false,
            data.declarationConfirmed ? new Date() : null,
            data.submissionStep || 1,
          ],
        );
        profileRow = res.rows[0];
      } else {
        const res = await client.query(
          `INSERT INTO nurse_profiles (id, user_id, photo_url, age, gender, education, experience, status, reviewed_by, reviewed_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING', NULL, NULL, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             photo_url = EXCLUDED.photo_url,
             age = EXCLUDED.age,
             gender = EXCLUDED.gender,
             education = EXCLUDED.education,
             experience = EXCLUDED.experience,
             status = 'PENDING',
             reviewed_by = NULL,
             reviewed_at = NULL,
             updated_at = NOW()
           RETURNING *;`,
          [id, data.userId, data.photoUrl, computedAge, data.gender, data.education, data.experience],
        );
        profileRow = res.rows[0];
      }

      const profileId = profileRow.id;
      const hasChildren = await this.checkChildTables(client);

      if (hasChildren) {
        if (data.educations && Array.isArray(data.educations)) {
          await client.query(`DELETE FROM nurse_educations WHERE nurse_profile_id = $1;`, [profileId]);
          for (const edu of data.educations) {
            const eduId = `nedu_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            await client.query(
              `INSERT INTO nurse_educations (id, nurse_profile_id, degree_name, institute_name, passing_year, result_grade, is_highest)
               VALUES ($1, $2, $3, $4, $5, $6, $7);`,
              [eduId, profileId, edu.degreeName, edu.instituteName, edu.passingYear, edu.resultGrade || null, edu.isHighest ?? false],
            );
          }
        }

        if (data.experiences && Array.isArray(data.experiences)) {
          await client.query(`DELETE FROM nurse_experiences WHERE nurse_profile_id = $1;`, [profileId]);
          for (const exp of data.experiences) {
            const expId = `nexp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            await client.query(
              `INSERT INTO nurse_experiences (id, nurse_profile_id, organization_name, department, designation, start_date, end_date, is_current, responsibilities)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
              [
                expId,
                profileId,
                exp.organizationName,
                exp.department || null,
                exp.designation,
                exp.startDate,
                exp.endDate || null,
                exp.isCurrent ?? false,
                exp.responsibilities || null,
              ],
            );
          }
        }
      }

      await client.query("COMMIT;");
      return await this.enrichProfile(pool, mapNurseProfileRow(profileRow));
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async findByUserId(userId: string): Promise<NurseProfile | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM nurse_profiles WHERE user_id = $1 LIMIT 1;`,
      [userId],
    );
    if (!res.rows.length) return null;
    return await this.enrichProfile(pool, mapNurseProfileRow(res.rows[0]));
  }

  async findById(id: string): Promise<NurseProfile | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM nurse_profiles WHERE id = $1 LIMIT 1;`,
      [id],
    );
    if (!res.rows.length) return null;
    return await this.enrichProfile(pool, mapNurseProfileRow(res.rows[0]));
  }

  async listApproved(): Promise<PublicNurseCard[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT np.id, u.full_name, np.photo_url, np.age, np.gender, np.education, np.experience,
              np.date_of_birth
       FROM nurse_profiles np
       JOIN users u ON np.user_id = u.id
       WHERE np.status = 'APPROVED' AND u.is_active = TRUE
       ORDER BY np.updated_at DESC;`,
    );
    return res.rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      photoUrl: row.photo_url,
      age: row.date_of_birth ? calculateAgeFromDob(row.date_of_birth) : parseInt(row.age, 10),
      gender: row.gender,
      education: row.education,
      experience: row.experience,
    }));
  }

  async listAllApplications(statusFilter?: NurseApplicationStatus): Promise<NurseApplicationDetail[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    let query = `
      SELECT np.*, u.full_name, u.phone, u.email, u.created_at AS user_created_at, u.is_active AS user_is_active
      FROM nurse_profiles np
      JOIN users u ON np.user_id = u.id
    `;
    const params: any[] = [];
    if (statusFilter) {
      query += ` WHERE np.status = $1`;
      params.push(statusFilter);
    }
    query += ` ORDER BY np.updated_at DESC;`;

    const res = await pool.query(query, params);
    const enrichedList: NurseApplicationDetail[] = [];
    for (const row of res.rows) {
      const enrichedProfile = await this.enrichProfile(pool, mapNurseProfileRow(row));
      enrichedList.push({
        ...enrichedProfile,
        fullName: row.full_name,
        phone: row.phone,
        email: row.email || undefined,
        userCreatedAt: new Date(row.user_created_at),
        userIsActive: row.user_is_active !== false,
      });
    }
    return enrichedList;
  }

  async updateStatus(
    id: string,
    status: NurseApplicationStatus,
    reviewedBy?: string | null,
    adminNotes?: string | null,
  ): Promise<NurseProfile | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `UPDATE nurse_profiles
       SET status = $1, reviewed_by = $2, admin_notes = COALESCE($3, admin_notes), reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [status, reviewedBy || null, adminNotes || null, id],
    );
    if (!res.rows.length) return null;
    return await this.enrichProfile(pool, mapNurseProfileRow(res.rows[0]));
  }

  // Document attachments
  async saveDocument(data: Omit<NurseDocument, "id" | "createdAt">): Promise<NurseDocument> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `ndoc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const res = await pool.query(
      `INSERT INTO nurse_documents (id, nurse_profile_id, document_category, storage_key, original_filename, mime_type, file_size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *;`,
      [id, data.nurseProfileId, data.documentCategory, data.storageKey, data.originalFilename, data.mimeType, data.fileSizeBytes],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      nurseProfileId: r.nurse_profile_id,
      documentCategory: r.document_category,
      storageKey: r.storage_key,
      originalFilename: r.original_filename,
      mimeType: r.mime_type,
      fileSizeBytes: parseInt(r.file_size_bytes, 10),
      createdAt: new Date(r.created_at),
    };
  }

  async findDocumentById(id: string): Promise<NurseDocument | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM nurse_documents WHERE id = $1 LIMIT 1;`,
      [id],
    );
    if (!res.rows.length) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      nurseProfileId: r.nurse_profile_id,
      documentCategory: r.document_category,
      storageKey: r.storage_key,
      originalFilename: r.original_filename,
      mimeType: r.mime_type,
      fileSizeBytes: parseInt(r.file_size_bytes, 10),
      createdAt: new Date(r.created_at),
    };
  }

  async listDocuments(nurseProfileId: string): Promise<NurseDocument[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM nurse_documents WHERE nurse_profile_id = $1 ORDER BY created_at DESC;`,
      [nurseProfileId],
    );
    return res.rows.map((r: any) => ({
      id: r.id,
      nurseProfileId: r.nurse_profile_id,
      documentCategory: r.document_category,
      storageKey: r.storage_key,
      originalFilename: r.original_filename,
      mimeType: r.mime_type,
      fileSizeBytes: parseInt(r.file_size_bytes, 10),
      createdAt: new Date(r.created_at),
    }));
  }

  async deleteDocument(id: string): Promise<boolean> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `DELETE FROM nurse_documents WHERE id = $1 RETURNING id;`,
      [id],
    );
    return res.rows.length > 0;
  }
}

export const postgresUserRepository = new PostgresUserRepository();
export const postgresBookingRepository = new PostgresBookingRepository();
export const postgresContactRepository = new PostgresContactRepository();
export const postgresPermissionRepository = new PostgresPermissionRepository();
export const postgresActivityLogRepository = new PostgresActivityLogRepository();
export const postgresNurseProfileRepository = new PostgresNurseProfileRepository();
