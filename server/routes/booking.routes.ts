import { Router } from "express";
import { bookingController } from "../controllers/booking.controller.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { trackingRateLimiter } from "../middleware/rateLimit.js";
import { bookingSchema, validateBody } from "../middleware/validate.js";

export const bookingRoutes = Router();

bookingRoutes.post("/", validateBody(bookingSchema), (req, res, next) => {
  bookingController.create(req, res, next);
});

bookingRoutes.get("/my-bookings", requireAuth, (req, res, next) => {
  bookingController.getMyBookings(req, res, next);
});

bookingRoutes.patch("/:id/cancel", requireAuth, (req, res, next) => {
  bookingController.cancelMyBooking(req, res, next);
});

bookingRoutes.post("/:id/cancel", requireAuth, (req, res, next) => {
  bookingController.cancelMyBooking(req, res, next);
});

bookingRoutes.get("/:ref", trackingRateLimiter, (req, res, next) => {
  bookingController.getByReference(req, res, next);
});

bookingRoutes.get("/", requirePermission("bookings:read"), (req, res, next) => {
  bookingController.list(req, res, next);
});
