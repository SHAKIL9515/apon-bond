import { api } from "./api";

export interface VerificationResult {
  uniqueId: string;
  accountCategory: "Nurse" | "Client" | "Employee";
  displayName: string;
  accountStatus: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  isAccountActive: boolean;
  statusBadge: "VERIFIED_ACTIVE" | "SUSPENDED";
  issuedAt: string;
  clinicalStatus: "APPROVED" | "PENDING" | "NOT_SUBMITTED" | "REJECTED" | null;
  isClinicalApproved: boolean;
  bnmcCategory?: string;
  photoUrl?: string;
  qrVerificationUrl: string;
  disclaimer: string;
}

export interface IdCardPayload {
  fullName: string;
  uniqueId: string;
  accountCategory: "Nurse" | "Client" | "Employee";
  role: string;
  accountStatus: "ACTIVE" | "SUSPENDED";
  isAccountActive: boolean;
  issueDate: string;
  photoUrl?: string;
  clinicalStatus?: string;
  bnmcCategory?: string;
  qrVerificationUrl: string;
  organization: string;
}

/**
 * Public Identity Verification: GET /api/verify/:uniqueId
 */
export async function verifyAponBondIdentity(uniqueId: string): Promise<VerificationResult> {
  const cleanId = (uniqueId || "").trim().toUpperCase();
  const res = await api.get<VerificationResult>(`/api/verify/${encodeURIComponent(cleanId)}`);
  if (!res.data) {
    throw new Error(res.message || "Identity verification failed.");
  }
  return res.data;
}

/**
 * Physical ID Card Data: GET /api/identity/card-data/:uniqueId
 */
export async function getIdCardPayload(uniqueId: string): Promise<IdCardPayload> {
  const cleanId = (uniqueId || "").trim().toUpperCase();
  const res = await api.get<IdCardPayload>(`/api/identity/card-data/${encodeURIComponent(cleanId)}`);
  if (!res.data) {
    throw new Error(res.message || "Failed to load ID card data.");
  }
  return res.data;
}
