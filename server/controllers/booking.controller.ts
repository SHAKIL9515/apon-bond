import type { NextFunction, Request, Response } from "express";
import { bookingService } from "../services/booking.service.js";

export class BookingController {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await bookingService.createBooking(req.body);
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
      const ref = Array.isArray(req.params.ref) ? req.params.ref[0] : req.params.ref;
      if (!ref) {
        res.status(400).json({ success: false, message: "Reference is required" });
        return;
      }
      const booking = await bookingService.getBookingByReference(ref);
      if (!booking) {
        res.status(404).json({
          success: false,
          message: `Booking reference "${ref}" was not found.`,
        });
        return;
      }
      res.status(200).json({
        success: true,
        data: booking,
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

      const bookings = await bookingService.getBookingsByUserId(req.user.id);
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
}

export const bookingController = new BookingController();
