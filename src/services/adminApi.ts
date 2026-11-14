import { api } from "./api";
import type { Booking } from "./bookingApi";

export type Permission =
  | "bookings:read"
  | "bookings:write"
  | "services:read"
  | "services:write"
  | "messages:read"
  | "messages:write"
  | "patients:read"
  | "patients:write"
  | "patients:request_deactivate"
  | "nurses:read"
  | "nurses:write"
  | "nurses:request_deactivate";

export interface AdminEmployee {
  id: string;
  uniqueId?: string;
  fullName: string;
  phone: string;
  email?: string;
  role: "EMPLOYEE";
  isActive: boolean;
  permissions: Permission[];
  createdAt: string;
  profilePictureUrl?: string | null;
}

export interface OperationalSummary {
  todayBookings: number;
  upcomingBookings: number;
  serviceBreakdown: Array<{ serviceTitle: string; count: number }>;
  myAssignedBookings?: number;
}

export interface AdminStats {
  counts: {
    totalBookings: number;
    pendingBookings: number;
    confirmedBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    totalPatients: number;
    totalNurses: number;
    totalEmployees: number;
  };
  operationalSummary?: OperationalSummary;
  recentBookings: Booking[];
  recentActivities: ActivityLogItem[];
}

export interface ActivityLogItem {
  id: string;
  actorId?: string | null;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, any>;
  createdAt: string;
}

export interface SimpleUser {
  id: string;
  uniqueId?: string;
  fullName: string;
  phone: string;
  email?: string;
  role: string;
  createdAt: string;
  profilePictureUrl?: string | null;
  isActive?: boolean;
}

export async function getAdminStats(): Promise<AdminStats> {
  const res = await api.get<AdminStats>("/api/admin/stats");
  if (!res.data) throw new Error(res.message || "Failed to fetch admin stats.");
  return res.data;
}

export interface BookingFilters {
  status?: string;
  q?: string;
  assignedToMe?: boolean;
  assignedEmployeeId?: string;
  service?: string;
  date?: string;
}

export interface UpdateCareRecordPayload {
  status?: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  assignedNurseId?: string | null;
  assignedNurseName?: string | null;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  careNotes?: string | null;
}

export interface BookingCareRecordResponse {
  booking: Booking;
  auditHistory: ActivityLogItem[];
}

export async function getAdminBookings(
  filtersOrStatus?: string | BookingFilters,
  qParam?: string,
): Promise<Booking[]> {
  const params: Record<string, string> = {};

  if (typeof filtersOrStatus === "string") {
    if (filtersOrStatus && filtersOrStatus !== "ALL") params.status = filtersOrStatus;
    if (qParam && qParam.trim()) params.q = qParam.trim();
  } else if (filtersOrStatus && typeof filtersOrStatus === "object") {
    if (filtersOrStatus.status && filtersOrStatus.status !== "ALL") params.status = filtersOrStatus.status;
    if (filtersOrStatus.q && filtersOrStatus.q.trim()) params.q = filtersOrStatus.q.trim();
    if (filtersOrStatus.assignedToMe) params.assignedToMe = "true";
    if (filtersOrStatus.assignedEmployeeId) params.assignedEmployeeId = filtersOrStatus.assignedEmployeeId;
    if (filtersOrStatus.service && filtersOrStatus.service !== "all") params.service = filtersOrStatus.service;
    if (filtersOrStatus.date) params.date = filtersOrStatus.date;
  }

  const queryStr = new URLSearchParams(params).toString();
  const url = queryStr ? `/api/admin/bookings?${queryStr}` : "/api/admin/bookings";
  const res = await api.get<Booking[]>(url);
  return res.data || [];
}

export async function updateAdminBookingCareRecord(
  id: string,
  payload: UpdateCareRecordPayload,
): Promise<Booking> {
  const res = await api.patch<Booking>(`/api/admin/bookings/${id}/status`, payload);
  if (!res.data) throw new Error(res.message || "Failed to update booking care record.");
  return res.data;
}

export async function getAdminBookingCareRecord(id: string): Promise<BookingCareRecordResponse> {
  const res = await api.get<BookingCareRecordResponse>(`/api/admin/bookings/${id}/care-record`);
  if (!res.data) throw new Error(res.message || "Failed to load booking care record.");
  return res.data;
}

export async function updateAdminBookingStatus(
  id: string,
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
  assignedNurseName?: string,
): Promise<Booking> {
  return updateAdminBookingCareRecord(id, { status, assignedNurseName });
}

export async function getAdminEmployees(): Promise<AdminEmployee[]> {
  const res = await api.get<AdminEmployee[]>("/api/admin/employees");
  return res.data || [];
}

export async function createAdminEmployee(data: {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  permissions?: Permission[];
  isActive?: boolean;
}): Promise<AdminEmployee> {
  const res = await api.post<AdminEmployee>("/api/admin/employees", data);
  if (!res.data) throw new Error(res.message || "Failed to create employee.");
  return res.data;
}

export async function updateAdminEmployee(
  id: string,
  data: { fullName?: string; phone?: string; email?: string },
): Promise<AdminEmployee> {
  const res = await api.put<AdminEmployee>(`/api/admin/employees/${id}`, data);
  if (!res.data) throw new Error(res.message || "Failed to update employee.");
  return res.data;
}

export async function updateEmployeePermissions(
  id: string,
  permissions: Permission[],
): Promise<Permission[]> {
  const res = await api.put<{ permissions: Permission[] }>(
    `/api/admin/employees/${id}/permissions`,
    { permissions },
  );
  return res.data?.permissions || [];
}

export async function updateEmployeeStatus(id: string, isActive: boolean): Promise<AdminEmployee> {
  const res = await api.patch<AdminEmployee>(
    `/api/admin/employees/${id}/status`,
    { isActive },
  );
  if (!res.data) throw new Error(res.message || "Failed to update employee status.");
  return res.data;
}

export async function getAdminPatients(): Promise<SimpleUser[]> {
  const res = await api.get<SimpleUser[]>("/api/admin/patients");
  return res.data || [];
}

export async function getAdminNurses(): Promise<SimpleUser[]> {
  const res = await api.get<SimpleUser[]>("/api/admin/nurses");
  return res.data || [];
}

export async function getActivityLogs(limit = 50): Promise<ActivityLogItem[]> {
  const res = await api.get<ActivityLogItem[]>(
    `/api/admin/activity-logs?limit=${limit}`,
  );
  return res.data || [];
}

export interface ContactMessageItem {
  id: string;
  name: string;
  phone: string;
  message?: string;
  createdAt: string;
}

export async function getAdminMessages(): Promise<ContactMessageItem[]> {
  const res = await api.get<ContactMessageItem[]>("/api/admin/messages");
  return res.data || [];
}

export async function getPermissionCatalogue(): Promise<Permission[]> {
  const res = await api.get<Permission[]>("/api/admin/employees/catalogue");
  return res.data || [];
}

export type { AccountDeactivationRequest, DeactivationRequestStatus } from "./employeeApi";

export interface AdminDeactivationRequestsFilter {
  status?: import("./employeeApi").DeactivationRequestStatus | string;
  targetUserId?: string;
  requestedBy?: string;
  page?: number;
  limit?: number;
}

export interface AdminDeactivationRequestsResponse {
  requests: import("./employeeApi").AccountDeactivationRequest[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApproveDeactivationResponse {
  request: import("./employeeApi").AccountDeactivationRequest;
  targetUser: {
    id: string;
    fullName: string;
    role: string;
    isActive: boolean;
    tokenVersion: number;
    phone: string;
    email?: string;
    uniqueId?: string;
    profilePictureUrl?: string | null;
  };
}

/**
 * Fetch all account deactivation requests for admin review with optional status filter and pagination.
 */
export async function getAdminDeactivationRequests(
  filter?: AdminDeactivationRequestsFilter,
): Promise<AdminDeactivationRequestsResponse> {
  const params = new URLSearchParams();
  if (filter?.status && filter.status !== "ALL") params.append("status", filter.status);
  if (filter?.targetUserId) params.append("targetUserId", filter.targetUserId);
  if (filter?.requestedBy) params.append("requestedBy", filter.requestedBy);
  if (filter?.page) params.append("page", String(filter.page));
  if (filter?.limit) params.append("limit", String(filter.limit));

  const queryStr = params.toString() ? `?${params.toString()}` : "";
  const res = await api.get<import("./employeeApi").AccountDeactivationRequest[]>(
    `/api/admin/deactivation-requests${queryStr}`,
  );

  return {
    requests: res.data || [],
    total: (res as any).total ?? (res.data?.length || 0),
    page: (res as any).page ?? 1,
    limit: (res as any).limit ?? 20,
    totalPages: (res as any).totalPages ?? 1,
  };
}

/**
 * Fetch detailed view of a specific deactivation request by ID.
 */
export async function getAdminDeactivationRequestById(
  id: string,
): Promise<import("./employeeApi").AccountDeactivationRequest> {
  const res = await api.get<import("./employeeApi").AccountDeactivationRequest>(
    `/api/admin/deactivation-requests/${encodeURIComponent(id)}`,
  );
  if (!res.data) throw new Error(res.message || "Failed to load request details.");
  return res.data;
}

/**
 * Approves a pending deactivation request.
 * Atomically sets request status = 'APPROVED', target user isActive = false,
 * increments user token_version, revoking all existing sessions, and writes audit logs.
 */
export async function approveAdminDeactivationRequest(
  id: string,
  reviewNotes?: string,
): Promise<ApproveDeactivationResponse> {
  const payload = reviewNotes && reviewNotes.trim() ? { reviewNotes: reviewNotes.trim() } : {};
  const res = await api.post<ApproveDeactivationResponse>(
    `/api/admin/deactivation-requests/${encodeURIComponent(id)}/approve`,
    payload,
  );
  if (!res.data) throw new Error(res.message || "Failed to approve deactivation request.");
  return res.data;
}

/**
 * Rejects a pending deactivation request with required rationale notes (min 5 non-whitespace chars).
 * Leaves target account active and unaffected, sets request status = 'REJECTED', and writes audit log.
 */
export async function rejectAdminDeactivationRequest(
  id: string,
  rejectionReason: string,
): Promise<import("./employeeApi").AccountDeactivationRequest> {
  const payload = { rejectionReason: rejectionReason.trim() };
  const res = await api.post<import("./employeeApi").AccountDeactivationRequest>(
    `/api/admin/deactivation-requests/${encodeURIComponent(id)}/reject`,
    payload,
  );
  if (!res.data) throw new Error(res.message || "Failed to reject deactivation request.");
  return res.data;
}
