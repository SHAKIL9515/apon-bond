import type { NextFunction, Request, Response } from "express";
import { bookingService } from "../services/booking.service.js";
import { userRepository } from "../repositories/index.js";

function maskPatientName(name: string): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1) {
    // Keep first name and mask subsequent names: "Kamal H******"
    return `${parts[0]} ${parts.slice(1).map((p) => p[0] + "*".repeat(Math.max(1, p.length - 1))).join(" ")}`;
  }
  if (name.length <= 2) return name;
  return `${name[0]}${"*".repeat(name.length - 2)}${name[name.length - 1]}`;
}

export class BookingController {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Secure authenticated user context: strictly derive from verified session (req.user).
      // Pass null (not undefined) for unauthenticated guest requests to prevent fallback to body userId/clientId.
      const authenticatedUserId = req.user?.id ? req.user.id : null;
      // Do not trust body userId or clientId from any HTTP request (authenticated or guest)
      const safeBody = { ...req.body, userId: authenticatedUserId };
      delete (safeBody as any).clientId;
      const result = await bookingService.createBooking(safeBody, authenticatedUserId);
      res.status(201).json({
        success: true,
        message: "Care booking request submitted successfully",
        data: result.booking,
        notice: result.notice,
      });
    } catch (error) {
      next(error);
    }
  }

  async getByReference(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRef = Array.isArray(req.params.ref) ? req.params.ref[0] : req.params.ref;
      if (!rawRef || rawRef.trim().length === 0) {
        res.status(400).json({ success: false, message: "Booking reference code is required." });
        return;
      }

      const ref = rawRef.trim().toUpperCase();

      // Normalize & validate reference format (alphanumeric with hyphens, 6 to 32 characters)
      const refRegex = /^[A-Z0-9-]{6,32}$/;
      if (!refRegex.test(ref)) {
        res.status(400).json({
          success: false,
          message: "Invalid booking reference format. Please enter a valid code (e.g. AB-2026-3149).",
        });
        return;
      }

      const booking = await bookingService.getBookingByReference(ref);
      if (!booking) {
        res.status(404).json({
          success: false,
          message: `Booking reference "${ref}" was not found. Please verify the code and try again.`,
        });
        return;
      }

      // Security requirement: Sanitize response projection
      // Never expose internal database IDs (id, userId, assignedNurseId) or sensitive account details
      // Appropriately mask patient name (e.g. "Kamal H******")
      const maskedPatientName = maskPatientName(booking.patientName);

      const sanitizedTracking = {
        referenceCode: booking.referenceCode,
        patientName: maskedPatientName,
        serviceTitle: booking.serviceTitle,
        preferredDate: booking.preferredDate,
        area: booking.area,
        status: booking.status,
        assignedNurseName: booking.assignedNurseName || null,
        createdAt: booking.createdAt,
      };

      res.status(200).json({
        success: true,
        data: sanitizedTracking,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required to view your bookings.",
        });
        return;
      }

      let bookings: any[];
      if (req.user.role === "NURSE") {
        bookings = await bookingService.getBookingsByNurseId(req.user.id);
      } else {
        bookings = await bookingService.getBookingsByUserId(req.user.id);
      }
      res.status(200).json({
        success: true,
        data: bookings,
      });
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bookings = await bookingService.getAllBookings();
      res.status(200).json({
        success: true,
        data: bookings,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelMyBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required to cancel a booking.",
        });
        return;
      }

      const bookingId = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
      const reason = req.body?.reason;
      const userIdentifier = req.user.phone || req.user.email || req.user.id;

      const cancelledBooking = await bookingService.cancelBookingByPatient(
        bookingId,
        req.user.id,
        reason,
        userIdentifier,
      );

      res.status(200).json({
        success: true,
        message: "Care booking request cancelled successfully.",
        data: cancelledBooking,
      });
    } catch (error: any) {
      if (error.status) {
        res.status(error.status).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  }

  /**
   * POST /api/bookings/:bookingId/link-client
   * Links an unassigned guest booking to a registered Client account.
   * Authorized for ADMIN or EMPLOYEE with bookings:write permission.
   * Actor identity is strictly derived from trusted session context (req.user).
   */
  async linkGuestBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const rawBookingId = req.params.bookingId || req.params.id;
      const bookingId = Array.isArray(rawBookingId) ? rawBookingId[0] : rawBookingId;
      if (!bookingId || bookingId.trim().length === 0) {
        res.status(400).json({
          success: false,
          message: "Booking ID is required.",
        });
        return;
      }

      // Look up actor in database to retrieve verified full name for audit logging
      const actorUser = await userRepository.findById(req.user.id);
      const actorFullName =
        actorUser?.fullName ||
        (req.user.role === "ADMIN" ? "System Administrator" : "Apon Bond Staff");

      const result = await bookingService.linkGuestBookingToClient({
        bookingId: bookingId.trim(),
        clientId: req.body.clientId,
        careRecipientId: req.body.careRecipientId,
        newCareRecipient: req.body.newCareRecipient,
        referenceCodeVerified: req.body.referenceCodeVerified,
        verificationMethod: req.body.verificationMethod,
        reason: req.body.reason,
        actor: {
          id: req.user.id,
          fullName: actorFullName,
          role: req.user.role,
          permissions: req.user.permissions as any,
        },
      });

      res.status(200).json({
        success: true,
        message: "Guest booking successfully linked to client account.",
        data: result,
      });
    } catch (error: any) {
      if (typeof error.status === "number") {
        res.status(error.status).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  }
}

export const bookingController = new BookingController();
