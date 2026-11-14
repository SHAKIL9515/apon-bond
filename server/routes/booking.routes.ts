import { Router } from "express";
import { bookingController } from "../controllers/booking.controller.js";
import { optionalAuth, requireAuth, requirePermission } from "../middleware/auth.js";
import { trackingRateLimiter } from "../middleware/rateLimit.js";
import { bookingSchema, linkGuestBookingSchema, validateBody } from "../middleware/validate.js";

export const bookingRoutes = Router();

bookingRoutes.post("/", optionalAuth, validateBody(bookingSchema), (req, res, next) => {
  bookingController.create(req, res, next);
});

// Guest booking linking (requires bookings:write permission - accessible by ADMIN or EMPLOYEE with bookings:write)
bookingRoutes.post(
  "/:bookingId/link-client",
  requirePermission("bookings:write"),
  validateBody(linkGuestBookingSchema),
  (req, res, next) => {
    bookingController.linkGuestBooking(req, res, next);
  },
);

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
