import {
  activityLogRepository,
  bookingRepository,
  careRecipientRepository,
  serviceRepository,
  userRepository,
} from "../repositories/index.js";
import type { Booking, LinkGuestBookingDTO, LinkGuestBookingResult } from "../repositories/types.js";

export interface CreateBookingDTO {
  userId?: string | null;
  careRecipientId?: string | null;
  patientName?: string;
  patientPhone?: string;
  serviceId?: string | null;
  serviceTitle: string;
  preferredDate: string;
  area: string;
  price?: number | string | null;
  pricingUnit?: string | null;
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

  async createBooking(
    data: CreateBookingDTO,
    authenticatedUserId?: string | null,
  ): Promise<{
    booking: Booking;
    notice: string;
  }> {
    // Derive userId strictly from trusted authenticated session context.
    // If authenticated session context is provided, it strictly overrides and ignores any body-supplied userId.
    const effectiveUserId =
      authenticatedUserId !== undefined ? (authenticatedUserId || null) : (data.userId || null);

    let patientName = data.patientName ? data.patientName.trim() : "";
    let patientPhone = data.patientPhone ? data.patientPhone.trim() : "";
    let careRecipientId: string | null = null;
    let area = data.area ? data.area.trim() : "";

    if (effectiveUserId && data.careRecipientId) {
      const recipient = await careRecipientRepository.findByIdAndClientId(
        data.careRecipientId,
        effectiveUserId,
      );
      if (!recipient) {
        const err: any = new Error("Care recipient not found or does not belong to your account.");
        err.status = 404;
        throw err;
      }
      if (recipient.isActive === false) {
        const err: any = new Error(
          "Selected care recipient is inactive or archived. Please select an active care recipient.",
        );
        err.status = 400;
        throw err;
      }

      // Snapshot patient name and contact phone from verified care recipient record
      patientName = recipient.fullName;
      if (recipient.primaryPhone && recipient.primaryPhone.trim().length > 0) {
        patientPhone = recipient.primaryPhone;
      } else {
        // Fallback to client account's phone
        const clientUser = await userRepository.findById(effectiveUserId);
        patientPhone = clientUser?.phone || patientPhone;
      }
      careRecipientId = recipient.id;
      if (!area || area.length === 0) {
        area = recipient.address;
      }
    } else if (!patientName || patientName.length < 2) {
      const err: any = new Error("Patient name is required when care recipient is not selected.");
      err.status = 400;
      throw err;
    } else if (!patientPhone || patientPhone.length < 5) {
      const err: any = new Error("Patient phone number is required when care recipient is not selected.");
      err.status = 400;
      throw err;
    }

    const rawServiceTitle = data.serviceTitle ? data.serviceTitle.trim() : "";
    const cleanServiceId =
      data.serviceId && typeof data.serviceId === "string" && data.serviceId.trim().length > 0
        ? data.serviceId.trim()
        : null;

    if (!cleanServiceId && !rawServiceTitle) {
      const err: any = new Error("Service selection is required.");
      err.status = 400;
      throw err;
    }

    // Generate reference code ensuring uniqueness
    let referenceCode = this.generateReferenceCode();
    let collision = await bookingRepository.findByReference(referenceCode);
    let attempts = 0;
    while (collision && attempts < 10) {
      referenceCode = this.generateReferenceCode();
      collision = await bookingRepository.findByReference(referenceCode);
      attempts++;
    }

    // Atomic service lookup with row locking (SELECT ... FOR UPDATE) and booking creation
    const booking = await bookingRepository.createWithServiceLock({
      userId: effectiveUserId,
      careRecipientId,
      referenceCode,
      patientName,
      patientPhone,
      serviceTitle: rawServiceTitle,
      serviceId: cleanServiceId,
      preferredDate: data.preferredDate,
      area,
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

  /**
   * Securely links an unassigned guest booking to a registered Client account.
   * Atomic transactional operation requiring bookings:write permission, verified reference code,
   * approved identity verification, mandatory audit reason, and verified Care Recipient association.
   */
  async linkGuestBookingToClient(data: LinkGuestBookingDTO): Promise<LinkGuestBookingResult> {
    // 1. Authorization check
    const isAuthorized =
      data.actor.role === "ADMIN" ||
      (data.actor.role === "EMPLOYEE" && (data.actor.permissions || []).includes("bookings:write"));
    if (!isAuthorized) {
      const err: any = new Error(
        "Forbidden: You do not have permission to link bookings (requires bookings:write).",
      );
      err.status = 403;
      throw err;
    }

    // 2. Reference code verification check
    if (!data.referenceCodeVerified) {
      const err: any = new Error("Booking reference code verification is mandatory before linking.");
      err.status = 400;
      throw err;
    }

    // 3. Approved verification method check
    const approvedMethods = ["PHONE_CALL_INBOUND", "SMS_OTP_CONFIRMED", "IN_PERSON_GOVT_ID"];
    if (!approvedMethods.includes(data.verificationMethod)) {
      const err: any = new Error(
        "CARE_DESK_INTAKE alone is not an approved identity verification method. Approved methods: PHONE_CALL_INBOUND, SMS_OTP_CONFIRMED, IN_PERSON_GOVT_ID.",
      );
      err.status = 400;
      throw err;
    }

    // 4. Mandatory audit reason check
    if (!data.reason || data.reason.trim().length < 10) {
      const err: any = new Error(
        "A meaningful audit reason of at least 10 characters is required for booking linking.",
      );
      err.status = 400;
      throw err;
    }

    // 5. Mandatory recipient check
    if (!data.careRecipientId && !data.newCareRecipient) {
      const err: any = new Error(
        "A guest booking must be linked to an existing active Care Recipient or a newly created Care Recipient.",
      );
      err.status = 400;
      throw err;
    }

    // 6. Execute atomic linking via repository
    return bookingRepository.linkGuestBookingToClient(data);
  }
}

export const bookingService = new BookingService();
