import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import { permissionRepository, userRepository } from "../repositories/index.js";
import { careRecipientService } from "../services/careRecipient.service.js";
import { clientProfileService } from "../services/clientProfile.service.js";
import {
  deleteClientProfilePicture,
  parseMultipartRequest,
  resolveClientAvatarPath,
  saveClientProfilePicture,
  MAX_MULTIPART_IMAGE_PAYLOAD_BYTES,
} from "../services/storage.service.js";

export class ClientController {
  /**
   * GET /api/client/profile
   * Retrieves profile for the authenticated client.
   * Client ID is strictly determined from the authenticated server session.
   */
  async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const profile = await clientProfileService.getClientProfile(req.user.id);
      res.status(200).json({
        success: true,
        data: profile,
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

  /**
   * PATCH /api/client/profile
   * Updates permitted profile fields (address, emergency contact) for the authenticated client.
   * Immutable system fields (role, uniqueId, isActive, passwordHash) cannot be modified.
   */
  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const updated = await clientProfileService.updateClientProfile(req.user.id, req.body);
      res.status(200).json({
        success: true,
        message: "Client profile updated successfully.",
        data: updated,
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

  /**
   * POST /api/client/profile/avatar
   * Uploads and saves a profile picture for the authenticated client.
   * Client identity is strictly derived from req.user.id.
   * Enforces 15 MB size limit, magic bytes check for JPEG, PNG, WebP.
   */
  async uploadProfilePicture(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      let parsed;
      try {
        parsed = await parseMultipartRequest(req, MAX_MULTIPART_IMAGE_PAYLOAD_BYTES);
      } catch (parseErr: any) {
        res.status(400).json({
          success: false,
          message: parseErr.message || "Failed to parse uploaded form data.",
        });
        return;
      }

      const file = parsed.files.find((f) => f.fieldname === "avatar" || f.fieldname === "file") || parsed.files[0];
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          success: false,
          message: "No image file was provided.",
        });
        return;
      }

      let saved;
      try {
        saved = await saveClientProfilePicture(req.user.id, file.buffer);
      } catch (saveErr: any) {
        res.status(400).json({
          success: false,
          message: saveErr.message || "Invalid or unsupported image file.",
        });
        return;
      }

      const updated = await clientProfileService.updateProfilePicture(req.user.id, saved.publicUrl);
      res.status(200).json({
        success: true,
        message: "Profile picture uploaded successfully.",
        data: updated,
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

  /**
   * DELETE /api/client/profile/avatar
   * Removes the profile picture for the authenticated client.
   */
  async removeProfilePicture(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      await deleteClientProfilePicture(req.user.id);
      const updated = await clientProfileService.updateProfilePicture(req.user.id, null);

      res.status(200).json({
        success: true,
        message: "Profile picture removed successfully.",
        data: updated,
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

  /**
   * GET /api/client/avatar/:userId/:filename
   * Private streaming endpoint for client avatar photos.
   * Access Policy:
   * - Owning Client (req.user.id === userId && req.user.role === "PATIENT")
   * - Admin (req.user.role === "ADMIN")
   * - Active Employee with "patients:read" permission (req.user.role === "EMPLOYEE")
   * - All other authenticated users: 403 Forbidden.
   * - Unauthenticated users: 401 Unauthorized.
   * Path traversal protected, sets nosniff and private no-store cache headers.
   */
  async getAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required: Please log in to view this profile picture.",
        });
        return;
      }

      const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
      const filename = Array.isArray(req.params.filename) ? req.params.filename[0] : req.params.filename;

      if (!userId || !filename) {
        res.status(400).json({
          success: false,
          message: "User ID and avatar filename are required.",
        });
        return;
      }

      // Authorization verification
      const user = req.user;
      const isOwner = user.role === "PATIENT" && user.id === userId;
      const isAdmin = user.role === "ADMIN";
      let isAuthorizedEmployee = false;

      if (user.role === "EMPLOYEE") {
        const dbUser = await userRepository.findById(user.id);
        if (dbUser && dbUser.isActive !== false) {
          const permissions = await permissionRepository.getUserPermissions(user.id);
          if (permissions.includes("patients:read")) {
            isAuthorizedEmployee = true;
          }
        }
      }

      if (!isOwner && !isAdmin && !isAuthorizedEmployee) {
        res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to view this profile picture.",
        });
        return;
      }

      let resolved;
      try {
        resolved = resolveClientAvatarPath(userId, filename);
      } catch (err: any) {
        res.status(403).json({
          success: false,
          message: err.message || "Invalid avatar path.",
        });
        return;
      }

      if (!fs.existsSync(resolved.filePath)) {
        res.status(404).json({
          success: false,
          message: "Avatar image not found.",
        });
        return;
      }

      res.setHeader("Content-Type", resolved.mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
      res.setHeader("Pragma", "no-cache");

      const stream = fs.createReadStream(resolved.filePath);
      stream.on("error", (err) => next(err));
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/client/care-recipients
   * Creates a new Care Recipient owned by the authenticated client.
   * Body payload is validated by createCareRecipientSchema.
   */
  async createCareRecipient(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const created = await careRecipientService.createCareRecipient(req.user.id, req.body);
      res.status(201).json({
        success: true,
        message: "Care recipient profile created successfully.",
        data: created,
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

  /**
   * GET /api/client/care-recipients
   * Lists care recipients for the authenticated client.
   * Defaults to active recipients only; includeInactive=true returns all.
   */
  async listCareRecipients(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const includeInactive = req.query.includeInactive === "true";
      const list = includeInactive
        ? await careRecipientService.listMyCareRecipients(req.user.id)
        : await careRecipientService.listMyActiveCareRecipients(req.user.id);
      res.status(200).json({
        success: true,
        data: list,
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

  /**
   * GET /api/client/care-recipients/:id
   * Retrieves single care recipient by ID.
   * Enforces client-level data isolation.
   */
  async getCareRecipientById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const recipientId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const recipient = await careRecipientService.getCareRecipientById(req.user.id, recipientId);
      res.status(200).json({
        success: true,
        data: recipient,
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

  /**
   * PATCH /api/client/care-recipients/:id
   * PUT /api/client/care-recipients/:id
   * Updates care recipient profile.
   * Enforces client-level data isolation and DOB/age mutual exclusivity.
   */
  async updateCareRecipient(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const recipientId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const updated = await careRecipientService.updateCareRecipient(
        req.user.id,
        recipientId,
        req.body,
      );
      res.status(200).json({
        success: true,
        message: "Care recipient profile updated successfully.",
        data: updated,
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

  /**
   * DELETE /api/client/care-recipients/:id
   * Soft-deletes a care recipient (sets is_active = false).
   * Enforces client-level data isolation.
   */
  async deleteCareRecipient(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const recipientId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      await careRecipientService.softDeleteCareRecipient(req.user.id, recipientId);
      res.status(200).json({
        success: true,
        message: "Care recipient deactivated successfully.",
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

export const clientController = new ClientController();
