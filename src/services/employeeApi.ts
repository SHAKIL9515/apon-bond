import { request } from "./api";
import type { AuthUser } from "./authApi";

export interface EmployeeAvatarResult {
  profilePictureUrl: string | null;
  user: AuthUser;
}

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
  reviewedAt?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeactivationRequestInput {
  targetUserId: string;
  reason: string;
}

export interface EmployeeDeactivationRequestsResponse {
  requests: AccountDeactivationRequest[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Uploads or replaces the profile picture for the authenticated employee via POST /api/employee/profile/avatar.
 * Automatically transmits image via multipart/form-data with Bearer authorization.
 * Backend enforces 15 MB limit, Sharp optimization (WebP, 600x600, Q82), and safe file rotation.
 */
export async function uploadEmployeeAvatar(file: File): Promise<EmployeeAvatarResult> {
  const formData = new FormData();
  formData.append("avatar", file);

  const res = await request<EmployeeAvatarResult>("/api/employee/profile/avatar", {
    method: "POST",
    body: formData,
  });

  if (!res.data) {
    throw new Error(res.message || "Failed to upload profile picture.");
  }

  return res.data;
}

/**
 * Removes the profile picture for the authenticated employee via DELETE /api/employee/profile/avatar.
 * Cleans up stored image files safely and clears profile_picture_url in the database.
 */
export async function removeEmployeeAvatar(): Promise<EmployeeAvatarResult> {
  const res = await request<EmployeeAvatarResult>("/api/employee/profile/avatar", {
    method: "DELETE",
  });

  if (!res.data) {
    throw new Error(res.message || "Failed to remove profile picture.");
  }

  return res.data;
}

/**
 * Submits an account deactivation request for a Patient or Nurse via POST /api/employee/deactivation-requests.
 * Caller must have 'patients:request_deactivate' (for PATIENT) or 'nurses:request_deactivate' (for NURSE).
 * Requester identity is authoritatively derived from authenticated JWT.
 */
export async function createDeactivationRequest(
  input: CreateDeactivationRequestInput,
): Promise<AccountDeactivationRequest> {
  const res = await request<AccountDeactivationRequest>("/api/employee/deactivation-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });

  if (!res.data) {
    throw new Error(res.message || "Failed to submit deactivation request.");
  }

  return res.data;
}

/**
 * Fetches deactivation requests submitted by the authenticated employee via GET /api/employee/deactivation-requests.
 * Supports status filtering and pagination.
 */
export async function getMyDeactivationRequests(filter?: {
  status?: DeactivationRequestStatus | string;
  page?: number;
  limit?: number;
}): Promise<EmployeeDeactivationRequestsResponse> {
  const params = new URLSearchParams();
  if (filter?.status && filter.status !== "ALL") params.append("status", filter.status);
  if (filter?.page) params.append("page", String(filter.page));
  if (filter?.limit) params.append("limit", String(filter.limit));

  const queryStr = params.toString() ? `?${params.toString()}` : "";
  const res = await request<AccountDeactivationRequest[]>(`/api/employee/deactivation-requests${queryStr}`);

  return {
    requests: res.data || [],
    total: (res as any).total ?? (res.data?.length || 0),
    page: (res as any).page ?? 1,
    limit: (res as any).limit ?? 20,
    totalPages: (res as any).totalPages ?? 1,
  };
}

/**
 * Cancels a pending deactivation request submitted by the employee via DELETE /api/employee/deactivation-requests/:id.
 * Only requests in PENDING status owned by the caller can be cancelled.
 */
export async function cancelMyDeactivationRequest(
  requestId: string,
): Promise<AccountDeactivationRequest> {
  const res = await request<AccountDeactivationRequest>(
    `/api/employee/deactivation-requests/${encodeURIComponent(requestId)}`,
    {
      method: "DELETE",
    },
  );

  if (!res.data) {
    throw new Error(res.message || "Failed to cancel deactivation request.");
  }

  return res.data;
}
