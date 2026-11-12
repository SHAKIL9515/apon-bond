import { Router } from "express";
import { contactController } from "../controllers/contact.controller.js";
import { requirePermission } from "../middleware/auth.js";
import { contactSchema, validateBody } from "../middleware/validate.js";

export const contactRoutes = Router();

contactRoutes.post("/", validateBody(contactSchema), (req, res, next) => {
  contactController.submit(req, res, next);
});

contactRoutes.get("/", requirePermission("messages:read"), (req, res, next) => {
  contactController.list(req, res, next);
});
