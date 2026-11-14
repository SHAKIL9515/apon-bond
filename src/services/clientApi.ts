import { request } from "./api";

export type CareRelationship =
  | "SELF"
  | "FATHER"
  | "MOTHER"
  | "SPOUSE"
  | "CHILD"
  | "GRANDPARENT"
  | "OTHER";

export type RecipientGender = "MALE" | "FEMALE" | "OTHER";

export const APPROVED_CARE_RELATIONSHIPS: CareRelationship[] = [
  "SELF",
  "FATHER",
  "MOTHER",
  "SPOUSE",
  "CHILD",
  "GRANDPARENT",
  "OTHER",
];

export const RELATIONSHIP_LABELS: Record<CareRelationship, { en: string; bn: string }> = {
  SELF: { en: "Self (Client)", bn: "নিজে (ক্লায়েন্ট)" },
  FATHER: { en: "Father", bn: "বাবা" },
  MOTHER: { en: "Mother", bn: "মা" },
  SPOUSE: { en: "Spouse", bn: "স্বামী / স্ত্রী" },
  CHILD: { en: "Child (Son / Daughter)", bn: "সন্তান (ছেলে / মেয়ে)" },
  GRANDPARENT: { en: "Grandparent", bn: "দাদা / দাদী / নানা / নানী" },
  OTHER: { en: "Other Relative / Ward", bn: "অন্যান্য আত্মীয় / আশ্রিত" },
};

export const GENDER_LABELS: Record<RecipientGender, { en: string; bn: string }> = {
  MALE: { en: "Male", bn: "পুরুষ" },
  FEMALE: { en: "Female", bn: "মহিলা" },
  OTHER: { en: "Other", bn: "অন্যান্য" },
};

export interface ClientProfile {
  id: string;
  uniqueId: string;
  fullName: string;
  phone: string;
  email?: string | null;
  role: "PATIENT";
  isActive: boolean;
  createdAt: string;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profilePictureUrl?: string | null;
}

export interface UpdateClientProfileInput {
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  profilePictureUrl?: string | null;
}

export interface CareRecipient {
  id: string;
  clientId: string;
  fullName: string;
  relationship: CareRelationship;
  gender: RecipientGender;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCareRecipientInput {
  fullName: string;
  relationship: CareRelationship;
  gender: RecipientGender;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
}

export interface UpdateCareRecipientInput {
  fullName?: string;
  relationship?: CareRelationship;
  gender?: RecipientGender;
  dateOfBirth?: string | null;
  approximateAge?: number | null;
  primaryPhone?: string | null;
  address?: string;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  specialInstructions?: string | null;
}

/**
 * Calculates dynamic age from ISO date of birth (YYYY-MM-DD)
 */
export function calculateAgeFromDob(dobString?: string | null): number | null {
  if (!dobString) return null;
  const parts = dobString.split("-");
  if (parts.length !== 3) return null;
  const birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  if (isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

/**
 * Load Client Profile from GET /api/client/profile
 */
export async function getClientProfile(): Promise<ClientProfile> {
  const res = await request<ClientProfile>("/api/client/profile", {
    method: "GET",
  });
  if (!res.data) {
    throw new Error(res.message || "Failed to load client profile.");
  }
  return res.data;
}

/**
 * Update supported Client Profile fields via PATCH /api/client/profile
 */
export async function updateClientProfile(data: UpdateClientProfileInput): Promise<ClientProfile> {
  const res = await request<ClientProfile>("/api/client/profile", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  if (!res.data) {
    throw new Error(res.message || "Failed to update client profile.");
  }
  return res.data;
}

/**
 * List Care Recipients via GET /api/client/care-recipients
 */
export async function getCareRecipients(includeInactive = false): Promise<CareRecipient[]> {
  const query = includeInactive ? "?includeInactive=true" : "";
  const res = await request<CareRecipient[]>(`/api/client/care-recipients${query}`, {
    method: "GET",
  });
  return res.data || [];
}

/**
 * Retrieve single Care Recipient details via GET /api/client/care-recipients/:id
 */
export async function getCareRecipientById(id: string): Promise<CareRecipient> {
  const res = await request<CareRecipient>(`/api/client/care-recipients/${encodeURIComponent(id)}`, {
    method: "GET",
  });
  if (!res.data) {
    throw new Error(res.message || "Care recipient not found.");
  }
  return res.data;
}

/**
 * Create a new Care Recipient via POST /api/client/care-recipients
 */
export async function createCareRecipient(data: CreateCareRecipientInput): Promise<CareRecipient> {
  const res = await request<CareRecipient>("/api/client/care-recipients", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.data) {
    throw new Error(res.message || "Failed to create care recipient.");
  }
  return res.data;
}

/**
 * Update a Care Recipient via PATCH /api/client/care-recipients/:id
 */
export async function updateCareRecipient(
  id: string,
  data: UpdateCareRecipientInput,
): Promise<CareRecipient> {
  const res = await request<CareRecipient>(`/api/client/care-recipients/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  if (!res.data) {
    throw new Error(res.message || "Failed to update care recipient.");
  }
  return res.data;
}

/**
 * Soft-delete / Deactivate a Care Recipient via DELETE /api/client/care-recipients/:id
 */
export async function deactivateCareRecipient(id: string): Promise<{ success: boolean; message: string }> {
  const res = await request<{ message: string }>(`/api/client/care-recipients/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  return {
    success: res.success,
    message: res.message || "Care recipient deactivated successfully.",
  };
}

/**
 * Upload Client Profile Picture via POST /api/client/profile/avatar
 * Enforces JPEG, PNG, WebP format and 15 MB size limit.
 */
export async function uploadClientProfilePicture(file: File): Promise<ClientProfile> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
  const formData = new FormData();
  formData.append("avatar", file);

  const response = await fetch("/api/client/profile/avatar", {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });

  const json = await response.json();
  if (!response.ok || !json.data) {
    throw new Error(json.message || "Failed to upload profile picture.");
  }
  return json.data;
}

/**
 * Remove Client Profile Picture via DELETE /api/client/profile/avatar
 */
export async function removeClientProfilePicture(): Promise<ClientProfile> {
  const res = await request<ClientProfile>("/api/client/profile/avatar", {
    method: "DELETE",
  });
  if (!res.data) {
    throw new Error(res.message || "Failed to remove profile picture.");
  }
  return res.data;
}
