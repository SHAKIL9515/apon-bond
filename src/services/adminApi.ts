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
  | "nurses:read"
  | "nurses:write";

export interface AdminEmployee {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  role: "EMPLOYEE";
  isActive: boolean;
  permissions: Permission[];
  createdAt: string;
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
  fullName: string;
  phone: string;
  email?: string;
  role: string;
  createdAt: string;
}

export async function getAdminStats(): Promise<AdminStats> {
  const res = await api.get<AdminStats>("/api/admin/stats");
  if (!res.data) throw new Error(res.message || "Failed to fetch admin stats.");
  return res.data;
}

export async function getAdminBookings(status?: string, q?: string): Promise<Booking[]> {
  const params: Record<string, string> = {};
  if (status && status !== "ALL") params.status = status;
  if (q && q.trim()) params.q = q.trim();

  const queryStr = new URLSearchParams(params).toString();
  const url = queryStr ? `/api/admin/bookings?${queryStr}` : "/api/admin/bookings";
  const res = await api.get<Booking[]>(url);
  return res.data || [];
}

export async function updateAdminBookingStatus(
  id: string,
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
  assignedNurseName?: string,
): Promise<Booking> {
  const res = await api.patch<Booking>(`/api/admin/bookings/${id}/status`, {
    status,
    assignedNurseName,
  });
  if (!res.data) throw new Error(res.message || "Failed to update booking status.");
  return res.data;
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

export async function getPermissionCatalogue(): Promise<Permission[]> {
  const res = await api.get<Permission[]>("/api/admin/employees/catalogue");
  return res.data || [];
}
