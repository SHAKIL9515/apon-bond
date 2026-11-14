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
  "patients:request_deactivate",
  "nurses:read",
  "nurses:write",
  "nurses:request_deactivate",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export function isValidPermission(permission: any): permission is Permission {
  return typeof permission === "string" && (ALL_PERMISSIONS as readonly string[]).includes(permission);
}

export interface User {
  id: string;
  uniqueId: string;
  fullName: string;
  phone: string;
  email?: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profilePictureUrl?: string | null;
  tokenVersion: number;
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
  careRecipientId?: string | null;
  referenceCode: string;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  serviceId?: string | null;
  servicePrice?: number | null;
  pricingUnit?: string | null;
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

export interface ServiceCategory {
  id: string;
  name: string;
  bnName: string;
  description?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryDTO {
  name: string;
  bnName: string;
  description?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  displayOrder?: number;
  isActive?: boolean;
}

export interface UpdateCategoryDTO {
  name?: string;
  bnName?: string;
  description?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  displayOrder?: number;
  isActive?: boolean;
}

export interface Service {
  id: string;
  categoryId: string;
  title: string;
  bnTitle: string;
  description: string;
  bnDescription: string;
  price: number;
  pricingUnit: string;
  bnPricingUnit: string;
  duration: string;
  bnDuration: string;
  tag?: string | null;
  includes: string[];
  imageUrl?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateServiceDTO {
  categoryId: string;
  title: string;
  bnTitle: string;
  description: string;
  bnDescription: string;
  price: number;
  pricingUnit: string;
  bnPricingUnit: string;
  duration: string;
  bnDuration: string;
  tag?: string | null;
  includes?: string[];
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface UpdateServiceDTO {
  categoryId?: string;
  title?: string;
  bnTitle?: string;
  description?: string;
  bnDescription?: string;
  price?: number;
  pricingUnit?: string;
  bnPricingUnit?: string;
  duration?: string;
  bnDuration?: string;
  tag?: string | null;
  includes?: string[];
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface IServiceRepository {
  // Category operations
  getAllCategories(): Promise<ServiceCategory[]>;
  getActiveCategories(): Promise<ServiceCategory[]>;
  findCategoryById(id: string): Promise<ServiceCategory | null>;
  findCategoryByName(name: string): Promise<ServiceCategory | null>;
  createCategory(data: CreateCategoryDTO): Promise<ServiceCategory>;
  updateCategory(id: string, data: UpdateCategoryDTO): Promise<ServiceCategory | null>;
  activateCategory(id: string, isActive: boolean): Promise<ServiceCategory | null>;

  // Service operations
  getAllServices(): Promise<Service[]>;
  getActiveServices(): Promise<Service[]>;
  getServicesByCategory(categoryId: string): Promise<Service[]>;
  findServiceById(id: string): Promise<Service | null>;
  findActiveServiceById(id: string): Promise<Service | null>;
  findServiceByTitle(title: string): Promise<Service | null>;
  createService(data: CreateServiceDTO): Promise<Service>;
  updateService(id: string, data: UpdateServiceDTO): Promise<Service | null>;
  activateService(id: string, isActive: boolean): Promise<Service | null>;

  // Atomic audit-logged operations (executed in a single database transaction)
  createCategoryWithAudit(data: CreateCategoryDTO, audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>): Promise<ServiceCategory>;
  updateCategoryWithAudit(id: string, data: UpdateCategoryDTO, audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>): Promise<ServiceCategory | null>;
  createServiceWithAudit(data: CreateServiceDTO, audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>): Promise<Service>;
  updateServiceWithAudit(id: string, data: UpdateServiceDTO, audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>): Promise<Service | null>;

  // Backward compatibility methods
  getCategories(): Promise<CategoryData[]>;
  getServices(categoryFilter?: string): Promise<ServiceData[]>;
  getServiceById(id: string): Promise<ServiceData | null>;
  getServiceByTitle(title: string): Promise<ServiceData | null>;

  // Image storage reference validation
  isImageUrlReferenced(
    imageUrl: string,
    excludeType?: "service" | "category",
    excludeId?: string,
  ): Promise<boolean>;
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

export interface CreateBookingWithServiceLockDTO {
  userId?: string | null;
  careRecipientId?: string | null;
  referenceCode: string;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  serviceId?: string | null;
  preferredDate: string;
  area: string;
}

export interface IBookingRepository {
  create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking>;
  createWithServiceLock(data: CreateBookingWithServiceLockDTO): Promise<Booking>;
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
  linkGuestBookingToClient(data: LinkGuestBookingDTO): Promise<LinkGuestBookingResult>;
}

export type ApprovedVerificationMethod =
  | "PHONE_CALL_INBOUND"
  | "SMS_OTP_CONFIRMED"
  | "IN_PERSON_GOVT_ID";

export interface LinkGuestBookingDTO {
  bookingId: string;
  clientId: string;
  careRecipientId?: string | null;
  newCareRecipient?: CreateCareRecipientDTO | null;
  referenceCodeVerified: boolean;
  verificationMethod: ApprovedVerificationMethod | string;
  reason: string;
  actor: {
    id: string;
    fullName: string;
    role?: string;
    permissions?: string[];
  };
}

export interface LinkGuestBookingResult {
  booking: Booking;
  careRecipient: CareRecipient;
  activityLog: ActivityLog;
}

export interface UpdateClientProfileDTO {
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profilePictureUrl?: string | null;
}

export interface IUserRepository {
  create(data: Omit<User, "id" | "createdAt" | "isActive" | "uniqueId" | "tokenVersion"> & { isActive?: boolean; uniqueId?: string; tokenVersion?: number }): Promise<User>;
  findByPhone(phone: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findByIdentifier(identifier: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  findByUniqueId(uniqueId: string): Promise<User | null>;
  updateStatus(id: string, isActive: boolean): Promise<User | null>;
  updateStatusWithAudit(
    id: string,
    isActive: boolean,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<User | null>;
  update(id: string, data: Partial<Pick<User, "fullName" | "phone" | "email" | "address" | "emergencyContactName" | "emergencyContactPhone">>): Promise<User | null>;
  updateClientProfile(id: string, data: UpdateClientProfileDTO): Promise<User | null>;
  updateProfilePicture(id: string, profilePictureUrl: string | null): Promise<User | null>;
  listByRole(role: Role): Promise<User[]>;
}

export const APPROVED_CARE_RELATIONSHIPS = [
  "SELF",
  "FATHER",
  "MOTHER",
  "SPOUSE",
  "CHILD",
  "GRANDPARENT",
  "OTHER",
] as const;

export type CareRelationship = (typeof APPROVED_CARE_RELATIONSHIPS)[number];

export type RecipientGender = "MALE" | "FEMALE" | "OTHER";

export interface CareRecipient {
  id: string;
  clientId: string;
  fullName: string;
  relationship: CareRelationship;
  gender: RecipientGender | string;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCareRecipientDTO {
  clientId: string;
  fullName: string;
  relationship: CareRelationship;
  gender: RecipientGender | string;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
  isActive?: boolean;
}

export interface UpdateCareRecipientDTO {
  fullName?: string;
  relationship?: CareRelationship;
  gender?: RecipientGender | string;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address?: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
  isActive?: boolean;
}

export interface ICareRecipientRepository {
  create(data: CreateCareRecipientDTO): Promise<CareRecipient>;
  findById(id: string): Promise<CareRecipient | null>;
  findByIdAndClientId(id: string, clientId: string): Promise<CareRecipient | null>;
  findByClientId(clientId: string): Promise<CareRecipient[]>;
  findActiveByClientId(clientId: string): Promise<CareRecipient[]>;
  update(id: string, clientId: string, data: UpdateCareRecipientDTO): Promise<CareRecipient | null>;
  softDelete(id: string, clientId: string): Promise<boolean>;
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

export type NurseApplicationStatus = "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";

export type NurseDocumentCategory =
  | "PROFILE_PHOTO"
  | "NID_FRONT"
  | "NID_BACK"
  | "EDUCATIONAL_CERTIFICATE"
  | "NURSING_REGISTRATION"
  | "TRAINING_CERTIFICATE"
  | "EXPERIENCE_CERTIFICATE"
  | "OTHER_DOCUMENT";

export interface AddressInfo {
  houseRoad: string;
  villageArea: string;
  postOffice: string;
  postCode: string;
  district: string;
  division: string;
}

export interface EmergencyContact {
  contactPersonName: string;
  relationship: string;
  primaryEmergencyPhone: string;
  secondaryEmergencyPhone?: string;
}

export interface NurseEducation {
  id: string;
  nurseProfileId: string;
  degreeName: string;
  instituteName: string;
  passingYear: number;
  resultGrade?: string;
  isHighest?: boolean;
  createdAt: Date;
}

export interface NurseExperience {
  id: string;
  nurseProfileId: string;
  organizationName: string;
  department?: string;
  designation: string;
  startDate: string;
  endDate?: string;
  isCurrent?: boolean;
  responsibilities?: string;
  createdAt: Date;
}

export interface NurseDocument {
  id: string;
  nurseProfileId: string;
  documentCategory: NurseDocumentCategory | string;
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: Date;
}

export interface SocialLinks {
  facebook?: string;
  linkedin?: string;
  instagram?: string;
  website?: string;
  other?: string;
}

export interface ReferenceInfo {
  name: string;
  designation: string;
  organization: string;
  phone: string;
}

/**
 * Calculates dynamic age from Date of Birth.
 * Single source of truth for age calculations.
 */
export function calculateAgeFromDob(dob: string | Date | undefined | null): number {
  if (!dob) return 0;
  const birthDate = typeof dob === "string" ? new Date(dob) : dob;
  if (isNaN(birthDate.getTime())) return 0;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 ? age : 0;
}

export interface NurseProfile {
  id: string;
  userId: string;
  photoUrl: string;
  age: number;
  gender: string;
  education: string;
  experience: string;
  status: NurseApplicationStatus;
  adminNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  // Step 6 Expanded Profile Attributes
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  nationality?: string;
  secondaryPhone?: string;
  presentAddress?: AddressInfo;
  permanentAddress?: AddressInfo;
  isPermanentSameAsPresent?: boolean;
  emergencyContact?: EmergencyContact;
  bnmcRegistrationNumber?: string;
  bnmcRegistrationCategory?: string;
  licenseExpiryDate?: string;
  clinicalSkills?: string[];
  specializedTrainings?: string[];
  referencesInfo?: ReferenceInfo[];
  socialLinks?: SocialLinks;
  declarationConfirmed?: boolean;
  declarationDate?: Date;
  submissionStep?: number;
  uniqueId?: string;
  educations?: NurseEducation[];
  experiences?: NurseExperience[];
  documents?: NurseDocument[];
}

export interface PublicNurseCard {
  id: string;
  uniqueId?: string;
  fullName: string;
  photoUrl: string;
  age: number;
  gender: string;
  education: string;
  experience: string;
}

export interface NurseApplicationDetail extends NurseProfile {
  fullName: string;
  phone: string;
  email?: string;
  userCreatedAt: Date;
  userIsActive: boolean;
}

export interface CreateNurseProfileDTO {
  userId: string;
  photoUrl: string;
  status?: NurseApplicationStatus | "NOT_SUBMITTED";
  age?: number;
  dateOfBirth?: string;
  gender: string;
  education: string;
  experience: string;
  fatherName?: string;
  motherName?: string;
  bloodGroup?: string;
  nationality?: string;
  secondaryPhone?: string;
  presentAddress?: AddressInfo;
  permanentAddress?: AddressInfo;
  isPermanentSameAsPresent?: boolean;
  emergencyContact?: EmergencyContact;
  bnmcRegistrationNumber?: string;
  bnmcRegistrationCategory?: string;
  licenseExpiryDate?: string;
  clinicalSkills?: string[];
  specializedTrainings?: string[];
  referencesInfo?: ReferenceInfo[];
  socialLinks?: SocialLinks;
  declarationConfirmed?: boolean;
  submissionStep?: number;
  educations?: Array<Omit<NurseEducation, "id" | "nurseProfileId" | "createdAt">>;
  experiences?: Array<Omit<NurseExperience, "id" | "nurseProfileId" | "createdAt">>;
}

export interface INurseProfileRepository {
  createOrUpdate(data: CreateNurseProfileDTO): Promise<NurseProfile>;
  findByUserId(userId: string): Promise<NurseProfile | null>;
  findById(id: string): Promise<NurseProfile | null>;
  listApproved(): Promise<PublicNurseCard[]>;
  listAllApplications(statusFilter?: NurseApplicationStatus): Promise<NurseApplicationDetail[]>;
  updateStatus(
    id: string,
    status: NurseApplicationStatus,
    reviewedBy?: string | null,
    adminNotes?: string | null,
  ): Promise<NurseProfile | null>;
  // Document attachments
  saveDocument(data: Omit<NurseDocument, "id" | "createdAt">): Promise<NurseDocument>;
  findDocumentById(id: string): Promise<NurseDocument | null>;
  listDocuments(nurseProfileId: string): Promise<NurseDocument[]>;
  deleteDocument(id: string): Promise<boolean>;
}

/**
 * ============================================================================
 * Module 3: Account Deactivation Requests
 * Dual-custody lifecycle: PENDING -> APPROVED | REJECTED | CANCELLED
 * ============================================================================
 */

export type DeactivationRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface AccountDeactivationRequest {
  id: string;
  targetUserId: string | null;
  targetRole: "PATIENT" | "NURSE";
  targetName: string;
  targetPhone: string;
  targetUniqueId?: string | null;
  requestedBy: string | null;
  requestedByName: string;
  requestedByPhone: string;
  reason: string;
  status: DeactivationRequestStatus;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewNotes?: string | null;
  reviewedAt?: Date | null;
  cancelledBy?: string | null;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateDeactivationRequestDTO {
  targetUserId: string;
  reason: string;
}

export interface ResolvedDeactivationRequestData {
  targetUserId: string;
  targetRole: "PATIENT" | "NURSE";
  targetName: string;
  targetPhone: string;
  targetUniqueId?: string | null;
  requestedBy: string;
  requestedByName: string;
  requestedByPhone: string;
  reason: string;
}

export interface ApproveDeactivationInput {
  requestId: string;
  adminId: string;
  adminName: string;
  reviewNotes?: string;
}

export interface RejectDeactivationInput {
  requestId: string;
  adminId: string;
  adminName: string;
  rejectionReason: string;
}

export interface CancelDeactivationInput {
  requestId: string;
  requesterId: string;
  requesterName: string;
}

export interface DeactivationRequestFilter {
  status?: DeactivationRequestStatus;
  targetUserId?: string;
  requestedBy?: string;
  limit?: number;
  offset?: number;
}

export interface IAccountDeactivationRequestRepository {
  findById(id: string): Promise<AccountDeactivationRequest | null>;
  findPendingByTargetUserId(targetUserId: string): Promise<AccountDeactivationRequest | null>;
  list(filter?: DeactivationRequestFilter): Promise<AccountDeactivationRequest[]>;
  count(filter?: DeactivationRequestFilter): Promise<number>;
  createWithAudit(
    data: ResolvedDeactivationRequestData,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest>;
  cancelWithAudit(
    input: CancelDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest>;
  approveTransaction(
    input: ApproveDeactivationInput,
    auditLogs: Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<{
    request: AccountDeactivationRequest;
    targetUser: User;
  }>;
  rejectTransaction(
    input: RejectDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest>;
}
