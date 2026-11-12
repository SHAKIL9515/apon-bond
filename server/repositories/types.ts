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

export type NurseApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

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
  educations?: NurseEducation[];
  experiences?: NurseExperience[];
  documents?: NurseDocument[];
}

export interface PublicNurseCard {
  id: string;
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
