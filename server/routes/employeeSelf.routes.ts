import { Router } from "express";
import { employeeSelfController } from "../controllers/employeeSelf.controller.js";
import { deactivationRequestController } from "../controllers/deactivationRequest.controller.js";
import { requireAuth, requireAvatarAuth, requireRole } from "../middleware/auth.js";
import {
  createDeactivationRequestSchema,
  listDeactivationRequestsQuerySchema,
  validateBody,
  validateQuery,
} from "../middleware/validate.js";

export const employeeSelfRoutes = Router();

// Private streaming endpoint for employee avatar photos (requires JWT/admin auth; strictly Owner or Admin)
employeeSelfRoutes.get("/avatar/:userId/:filename", requireAvatarAuth, (req, res, next) => {
  employeeSelfController.getAvatar(req, res, next);
});

// All subsequent self-service employee endpoints strictly require an authenticated EMPLOYEE
employeeSelfRoutes.use(requireAuth, requireRole("EMPLOYEE"));

// Upload or replace employee profile avatar
employeeSelfRoutes.post("/profile/avatar", (req, res, next) => {
  employeeSelfController.uploadAvatar(req, res, next);
});

// Remove employee profile avatar
employeeSelfRoutes.delete("/profile/avatar", (req, res, next) => {
  employeeSelfController.removeAvatar(req, res, next);
});

// ============================================================================
// Account Deactivation Requests (Module 3 Step 4.3)
// ============================================================================

// Submit a deactivation request for a Client or Nurse
employeeSelfRoutes.post(
  "/deactivation-requests",
  validateBody(createDeactivationRequestSchema),
  (req, res, next) => {
    deactivationRequestController.createRequest(req, res, next);
  },
);

// List deactivation requests created by the authenticated employee
employeeSelfRoutes.get(
  "/deactivation-requests",
  validateQuery(listDeactivationRequestsQuerySchema),
  (req, res, next) => {
    deactivationRequestController.listMyRequests(req, res, next);
  },
);

// Cancel own pending deactivation request
employeeSelfRoutes.delete("/deactivation-requests/:id", (req, res, next) => {
  deactivationRequestController.cancelMyRequest(req, res, next);
});
