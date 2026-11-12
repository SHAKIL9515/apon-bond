import { request } from "./api";

export interface CreateBookingInput {
  userId?: string | null;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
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

export async function lookupBooking(referenceCode: string): Promise<Booking | null> {
  const res = await request<Booking>(`/api/bookings/${encodeURIComponent(referenceCode)}`);
  return res.data || null;
}

export async function getMyBookings(): Promise<Booking[]> {
  const res = await request<Booking[]>("/api/bookings/my-bookings", {
    method: "GET",
  });
  return res.data || [];
}
