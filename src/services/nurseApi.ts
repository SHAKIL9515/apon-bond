import { api } from "./api";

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
  id?: string;
  degreeName: string;
  instituteName: string;
  passingYear: number;
  resultGrade?: string;
  isHighest?: boolean;
}

export interface NurseExperience {
  id?: string;
  organizationName: string;
  department?: string;
  designation: string;
  startDate: string;
  endDate?: string;
  isCurrent?: boolean;
  responsibilities?: string;
}

export interface NurseDocument {
  id: string;
  documentCategory: NurseDocumentCategory | string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  downloadUrl?: string;
  createdAt?: string;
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
 * Single source of truth for age calculations across the application.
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

/**
 * Public Nurse Directory Card
 * Strictly limited to the 6 public profile fields:
 * photo, full name, age, gender, education, and experience.
 */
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

/**
 * Nurse Application Profile as viewed by the nurse
 */
export interface NurseProfile {
  id?: string;
  userId?: string;
  uniqueId?: string;
  status: NurseApplicationStatus;
  photoUrl?: string;
  age?: number;
  gender?: string;
  education?: string;
  experience?: string;
  adminNotes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  reviewedAt?: string | null;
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
  declarationDate?: string;
  submissionStep?: number;
  educations?: NurseEducation[];
  experiences?: NurseExperience[];
  documents?: NurseDocument[];
}

/**
 * Complete DTO for creating or updating a nurse application profile
 */
export interface CompleteNurseProfileDTO {
  firstName?: string;
  lastName?: string;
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
  educations?: NurseEducation[];
  experiences?: NurseExperience[];
}

/**
 * Legacy DTO for backward compatibility
 */
export interface SubmitNurseProfileDTO {
  photoUrl: string;
  age: number;
  gender: string;
  education: string;
  experience: string;
}

/**
 * Full application record as viewed by Administrators
 */
export interface AdminNurseApplication {
  id: string;
  userId: string;
  uniqueId?: string;
  fullName: string;
  phone: string;
  email?: string;
  photoUrl: string;
  age: number;
  gender: string;
  education: string;
  experience: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  userCreatedAt?: string;
  userIsActive?: boolean;
  // Step 6 attributes available for admin review
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  nationality?: string;
  secondaryPhone?: string;
  presentAddress?: AddressInfo;
  permanentAddress?: AddressInfo;
  emergencyContact?: EmergencyContact;
  bnmcRegistrationNumber?: string;
  bnmcRegistrationCategory?: string;
  licenseExpiryDate?: string;
  clinicalSkills?: string[];
  specializedTrainings?: string[];
  referencesInfo?: ReferenceInfo[];
  socialLinks?: SocialLinks;
  educations?: NurseEducation[];
  experiences?: NurseExperience[];
  documents?: NurseDocument[];
}

/**
 * Public Directory: Fetch all approved and active nurses
 * GET /api/nurses
 */
export async function getPublicNurses(): Promise<PublicNurseCard[]> {
  const res = await api.get<PublicNurseCard[]>("/api/nurses");
  return res.data || [];
}

/**
 * Nurse Portal: Fetch the logged-in nurse's application profile & review status
 * GET /api/nurse/profile/me
 */
export async function getMyNurseProfile(): Promise<NurseProfile> {
  const res = await api.get<NurseProfile>("/api/nurse/profile/me");
  return res.data || { status: "NOT_SUBMITTED" };
}

/**
 * Nurse Portal: Submit or update a nurse application profile
 * POST /api/nurse/profile
 */
export async function submitNurseProfile(
  data: SubmitNurseProfileDTO | CompleteNurseProfileDTO,
): Promise<NurseProfile> {
  const res = await api.post<NurseProfile>("/api/nurse/profile", data);
  if (!res.data) {
    throw new Error(res.message || "Failed to submit nurse application.");
  }
  return res.data;
}

/**
 * Upload Document: POST /api/nurse/documents/upload
 * Supports JPG, JPEG, PNG, and PDF (photo strictly JPG/JPEG/PNG).
 */
export async function uploadNurseDocument(
  file: File,
  category: NurseDocumentCategory,
): Promise<NurseDocument> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);

  const res = await api.postForm<NurseDocument>("/api/nurse/documents/upload", formData);
  if (!res.data) {
    throw new Error(res.message || "Failed to upload document.");
  }
  return res.data;
}

/**
 * Delete Document: DELETE /api/nurse/documents/:documentId
 */
export async function deleteNurseDocument(documentId: string): Promise<void> {
  const res = await api.delete(`/api/nurse/documents/${documentId}`);
  if (!res.success) {
    throw new Error(res.message || "Failed to delete document.");
  }
}

/**
 * Document Download / View URL
 */
export function getNurseDocumentDownloadUrl(documentId: string): string {
  return `/api/nurse/documents/${documentId}`;
}

/**
 * Admin Portal: Fetch nurse applications with optional status filtering
 * GET /api/admin/nurse-applications
 */
export async function getAdminNurseApplications(
  statusFilter?: "PENDING" | "APPROVED" | "REJECTED" | "ALL",
): Promise<AdminNurseApplication[]> {
  const query = statusFilter && statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
  const res = await api.get<AdminNurseApplication[]>(
    `/api/admin/nurse-applications${query}`,
  );
  return res.data || [];
}

/**
 * Admin Portal: Approve or reject a nurse application with optional review notes
 * PATCH /api/admin/nurse-applications/:id/status
 */
export async function updateNurseApplicationStatus(
  id: string,
  status: "APPROVED" | "REJECTED",
  adminNotes?: string,
): Promise<AdminNurseApplication> {
  const res = await api.patch<AdminNurseApplication>(
    `/api/admin/nurse-applications/${id}/status`,
    {
      status,
      adminNotes: adminNotes?.trim() || undefined,
    },
  );
  if (!res.data) {
    throw new Error(res.message || "Failed to update nurse application status.");
  }
  return res.data;
}
