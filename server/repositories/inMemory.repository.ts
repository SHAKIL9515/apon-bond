import { initialCategories, type CategoryData } from "../data/categories.data.js";
import { initialServices, type ServiceData } from "../data/services.data.js";
import type {
  ActivityLog,
  Booking,
  ContactMessage,
  IActivityLogRepository,
  IBookingRepository,
  IContactRepository,
  IPermissionRepository,
  IServiceRepository,
  IUserRepository,
  Permission,
  Role,
  User,
} from "./types.js";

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

// Singletons for the in-memory runtime
export const serviceRepository = new InMemoryServiceRepository();
export const bookingRepository = new InMemoryBookingRepository();
export const userRepository = new InMemoryUserRepository();
export const permissionRepository = new InMemoryPermissionRepository();
export const contactRepository = new InMemoryContactRepository();
export const activityLogRepository = new InMemoryActivityLogRepository();

export const inMemoryServiceRepository = serviceRepository;
export const inMemoryBookingRepository = bookingRepository;
export const inMemoryUserRepository = userRepository;
export const inMemoryPermissionRepository = permissionRepository;
export const inMemoryContactRepository = contactRepository;
export const inMemoryActivityLogRepository = activityLogRepository;
