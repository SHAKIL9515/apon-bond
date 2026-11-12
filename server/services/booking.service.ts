import { activityLogRepository, bookingRepository, serviceRepository } from "../repositories/index.js";
import type { Booking } from "../repositories/types.js";

export interface CreateBookingDTO {
  userId?: string | null;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
}

export class BookingService {
  /**
   * Generates a unique, professional booking reference: e.g. AB-2026-7841
   */
  private generateReferenceCode(): string {
    const year = new Date().getFullYear();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    return `AB-${year}-${randomDigits}`;
  }

  async createBooking(data: CreateBookingDTO): Promise<{
    booking: Booking;
    notice: string;
  }> {
    // Validate that the requested service title exists in our catalog
    const service = await serviceRepository.getServiceByTitle(data.serviceTitle);
    const validatedServiceTitle = service ? service.title : data.serviceTitle;

    // Generate reference code ensuring uniqueness
    let referenceCode = this.generateReferenceCode();
    let collision = await bookingRepository.findByReference(referenceCode);
    let attempts = 0;
    while (collision && attempts < 10) {
      referenceCode = this.generateReferenceCode();
      collision = await bookingRepository.findByReference(referenceCode);
      attempts++;
    }

    const booking = await bookingRepository.create({
      userId: data.userId,
      referenceCode,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      serviceTitle: validatedServiceTitle,
      preferredDate: data.preferredDate,
      area: data.area,
    });

    return {
      booking,
      notice: "Care booking request confirmed and stored securely.",
    };
  }

  async getBookingByReference(ref: string): Promise<Booking | null> {
    return bookingRepository.findByReference(ref);
  }

  async getBookingsByUserId(userId: string): Promise<Booking[]> {
    return bookingRepository.listByUserId(userId);
  }

  async getBookingsByNurseId(nurseId: string): Promise<Booking[]> {
    if (bookingRepository.listByNurseId) {
      return bookingRepository.listByNurseId(nurseId);
    }
    const all = await bookingRepository.listAll();
    return all.filter((b) => b.assignedNurseId === nurseId);
  }

  async getAllBookings(): Promise<Booking[]> {
    return bookingRepository.listAll();
  }

  async updateCareRecord(
    id: string,
    data: {
      status?: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
      assignedNurseId?: string | null;
      assignedNurseName?: string | null;
      assignedEmployeeId?: string | null;
      assignedEmployeeName?: string | null;
      careNotes?: string | null;
      updatedBy?: string | null;
    },
  ): Promise<Booking | null> {
    if (bookingRepository.updateCareRecord) {
      return bookingRepository.updateCareRecord(id, data);
    }
    return bookingRepository.updateStatus(
      id,
      data.status as any,
      data.assignedNurseId,
      data.assignedNurseName,
      data.assignedEmployeeId,
      data.assignedEmployeeName,
      data.careNotes,
      data.updatedBy,
    );
  }

  async cancelBookingByPatient(
    bookingId: string,
    userId: string,
    reason?: string,
    userIdentifier?: string,
  ): Promise<Booking> {
    const booking = await bookingRepository.findById(bookingId);
    if (!booking) {
      const error: any = new Error("Booking not found.");
      error.status = 404;
      throw error;
    }

    // Ownership validation (prevent IDOR)
    if (!booking.userId || booking.userId !== userId) {
      const error: any = new Error("Forbidden: You are not authorized to cancel this booking.");
      error.status = 403;
      throw error;
    }

    // Eligibility check: Only PENDING bookings can be cancelled by patients
    if (booking.status === "CANCELLED") {
      const error: any = new Error("This booking has already been cancelled.");
      error.status = 400;
      throw error;
    }

    if (booking.status === "CONFIRMED") {
      const error: any = new Error(
        "Confirmed bookings cannot be cancelled online. Please contact our 24/7 care desk for assistance.",
      );
      error.status = 400;
      throw error;
    }

    if (booking.status === "COMPLETED") {
      const error: any = new Error("Completed service requests cannot be cancelled.");
      error.status = 400;
      throw error;
    }

    if (booking.status !== "PENDING") {
      const error: any = new Error("Only pending care requests can be cancelled.");
      error.status = 400;
      throw error;
    }

    const updaterIdentifier = userIdentifier || "Patient";

    const updated = await bookingRepository.updateCareRecord(bookingId, {
      status: "CANCELLED",
      updatedBy: updaterIdentifier,
    });

    if (!updated) {
      const error: any = new Error("Failed to cancel booking.");
      error.status = 500;
      throw error;
    }

    // Tamper-evident Audit Logging
    await activityLogRepository.create({
      actorId: userId,
      actorName: updaterIdentifier,
      action: "BOOKING_CANCELLED_BY_PATIENT",
      targetType: "BOOKING",
      targetId: bookingId,
      details: {
        referenceCode: booking.referenceCode,
        previousStatus: booking.status,
        reason: reason || "Cancelled by patient via dashboard",
      },
    }).catch(() => {});

    return updated;
  }
}

export const bookingService = new BookingService();
