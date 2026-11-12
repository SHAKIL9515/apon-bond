import { isDatabaseConfigured } from "../db/client.js";
import {
  inMemoryActivityLogRepository,
  inMemoryBookingRepository,
  inMemoryContactRepository,
  inMemoryNurseProfileRepository,
  inMemoryPermissionRepository,
  inMemoryUserRepository,
  serviceRepository,
} from "./inMemory.repository.js";
import {
  postgresActivityLogRepository,
  postgresBookingRepository,
  postgresContactRepository,
  postgresNurseProfileRepository,
  postgresPermissionRepository,
  postgresUserRepository,
} from "./postgres.repository.js";
import type {
  IActivityLogRepository,
  IBookingRepository,
  IContactRepository,
  INurseProfileRepository,
  IPermissionRepository,
  IServiceRepository,
  IUserRepository,
} from "./types.js";

// Active repository delegates: dynamically use PostgreSQL when DATABASE_URL is present, or In-Memory fallback
export const userRepository: IUserRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresUserRepository.create(data)
      : inMemoryUserRepository.create(data),
  findByPhone: (phone) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByPhone(phone)
      : inMemoryUserRepository.findByPhone(phone),
  findByEmail: (email) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByEmail(email)
      : inMemoryUserRepository.findByEmail(email),
  findByIdentifier: (id) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByIdentifier(id)
      : inMemoryUserRepository.findByIdentifier(id),
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findById(id)
      : inMemoryUserRepository.findById(id),
  updateStatus: (id, isActive) =>
    isDatabaseConfigured()
      ? postgresUserRepository.updateStatus(id, isActive)
      : inMemoryUserRepository.updateStatus(id, isActive),
  update: (id, data) =>
    isDatabaseConfigured()
      ? postgresUserRepository.update(id, data)
      : inMemoryUserRepository.update(id, data),
  listByRole: (role) =>
    isDatabaseConfigured()
      ? postgresUserRepository.listByRole(role)
      : inMemoryUserRepository.listByRole(role),
};

export const permissionRepository: IPermissionRepository = {
  getUserPermissions: (userId) =>
    isDatabaseConfigured()
      ? postgresPermissionRepository.getUserPermissions(userId)
      : inMemoryPermissionRepository.getUserPermissions(userId),
  assignPermissions: (userId, permissions, assignedBy) =>
    isDatabaseConfigured()
      ? postgresPermissionRepository.assignPermissions(userId, permissions, assignedBy)
      : inMemoryPermissionRepository.assignPermissions(userId, permissions, assignedBy),
  revokePermissions: (userId, permissions) =>
    isDatabaseConfigured()
      ? postgresPermissionRepository.revokePermissions(userId, permissions)
      : inMemoryPermissionRepository.revokePermissions(userId, permissions),
  setUserPermissions: (userId, permissions, assignedBy) =>
    isDatabaseConfigured()
      ? postgresPermissionRepository.setUserPermissions(userId, permissions, assignedBy)
      : inMemoryPermissionRepository.setUserPermissions(userId, permissions, assignedBy),
};

export const bookingRepository: IBookingRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.create(data)
      : inMemoryBookingRepository.create(data),
  findByReference: (ref) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.findByReference(ref)
      : inMemoryBookingRepository.findByReference(ref),
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.findById(id)
      : inMemoryBookingRepository.findById(id),
  listByUserId: (userId) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.listByUserId(userId)
      : inMemoryBookingRepository.listByUserId(userId),
  listByNurseId: (nurseId) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.listByNurseId(nurseId)
      : inMemoryBookingRepository.listByNurseId(nurseId),
  listAll: () =>
    isDatabaseConfigured()
      ? postgresBookingRepository.listAll()
      : inMemoryBookingRepository.listAll(),
  updateStatus: (
    id,
    status,
    assignedNurseId,
    assignedNurseName,
    assignedEmployeeId,
    assignedEmployeeName,
    careNotes,
    updatedBy,
  ) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.updateStatus(
          id,
          status,
          assignedNurseId,
          assignedNurseName,
          assignedEmployeeId,
          assignedEmployeeName,
          careNotes,
          updatedBy,
        )
      : inMemoryBookingRepository.updateStatus(
          id,
          status,
          assignedNurseId,
          assignedNurseName,
          assignedEmployeeId,
          assignedEmployeeName,
          careNotes,
          updatedBy,
        ),
  updateCareRecord: (id, data) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.updateCareRecord(id, data)
      : inMemoryBookingRepository.updateCareRecord(id, data),
};

export const contactRepository: IContactRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresContactRepository.create(data)
      : inMemoryContactRepository.create(data),
  listAll: () =>
    isDatabaseConfigured()
      ? postgresContactRepository.listAll()
      : inMemoryContactRepository.listAll(),
};

export const activityLogRepository: IActivityLogRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresActivityLogRepository.create(data)
      : inMemoryActivityLogRepository.create(data),
  listAll: (limit) =>
    isDatabaseConfigured()
      ? postgresActivityLogRepository.listAll(limit)
      : inMemoryActivityLogRepository.listAll(limit),
};

export const nurseProfileRepository: INurseProfileRepository = {
  createOrUpdate: (data) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.createOrUpdate(data)
      : inMemoryNurseProfileRepository.createOrUpdate(data),
  findByUserId: (userId) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.findByUserId(userId)
      : inMemoryNurseProfileRepository.findByUserId(userId),
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.findById(id)
      : inMemoryNurseProfileRepository.findById(id),
  listApproved: () =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.listApproved()
      : inMemoryNurseProfileRepository.listApproved(),
  listAllApplications: (statusFilter) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.listAllApplications(statusFilter)
      : inMemoryNurseProfileRepository.listAllApplications(statusFilter),
  updateStatus: (id, status, reviewedBy, adminNotes) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.updateStatus(id, status, reviewedBy, adminNotes)
      : inMemoryNurseProfileRepository.updateStatus(id, status, reviewedBy, adminNotes),
  saveDocument: (data) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.saveDocument(data)
      : inMemoryNurseProfileRepository.saveDocument(data),
  findDocumentById: (id) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.findDocumentById(id)
      : inMemoryNurseProfileRepository.findDocumentById(id),
  listDocuments: (nurseProfileId) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.listDocuments(nurseProfileId)
      : inMemoryNurseProfileRepository.listDocuments(nurseProfileId),
  deleteDocument: (id) =>
    isDatabaseConfigured()
      ? postgresNurseProfileRepository.deleteDocument(id)
      : inMemoryNurseProfileRepository.deleteDocument(id),
};

export { serviceRepository };
export * from "./types.js";
