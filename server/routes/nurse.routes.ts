import { Router } from "express";
import { nurseController } from "../controllers/nurse.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

export const nurseRoutes = Router();

/**
 * Public Nurse Directory: GET /api/nurses
 * Accessible to all visitors without authentication.
 * Returns only Admin-approved and active nurses with strictly public profile fields.
 */
nurseRoutes.get("/nurses", (req, res, next) => {
  nurseController.getPublicNurses(req, res, next);
});

/**
 * Nurse Application Status & Profile: GET /api/nurse/profile/me
 * Protected: Requires authenticated user with role NURSE or ADMIN.
 */
nurseRoutes.get("/nurse/profile/me", requireAuth, requireRole("NURSE", "ADMIN"), (req, res, next) => {
  nurseController.getMyProfile(req, res, next);
});

/**
 * Submit / Resubmit Application Profile: POST /api/nurse/profile
 * Protected: Requires authenticated user with role NURSE.
 */
nurseRoutes.post("/nurse/profile", requireAuth, requireRole("NURSE"), (req, res, next) => {
  nurseController.submitProfile(req, res, next);
});

/**
 * Upload Document: POST /api/nurse/documents/upload
 * Protected: Requires authenticated user with role NURSE.
 */
nurseRoutes.post("/nurse/documents/upload", requireAuth, requireRole("NURSE"), (req, res, next) => {
  nurseController.uploadDocument(req, res, next);
});

/**
 * View / Stream Protected Document: GET /api/nurse/documents/:documentId
 * Protected: Requires authenticated user (Nurse owner, Admin, or authorized Staff).
 */
nurseRoutes.get("/nurse/documents/:documentId", requireAuth, (req, res, next) => {
  nurseController.getDocument(req, res, next);
});

/**
 * Delete Document: DELETE /api/nurse/documents/:documentId
 * Protected: Requires authenticated user with role NURSE.
 */
nurseRoutes.delete("/nurse/documents/:documentId", requireAuth, requireRole("NURSE"), (req, res, next) => {
  nurseController.deleteDocument(req, res, next);
});
