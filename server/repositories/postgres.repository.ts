import { getPool } from "../db/client.js";
import type { CategoryData } from "../data/categories.data.js";
import type { ServiceData } from "../data/services.data.js";
import type {
  AccountDeactivationRequest,
  ActivityLog,
  ApproveDeactivationInput,
  Booking,
  CancelDeactivationInput,
  CareRecipient,
  ContactMessage,
  CreateBookingWithServiceLockDTO,
  CreateCareRecipientDTO,
  CreateCategoryDTO,
  CreateNurseProfileDTO,
  CreateServiceDTO,
  DeactivationRequestFilter,
  DeactivationRequestStatus,
  IAccountDeactivationRequestRepository,
  IActivityLogRepository,
  IBookingRepository,
  ICareRecipientRepository,
  IContactRepository,
  INurseProfileRepository,
  IPermissionRepository,
  IServiceRepository,
  IUserRepository,
  NurseApplicationDetail,
  NurseApplicationStatus,
  NurseDocument,
  NurseEducation,
  NurseExperience,
  NurseProfile,
  Permission,
  PublicNurseCard,
  RejectDeactivationInput,
  ResolvedDeactivationRequestData,
  Role,
  Service,
  ServiceCategory,
  UpdateCareRecipientDTO,
  UpdateCategoryDTO,
  UpdateClientProfileDTO,
  UpdateServiceDTO,
  User,
  LinkGuestBookingDTO,
  LinkGuestBookingResult,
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
    uniqueId: row.unique_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email || undefined,
    passwordHash: row.password_hash,
    role: row.role as Role,
    isActive: row.is_active !== false,
    createdAt: new Date(row.created_at),
    address: row.address || null,
    emergencyContactName: row.emergency_contact_name || null,
    emergencyContactPhone: row.emergency_contact_phone || null,
    profilePictureUrl: row.profile_picture_url || null,
    tokenVersion: row.token_version !== undefined && row.token_version !== null ? Number(row.token_version) : 1,
  };
}

function mapBookingRow(row: any): Booking {
  return {
    id: row.id,
    userId: row.user_id || null,
    careRecipientId: row.care_recipient_id || null,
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
    serviceId: row.service_id || null,
    servicePrice:
      row.service_price !== null && row.service_price !== undefined
        ? parseFloat(row.service_price)
        : null,
    pricingUnit: row.pricing_unit || null,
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

function mapCareRecipientRow(row: any): CareRecipient {
  return {
    id: row.id,
    clientId: row.client_id,
    fullName: row.full_name,
    relationship: row.relationship,
    gender: row.gender,
    dateOfBirth:
      row.date_of_birth instanceof Date
        ? row.date_of_birth.toISOString().slice(0, 10)
        : row.date_of_birth
        ? String(row.date_of_birth).slice(0, 10)
        : null,
    approximateAge:
      row.approximate_age !== null && row.approximate_age !== undefined
        ? parseInt(row.approximate_age, 10)
        : null,
    primaryPhone: row.primary_phone || null,
    address: row.address,
    emergencyContactName: row.emergency_contact_name || null,
    emergencyContactPhone: row.emergency_contact_phone || null,
    specialInstructions: row.special_instructions || null,
    isActive: row.is_active !== false,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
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

function mapActivityLogRow(row: any): ActivityLog {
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

function mapNurseProfileRow(row: any): NurseProfile {
  const dynamicAge = row.date_of_birth
    ? calculateAgeFromDob(row.date_of_birth)
    : row.age !== undefined && row.age !== null
    ? parseInt(row.age, 10)
    : 0;

  return {
    id: row.id,
    userId: row.user_id,
    uniqueId: row.unique_id || undefined,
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
  async create(data: Omit<User, "id" | "createdAt" | "isActive" | "uniqueId" | "tokenVersion"> & { isActive?: boolean; uniqueId?: string; tokenVersion?: number }): Promise<User> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = normalizeBDPhone(data.phone);
    const email = data.email ? data.email.toLowerCase().trim() : null;
    const isActive = data.isActive !== false;
    const role = data.role || "PATIENT";

    const res = await pool.query(
      `INSERT INTO users (id, full_name, phone, email, password_hash, role, is_active, unique_id, token_version)
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         COALESCE(
           $8,
           CASE
             WHEN $6::VARCHAR = 'NURSE' THEN 'AB-NUR-' || LPAD(nextval('seq_apon_nurse_uid')::TEXT, 6, '0')
             WHEN $6::VARCHAR = 'PATIENT' THEN 'AB-CLI-' || LPAD(nextval('seq_apon_client_uid')::TEXT, 6, '0')
             ELSE 'AB-EMP-' || LPAD(nextval('seq_apon_employee_uid')::TEXT, 6, '0')
           END
         ),
         COALESCE($9, 1)
       )
       RETURNING *;`,
      [id, data.fullName, phone, email, data.passwordHash, role, isActive, data.uniqueId || null, data.tokenVersion ?? 1],
    );

    return mapUserRow(res.rows[0]);
  }

  async findByUniqueId(uniqueId: string): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const normalized = uniqueId.trim().toUpperCase();
    const res = await pool.query(`SELECT * FROM users WHERE UPPER(unique_id) = $1 LIMIT 1;`, [normalized]);
    if (res.rows.length === 0) return null;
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
      `UPDATE users
       SET is_active = $1,
           token_version = CASE
             WHEN is_active = true AND $1 = false THEN token_version + 1
             ELSE token_version
           END
       WHERE id = $2
       RETURNING *;`,
      [isActive, id],
    );
    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async updateStatusWithAudit(
    id: string,
    isActive: boolean,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      const res = await client.query(
        `UPDATE users
         SET is_active = $1,
             token_version = CASE
               WHEN is_active = true AND $1 = false THEN token_version + 1
               ELSE token_version
             END
         WHERE id = $2
         RETURNING *;`,
        [isActive, id],
      );

      if (res.rows.length === 0) {
        await client.query("ROLLBACK;");
        return null;
      }

      const updatedUser = mapUserRow(res.rows[0]);

      const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const details = audit.details
        ? { ...audit.details, tokenVersion: updatedUser.tokenVersion }
        : { tokenVersion: updatedUser.tokenVersion };

      await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7);`,
        [
          logId,
          audit.actorId || null,
          audit.actorName,
          audit.action,
          audit.targetType,
          id,
          JSON.stringify(details),
        ],
      );

      await client.query("COMMIT;");
      return updatedUser;
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async listByRole(role: Role): Promise<User[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    if (role === "NURSE") {
      const res = await pool.query(
        `SELECT u.*, COALESCE(u.profile_picture_url, np.photo_url) AS profile_picture_url
         FROM users u
         LEFT JOIN nurse_profiles np ON u.id = np.user_id
         WHERE u.role = 'NURSE'
         ORDER BY u.created_at DESC;`,
      );
      return res.rows.map(mapUserRow);
    }

    const res = await pool.query(
      `SELECT * FROM users WHERE role = $1 ORDER BY created_at DESC;`,
      [role],
    );
    return res.rows.map(mapUserRow);
  }

  async update(
    id: string,
    data: Partial<Pick<User, "fullName" | "phone" | "email" | "address" | "emergencyContactName" | "emergencyContactPhone">>,
  ): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const existing = await this.findById(id);
    if (!existing) return null;

    const fullName = data.fullName !== undefined ? data.fullName : existing.fullName;
    const phone = data.phone !== undefined ? normalizeBDPhone(data.phone) : existing.phone;
    const email = data.email !== undefined ? (data.email ? data.email.toLowerCase().trim() : null) : (existing.email || null);
    const address = data.address !== undefined ? data.address : existing.address;
    const emergencyContactName =
      data.emergencyContactName !== undefined ? data.emergencyContactName : existing.emergencyContactName;
    const emergencyContactPhone =
      data.emergencyContactPhone !== undefined
        ? data.emergencyContactPhone
          ? normalizeBDPhone(data.emergencyContactPhone)
          : null
        : existing.emergencyContactPhone;

    const res = await pool.query(
      `UPDATE users
       SET full_name = $1, phone = $2, email = $3, address = $4, emergency_contact_name = $5, emergency_contact_phone = $6
       WHERE id = $7 RETURNING *;`,
      [fullName, phone, email, address || null, emergencyContactName || null, emergencyContactPhone || null, id],
    );
    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async updateClientProfile(id: string, data: UpdateClientProfileDTO): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const existing = await this.findById(id);
    if (!existing) return null;

    const address = data.address !== undefined ? data.address : existing.address;
    const emergencyContactName =
      data.emergencyContactName !== undefined ? data.emergencyContactName : existing.emergencyContactName;
    const emergencyContactPhone =
      data.emergencyContactPhone !== undefined
        ? data.emergencyContactPhone
          ? normalizeBDPhone(data.emergencyContactPhone)
          : null
        : existing.emergencyContactPhone;
    const profilePictureUrl =
      data.profilePictureUrl !== undefined ? data.profilePictureUrl : existing.profilePictureUrl;

    const res = await pool.query(
      `UPDATE users
       SET address = $1, emergency_contact_name = $2, emergency_contact_phone = $3, profile_picture_url = $4
       WHERE id = $5 RETURNING *;`,
      [address || null, emergencyContactName || null, emergencyContactPhone || null, profilePictureUrl || null, id],
    );
    if (res.rows.length === 0) return null;
    return mapUserRow(res.rows[0]);
  }

  async updateProfilePicture(id: string, profilePictureUrl: string | null): Promise<User | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `UPDATE users
       SET profile_picture_url = $1
       WHERE id = $2 RETURNING *;`,
      [profilePictureUrl || null, id],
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
      `INSERT INTO bookings (
        id, user_id, reference_code, patient_name, patient_phone, service_title,
        preferred_date, area, status, care_recipient_id, service_id, service_price, pricing_unit
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING', $9, $10, $11, $12)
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
        data.careRecipientId || null,
        data.serviceId || null,
        data.servicePrice !== undefined && data.servicePrice !== null ? data.servicePrice : null,
        data.pricingUnit || null,
      ],
    );

    return mapBookingRow(res.rows[0]);
  }

  async createWithServiceLock(data: CreateBookingWithServiceLockDTO): Promise<Booking> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      let serviceId: string | null = null;
      let serviceTitle = data.serviceTitle ? data.serviceTitle.trim() : "";
      let servicePrice: number | null = null;
      let pricingUnit: string | null = null;

      if (data.serviceId) {
        // Lock service row FOR UPDATE to prevent race conditions with concurrent price updates
        const srvRes = await client.query(
          `SELECT * FROM services WHERE id = $1 FOR UPDATE;`,
          [data.serviceId],
        );
        if (srvRes.rows.length === 0) {
          const err: any = new Error("Selected service not found.");
          err.status = 404;
          throw err;
        }
        const srv = srvRes.rows[0];
        if (srv.is_active === false) {
          const err: any = new Error("Selected service is inactive or unavailable.");
          err.status = 400;
          throw err;
        }
        serviceId = srv.id;
        serviceTitle = srv.title;
        servicePrice = typeof srv.price === "number" ? srv.price : parseFloat(srv.price);
        pricingUnit = srv.pricing_unit;
      } else if (serviceTitle) {
        const srvRes = await client.query(
          `SELECT * FROM services WHERE LOWER(title) = LOWER($1) OR bn_title = $1 FOR UPDATE;`,
          [serviceTitle],
        );
        if (srvRes.rows.length > 0) {
          const srv = srvRes.rows[0];
          if (srv.is_active === false) {
            const err: any = new Error("Selected service is inactive or unavailable.");
            err.status = 400;
            throw err;
          }
          serviceId = srv.id;
          serviceTitle = srv.title;
          servicePrice = typeof srv.price === "number" ? srv.price : parseFloat(srv.price);
          pricingUnit = srv.pricing_unit;
        }
      } else {
        const err: any = new Error("Service selection is required.");
        err.status = 400;
        throw err;
      }

      const id = `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const phone = normalizeBDPhone(data.patientPhone);

      const res = await client.query(
        `INSERT INTO bookings (
          id, user_id, reference_code, patient_name, patient_phone, service_title,
          preferred_date, area, status, care_recipient_id, service_id, service_price, pricing_unit,
          created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING', $9, $10, $11, $12, NOW(), NOW())
         RETURNING *;`,
        [
          id,
          data.userId || null,
          data.referenceCode,
          data.patientName,
          phone,
          serviceTitle,
          data.preferredDate,
          data.area,
          data.careRecipientId || null,
          serviceId,
          servicePrice,
          pricingUnit,
        ],
      );

      await client.query("COMMIT;");
      return mapBookingRow(res.rows[0]);
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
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

  async linkGuestBookingToClient(data: LinkGuestBookingDTO): Promise<LinkGuestBookingResult> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // 1. Lock and inspect booking row
      const bkgRes = await client.query(
        `SELECT * FROM bookings WHERE id = $1 FOR UPDATE;`,
        [data.bookingId],
      );
      if (bkgRes.rows.length === 0) {
        const err: any = new Error("Booking not found.");
        err.status = 404;
        throw err;
      }
      const existingBkg = bkgRes.rows[0];

      // Guard: already linked
      if (existingBkg.user_id !== null && existingBkg.user_id !== undefined && existingBkg.user_id !== "") {
        const err: any = new Error(
          `Conflict: Booking #${existingBkg.reference_code} is already linked to client ${existingBkg.user_id}. Accidental relinking prevented.`,
        );
        err.status = 409;
        throw err;
      }

      // 2. Verify target client
      const usrRes = await client.query(
        `SELECT id, unique_id, full_name, phone, role, is_active FROM users WHERE id = $1 FOR SHARE;`,
        [data.clientId],
      );
      if (usrRes.rows.length === 0) {
        const err: any = new Error("Target client account not found.");
        err.status = 404;
        throw err;
      }
      const targetUser = usrRes.rows[0];
      if (targetUser.role !== "PATIENT") {
        const err: any = new Error("Target user account is not a Client (PATIENT role required).");
        err.status = 400;
        throw err;
      }
      if (targetUser.is_active === false) {
        const err: any = new Error("Target client account is deactivated or suspended.");
        err.status = 400;
        throw err;
      }

      // 3. Resolve Care Recipient
      let targetRecipient: CareRecipient;
      if (data.newCareRecipient) {
        const newRec = data.newCareRecipient;
        const recId = `cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const phone = newRec.primaryPhone ? normalizeBDPhone(newRec.primaryPhone) : null;
        const emergPhone = newRec.emergencyContactPhone ? normalizeBDPhone(newRec.emergencyContactPhone) : null;
        const dob =
          newRec.dateOfBirth && newRec.dateOfBirth.trim().length > 0 ? newRec.dateOfBirth.trim() : null;
        const age = dob
          ? null
          : newRec.approximateAge !== undefined && newRec.approximateAge !== null
          ? Number(newRec.approximateAge)
          : null;

        const recInsertRes = await client.query(
          `INSERT INTO care_recipients (
            id, client_id, full_name, relationship, gender,
            date_of_birth, approximate_age, primary_phone, address,
            emergency_contact_name, emergency_contact_phone, special_instructions, is_active
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true)
          RETURNING *;`,
          [
            recId,
            targetUser.id,
            newRec.fullName.trim(),
            newRec.relationship,
            newRec.gender,
            dob,
            age,
            phone,
            newRec.address.trim(),
            newRec.emergencyContactName ? newRec.emergencyContactName.trim() : null,
            emergPhone,
            newRec.specialInstructions ? newRec.specialInstructions.trim() : null,
          ],
        );
        targetRecipient = mapCareRecipientRow(recInsertRes.rows[0]);
      } else if (data.careRecipientId) {
        const recRes = await client.query(
          `SELECT * FROM care_recipients WHERE id = $1 AND client_id = $2 FOR SHARE;`,
          [data.careRecipientId, targetUser.id],
        );
        if (recRes.rows.length === 0) {
          const err: any = new Error("Care recipient not found or does not belong to target client.");
          err.status = 404;
          throw err;
        }
        if (recRes.rows[0].is_active === false) {
          const err: any = new Error(
            "Selected care recipient is inactive or archived. Cannot link booking.",
          );
          err.status = 400;
          throw err;
        }
        targetRecipient = mapCareRecipientRow(recRes.rows[0]);
      } else {
        const err: any = new Error(
          "A guest booking must be linked to an existing active Care Recipient or a newly created Care Recipient.",
        );
        err.status = 400;
        throw err;
      }

      // 4. Update booking
      const bkgUpdateRes = await client.query(
        `UPDATE bookings
         SET user_id = $1,
             care_recipient_id = $2,
             updated_by = $3,
             updated_at = NOW()
         WHERE id = $4
         RETURNING *;`,
        [targetUser.id, targetRecipient.id, data.actor.fullName, data.bookingId],
      );
      const updatedBooking = mapBookingRow(bkgUpdateRes.rows[0]);

      // 5. Insert activity log
      const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const logDetails = {
        referenceCode: existingBkg.reference_code,
        previousUserId: null,
        newUserId: targetUser.id,
        clientUniqueId: targetUser.unique_id,
        careRecipientId: targetRecipient.id,
        careRecipientName: targetRecipient.fullName,
        verificationMethod: data.verificationMethod,
        referenceCodeVerified: true,
        reason: data.reason.trim(),
      };
      // actor_id references users(id). If actor is a service key (e.g. admin_service_key) or unlisted user,
      // store null in DB to satisfy foreign key constraint while preserving audit identity in actor_name.
      let actorDbId: string | null = null;
      if (data.actor.id && data.actor.id !== "admin_service_key") {
        const actorRes = await client.query("SELECT id FROM users WHERE id = $1;", [data.actor.id]);
        if (actorRes.rows.length > 0) {
          actorDbId = data.actor.id;
        }
      }
      const logRes = await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
         VALUES ($1, $2, $3, 'BOOKING_LINKED_TO_CLIENT', 'BOOKING', $4, $5, NOW())
         RETURNING *;`,
        [logId, actorDbId, data.actor.fullName, data.bookingId, JSON.stringify(logDetails)],
      );
      const activityLog = mapActivityLogRow(logRes.rows[0]);

      await client.query("COMMIT;");
      return { booking: updatedBooking, careRecipient: targetRecipient, activityLog };
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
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
            $1, $2, $3, $4, $5, $6, $7, COALESCE($8, 'NOT_SUBMITTED'), NULL, NULL, NOW(),
            $9, $10, $11, $12, $13, $14,
            $15, $16, $17, $18,
            $19, $20, $21,
            $22, $23, $24, $25,
            $26, $27, $28
          )
          ON CONFLICT (user_id) DO UPDATE SET
            photo_url = EXCLUDED.photo_url,
            age = EXCLUDED.age,
            gender = EXCLUDED.gender,
            education = EXCLUDED.education,
            experience = EXCLUDED.experience,
            status = CASE
              WHEN nurse_profiles.status = 'APPROVED' THEN 'APPROVED'
              WHEN $8 IS NOT NULL AND $8 != '' THEN $8
              ELSE nurse_profiles.status
            END,
            reviewed_by = CASE
              WHEN nurse_profiles.status = 'APPROVED' THEN nurse_profiles.reviewed_by
              WHEN $8 = 'PENDING' AND nurse_profiles.status != 'APPROVED' THEN NULL
              ELSE nurse_profiles.reviewed_by
            END,
            reviewed_at = CASE
              WHEN nurse_profiles.status = 'APPROVED' THEN nurse_profiles.reviewed_at
              WHEN $8 = 'PENDING' AND nurse_profiles.status != 'APPROVED' THEN NULL
              ELSE nurse_profiles.reviewed_at
            END,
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
            data.status || null,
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
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, 'NOT_SUBMITTED'), NULL, NULL, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             photo_url = EXCLUDED.photo_url,
             age = EXCLUDED.age,
             gender = EXCLUDED.gender,
             education = EXCLUDED.education,
             experience = EXCLUDED.experience,
             status = CASE
               WHEN nurse_profiles.status = 'APPROVED' THEN 'APPROVED'
               WHEN $8 IS NOT NULL AND $8 != '' THEN $8
               ELSE nurse_profiles.status
             END,
             reviewed_by = CASE
               WHEN nurse_profiles.status = 'APPROVED' THEN nurse_profiles.reviewed_by
               WHEN $8 = 'PENDING' AND nurse_profiles.status != 'APPROVED' THEN NULL
               ELSE nurse_profiles.reviewed_by
             END,
             reviewed_at = CASE
               WHEN nurse_profiles.status = 'APPROVED' THEN nurse_profiles.reviewed_at
               WHEN $8 = 'PENDING' AND nurse_profiles.status != 'APPROVED' THEN NULL
               ELSE nurse_profiles.reviewed_at
             END,
             updated_at = NOW()
           RETURNING *;`,
          [id, data.userId, data.photoUrl, computedAge, data.gender, data.education, data.experience, data.status || null],
        );
        profileRow = res.rows[0];
      }

      const profileId = profileRow.id;
      const hasChildren = await this.checkChildTables(client);

      if (hasChildren) {
        if (data.educations && Array.isArray(data.educations)) {
          await client.query(`DELETE FROM nurse_educations WHERE nurse_profile_id = $1;`, [profileId]);
          for (const edu of data.educations) {
            if (!edu.degreeName?.trim() || !edu.instituteName?.trim()) continue;
            const passingYearInt = parseInt(String(edu.passingYear), 10) || new Date().getFullYear();
            const eduId = `nedu_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            await client.query(
              `INSERT INTO nurse_educations (id, nurse_profile_id, degree_name, institute_name, passing_year, result_grade, is_highest)
               VALUES ($1, $2, $3, $4, $5, $6, $7);`,
              [eduId, profileId, edu.degreeName.trim(), edu.instituteName.trim(), passingYearInt, edu.resultGrade?.trim() || null, edu.isHighest ?? false],
            );
          }
        }

        if (data.experiences && Array.isArray(data.experiences)) {
          await client.query(`DELETE FROM nurse_experiences WHERE nurse_profile_id = $1;`, [profileId]);
          for (const exp of data.experiences) {
            if (!exp.organizationName?.trim() || !exp.designation?.trim()) continue;
            const expId = `nexp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            const startDateStr = exp.startDate ? String(exp.startDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
            const endDateStr = exp.endDate ? String(exp.endDate).slice(0, 10) : null;
            await client.query(
              `INSERT INTO nurse_experiences (id, nurse_profile_id, organization_name, department, designation, start_date, end_date, is_current, responsibilities)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
              [
                expId,
                profileId,
                exp.organizationName.trim(),
                exp.department?.trim() || null,
                exp.designation.trim(),
                startDateStr,
                endDateStr,
                exp.isCurrent ?? false,
                exp.responsibilities?.trim() || null,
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
      `SELECT np.*, u.unique_id
       FROM nurse_profiles np
       JOIN users u ON np.user_id = u.id
       WHERE np.user_id = $1 LIMIT 1;`,
      [userId],
    );
    if (!res.rows.length) return null;
    return await this.enrichProfile(pool, mapNurseProfileRow(res.rows[0]));
  }

  async findById(id: string): Promise<NurseProfile | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT np.*, u.unique_id
       FROM nurse_profiles np
       JOIN users u ON np.user_id = u.id
       WHERE np.id = $1 LIMIT 1;`,
      [id],
    );
    if (!res.rows.length) return null;
    return await this.enrichProfile(pool, mapNurseProfileRow(res.rows[0]));
  }

  async listApproved(): Promise<PublicNurseCard[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT np.id, u.unique_id, u.full_name, np.photo_url, np.age, np.gender, np.education, np.experience,
              np.date_of_birth
       FROM nurse_profiles np
       JOIN users u ON np.user_id = u.id
       WHERE np.status = 'APPROVED' AND u.is_active = TRUE
       ORDER BY np.updated_at DESC;`,
    );
    return res.rows.map((row) => ({
      id: row.id,
      uniqueId: row.unique_id || undefined,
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

    // NOT_SUBMITTED draft profiles must NEVER appear in the Admin Review Queue
    if (statusFilter === "NOT_SUBMITTED") {
      return [];
    }

    let query = `
      SELECT np.*, u.unique_id, u.full_name, u.phone, u.email, u.created_at AS user_created_at, u.is_active AS user_is_active
      FROM nurse_profiles np
      JOIN users u ON np.user_id = u.id
    `;
    const params: any[] = [];
    if (statusFilter) {
      query += ` WHERE np.status = $1 AND np.status != 'NOT_SUBMITTED'`;
      params.push(statusFilter);
    } else {
      query += ` WHERE np.status != 'NOT_SUBMITTED'`;
    }
    query += ` ORDER BY np.updated_at DESC;`;

    const res = await pool.query(query, params);
    const enrichedList: NurseApplicationDetail[] = [];
    for (const row of res.rows) {
      const enrichedProfile = await this.enrichProfile(pool, mapNurseProfileRow(row));
      enrichedList.push({
        ...enrichedProfile,
        uniqueId: row.unique_id || undefined,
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

export class PostgresCareRecipientRepository implements ICareRecipientRepository {
  async create(data: CreateCareRecipientDTO): Promise<CareRecipient> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const id = `cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const phone = data.primaryPhone ? normalizeBDPhone(data.primaryPhone) : null;
    const emergencyPhone = data.emergencyContactPhone ? normalizeBDPhone(data.emergencyContactPhone) : null;

    // Enforce DOB vs Approximate Age mutual exclusivity rule:
    // If DOB is present, approximateAge must be NULL.
    const dob = data.dateOfBirth && data.dateOfBirth.trim().length > 0 ? data.dateOfBirth.trim() : null;
    const age = dob ? null : (data.approximateAge !== undefined && data.approximateAge !== null ? Number(data.approximateAge) : null);

    const res = await pool.query(
      `INSERT INTO care_recipients (
        id, client_id, full_name, relationship, gender,
        date_of_birth, approximate_age, primary_phone, address,
        emergency_contact_name, emergency_contact_phone, special_instructions, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *;`,
      [
        id,
        data.clientId,
        data.fullName.trim(),
        data.relationship,
        data.gender,
        dob,
        age,
        phone,
        data.address.trim(),
        data.emergencyContactName ? data.emergencyContactName.trim() : null,
        emergencyPhone,
        data.specialInstructions ? data.specialInstructions.trim() : null,
        data.isActive !== false,
      ],
    );

    return mapCareRecipientRow(res.rows[0]);
  }

  async findById(id: string): Promise<CareRecipient | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(`SELECT * FROM care_recipients WHERE id = $1 LIMIT 1;`, [id]);
    if (res.rows.length === 0) return null;
    return mapCareRecipientRow(res.rows[0]);
  }

  async findByIdAndClientId(id: string, clientId: string): Promise<CareRecipient | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM care_recipients WHERE id = $1 AND client_id = $2 LIMIT 1;`,
      [id, clientId],
    );
    if (res.rows.length === 0) return null;
    return mapCareRecipientRow(res.rows[0]);
  }

  async findByClientId(clientId: string): Promise<CareRecipient[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM care_recipients WHERE client_id = $1 ORDER BY created_at DESC;`,
      [clientId],
    );
    return res.rows.map(mapCareRecipientRow);
  }

  async findActiveByClientId(clientId: string): Promise<CareRecipient[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT * FROM care_recipients WHERE client_id = $1 AND is_active = TRUE ORDER BY created_at DESC;`,
      [clientId],
    );
    return res.rows.map(mapCareRecipientRow);
  }

  async update(id: string, clientId: string, data: UpdateCareRecipientDTO): Promise<CareRecipient | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const existing = await this.findByIdAndClientId(id, clientId);
    if (!existing) return null;

    const fullName = data.fullName !== undefined ? data.fullName.trim() : existing.fullName;
    const relationship = data.relationship !== undefined ? data.relationship : existing.relationship;
    const gender = data.gender !== undefined ? data.gender : existing.gender;

    // Enforce DOB & Age consistency rule
    let dob = existing.dateOfBirth;
    let age = existing.approximateAge;

    if (data.dateOfBirth !== undefined) {
      dob = data.dateOfBirth && data.dateOfBirth.trim().length > 0 ? data.dateOfBirth.trim() : null;
      if (dob) {
        age = null;
      } else if (data.approximateAge !== undefined) {
        age = data.approximateAge !== null ? Number(data.approximateAge) : null;
      }
    } else if (data.approximateAge !== undefined) {
      if (dob) {
        age = null;
      } else {
        age = data.approximateAge !== null ? Number(data.approximateAge) : null;
      }
    }

    const primaryPhone =
      data.primaryPhone !== undefined
        ? data.primaryPhone
          ? normalizeBDPhone(data.primaryPhone)
          : null
        : existing.primaryPhone;
    const address = data.address !== undefined ? data.address.trim() : existing.address;
    const emergencyContactName =
      data.emergencyContactName !== undefined
        ? data.emergencyContactName
          ? data.emergencyContactName.trim()
          : null
        : existing.emergencyContactName;
    const emergencyContactPhone =
      data.emergencyContactPhone !== undefined
        ? data.emergencyContactPhone
          ? normalizeBDPhone(data.emergencyContactPhone)
          : null
        : existing.emergencyContactPhone;
    const specialInstructions =
      data.specialInstructions !== undefined
        ? data.specialInstructions
          ? data.specialInstructions.trim()
          : null
        : existing.specialInstructions;
    const isActive = data.isActive !== undefined ? data.isActive : existing.isActive;

    const res = await pool.query(
      `UPDATE care_recipients
       SET full_name = $1,
           relationship = $2,
           gender = $3,
           date_of_birth = $4,
           approximate_age = $5,
           primary_phone = $6,
           address = $7,
           emergency_contact_name = $8,
           emergency_contact_phone = $9,
           special_instructions = $10,
           is_active = $11,
           updated_at = NOW()
       WHERE id = $12 AND client_id = $13
       RETURNING *;`,
      [
        fullName,
        relationship,
        gender,
        dob,
        age,
        primaryPhone,
        address,
        emergencyContactName,
        emergencyContactPhone,
        specialInstructions,
        isActive,
        id,
        clientId,
      ],
    );

    if (res.rows.length === 0) return null;
    return mapCareRecipientRow(res.rows[0]);
  }

  async softDelete(id: string, clientId: string): Promise<boolean> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `UPDATE care_recipients
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE id = $1 AND client_id = $2
       RETURNING id;`,
      [id, clientId],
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
export const postgresCareRecipientRepository = new PostgresCareRecipientRepository();

function mapCategoryRow(row: any): ServiceCategory {
  return {
    id: row.id,
    name: row.name,
    bnName: row.bn_name,
    description: row.description || null,
    icon: row.icon || null,
    imageUrl: row.image_url || null,
    displayOrder: typeof row.display_order === "number" ? row.display_order : parseInt(row.display_order, 10) || 0,
    isActive: row.is_active !== false,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function mapServiceRow(row: any): Service {
  return {
    id: row.id,
    categoryId: row.category_id,
    title: row.title,
    bnTitle: row.bn_title,
    description: row.description,
    bnDescription: row.bn_description,
    price: typeof row.price === "number" ? row.price : parseFloat(row.price),
    pricingUnit: row.pricing_unit,
    bnPricingUnit: row.bn_pricing_unit,
    duration: row.duration,
    bnDuration: row.bn_duration,
    tag: row.tag || null,
    includes: Array.isArray(row.includes)
      ? row.includes
      : typeof row.includes === "string"
        ? JSON.parse(row.includes)
        : [],
    imageUrl: row.image_url || null,
    isActive: row.is_active !== false,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class PostgresServiceRepository implements IServiceRepository {
  // Category operations
  async getAllCategories(): Promise<ServiceCategory[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM service_categories ORDER BY display_order ASC, name ASC;`
    );
    return res.rows.map(mapCategoryRow);
  }

  async getActiveCategories(): Promise<ServiceCategory[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM service_categories WHERE is_active = TRUE ORDER BY display_order ASC, name ASC;`
    );
    return res.rows.map(mapCategoryRow);
  }

  async findCategoryById(id: string): Promise<ServiceCategory | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM service_categories WHERE id = $1 LIMIT 1;`,
      [id]
    );
    if (res.rows.length === 0) return null;
    return mapCategoryRow(res.rows[0]);
  }

  async findCategoryByName(name: string): Promise<ServiceCategory | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM service_categories WHERE LOWER(name) = LOWER($1) LIMIT 1;`,
      [name.trim()]
    );
    if (res.rows.length === 0) return null;
    return mapCategoryRow(res.rows[0]);
  }

  async createCategory(data: CreateCategoryDTO): Promise<ServiceCategory> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const id = `cat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const displayOrder = data.displayOrder !== undefined ? data.displayOrder : 0;
    const isActive = data.isActive !== undefined ? data.isActive : true;

    const res = await pool.query(
      `INSERT INTO service_categories (
        id, name, bn_name, description, icon, image_url, display_order, is_active, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      RETURNING *;`,
      [
        id,
        data.name.trim(),
        data.bnName.trim(),
        data.description || null,
        data.icon || null,
        data.imageUrl || null,
        displayOrder,
        isActive,
      ]
    );
    return mapCategoryRow(res.rows[0]);
  }

  async updateCategory(id: string, data: UpdateCategoryDTO): Promise<ServiceCategory | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const existing = await this.findCategoryById(id);
    if (!existing) return null;

    const name = data.name !== undefined ? data.name.trim() : existing.name;
    const bnName = data.bnName !== undefined ? data.bnName.trim() : existing.bnName;
    const description = data.description !== undefined ? data.description : existing.description;
    const icon = data.icon !== undefined ? data.icon : existing.icon;
    const imageUrl = data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl;
    const displayOrder = data.displayOrder !== undefined ? data.displayOrder : existing.displayOrder;
    const isActive = data.isActive !== undefined ? data.isActive : existing.isActive;

    const res = await pool.query(
      `UPDATE service_categories
       SET name = $1, bn_name = $2, description = $3, icon = $4, image_url = $5, display_order = $6, is_active = $7, updated_at = NOW()
       WHERE id = $8
       RETURNING *;`,
      [name, bnName, description, icon, imageUrl, displayOrder, isActive, id]
    );
    if (res.rows.length === 0) return null;
    return mapCategoryRow(res.rows[0]);
  }

  async activateCategory(id: string, isActive: boolean): Promise<ServiceCategory | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `UPDATE service_categories SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING *;`,
      [isActive, id]
    );
    if (res.rows.length === 0) return null;
    return mapCategoryRow(res.rows[0]);
  }

  async createCategoryWithAudit(
    data: CreateCategoryDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<ServiceCategory> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      const id = `cat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const displayOrder = data.displayOrder !== undefined ? data.displayOrder : 0;
      const isActive = data.isActive !== undefined ? data.isActive : true;

      const res = await client.query(
        `INSERT INTO service_categories (
          id, name, bn_name, description, icon, image_url, display_order, is_active, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
        RETURNING *;`,
        [
          id,
          data.name.trim(),
          data.bnName.trim(),
          data.description || null,
          data.icon || null,
          data.imageUrl || null,
          displayOrder,
          isActive,
        ],
      );
      const category = mapCategoryRow(res.rows[0]);

      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        let actorDbId: string | null = null;
        if (log.actorId && log.actorId !== "admin_service_key") {
          const uRes = await client.query("SELECT id FROM users WHERE id = $1;", [log.actorId]);
          if (uRes.rows.length > 0) actorDbId = log.actorId;
        }
        await client.query(
          `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
          [
            logId,
            actorDbId,
            log.actorName,
            log.action,
            log.targetType,
            log.targetId || category.id,
            log.details ? JSON.stringify(log.details) : null,
          ],
        );
      }

      await client.query("COMMIT;");
      return category;
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async updateCategoryWithAudit(
    id: string,
    data: UpdateCategoryDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<ServiceCategory | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      const existingRes = await client.query(
        `SELECT * FROM service_categories WHERE id = $1 FOR UPDATE;`,
        [id],
      );
      if (existingRes.rows.length === 0) {
        await client.query("ROLLBACK;");
        return null;
      }
      const existing = mapCategoryRow(existingRes.rows[0]);

      const name = data.name !== undefined ? data.name.trim() : existing.name;
      const bnName = data.bnName !== undefined ? data.bnName.trim() : existing.bnName;
      const description = data.description !== undefined ? data.description : existing.description;
      const icon = data.icon !== undefined ? data.icon : existing.icon;
      const imageUrl = data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl;
      const displayOrder = data.displayOrder !== undefined ? data.displayOrder : existing.displayOrder;
      const isActive = data.isActive !== undefined ? data.isActive : existing.isActive;

      const res = await client.query(
        `UPDATE service_categories
         SET name = $1, bn_name = $2, description = $3, icon = $4, image_url = $5, display_order = $6, is_active = $7, updated_at = NOW()
         WHERE id = $8
         RETURNING *;`,
        [name, bnName, description, icon, imageUrl, displayOrder, isActive, id],
      );
      const updated = mapCategoryRow(res.rows[0]);

      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        let actorDbId: string | null = null;
        if (log.actorId && log.actorId !== "admin_service_key") {
          const uRes = await client.query("SELECT id FROM users WHERE id = $1;", [log.actorId]);
          if (uRes.rows.length > 0) actorDbId = log.actorId;
        }
        await client.query(
          `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
          [
            logId,
            actorDbId,
            log.actorName,
            log.action,
            log.targetType,
            log.targetId || updated.id,
            log.details ? JSON.stringify(log.details) : null,
          ],
        );
      }

      await client.query("COMMIT;");
      return updated;
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  // Service operations
  async getAllServices(): Promise<Service[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(`SELECT * FROM services ORDER BY created_at ASC;`);
    return res.rows.map(mapServiceRow);
  }

  async getActiveServices(): Promise<Service[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM services WHERE is_active = TRUE ORDER BY created_at ASC;`
    );
    return res.rows.map(mapServiceRow);
  }

  async getServicesByCategory(categoryId: string): Promise<Service[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM services WHERE category_id = $1 ORDER BY created_at ASC;`,
      [categoryId]
    );
    return res.rows.map(mapServiceRow);
  }

  async findServiceById(id: string): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(`SELECT * FROM services WHERE id = $1 LIMIT 1;`, [id]);
    if (res.rows.length === 0) return null;
    return mapServiceRow(res.rows[0]);
  }

  async findActiveServiceById(id: string): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM services WHERE id = $1 AND is_active = TRUE LIMIT 1;`,
      [id]
    );
    if (res.rows.length === 0) return null;
    return mapServiceRow(res.rows[0]);
  }

  async findServiceByTitle(title: string): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM services WHERE LOWER(title) = LOWER($1) OR bn_title = $1 LIMIT 1;`,
      [title.trim()]
    );
    if (res.rows.length === 0) return null;
    return mapServiceRow(res.rows[0]);
  }

  async createService(data: CreateServiceDTO): Promise<Service> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const id = `srv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const isActive = data.isActive !== undefined ? data.isActive : true;

    const res = await pool.query(
      `INSERT INTO services (
        id, category_id, title, bn_title, description, bn_description,
        price, pricing_unit, bn_pricing_unit, duration, bn_duration,
        tag, includes, image_url, is_active, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), NOW())
      RETURNING *;`,
      [
        id,
        data.categoryId,
        data.title.trim(),
        data.bnTitle.trim(),
        data.description.trim(),
        data.bnDescription.trim(),
        data.price,
        data.pricingUnit.trim(),
        data.bnPricingUnit.trim(),
        data.duration.trim(),
        data.bnDuration.trim(),
        data.tag || null,
        JSON.stringify(data.includes || []),
        data.imageUrl || null,
        isActive,
      ]
    );
    return mapServiceRow(res.rows[0]);
  }

  async updateService(id: string, data: UpdateServiceDTO): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");
      const srvRes = await client.query(
        `SELECT * FROM services WHERE id = $1 FOR UPDATE;`,
        [id],
      );
      if (srvRes.rows.length === 0) {
        await client.query("ROLLBACK;");
        return null;
      }
      const existing = mapServiceRow(srvRes.rows[0]);

      const categoryId = data.categoryId !== undefined ? data.categoryId : existing.categoryId;
      const title = data.title !== undefined ? data.title.trim() : existing.title;
      const bnTitle = data.bnTitle !== undefined ? data.bnTitle.trim() : existing.bnTitle;
      const description = data.description !== undefined ? data.description.trim() : existing.description;
      const bnDescription = data.bnDescription !== undefined ? data.bnDescription.trim() : existing.bnDescription;
      const price = data.price !== undefined ? data.price : existing.price;
      const pricingUnit = data.pricingUnit !== undefined ? data.pricingUnit.trim() : existing.pricingUnit;
      const bnPricingUnit = data.bnPricingUnit !== undefined ? data.bnPricingUnit.trim() : existing.bnPricingUnit;
      const duration = data.duration !== undefined ? data.duration.trim() : existing.duration;
      const bnDuration = data.bnDuration !== undefined ? data.bnDuration.trim() : existing.bnDuration;
      const tag = data.tag !== undefined ? data.tag : existing.tag;
      const includes = data.includes !== undefined ? data.includes : existing.includes;
      const imageUrl = data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl;
      const isActive = data.isActive !== undefined ? data.isActive : existing.isActive;

      const res = await client.query(
        `UPDATE services
         SET category_id = $1, title = $2, bn_title = $3, description = $4, bn_description = $5,
             price = $6, pricing_unit = $7, bn_pricing_unit = $8, duration = $9, bn_duration = $10,
             tag = $11, includes = $12, image_url = $13, is_active = $14, updated_at = NOW()
         WHERE id = $15
         RETURNING *;`,
        [
          categoryId,
          title,
          bnTitle,
          description,
          bnDescription,
          price,
          pricingUnit,
          bnPricingUnit,
          duration,
          bnDuration,
          tag,
          JSON.stringify(includes),
          imageUrl,
          isActive,
          id,
        ],
      );
      await client.query("COMMIT;");
      return mapServiceRow(res.rows[0]);
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async activateService(id: string, isActive: boolean): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `UPDATE services SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING *;`,
      [isActive, id]
    );
    if (res.rows.length === 0) return null;
    return mapServiceRow(res.rows[0]);
  }

  async createServiceWithAudit(
    data: CreateServiceDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<Service> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      const id = `srv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const isActive = data.isActive !== undefined ? data.isActive : true;

      const res = await client.query(
        `INSERT INTO services (
          id, category_id, title, bn_title, description, bn_description,
          price, pricing_unit, bn_pricing_unit, duration, bn_duration,
          tag, includes, image_url, is_active, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), NOW())
        RETURNING *;`,
        [
          id,
          data.categoryId,
          data.title.trim(),
          data.bnTitle.trim(),
          data.description.trim(),
          data.bnDescription.trim(),
          data.price,
          data.pricingUnit.trim(),
          data.bnPricingUnit.trim(),
          data.duration.trim(),
          data.bnDuration.trim(),
          data.tag || null,
          JSON.stringify(data.includes || []),
          data.imageUrl || null,
          isActive,
        ],
      );
      const service = mapServiceRow(res.rows[0]);

      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        let actorDbId: string | null = null;
        if (log.actorId && log.actorId !== "admin_service_key") {
          const uRes = await client.query("SELECT id FROM users WHERE id = $1;", [log.actorId]);
          if (uRes.rows.length > 0) actorDbId = log.actorId;
        }
        await client.query(
          `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
          [
            logId,
            actorDbId,
            log.actorName,
            log.action,
            log.targetType,
            log.targetId || service.id,
            log.details ? JSON.stringify(log.details) : null,
          ],
        );
      }

      await client.query("COMMIT;");
      return service;
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async updateServiceWithAudit(
    id: string,
    data: UpdateServiceDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<Service | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // Lock row FOR UPDATE to serialize with concurrent booking creation transactions
      const srvRes = await client.query(
        `SELECT * FROM services WHERE id = $1 FOR UPDATE;`,
        [id],
      );
      if (srvRes.rows.length === 0) {
        await client.query("ROLLBACK;");
        return null;
      }
      const existing = mapServiceRow(srvRes.rows[0]);

      const categoryId = data.categoryId !== undefined ? data.categoryId : existing.categoryId;
      const title = data.title !== undefined ? data.title.trim() : existing.title;
      const bnTitle = data.bnTitle !== undefined ? data.bnTitle.trim() : existing.bnTitle;
      const description = data.description !== undefined ? data.description.trim() : existing.description;
      const bnDescription = data.bnDescription !== undefined ? data.bnDescription.trim() : existing.bnDescription;
      const price = data.price !== undefined ? data.price : existing.price;
      const pricingUnit = data.pricingUnit !== undefined ? data.pricingUnit.trim() : existing.pricingUnit;
      const bnPricingUnit = data.bnPricingUnit !== undefined ? data.bnPricingUnit.trim() : existing.bnPricingUnit;
      const duration = data.duration !== undefined ? data.duration.trim() : existing.duration;
      const bnDuration = data.bnDuration !== undefined ? data.bnDuration.trim() : existing.bnDuration;
      const tag = data.tag !== undefined ? data.tag : existing.tag;
      const includes = data.includes !== undefined ? data.includes : existing.includes;
      const imageUrl = data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl;
      const isActive = data.isActive !== undefined ? data.isActive : existing.isActive;

      const res = await client.query(
        `UPDATE services
         SET category_id = $1, title = $2, bn_title = $3, description = $4, bn_description = $5,
             price = $6, pricing_unit = $7, bn_pricing_unit = $8, duration = $9, bn_duration = $10,
             tag = $11, includes = $12, image_url = $13, is_active = $14, updated_at = NOW()
         WHERE id = $15
         RETURNING *;`,
        [
          categoryId,
          title,
          bnTitle,
          description,
          bnDescription,
          price,
          pricingUnit,
          bnPricingUnit,
          duration,
          bnDuration,
          tag,
          JSON.stringify(includes),
          imageUrl,
          isActive,
          id,
        ],
      );
      const updated = mapServiceRow(res.rows[0]);

      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        let actorDbId: string | null = null;
        if (log.actorId && log.actorId !== "admin_service_key") {
          const uRes = await client.query("SELECT id FROM users WHERE id = $1;", [log.actorId]);
          if (uRes.rows.length > 0) actorDbId = log.actorId;
        }
        await client.query(
          `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
          [
            logId,
            actorDbId,
            log.actorName,
            log.action,
            log.targetType,
            log.targetId || updated.id,
            log.details ? JSON.stringify(log.details) : null,
          ],
        );
      }

      await client.query("COMMIT;");
      return updated;
    } catch (err) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  // Legacy compatibility methods
  async getCategories(): Promise<CategoryData[]> {
    const categories = await this.getAllCategories();
    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      bn: c.bnName,
      image: c.imageUrl || "",
      icon: c.icon || "",
    }));
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    let query = `
      SELECT s.*, c.name AS category_name
      FROM services s
      JOIN service_categories c ON s.category_id = c.id
    `;
    const params: any[] = [];
    if (categoryFilter && categoryFilter !== "All") {
      query += ` WHERE LOWER(c.name) = LOWER($1) OR s.category_id = $1`;
      params.push(categoryFilter);
    }
    query += ` ORDER BY s.created_at ASC;`;

    const res = await pool.query(query, params);
    return res.rows.map((row) => {
      const s = mapServiceRow(row);
      return {
        id: s.id,
        title: s.title,
        bn: s.bnTitle,
        category: row.category_name || s.categoryId,
        image: s.imageUrl || "",
        description: s.description,
        bnDescription: s.bnDescription,
        price: Number(s.price).toLocaleString("en-US"),
        duration: s.duration,
        bnDuration: s.bnDuration,
        tag: s.tag || "",
        includes: s.includes,
      };
    });
  }

  async getServiceById(id: string): Promise<ServiceData | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT s.*, c.name AS category_name
       FROM services s
       LEFT JOIN service_categories c ON s.category_id = c.id
       WHERE s.id = $1 LIMIT 1;`,
      [id]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const s = mapServiceRow(row);
    return {
      id: s.id,
      title: s.title,
      bn: s.bnTitle,
      category: row.category_name || s.categoryId,
      image: s.imageUrl || "",
      description: s.description,
      bnDescription: s.bnDescription,
      price: Number(s.price).toLocaleString("en-US"),
      duration: s.duration,
      bnDuration: s.bnDuration,
      tag: s.tag || "",
      includes: s.includes,
    };
  }

  async getServiceByTitle(title: string): Promise<ServiceData | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT s.*, c.name AS category_name
       FROM services s
       LEFT JOIN service_categories c ON s.category_id = c.id
       WHERE LOWER(s.title) = LOWER($1) OR s.bn_title = $1 LIMIT 1;`,
      [title.trim()]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const s = mapServiceRow(row);
    return {
      id: s.id,
      title: s.title,
      bn: s.bnTitle,
      category: row.category_name || s.categoryId,
      image: s.imageUrl || "",
      description: s.description,
      bnDescription: s.bnDescription,
      price: Number(s.price).toLocaleString("en-US"),
      duration: s.duration,
      bnDuration: s.bnDuration,
      tag: s.tag || "",
      includes: s.includes,
    };
  }

  async isImageUrlReferenced(
    imageUrl: string,
    excludeType?: "service" | "category",
    excludeId?: string,
  ): Promise<boolean> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const res = await pool.query(
      `SELECT (
         EXISTS (
           SELECT 1 FROM services
           WHERE image_url = $1
             AND ($2::text IS NULL OR NOT ($2 = 'service' AND id = $3))
         )
         OR
         EXISTS (
           SELECT 1 FROM service_categories
           WHERE image_url = $1
             AND ($2::text IS NULL OR NOT ($2 = 'category' AND id = $3))
         )
       ) AS is_referenced;`,
      [imageUrl, excludeType || null, excludeId || null],
    );
    return Boolean(res.rows[0]?.is_referenced);
  }
}

export const postgresServiceRepository = new PostgresServiceRepository();

/**
 * ============================================================================
 * Module 3: Account Deactivation Request PostgreSQL Repository
 * Enforces dual-custody lifecycle and atomic audit logging.
 * ============================================================================
 */

function mapDeactivationRequestRow(row: any): AccountDeactivationRequest {
  return {
    id: row.id,
    targetUserId: row.target_user_id || null,
    targetRole: row.target_role,
    targetName: row.target_name,
    targetPhone: row.target_phone,
    targetUniqueId: row.target_unique_id || null,
    requestedBy: row.requested_by || null,
    requestedByName: row.requested_by_name,
    requestedByPhone: row.requested_by_phone,
    reason: row.reason,
    status: row.status as DeactivationRequestStatus,
    reviewedBy: row.reviewed_by || null,
    reviewedByName: row.reviewed_by_name || null,
    reviewNotes: row.review_notes || null,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at) : null,
    cancelledBy: row.cancelled_by || null,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class PostgresAccountDeactivationRequestRepository
  implements IAccountDeactivationRequestRepository
{
  async findById(id: string): Promise<AccountDeactivationRequest | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM account_deactivation_requests WHERE id = $1;`,
      [id],
    );
    return res.rows.length > 0 ? mapDeactivationRequestRow(res.rows[0]) : null;
  }

  async findPendingByTargetUserId(
    targetUserId: string,
  ): Promise<AccountDeactivationRequest | null> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const res = await pool.query(
      `SELECT * FROM account_deactivation_requests WHERE target_user_id = $1 AND status = 'PENDING' LIMIT 1;`,
      [targetUserId],
    );
    return res.rows.length > 0 ? mapDeactivationRequestRow(res.rows[0]) : null;
  }

  async list(
    filter?: DeactivationRequestFilter,
  ): Promise<AccountDeactivationRequest[]> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const conditions: string[] = [];
    const values: any[] = [];
    let pIdx = 1;

    if (filter?.status) {
      conditions.push(`status = $${pIdx++}`);
      values.push(filter.status);
    }
    if (filter?.targetUserId) {
      conditions.push(`target_user_id = $${pIdx++}`);
      values.push(filter.targetUserId);
    }
    if (filter?.requestedBy) {
      conditions.push(`requested_by = $${pIdx++}`);
      values.push(filter.requestedBy);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    let query = `SELECT * FROM account_deactivation_requests ${whereClause} ORDER BY created_at DESC`;

    if (filter?.limit) {
      query += ` LIMIT $${pIdx++}`;
      values.push(filter.limit);
    }
    if (filter?.offset) {
      query += ` OFFSET $${pIdx++}`;
      values.push(filter.offset);
    }

    const res = await pool.query(query, values);
    return res.rows.map(mapDeactivationRequestRow);
  }

  async count(filter?: DeactivationRequestFilter): Promise<number> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");

    const conditions: string[] = [];
    const values: any[] = [];
    let pIdx = 1;

    if (filter?.status) {
      conditions.push(`status = $${pIdx++}`);
      values.push(filter.status);
    }
    if (filter?.targetUserId) {
      conditions.push(`target_user_id = $${pIdx++}`);
      values.push(filter.targetUserId);
    }
    if (filter?.requestedBy) {
      conditions.push(`requested_by = $${pIdx++}`);
      values.push(filter.requestedBy);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await pool.query(
      `SELECT COUNT(*) as total FROM account_deactivation_requests ${whereClause};`,
      values,
    );
    return parseInt(res.rows[0].total, 10);
  }

  async createWithAudit(
    data: ResolvedDeactivationRequestData,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // Validate authoritative target user
      const targetRes = await client.query(
        `SELECT id, full_name, phone, role, unique_id, is_active FROM users WHERE id = $1;`,
        [data.targetUserId],
      );
      if (targetRes.rows.length === 0) {
        throw new Error(`Target user ${data.targetUserId} not found.`);
      }
      const targetUser = targetRes.rows[0];
      if (targetUser.role !== "PATIENT" && targetUser.role !== "NURSE") {
        throw new Error(
          `Cannot request deactivation for user role '${targetUser.role}'. Only PATIENT and NURSE accounts are eligible.`,
        );
      }
      if (!targetUser.is_active) {
        throw new Error(`User account is already deactivated.`);
      }

      // Validate authoritative requester user
      const reqRes = await client.query(
        `SELECT id, full_name, phone, role, is_active FROM users WHERE id = $1;`,
        [data.requestedBy],
      );
      if (reqRes.rows.length === 0) {
        throw new Error(`Requester user ${data.requestedBy} not found.`);
      }
      const requester = reqRes.rows[0];
      if (!requester.is_active) {
        throw new Error(`Requester account is deactivated.`);
      }

      // Validate reason length
      const cleanReason = (data.reason || "").trim();
      if (cleanReason.length < 10) {
        throw new Error(
          "Deactivation request reason must be at least 10 characters.",
        );
      }

      // Pre-check for duplicate pending request (also guarded by unique partial index)
      const pendingCheck = await client.query(
        `SELECT id FROM account_deactivation_requests WHERE target_user_id = $1 AND status = 'PENDING';`,
        [data.targetUserId],
      );
      if (pendingCheck.rows.length > 0) {
        throw new Error(
          `A pending deactivation request already exists for target user ${data.targetUserId}.`,
        );
      }

      const requestId = `deact_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const insertReqRes = await client.query(
        `INSERT INTO account_deactivation_requests (
          id, target_user_id, target_role, target_name, target_phone, target_unique_id,
          requested_by, requested_by_name, requested_by_phone, reason, status,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', NOW(), NOW())
        RETURNING *;`,
        [
          requestId,
          targetUser.id,
          targetUser.role,
          targetUser.full_name,
          targetUser.phone,
          targetUser.unique_id || null,
          requester.id,
          requester.full_name,
          requester.phone,
          cleanReason,
        ],
      );
      const createdRequest = mapDeactivationRequestRow(insertReqRes.rows[0]);

      // Insert audit log
      const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
        [
          logId,
          requester.id,
          audit.actorName || requester.full_name,
          audit.action || "ACCOUNT_DEACTIVATION_REQUESTED",
          audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
          createdRequest.id,
          audit.details
            ? JSON.stringify(audit.details)
            : JSON.stringify({
                targetUserId: targetUser.id,
                targetRole: targetUser.role,
                targetUniqueId: targetUser.unique_id,
                reason: cleanReason,
              }),
        ],
      );

      await client.query("COMMIT;");
      return createdRequest;
    } catch (err: any) {
      await client.query("ROLLBACK;");
      if (
        err.code === "23505" ||
        err.message?.includes("idx_unique_pending_deactivation_target")
      ) {
        throw new Error(
          `A pending deactivation request already exists for target user ${data.targetUserId}.`,
        );
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async cancelWithAudit(
    input: CancelDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // Lock request row
      const reqRes = await client.query(
        `SELECT * FROM account_deactivation_requests WHERE id = $1 FOR UPDATE;`,
        [input.requestId],
      );
      if (reqRes.rows.length === 0) {
        throw new Error(`Deactivation request ${input.requestId} not found.`);
      }
      const request = reqRes.rows[0];

      // Verify ownership
      if (request.requested_by !== input.requesterId) {
        throw new Error(
          "Forbidden: You can only cancel deactivation requests that you submitted.",
        );
      }

      // Verify status is PENDING
      if (request.status !== "PENDING") {
        throw new Error(
          `Cannot cancel request: current status is '${request.status}' (expected 'PENDING').`,
        );
      }

      // Update status and cancellation metadata
      const updateRes = await client.query(
        `UPDATE account_deactivation_requests
         SET status = 'CANCELLED',
             cancelled_by = $1,
             cancelled_at = NOW(),
             updated_at = NOW()
         WHERE id = $2
         RETURNING *;`,
        [input.requesterId, input.requestId],
      );
      const updatedRequest = mapDeactivationRequestRow(updateRes.rows[0]);

      // Insert cancellation audit log
      const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
        [
          logId,
          input.requesterId,
          audit.actorName || input.requesterName,
          audit.action || "ACCOUNT_DEACTIVATION_CANCELLED",
          audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
          updatedRequest.id,
          audit.details
            ? JSON.stringify(audit.details)
            : JSON.stringify({
                targetUserId: updatedRequest.targetUserId,
                status: "CANCELLED",
              }),
        ],
      );

      await client.query("COMMIT;");
      return updatedRequest;
    } catch (err: any) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async approveTransaction(
    input: ApproveDeactivationInput,
    auditLogs: Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<{ request: AccountDeactivationRequest; targetUser: User }> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // Lock request row
      const reqRes = await client.query(
        `SELECT * FROM account_deactivation_requests WHERE id = $1 FOR UPDATE;`,
        [input.requestId],
      );
      if (reqRes.rows.length === 0) {
        throw new Error(`Deactivation request ${input.requestId} not found.`);
      }
      const request = reqRes.rows[0];

      if (request.status !== "PENDING") {
        throw new Error(
          `Cannot approve request: current status is '${request.status}' (expected 'PENDING').`,
        );
      }

      // Prevent self-deactivation
      if (request.target_user_id === input.adminId) {
        throw new Error("Admin cannot deactivate their own account.");
      }

      // Lock target user row
      const userRes = await client.query(
        `SELECT * FROM users WHERE id = $1 FOR UPDATE;`,
        [request.target_user_id],
      );
      if (userRes.rows.length === 0) {
        throw new Error(`Target user ${request.target_user_id} not found.`);
      }

      // Update target user: is_active = FALSE, token_version = token_version + 1
      const updateUserRes = await client.query(
        `UPDATE users
         SET is_active = FALSE,
             token_version = token_version + 1
         WHERE id = $1
         RETURNING *;`,
        [request.target_user_id],
      );
      const updatedUser = mapUserRow(updateUserRes.rows[0]);

      // Update request to APPROVED with reviewer metadata
      const reviewNotes = input.reviewNotes ? input.reviewNotes.trim() : null;
      const updateReqRes = await client.query(
        `UPDATE account_deactivation_requests
         SET status = 'APPROVED',
             reviewed_by = $1,
             reviewed_by_name = $2,
             review_notes = $3,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $4
         RETURNING *;`,
        [input.adminId, input.adminName, reviewNotes, input.requestId],
      );
      const updatedRequest = mapDeactivationRequestRow(updateReqRes.rows[0]);

      // Insert required audit logs
      for (const log of auditLogs) {
        const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        await client.query(
          `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
          [
            logId,
            input.adminId,
            log.actorName || input.adminName,
            log.action,
            log.targetType,
            log.targetId ||
              (log.targetType === "USER"
                ? updatedUser.id
                : updatedRequest.id),
            log.details ? JSON.stringify(log.details) : null,
          ],
        );
      }

      await client.query("COMMIT;");
      return {
        request: updatedRequest,
        targetUser: updatedUser,
      };
    } catch (err: any) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }

  async rejectTransaction(
    input: RejectDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    const pool = getPool();
    if (!pool) throw new Error("Database connection pool is not configured.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN;");

      // Lock request row
      const reqRes = await client.query(
        `SELECT * FROM account_deactivation_requests WHERE id = $1 FOR UPDATE;`,
        [input.requestId],
      );
      if (reqRes.rows.length === 0) {
        throw new Error(`Deactivation request ${input.requestId} not found.`);
      }
      const request = reqRes.rows[0];

      if (request.status !== "PENDING") {
        throw new Error(
          `Cannot reject request: current status is '${request.status}' (expected 'PENDING').`,
        );
      }

      // Require rejection notes >= 5 non-whitespace characters
      const cleanNotes = (input.rejectionReason || "").trim();
      if (cleanNotes.length < 5) {
        throw new Error(
          "Rejection notes are mandatory and must be at least 5 characters.",
        );
      }

      // Update request to REJECTED
      const updateReqRes = await client.query(
        `UPDATE account_deactivation_requests
         SET status = 'REJECTED',
             reviewed_by = $1,
             reviewed_by_name = $2,
             review_notes = $3,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $4
         RETURNING *;`,
        [input.adminId, input.adminName, cleanNotes, input.requestId],
      );
      const updatedRequest = mapDeactivationRequestRow(updateReqRes.rows[0]);

      // Insert rejection audit log
      const logId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await client.query(
        `INSERT INTO activity_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW());`,
        [
          logId,
          input.adminId,
          audit.actorName || input.adminName,
          audit.action || "ACCOUNT_DEACTIVATION_REJECTED",
          audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
          updatedRequest.id,
          audit.details
            ? JSON.stringify(audit.details)
            : JSON.stringify({
                targetUserId: updatedRequest.targetUserId,
                rejectionReason: cleanNotes,
              }),
        ],
      );

      await client.query("COMMIT;");
      return updatedRequest;
    } catch (err: any) {
      await client.query("ROLLBACK;");
      throw err;
    } finally {
      client.release();
    }
  }
}

export const postgresAccountDeactivationRequestRepository =
  new PostgresAccountDeactivationRequestRepository();
