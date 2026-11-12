import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import { activityLogRepository, nurseProfileRepository, permissionRepository } from "../repositories/index.js";
import { calculateAgeFromDob, type NurseDocumentCategory } from "../repositories/types.js";
import {
  deleteDocumentFile,
  parseMultipartRequest,
  resolveDocumentPath,
  saveDocumentToPrivateStorage,
  validateDocumentFile,
} from "../services/storage.service.js";

const VALID_BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export class NurseController {
  /**
   * Public Nurse Directory: GET /api/nurses
   * Returns ONLY approved, active nurses with strictly the 6 public profile fields:
   * id, fullName, photoUrl, age, gender, education, experience.
   * Never exposes private data (NID, addresses, phone, documents, BNMC, etc.).
   */
  async getPublicNurses(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const nurses = await nurseProfileRepository.listApproved();
      res.status(200).json({
        success: true,
        data: nurses,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Nurse Application Status & Profile: GET /api/nurse/profile/me
   * Requires authenticated user with role NURSE (or ADMIN).
   * Returns application status, all profile fields, child educations,
   * experiences, and document records.
   */
  async getMyProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const profile = await nurseProfileRepository.findByUserId(userId);
      if (!profile) {
        res.status(200).json({
          success: true,
          data: {
            status: "NOT_SUBMITTED",
          },
        });
        return;
      }

      // Add download URLs to attached documents
      const docsWithUrls = (profile.documents || []).map((doc) => ({
        ...doc,
        downloadUrl: `/api/nurse/documents/${doc.id}`,
      }));

      res.status(200).json({
        success: true,
        data: {
          ...profile,
          documents: docsWithUrls,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Submit / Resubmit Application Profile: POST /api/nurse/profile
   * Accepts both legacy DTO and complete 8-section DTO.
   * Uses date_of_birth as single source of truth for age.
   * Sets status to PENDING and clears previous review metadata on resubmission.
   */
  async submitProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const body = req.body || {};
      const {
        photoUrl,
        age,
        dateOfBirth,
        gender,
        education,
        experience,
        fatherName,
        motherName,
        bloodGroup,
        nationality,
        secondaryPhone,
        presentAddress,
        permanentAddress,
        isPermanentSameAsPresent,
        emergencyContact,
        bnmcRegistrationNumber,
        bnmcRegistrationCategory,
        licenseExpiryDate,
        clinicalSkills,
        specializedTrainings,
        referencesInfo,
        socialLinks,
        declarationConfirmed,
        submissionStep,
        educations,
        experiences,
      } = body;

      // 1. Validate Photo URL
      if (!photoUrl || typeof photoUrl !== "string") {
        res.status(400).json({
          success: false,
          message: "Profile photo is required.",
        });
        return;
      }

      const isDataUrl = photoUrl.startsWith("data:image/");
      const isHttpUrl = photoUrl.startsWith("http://") || photoUrl.startsWith("https://");
      const isDocApi = photoUrl.startsWith("/api/nurse/documents/");
      if (!isDataUrl && !isHttpUrl && !isDocApi) {
        res.status(400).json({
          success: false,
          message: "Profile photo must be a valid image URL or uploaded photo reference.",
        });
        return;
      }

      // 2. Validate Age & Date of Birth (single source of truth)
      let computedAge = 0;
      if (dateOfBirth) {
        const dobDate = new Date(dateOfBirth);
        if (isNaN(dobDate.getTime())) {
          res.status(400).json({
            success: false,
            message: "Invalid Date of Birth format. Please use YYYY-MM-DD.",
          });
          return;
        }
        computedAge = calculateAgeFromDob(dobDate);
        if (computedAge < 18 || computedAge > 80) {
          res.status(400).json({
            success: false,
            message: "Applicant must be between 18 and 80 years old based on Date of Birth.",
          });
          return;
        }
      } else if (age !== undefined) {
        computedAge = typeof age === "number" ? age : parseInt(age, 10);
        if (isNaN(computedAge) || computedAge < 18 || computedAge > 80) {
          res.status(400).json({
            success: false,
            message: "Age must be a valid number between 18 and 80.",
          });
          return;
        }
      } else {
        res.status(400).json({
          success: false,
          message: "Date of Birth or Age is required.",
        });
        return;
      }

      // 3. Validate Gender
      if (!gender || typeof gender !== "string" || !gender.trim()) {
        res.status(400).json({
          success: false,
          message: "Gender is required.",
        });
        return;
      }

      // 4. Validate Educational Qualification
      const cleanEducation = typeof education === "string" ? education.trim() : "";
      if (cleanEducation.length < 3 || cleanEducation.length > 500) {
        res.status(400).json({
          success: false,
          message: "Educational qualification must be between 3 and 500 characters.",
        });
        return;
      }

      // 5. Validate Work Experience
      const cleanExperience = typeof experience === "string" ? experience.trim() : "";
      if (cleanExperience.length < 3 || cleanExperience.length > 1000) {
        res.status(400).json({
          success: false,
          message: "Work experience must be between 3 and 1000 characters.",
        });
        return;
      }

      // 6. Validate Blood Group if provided
      if (bloodGroup && !VALID_BLOOD_GROUPS.includes(bloodGroup.toUpperCase())) {
        res.status(400).json({
          success: false,
          message: `Invalid blood group. Must be one of: ${VALID_BLOOD_GROUPS.join(", ")}.`,
        });
        return;
      }

      // Check if previous application existed and was rejected
      const existing = await nurseProfileRepository.findByUserId(userId);
      const isResubmission = existing && existing.status === "REJECTED";

      // Create or update complete profile
      const profile = await nurseProfileRepository.createOrUpdate({
        userId,
        photoUrl,
        age: computedAge,
        dateOfBirth: dateOfBirth ? String(dateOfBirth).slice(0, 10) : undefined,
        gender: gender.trim(),
        education: cleanEducation,
        experience: cleanExperience,
        fatherName: fatherName?.trim() || undefined,
        motherName: motherName?.trim() || undefined,
        bloodGroup: bloodGroup ? bloodGroup.toUpperCase() : undefined,
        nationality: nationality?.trim() || "Bangladeshi",
        secondaryPhone: secondaryPhone?.trim() || undefined,
        presentAddress: presentAddress || undefined,
        permanentAddress: permanentAddress || undefined,
        isPermanentSameAsPresent: Boolean(isPermanentSameAsPresent),
        emergencyContact: emergencyContact || undefined,
        bnmcRegistrationNumber: bnmcRegistrationNumber?.trim() || undefined,
        bnmcRegistrationCategory: bnmcRegistrationCategory?.trim() || undefined,
        licenseExpiryDate: licenseExpiryDate ? String(licenseExpiryDate).slice(0, 10) : undefined,
        clinicalSkills: Array.isArray(clinicalSkills) ? clinicalSkills : undefined,
        specializedTrainings: Array.isArray(specializedTrainings) ? specializedTrainings : undefined,
        referencesInfo: Array.isArray(referencesInfo) ? referencesInfo : undefined,
        socialLinks: socialLinks || undefined,
        declarationConfirmed: Boolean(declarationConfirmed),
        submissionStep: typeof submissionStep === "number" ? submissionStep : 7,
        educations: Array.isArray(educations) ? educations : undefined,
        experiences: Array.isArray(experiences) ? experiences : undefined,
      });

      // Record audit log for resubmission if applicable
      if (isResubmission) {
        await activityLogRepository.create({
          actorId: userId,
          actorName: req.user?.phone || "Nurse Applicant",
          action: "NURSE_APPLICATION_RESUBMITTED",
          targetType: "NURSE_APPLICATION",
          targetId: profile.id,
          details: {
            previousNotes: existing?.adminNotes || null,
          },
        }).catch(() => {});
      }

      res.status(200).json({
        success: true,
        message: isResubmission
          ? "Nurse application updated and resubmitted for admin review."
          : "Nurse application profile submitted successfully for admin review.",
        data: profile,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Upload Document: POST /api/nurse/documents/upload
   * Protected: authenticated user with role NURSE.
   * Parses multipart/form-data, verifies magic bytes, enforces size limits:
   * Profile photo: 2 MB, JPG/JPEG/PNG only.
   * Identity & certificates: 5 MB, JPG/JPEG/PNG and PDF.
   * Stores files in private storage directory.
   */
  async uploadDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      // Parse multipart body
      let parsed;
      try {
        parsed = await parseMultipartRequest(req);
      } catch (parseErr: any) {
        res.status(400).json({
          success: false,
          message: `Upload parsing error: ${parseErr.message}`,
        });
        return;
      }

      const file = parsed.files[0];
      if (!file) {
        res.status(400).json({
          success: false,
          message: "No document file was uploaded.",
        });
        return;
      }

      const category = (parsed.fields.category || "OTHER_DOCUMENT") as NurseDocumentCategory;

      // Validate magic bytes & size constraints
      const validation = validateDocumentFile(file.buffer, category, file.originalname);
      if (!validation.valid) {
        res.status(400).json({
          success: false,
          message: validation.error,
        });
        return;
      }

      // Find or create nurse profile record to anchor the document
      let profile = await nurseProfileRepository.findByUserId(userId);
      if (!profile) {
        profile = await nurseProfileRepository.createOrUpdate({
          userId,
          photoUrl: "/images/default-nurse.png",
          age: 25,
          gender: "Not specified",
          education: "In progress",
          experience: "In progress",
        });
      }

      // Store file safely in private storage
      const saved = await saveDocumentToPrivateStorage(
        profile.id,
        file.buffer,
        category,
        file.originalname,
      );

      // Record in database
      const documentRecord = await nurseProfileRepository.saveDocument({
        nurseProfileId: profile.id,
        documentCategory: category,
        storageKey: saved.storageKey,
        originalFilename: saved.originalName,
        mimeType: saved.mimeType,
        fileSizeBytes: saved.fileSizeBytes,
      });

      // If uploading profile photo, sync photoUrl on the profile
      if (category === "PROFILE_PHOTO") {
        await nurseProfileRepository.createOrUpdate({
          userId,
          photoUrl: `/api/nurse/documents/${documentRecord.id}`,
          gender: profile.gender,
          education: profile.education,
          experience: profile.experience,
        });
      }

      res.status(201).json({
        success: true,
        message: "Document uploaded successfully.",
        data: {
          id: documentRecord.id,
          documentCategory: documentRecord.documentCategory,
          originalFilename: documentRecord.originalFilename,
          mimeType: documentRecord.mimeType,
          fileSizeBytes: documentRecord.fileSizeBytes,
          downloadUrl: `/api/nurse/documents/${documentRecord.id}`,
          createdAt: documentRecord.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Protected Document Download / Stream: GET /api/nurse/documents/:documentId
   * Accessible ONLY by:
   * 1. The owning nurse (profile.userId === req.user.id)
   * 2. Administrator (ADMIN or SUPER_ADMIN)
   * 3. Staff member with 'nurses:read' or 'all' permission.
   */
  async getDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const documentId = Array.isArray(req.params.documentId)
        ? req.params.documentId[0]
        : req.params.documentId;
      const user = req.user;

      if (!user) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      if (!documentId) {
        res.status(400).json({
          success: false,
          message: "Document ID is required.",
        });
        return;
      }

      const doc = await nurseProfileRepository.findDocumentById(documentId);
      if (!doc) {
        res.status(404).json({
          success: false,
          message: "Requested document was not found.",
        });
        return;
      }

      const profile = await nurseProfileRepository.findById(doc.nurseProfileId);
      if (!profile) {
        res.status(404).json({
          success: false,
          message: "Associated nurse profile was not found.",
        });
        return;
      }

      // Check authorization
      const isOwner = profile.userId === user.id;
      const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
      let hasReadPerm = false;

      if (!isOwner && !isAdmin) {
        const perms = await permissionRepository.getUserPermissions(user.id);
        hasReadPerm = perms.includes("nurses:read") || (perms as string[]).includes("all");
      }

      if (!isOwner && !isAdmin && !hasReadPerm) {
        res.status(403).json({
          success: false,
          message: "Access denied. You do not have permission to view or download this document.",
        });
        return;
      }

      const filePath = resolveDocumentPath(doc.storageKey);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          success: false,
          message: "Document file is missing from secure storage.",
        });
        return;
      }

      res.setHeader("Content-Type", doc.mimeType);
      res.setHeader("Content-Disposition", `inline; filename="${doc.originalFilename}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=3600");

      const stream = fs.createReadStream(filePath);
      stream.on("error", (err) => next(err));
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete Document: DELETE /api/nurse/documents/:documentId
   * Protected: only the owning nurse can delete uploaded documents.
   */
  async deleteDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const documentId = Array.isArray(req.params.documentId)
        ? req.params.documentId[0]
        : req.params.documentId;
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      if (!documentId) {
        res.status(400).json({
          success: false,
          message: "Document ID is required.",
        });
        return;
      }

      const doc = await nurseProfileRepository.findDocumentById(documentId);
      if (!doc) {
        res.status(404).json({
          success: false,
          message: "Document not found.",
        });
        return;
      }

      const profile = await nurseProfileRepository.findById(doc.nurseProfileId);
      if (!profile || profile.userId !== userId) {
        res.status(403).json({
          success: false,
          message: "Access denied. You can only delete your own documents.",
        });
        return;
      }

      // Delete file from disk
      await deleteDocumentFile(doc.storageKey);

      // Delete record from DB
      await nurseProfileRepository.deleteDocument(documentId);

      res.status(200).json({
        success: true,
        message: "Document deleted successfully.",
      });
    } catch (error) {
      next(error);
    }
  }
}

export const nurseController = new NurseController();
