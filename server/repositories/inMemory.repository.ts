import { initialCategories, type CategoryData } from "../data/categories.data.js";
import { initialServices, type ServiceData } from "../data/services.data.js";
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
  Role,
  User,
} from "./types.js";
import { calculateAgeFromDob } from "./types.js";

/**
 * ============================================================================
 * IN-MEMORY DEVELOPMENT & TESTING REPOSITORY:
 * Used as fallback storage in local development and offline unit testing
 * when DATABASE_URL is not configured.
 * In production, PostgreSQL repositories are actively used.
 * ============================================================================
 */

class InMemoryServiceRepository implements IServiceRepository {
  private categories: CategoryData[] = [...initialCategories];
  private services: ServiceData[] = [...initialServices];

  async getCategories(): Promise<CategoryData[]> {
    return this.categories;
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    if (!categoryFilter || categoryFilter === "All") {
      return this.services;
    }
    return this.services.filter(
      (s) => s.category.toLowerCase() === categoryFilter.toLowerCase(),
    );
  }

  async getServiceById(id: string): Promise<ServiceData | null> {
    return this.services.find((s) => s.id === id) || null;
  }

  async getServiceByTitle(title: string): Promise<ServiceData | null> {
    return (
      this.services.find(
        (s) => s.title.toLowerCase() === title.toLowerCase() || s.bn === title,
      ) || null
    );
  }
}

class InMemoryBookingRepository implements IBookingRepository {
  private bookings: Booking[] = [];

  async create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking> {
    const booking: Booking = {
      id: `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      status: "PENDING",
      createdAt: new Date(),
      ...data,
      userId: data.userId || null,
    };
    this.bookings.push(booking);
    return booking;
  }

  async findByReference(referenceCode: string): Promise<Booking | null> {
    return (
      this.bookings.find(
        (b) => b.referenceCode.toUpperCase() === referenceCode.toUpperCase(),
      ) || null
    );
  }

  async listByUserId(userId: string): Promise<Booking[]> {
    return this.bookings
      .filter((b) => b.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listByNurseId(nurseId: string): Promise<Booking[]> {
    return this.bookings
      .filter((b) => b.assignedNurseId === nurseId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listAll(): Promise<Booking[]> {
    return [...this.bookings];
  }

  async findById(id: string): Promise<Booking | null> {
    return this.bookings.find((b) => b.id === id) || null;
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
    const booking = this.bookings.find((b) => b.id === id);
    if (!booking) return null;
    if (status !== undefined) booking.status = status;
    if (assignedNurseId !== undefined) booking.assignedNurseId = assignedNurseId;
    if (assignedNurseName !== undefined) booking.assignedNurseName = assignedNurseName;
    if (assignedEmployeeId !== undefined) booking.assignedEmployeeId = assignedEmployeeId;
    if (assignedEmployeeName !== undefined) booking.assignedEmployeeName = assignedEmployeeName;
    if (careNotes !== undefined) booking.careNotes = careNotes;
    if (updatedBy !== undefined) booking.updatedBy = updatedBy;
    booking.updatedAt = new Date();
    return booking;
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

function normalizeBDPhone(phone: string): string {
  let cleaned = phone.replace(/[\s-]/g, "");
  if (cleaned.startsWith("+880")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("880") && cleaned.length === 13) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

export class InMemoryUserRepository implements IUserRepository {
  private users: User[] = [];

  async create(
    data: Omit<User, "id" | "createdAt" | "isActive"> & { isActive?: boolean },
  ): Promise<User> {
    const user: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
      isActive: data.isActive !== false,
      phone: normalizeBDPhone(data.phone),
      email: data.email ? data.email.toLowerCase().trim() : undefined,
    };
    this.users.push(user);
    return user;
  }

  async findByPhone(phone: string): Promise<User | null> {
    const normalized = normalizeBDPhone(phone);
    return (
      this.users.find(
        (u) => normalizeBDPhone(u.phone) === normalized,
      ) || null
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.toLowerCase().trim();
    return (
      this.users.find(
        (u) => u.email && u.email.toLowerCase().trim() === normalized,
      ) || null
    );
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const trimmed = identifier.trim();
    if (trimmed.includes("@")) {
      return this.findByEmail(trimmed);
    }
    return this.findByPhone(trimmed);
  }

  async findById(id: string): Promise<User | null> {
    return this.users.find((u) => u.id === id) || null;
  }

  async updateStatus(id: string, isActive: boolean): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    user.isActive = isActive;
    return user;
  }

  async listByRole(role: Role): Promise<User[]> {
    return this.users
      .filter((u) => u.role === role)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async update(
    id: string,
    data: Partial<Pick<User, "fullName" | "phone" | "email">>,
  ): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    if (data.fullName !== undefined) user.fullName = data.fullName;
    if (data.phone !== undefined) user.phone = normalizeBDPhone(data.phone);
    if (data.email !== undefined) user.email = data.email.toLowerCase().trim();
    return user;
  }
}

class InMemoryPermissionRepository implements IPermissionRepository {
  private permissions: Map<string, Set<Permission>> = new Map();

  async getUserPermissions(userId: string): Promise<Permission[]> {
    const set = this.permissions.get(userId);
    if (!set) return [];
    return Array.from(set).sort();
  }

  async assignPermissions(
    userId: string,
    permissions: Permission[],
    _assignedBy?: string,
  ): Promise<Permission[]> {
    let set = this.permissions.get(userId);
    if (!set) {
      set = new Set();
      this.permissions.set(userId, set);
    }
    for (const perm of permissions) {
      set.add(perm);
    }
    return this.getUserPermissions(userId);
  }

  async revokePermissions(userId: string, permissions: Permission[]): Promise<void> {
    const set = this.permissions.get(userId);
    if (!set) return;
    for (const perm of permissions) {
      set.delete(perm);
    }
  }

  async setUserPermissions(
    userId: string,
    permissions: Permission[],
    _assignedBy?: string,
  ): Promise<Permission[]> {
    const set = new Set<Permission>(permissions);
    this.permissions.set(userId, set);
    return this.getUserPermissions(userId);
  }
}

class InMemoryContactRepository implements IContactRepository {
  private messages: ContactMessage[] = [];

  async create(data: Omit<ContactMessage, "id" | "createdAt">): Promise<ContactMessage> {
    const message: ContactMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
    };
    this.messages.push(message);
    return message;
  }

  async listAll(): Promise<ContactMessage[]> {
    return [...this.messages];
  }
}

export class InMemoryActivityLogRepository implements IActivityLogRepository {
  private logs: ActivityLog[] = [];

  async create(data: Omit<ActivityLog, "id" | "createdAt">): Promise<ActivityLog> {
    const log: ActivityLog = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
      details: data.details || undefined,
    };
    this.logs.unshift(log);
    return log;
  }

  async listAll(limit = 100): Promise<ActivityLog[]> {
    return this.logs.slice(0, limit);
  }
}

class InMemoryNurseProfileRepository implements INurseProfileRepository {
  private profiles: NurseProfile[] = [];
  private educations: NurseEducation[] = [];
  private experiences: NurseExperience[] = [];
  private documents: NurseDocument[] = [];

  private enrichProfile(profile: NurseProfile): NurseProfile {
    const profileEducations = this.educations.filter((e) => e.nurseProfileId === profile.id);
    const profileExperiences = this.experiences.filter((e) => e.nurseProfileId === profile.id);
    const profileDocuments = this.documents.filter((d) => d.nurseProfileId === profile.id);

    return {
      ...profile,
      educations: profileEducations,
      experiences: profileExperiences,
      documents: profileDocuments,
    };
  }

  async createOrUpdate(data: CreateNurseProfileDTO): Promise<NurseProfile> {
    const existingIndex = this.profiles.findIndex((p) => p.userId === data.userId);
    const now = new Date();

    const computedAge = data.dateOfBirth
      ? calculateAgeFromDob(data.dateOfBirth)
      : data.age !== undefined
      ? data.age
      : 25;

    let profileId: string;

    if (existingIndex >= 0) {
      const existing = this.profiles[existingIndex];
      profileId = existing.id;
      const updated: NurseProfile = {
        ...existing,
        photoUrl: data.photoUrl,
        age: computedAge,
        gender: data.gender,
        education: data.education,
        experience: data.experience,
        status: "PENDING",
        reviewedBy: null,
        reviewedAt: null,
        updatedAt: now,
        fatherName: data.fatherName ?? existing.fatherName,
        motherName: data.motherName ?? existing.motherName,
        dateOfBirth: data.dateOfBirth ?? existing.dateOfBirth,
        bloodGroup: data.bloodGroup ?? existing.bloodGroup,
        nationality: data.nationality ?? existing.nationality ?? "Bangladeshi",
        secondaryPhone: data.secondaryPhone ?? existing.secondaryPhone,
        presentAddress: data.presentAddress ?? existing.presentAddress,
        permanentAddress: data.permanentAddress ?? existing.permanentAddress,
        isPermanentSameAsPresent: data.isPermanentSameAsPresent ?? existing.isPermanentSameAsPresent,
        emergencyContact: data.emergencyContact ?? existing.emergencyContact,
        bnmcRegistrationNumber: data.bnmcRegistrationNumber ?? existing.bnmcRegistrationNumber,
        bnmcRegistrationCategory: data.bnmcRegistrationCategory ?? existing.bnmcRegistrationCategory,
        licenseExpiryDate: data.licenseExpiryDate ?? existing.licenseExpiryDate,
        clinicalSkills: data.clinicalSkills ?? existing.clinicalSkills,
        specializedTrainings: data.specializedTrainings ?? existing.specializedTrainings,
        referencesInfo: data.referencesInfo ?? existing.referencesInfo,
        socialLinks: data.socialLinks ?? existing.socialLinks,
        declarationConfirmed: data.declarationConfirmed ?? existing.declarationConfirmed,
        declarationDate: data.declarationConfirmed ? now : existing.declarationDate,
        submissionStep: data.submissionStep ?? existing.submissionStep ?? 1,
      };
      this.profiles[existingIndex] = updated;
    } else {
      profileId = `np_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const profile: NurseProfile = {
        id: profileId,
        userId: data.userId,
        photoUrl: data.photoUrl,
        age: computedAge,
        gender: data.gender,
        education: data.education,
        experience: data.experience,
        status: "PENDING",
        adminNotes: null,
        reviewedBy: null,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now,
        fatherName: data.fatherName,
        motherName: data.motherName,
        dateOfBirth: data.dateOfBirth,
        bloodGroup: data.bloodGroup,
        nationality: data.nationality || "Bangladeshi",
        secondaryPhone: data.secondaryPhone,
        presentAddress: data.presentAddress,
        permanentAddress: data.permanentAddress,
        isPermanentSameAsPresent: data.isPermanentSameAsPresent,
        emergencyContact: data.emergencyContact,
        bnmcRegistrationNumber: data.bnmcRegistrationNumber,
        bnmcRegistrationCategory: data.bnmcRegistrationCategory,
        licenseExpiryDate: data.licenseExpiryDate,
        clinicalSkills: data.clinicalSkills,
        specializedTrainings: data.specializedTrainings,
        referencesInfo: data.referencesInfo,
        socialLinks: data.socialLinks,
        declarationConfirmed: data.declarationConfirmed,
        declarationDate: data.declarationConfirmed ? now : undefined,
        submissionStep: data.submissionStep || 1,
      };
      this.profiles.push(profile);
    }

    // Replace child educations if provided
    if (data.educations && Array.isArray(data.educations)) {
      this.educations = this.educations.filter((e) => e.nurseProfileId !== profileId);
      for (const edu of data.educations) {
        this.educations.push({
          id: `nedu_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          nurseProfileId: profileId,
          degreeName: edu.degreeName,
          instituteName: edu.instituteName,
          passingYear: edu.passingYear,
          resultGrade: edu.resultGrade,
          isHighest: edu.isHighest,
          createdAt: now,
        });
      }
    }

    // Replace child experiences if provided
    if (data.experiences && Array.isArray(data.experiences)) {
      this.experiences = this.experiences.filter((e) => e.nurseProfileId !== profileId);
      for (const exp of data.experiences) {
        this.experiences.push({
          id: `nexp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          nurseProfileId: profileId,
          organizationName: exp.organizationName,
          department: exp.department,
          designation: exp.designation,
          startDate: exp.startDate,
          endDate: exp.endDate,
          isCurrent: exp.isCurrent,
          responsibilities: exp.responsibilities,
          createdAt: now,
        });
      }
    }

    const saved = this.profiles.find((p) => p.id === profileId)!;
    return this.enrichProfile(saved);
  }

  async findByUserId(userId: string): Promise<NurseProfile | null> {
    const profile = this.profiles.find((p) => p.userId === userId);
    return profile ? this.enrichProfile(profile) : null;
  }

  async findById(id: string): Promise<NurseProfile | null> {
    const profile = this.profiles.find((p) => p.id === id);
    return profile ? this.enrichProfile(profile) : null;
  }

  async listApproved(): Promise<PublicNurseCard[]> {
    const users = await inMemoryUserRepository.listByRole("NURSE");
    const userMap = new Map(users.map((u) => [u.id, u]));

    return this.profiles
      .filter((p) => {
        const user = userMap.get(p.userId);
        return p.status === "APPROVED" && user && user.isActive !== false;
      })
      .map((p) => {
        const user = userMap.get(p.userId)!;
        return {
          id: p.id,
          fullName: user.fullName,
          photoUrl: p.photoUrl,
          age: p.dateOfBirth ? calculateAgeFromDob(p.dateOfBirth) : p.age,
          gender: p.gender,
          education: p.education,
          experience: p.experience,
        };
      });
  }

  async listAllApplications(statusFilter?: NurseApplicationStatus): Promise<NurseApplicationDetail[]> {
    const users = await inMemoryUserRepository.listByRole("NURSE");
    const userMap = new Map(users.map((u) => [u.id, u]));

    let filtered = this.profiles;
    if (statusFilter) {
      filtered = filtered.filter((p) => p.status === statusFilter);
    }

    return filtered.map((p) => {
      const user = userMap.get(p.userId);
      const enriched = this.enrichProfile(p);
      return {
        ...enriched,
        fullName: user?.fullName || "Nurse",
        phone: user?.phone || "",
        email: user?.email,
        userCreatedAt: user?.createdAt || new Date(),
        userIsActive: user?.isActive !== false,
      };
    });
  }

  async updateStatus(
    id: string,
    status: NurseApplicationStatus,
    reviewedBy?: string | null,
    adminNotes?: string | null,
  ): Promise<NurseProfile | null> {
    const index = this.profiles.findIndex((p) => p.id === id);
    if (index === -1) return null;

    const existing = this.profiles[index];
    const updated: NurseProfile = {
      ...existing,
      status,
      reviewedBy: reviewedBy || null,
      reviewedAt: new Date(),
      adminNotes: adminNotes !== undefined ? adminNotes : existing.adminNotes,
      updatedAt: new Date(),
    };
    this.profiles[index] = updated;
    return this.enrichProfile(updated);
  }

  // Document attachments
  async saveDocument(data: Omit<NurseDocument, "id" | "createdAt">): Promise<NurseDocument> {
    const doc: NurseDocument = {
      id: `ndoc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      nurseProfileId: data.nurseProfileId,
      documentCategory: data.documentCategory,
      storageKey: data.storageKey,
      originalFilename: data.originalFilename,
      mimeType: data.mimeType,
      fileSizeBytes: data.fileSizeBytes,
      createdAt: new Date(),
    };
    this.documents.push(doc);
    return doc;
  }

  async findDocumentById(id: string): Promise<NurseDocument | null> {
    return this.documents.find((d) => d.id === id) || null;
  }

  async listDocuments(nurseProfileId: string): Promise<NurseDocument[]> {
    return this.documents.filter((d) => d.nurseProfileId === nurseProfileId);
  }

  async deleteDocument(id: string): Promise<boolean> {
    const initialLen = this.documents.length;
    this.documents = this.documents.filter((d) => d.id !== id);
    return this.documents.length < initialLen;
  }
}

// Singletons for the in-memory runtime
export const serviceRepository = new InMemoryServiceRepository();
export const bookingRepository = new InMemoryBookingRepository();
export const userRepository = new InMemoryUserRepository();
export const permissionRepository = new InMemoryPermissionRepository();
export const contactRepository = new InMemoryContactRepository();
export const activityLogRepository = new InMemoryActivityLogRepository();
export const nurseProfileRepository = new InMemoryNurseProfileRepository();

export const inMemoryServiceRepository = serviceRepository;
export const inMemoryBookingRepository = bookingRepository;
export const inMemoryUserRepository = userRepository;
export const inMemoryPermissionRepository = permissionRepository;
export const inMemoryContactRepository = contactRepository;
export const inMemoryActivityLogRepository = activityLogRepository;
export const inMemoryNurseProfileRepository = nurseProfileRepository;
