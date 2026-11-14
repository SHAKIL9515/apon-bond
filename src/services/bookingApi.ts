import { request } from "./api";

export interface CreateBookingInput {
  userId?: string | null;
  careRecipientId?: string | null;
  patientName?: string;
  patientPhone?: string;
  serviceId?: string | null;
  serviceTitle: string;
  preferredDate: string;
  area: string;
}

export interface Booking {
  id: string;
  userId?: string | null;
  careRecipientId?: string | null;
  referenceCode: string;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  serviceId?: string | null;
  servicePrice?: number | null;
  pricingUnit?: string | null;
  preferredDate: string;
  area: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  assignedNurseId?: string | null;
  assignedNurseName?: string | null;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  careNotes?: string | null;
  updatedBy?: string | null;
  updatedAt?: string;
  createdAt: string;
}

export async function submitBooking(
  input: CreateBookingInput,
): Promise<{ booking: Booking; message: string; notice?: string }> {
  const res = await request<Booking>("/api/bookings", {
    method: "POST",
    body: JSON.stringify(input),
  });

  if (!res.data) {
    throw new Error(res.message || "Failed to create care booking.");
  }

  return {
    booking: res.data,
    message: res.message || "Care booking request submitted successfully",
    notice: res.notice,
  };
}

export interface TrackedBooking {
  referenceCode: string;
  patientName: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  assignedNurseName?: string | null;
  createdAt: string;
}

export async function lookupBooking(referenceCode: string): Promise<TrackedBooking | null> {
  const normalized = referenceCode.trim().toUpperCase();
  const res = await request<TrackedBooking>(`/api/bookings/${encodeURIComponent(normalized)}`);
  return res.data || null;
}

export async function trackBooking(referenceCode: string): Promise<TrackedBooking> {
  const normalized = referenceCode.trim().toUpperCase();
  const res = await request<TrackedBooking>(`/api/bookings/${encodeURIComponent(normalized)}`);
  if (!res.data) {
    throw new Error(res.message || `Booking reference "${normalized}" was not found.`);
  }
  return res.data;
}

export async function getMyBookings(): Promise<Booking[]> {
  const res = await request<Booking[]>("/api/bookings/my-bookings", {
    method: "GET",
  });
  return res.data || [];
}

export async function cancelPatientBooking(
  bookingId: string,
  reason?: string,
): Promise<{ booking: Booking; message: string }> {
  const res = await request<Booking>(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });

  if (!res.data) {
    throw new Error(res.message || "Failed to cancel care booking.");
  }

  return {
    booking: res.data,
    message: res.message || "Care booking request cancelled successfully.",
  };
}
