import { Router } from "express";
import { clientController } from "../controllers/client.controller.js";
import { requireAuth, requireAvatarAuth, requireRole } from "../middleware/auth.js";
import {
  createCareRecipientSchema,
  updateCareRecipientSchema,
  updateClientProfileSchema,
  validateBody,
} from "../middleware/validate.js";

export const clientRoutes = Router();

// Private streaming endpoint for client avatar photos (requires JWT/admin auth; checked for owner, admin, or authorized employee)
clientRoutes.get("/avatar/:userId/:filename", requireAvatarAuth, (req, res, next) =>
  clientController.getAvatar(req, res, next),
);

// All subsequent client endpoints require an authenticated user with role PATIENT (Client)
clientRoutes.use(requireAuth, requireRole("PATIENT"));

// A. Client Profile APIs
clientRoutes.get("/profile", (req, res, next) => clientController.getProfile(req, res, next));
clientRoutes.patch("/profile", validateBody(updateClientProfileSchema), (req, res, next) =>
  clientController.updateProfile(req, res, next),
);
clientRoutes.post("/profile/avatar", (req, res, next) =>
  clientController.uploadProfilePicture(req, res, next),
);
clientRoutes.delete("/profile/avatar", (req, res, next) =>
  clientController.removeProfilePicture(req, res, next),
);

// B. Care Recipient APIs
clientRoutes.post("/care-recipients", validateBody(createCareRecipientSchema), (req, res, next) =>
  clientController.createCareRecipient(req, res, next),
);
clientRoutes.get("/care-recipients", (req, res, next) =>
  clientController.listCareRecipients(req, res, next),
);
clientRoutes.get("/care-recipients/:id", (req, res, next) =>
  clientController.getCareRecipientById(req, res, next),
);
clientRoutes.patch(
  "/care-recipients/:id",
  validateBody(updateCareRecipientSchema),
  (req, res, next) => clientController.updateCareRecipient(req, res, next),
);
clientRoutes.put(
  "/care-recipients/:id",
  validateBody(updateCareRecipientSchema),
  (req, res, next) => clientController.updateCareRecipient(req, res, next),
);
clientRoutes.delete("/care-recipients/:id", (req, res, next) =>
  clientController.deleteCareRecipient(req, res, next),
);
