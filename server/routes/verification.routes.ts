import { Router } from "express";
import { verificationController } from "../controllers/verification.controller.js";

export const verificationRoutes = Router();

// Public Identity Verification: GET /api/verify/:uniqueId
verificationRoutes.get("/verify/:uniqueId", (req, res, next) => {
  verificationController.verifyIdentity(req, res, next);
});

// Physical ID Card Data: GET /api/identity/card-data/:uniqueId
verificationRoutes.get("/identity/card-data/:uniqueId", (req, res, next) => {
  verificationController.getIdCardData(req, res, next);
});
