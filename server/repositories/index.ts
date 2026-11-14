import { isDatabaseConfigured } from "../db/client.js";
import {
  inMemoryAccountDeactivationRequestRepository,
  inMemoryActivityLogRepository,
  inMemoryBookingRepository,
  inMemoryCareRecipientRepository,
  inMemoryContactRepository,
  inMemoryNurseProfileRepository,
  inMemoryPermissionRepository,
  inMemoryServiceRepository,
  inMemoryUserRepository,
} from "./inMemory.repository.js";
import {
  postgresAccountDeactivationRequestRepository,
  postgresActivityLogRepository,
  postgresBookingRepository,
  postgresCareRecipientRepository,
  postgresContactRepository,
  postgresNurseProfileRepository,
  postgresPermissionRepository,
  postgresServiceRepository,
  postgresUserRepository,
} from "./postgres.repository.js";
import type {
  IAccountDeactivationRequestRepository,
  IActivityLogRepository,
  IBookingRepository,
  ICareRecipientRepository,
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
  findByUniqueId: (uniqueId) =>
    isDatabaseConfigured()
      ? postgresUserRepository.findByUniqueId(uniqueId)
      : inMemoryUserRepository.findByUniqueId(uniqueId),
  updateStatus: (id, isActive) =>
    isDatabaseConfigured()
      ? postgresUserRepository.updateStatus(id, isActive)
      : inMemoryUserRepository.updateStatus(id, isActive),
  updateStatusWithAudit: (id, isActive, audit) =>
    isDatabaseConfigured()
      ? postgresUserRepository.updateStatusWithAudit(id, isActive, audit)
      : inMemoryUserRepository.updateStatusWithAudit(id, isActive, audit),
  update: (id, data) =>
    isDatabaseConfigured()
      ? postgresUserRepository.update(id, data)
      : inMemoryUserRepository.update(id, data),
  updateClientProfile: (id, data) =>
    isDatabaseConfigured()
      ? postgresUserRepository.updateClientProfile(id, data)
      : inMemoryUserRepository.updateClientProfile(id, data),
  updateProfilePicture: (id, profilePictureUrl) =>
    isDatabaseConfigured()
      ? postgresUserRepository.updateProfilePicture(id, profilePictureUrl)
      : inMemoryUserRepository.updateProfilePicture(id, profilePictureUrl),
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
  createWithServiceLock: (data) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.createWithServiceLock(data)
      : inMemoryBookingRepository.createWithServiceLock(data),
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
  linkGuestBookingToClient: (data) =>
    isDatabaseConfigured()
      ? postgresBookingRepository.linkGuestBookingToClient(data)
      : inMemoryBookingRepository.linkGuestBookingToClient(data),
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

export const careRecipientRepository: ICareRecipientRepository = {
  create: (data) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.create(data)
      : inMemoryCareRecipientRepository.create(data),
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.findById(id)
      : inMemoryCareRecipientRepository.findById(id),
  findByIdAndClientId: (id, clientId) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.findByIdAndClientId(id, clientId)
      : inMemoryCareRecipientRepository.findByIdAndClientId(id, clientId),
  findByClientId: (clientId) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.findByClientId(clientId)
      : inMemoryCareRecipientRepository.findByClientId(clientId),
  findActiveByClientId: (clientId) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.findActiveByClientId(clientId)
      : inMemoryCareRecipientRepository.findActiveByClientId(clientId),
  update: (id, clientId, data) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.update(id, clientId, data)
      : inMemoryCareRecipientRepository.update(id, clientId, data),
  softDelete: (id, clientId) =>
    isDatabaseConfigured()
      ? postgresCareRecipientRepository.softDelete(id, clientId)
      : inMemoryCareRecipientRepository.softDelete(id, clientId),
};

export const serviceRepository: IServiceRepository = {
  // Category operations
  getAllCategories: () =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getAllCategories()
      : inMemoryServiceRepository.getAllCategories(),
  getActiveCategories: () =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getActiveCategories()
      : inMemoryServiceRepository.getActiveCategories(),
  findCategoryById: (id) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.findCategoryById(id)
      : inMemoryServiceRepository.findCategoryById(id),
  findCategoryByName: (name) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.findCategoryByName(name)
      : inMemoryServiceRepository.findCategoryByName(name),
  createCategory: (data) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.createCategory(data)
      : inMemoryServiceRepository.createCategory(data),
  updateCategory: (id, data) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.updateCategory(id, data)
      : inMemoryServiceRepository.updateCategory(id, data),
  activateCategory: (id, isActive) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.activateCategory(id, isActive)
      : inMemoryServiceRepository.activateCategory(id, isActive),

  // Service operations
  getAllServices: () =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getAllServices()
      : inMemoryServiceRepository.getAllServices(),
  getActiveServices: () =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getActiveServices()
      : inMemoryServiceRepository.getActiveServices(),
  getServicesByCategory: (categoryId) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getServicesByCategory(categoryId)
      : inMemoryServiceRepository.getServicesByCategory(categoryId),
  findServiceById: (id) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.findServiceById(id)
      : inMemoryServiceRepository.findServiceById(id),
  findActiveServiceById: (id) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.findActiveServiceById(id)
      : inMemoryServiceRepository.findActiveServiceById(id),
  findServiceByTitle: (title) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.findServiceByTitle(title)
      : inMemoryServiceRepository.findServiceByTitle(title),
  createService: (data) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.createService(data)
      : inMemoryServiceRepository.createService(data),
  updateService: (id, data) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.updateService(id, data)
      : inMemoryServiceRepository.updateService(id, data),
  activateService: (id, isActive) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.activateService(id, isActive)
      : inMemoryServiceRepository.activateService(id, isActive),

  createCategoryWithAudit: (data, audit) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.createCategoryWithAudit(data, audit)
      : inMemoryServiceRepository.createCategoryWithAudit(data, audit),
  updateCategoryWithAudit: (id, data, audit) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.updateCategoryWithAudit(id, data, audit)
      : inMemoryServiceRepository.updateCategoryWithAudit(id, data, audit),
  createServiceWithAudit: (data, audit) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.createServiceWithAudit(data, audit)
      : inMemoryServiceRepository.createServiceWithAudit(data, audit),
  updateServiceWithAudit: (id, data, audit) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.updateServiceWithAudit(id, data, audit)
      : inMemoryServiceRepository.updateServiceWithAudit(id, data, audit),

  // Legacy compatibility methods
  getCategories: () =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getCategories()
      : inMemoryServiceRepository.getCategories(),
  getServices: (categoryFilter) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getServices(categoryFilter)
      : inMemoryServiceRepository.getServices(categoryFilter),
  getServiceById: (id) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getServiceById(id)
      : inMemoryServiceRepository.getServiceById(id),
  getServiceByTitle: (title) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.getServiceByTitle(title)
      : inMemoryServiceRepository.getServiceByTitle(title),

  // Image storage reference validation
  isImageUrlReferenced: (imageUrl, excludeType, excludeId) =>
    isDatabaseConfigured()
      ? postgresServiceRepository.isImageUrlReferenced(imageUrl, excludeType, excludeId)
      : inMemoryServiceRepository.isImageUrlReferenced(imageUrl, excludeType, excludeId),
};

export const accountDeactivationRequestRepository: IAccountDeactivationRequestRepository = {
  findById: (id) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.findById(id)
      : inMemoryAccountDeactivationRequestRepository.findById(id),
  findPendingByTargetUserId: (targetUserId) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.findPendingByTargetUserId(targetUserId)
      : inMemoryAccountDeactivationRequestRepository.findPendingByTargetUserId(targetUserId),
  list: (filter) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.list(filter)
      : inMemoryAccountDeactivationRequestRepository.list(filter),
  count: (filter) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.count(filter)
      : inMemoryAccountDeactivationRequestRepository.count(filter),
  createWithAudit: (data, audit) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.createWithAudit(data, audit)
      : inMemoryAccountDeactivationRequestRepository.createWithAudit(data, audit),
  cancelWithAudit: (input, audit) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.cancelWithAudit(input, audit)
      : inMemoryAccountDeactivationRequestRepository.cancelWithAudit(input, audit),
  approveTransaction: (input, auditLogs) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.approveTransaction(input, auditLogs)
      : inMemoryAccountDeactivationRequestRepository.approveTransaction(input, auditLogs),
  rejectTransaction: (input, audit) =>
    isDatabaseConfigured()
      ? postgresAccountDeactivationRequestRepository.rejectTransaction(input, audit)
      : inMemoryAccountDeactivationRequestRepository.rejectTransaction(input, audit),
};

export {
  inMemoryServiceRepository,
  postgresServiceRepository,
  inMemoryActivityLogRepository,
  inMemoryAccountDeactivationRequestRepository,
  postgresAccountDeactivationRequestRepository,
};
export * from "./types.js";
