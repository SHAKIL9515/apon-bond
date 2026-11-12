import type { CategoryData } from "../data/categories.data.js";
import type { ServiceData } from "../data/services.data.js";

export type Role = "PATIENT" | "NURSE" | "EMPLOYEE" | "ADMIN";

export const ALL_PERMISSIONS = [
  "bookings:read",
  "bookings:write",
  "services:read",
  "services:write",
  "messages:read",
  "messages:write",
  "patients:read",
  "patients:write",
  "nurses:read",
  "nurses:write",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export function isValidPermission(permission: any): permission is Permission {
  return typeof permission === "string" && (ALL_PERMISSIONS as readonly string[]).includes(permission);
}

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
}

export interface UserPermission {
  id: string;
  userId: string;
  permission: Permission;
  assignedBy?: string | null;
  createdAt: Date;
}

export interface Booking {
  id: string;
  userId?: string | null;
  referenceCode: string;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  assignedNurseId?: string | null;
  assignedNurseName?: string | null;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  careNotes?: string | null;
  updatedBy?: string | null;
  updatedAt?: Date;
  createdAt: Date;
}

export interface ActivityLog {
  id: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, any>;
  createdAt: Date;
}

export interface ContactMessage {
  id: string;
  name: string;
  phone: string;
  message?: string;
  createdAt: Date;
}

export interface IServiceRepository {
  getCategories(): Promise<CategoryData[]>;
  getServices(categoryFilter?: string): Promise<ServiceData[]>;
  getServiceById(id: string): Promise<ServiceData | null>;
  getServiceByTitle(title: string): Promise<ServiceData | null>;
}

export interface UpdateCareRecordDTO {
  status?: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  assignedNurseId?: string | null;
  assignedNurseName?: string | null;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  careNotes?: string | null;
  updatedBy?: string | null;
}

export interface IBookingRepository {
  create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking>;
  findByReference(referenceCode: string): Promise<Booking | null>;
  findById(id: string): Promise<Booking | null>;
  listByUserId(userId: string): Promise<Booking[]>;
  listByNurseId(nurseId: string): Promise<Booking[]>;
  listAll(): Promise<Booking[]>;
  updateStatus(
    id: string,
    status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
    assignedNurseId?: string | null,
    assignedNurseName?: string | null,
    assignedEmployeeId?: string | null,
    assignedEmployeeName?: string | null,
    careNotes?: string | null,
    updatedBy?: string | null,
  ): Promise<Booking | null>;
  updateCareRecord(id: string, data: UpdateCareRecordDTO): Promise<Booking | null>;
}

export interface IUserRepository {
  create(data: Omit<User, "id" | "createdAt" | "isActive"> & { isActive?: boolean }): Promise<User>;
  findByPhone(phone: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findByIdentifier(identifier: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  updateStatus(id: string, isActive: boolean): Promise<User | null>;
  update(id: string, data: Partial<Pick<User, "fullName" | "phone" | "email">>): Promise<User | null>;
  listByRole(role: Role): Promise<User[]>;
}

export interface IPermissionRepository {
  getUserPermissions(userId: string): Promise<Permission[]>;
  assignPermissions(userId: string, permissions: Permission[], assignedBy?: string): Promise<Permission[]>;
  revokePermissions(userId: string, permissions: Permission[]): Promise<void>;
  setUserPermissions(userId: string, permissions: Permission[], assignedBy?: string): Promise<Permission[]>;
}

export interface IActivityLogRepository {
  create(data: Omit<ActivityLog, "id" | "createdAt">): Promise<ActivityLog>;
  listAll(limit?: number): Promise<ActivityLog[]>;
}

export interface IContactRepository {
  create(data: Omit<ContactMessage, "id" | "createdAt">): Promise<ContactMessage>;
  listAll(): Promise<ContactMessage[]>;
}
