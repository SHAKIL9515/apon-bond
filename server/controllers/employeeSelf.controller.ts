import fs from "fs";
import path from "path";
import type { NextFunction, Request, Response } from "express";
import { userRepository } from "../repositories/index.js";
import {
  cleanupOldEmployeeAvatars,
  deleteEmployeeProfilePicture,
  MAX_MULTIPART_IMAGE_PAYLOAD_BYTES,
  parseMultipartRequest,
  resolveEmployeeAvatarPath,
  saveEmployeeProfilePicture,
} from "../services/storage.service.js";

export class EmployeeSelfController {
  /**
   * Helper hook for deleting stored avatar files.
   * Can be observed or mocked during resilience and failure tests.
   */
  async deleteStoredAvatar(userId: string): Promise<boolean> {
    return deleteEmployeeProfilePicture(userId);
  }

  /**
   * POST /api/employee/profile/avatar
   * Uploads or replaces the profile picture for the authenticated employee.
   * Enforces 15 MB limit, Sharp optimization (WebP, max 600x600, quality 82),
   * atomic file writing, safe rollback on database update failure, and
   * safe cleanup of prior avatar files only after success.
   */
  async uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      if (req.user.role !== "EMPLOYEE") {
        res.status(403).json({
          success: false,
          message: "Forbidden: Only staff employees can access this endpoint.",
        });
        return;
      }

      const userId = req.user.id;

      // Ensure employee still exists and is active in database
      const existingUser = await userRepository.findById(userId);
      if (!existingUser || existingUser.role !== "EMPLOYEE") {
        res.status(404).json({
          success: false,
          message: "Employee account not found.",
        });
        return;
      }

      if (existingUser.isActive === false) {
        res.status(403).json({
          success: false,
          message: "Employee account is deactivated.",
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

      const file =
        parsed.files.find((f) => f.fieldname === "avatar" || f.fieldname === "file") ||
        parsed.files[0];

      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          success: false,
          message: "No image file was provided.",
        });
        return;
      }

      let saved;
      try {
        saved = await saveEmployeeProfilePicture(userId, file.buffer);
      } catch (saveErr: any) {
        res.status(400).json({
          success: false,
          message: saveErr.message || "Invalid or unsupported image file.",
        });
        return;
      }

      let updatedUser;
      try {
        updatedUser = await userRepository.updateProfilePicture(userId, saved.publicUrl);
        if (!updatedUser) {
          throw new Error("Failed to update employee profile picture in database.");
        }
      } catch (dbErr: any) {
        // Rollback: delete the newly created file from storage if DB persistence fails
        await fs.promises.unlink(saved.storagePath).catch(() => {});
        throw dbErr;
      }

      // Safe cleanup: delete older avatars for this employee only AFTER DB update succeeds
      await cleanupOldEmployeeAvatars(userId, saved.filename);

      const { passwordHash: _, ...safeUser } = updatedUser;

      res.status(200).json({
        success: true,
        message: "Profile picture uploaded successfully.",
        data: {
          profilePictureUrl: saved.publicUrl,
          user: safeUser,
        },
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
   * DELETE /api/employee/profile/avatar
   * Removes the profile picture for the authenticated employee.
   * Architecture: Database-First with post-commit physical file cleanup.
   * 1. Validates employee is active.
   * 2. Sets profile_picture_url = null in the database.
   * 3. Only after successful DB commit, deletes physical avatar files from storage.
   * 4. Logs any cleanup failure without reverting the DB update.
   */
  async removeAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      if (req.user.role !== "EMPLOYEE") {
        res.status(403).json({
          success: false,
          message: "Forbidden: Only staff employees can access this endpoint.",
        });
        return;
      }

      const userId = req.user.id;

      const existingUser = await userRepository.findById(userId);
      if (!existingUser || existingUser.role !== "EMPLOYEE") {
        res.status(404).json({
          success: false,
          message: "Employee account not found.",
        });
        return;
      }

      if (existingUser.isActive === false) {
        res.status(403).json({
          success: false,
          message: "Employee account is deactivated.",
        });
        return;
      }

      // 1. Database-First: Clear profile_picture_url in database before touching files on disk
      let updatedUser;
      try {
        updatedUser = await userRepository.updateProfilePicture(userId, null);
        if (!updatedUser) {
          res.status(404).json({
            success: false,
            message: "Employee account not found.",
          });
          return;
        }
      } catch (dbErr: any) {
        // If DB update fails, stop immediately: preserve physical file so DB never references a missing file
        throw dbErr;
      }

      // 2. Physical File Cleanup: only after successful DB update
      try {
        const cleaned = await this.deleteStoredAvatar(userId);
        if (!cleaned && existingUser.profilePictureUrl) {
          console.warn(`[AvatarCleanupNotice] Physical avatar file missing or already removed for employee ${userId}`);
        }
      } catch (cleanupErr: any) {
        // Do not revert the successful DB update. Log cleanup failure for asynchronous garbage collection.
        console.error(`[AvatarCleanupFailure] Failed to delete physical avatar files for employee ${userId}:`, cleanupErr.message || cleanupErr);
      }

      const { passwordHash: _, ...safeUser } = updatedUser;

      res.status(200).json({
        success: true,
        message: "Profile picture removed successfully.",
        data: {
          profilePictureUrl: null,
          user: safeUser,
        },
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
   * GET /api/employee/avatar/:userId/:filename
   * Private streaming endpoint for employee avatar photos.
   * Access Policy & Security:
   * - Target user must exist, have role EMPLOYEE, and be active (isActive !== false).
   * - Caller must be:
   *     1. Active Owner Employee (req.user.id === userId && req.user.role === "EMPLOYEE" && caller.isActive !== false)
   *     2. Administrator (req.user.role === "ADMIN", via JWT or verified administrative service key)
   * - All other employees, patients, and nurses: 403 Forbidden.
   * - Unauthenticated: 401 Unauthorized.
   * - Strict DB Binding: Filename must strictly match target Employee's current profilePictureUrl in DB.
   * - Path traversal protected, sets nosniff and private no-cache headers.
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

      // 1. Validate that target user exists in database, is an EMPLOYEE, and is active
      const targetUser = await userRepository.findById(userId);
      if (!targetUser || targetUser.role !== "EMPLOYEE" || targetUser.isActive === false) {
        res.status(404).json({
          success: false,
          message: "Employee profile picture not found.",
        });
        return;
      }

      // 2. Authorization verification
      const user = req.user;
      const isOwner = user.role === "EMPLOYEE" && user.id === userId;
      const isAdmin = user.role === "ADMIN";

      if (!isOwner && !isAdmin) {
        res.status(403).json({
          success: false,
          message: "Forbidden: You are not authorized to view this employee profile picture.",
        });
        return;
      }

      // 3. For Owner Employee, verify that the caller's database account is active (do not trust only JWT claims)
      if (isOwner) {
        const callerUser = await userRepository.findById(user.id);
        if (!callerUser || callerUser.isActive === false) {
          res.status(403).json({
            success: false,
            message: "Forbidden: Your staff account is deactivated.",
          });
          return;
        }
      }

      // 4. Strict DB Binding: Filename must match target Employee's current active avatar in database
      if (!targetUser.profilePictureUrl) {
        res.status(404).json({
          success: false,
          message: "Avatar image not found.",
        });
        return;
      }

      const currentDbFilename = path.basename(targetUser.profilePictureUrl);
      if (filename !== currentDbFilename) {
        res.status(404).json({
          success: false,
          message: "Avatar image not found.",
        });
        return;
      }

      // 5. Path traversal protection & file resolution
      let resolved;
      try {
        resolved = resolveEmployeeAvatarPath(userId, filename);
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
}

export const employeeSelfController = new EmployeeSelfController();
