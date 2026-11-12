import { Router } from "express";
import { bookingController } from "../controllers/booking.controller.js";
import { bookingSchema, validateBody } from "../middleware/validate.js";

export const bookingRoutes = Router();

bookingRoutes.post("/", validateBody(bookingSchema), (req, res, next) => {
  bookingController.create(req, res, next);
});

bookingRoutes.get("/:ref", (req, res, next) => {
  bookingController.getByReference(req, res, next);
});

bookingRoutes.get("/", (req, res, next) => {
  bookingController.list(req, res, next);
});
