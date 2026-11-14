import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import { activityLogRepository, nurseProfileRepository, permissionRepository, userRepository } from "../repositories/index.js";
import { calculateAgeFromDob, type NurseApplicationStatus, type NurseDocumentCategory } from "../repositories/types.js";
import {
  deleteDocumentFile,
  parseMultipartRequest,
  resolveDocumentPath,
  saveDocumentToPrivateStorage,
  validateDocumentFile,
  MAX_MULTIPART_IMAGE_PAYLOAD_BYTES,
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
        firstName,
        lastName,
        photoUrl,
        dateOfBirth,
        age,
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
        isEditing,
      } = body;

      const isStep5Legacy =
        !fatherName &&
        !motherName &&
        !presentAddress &&
        !emergencyContact &&
        !bnmcRegistrationNumber &&
        submissionStep !== 7 &&
        declarationConfirmed !== true;

      if (isStep5Legacy) {
        // Step 5 Legacy Validation
        if (!photoUrl || typeof photoUrl !== "string") {
          res.status(400).json({ success: false, message: "Profile photo is required." });
          return;
        }
        const isDataUrl = photoUrl.startsWith("data:image/");
        const isHttpUrl = photoUrl.startsWith("http://") || photoUrl.startsWith("https://");
        const isDocApi = photoUrl.startsWith("/api/nurse/documents/");
        if (!isDataUrl && !isHttpUrl && !isDocApi) {
          res.status(400).json({ success: false, message: "Profile photo must be a valid image URL or uploaded photo reference." });
          return;
        }

        let computedAge = 0;
        if (dateOfBirth) {
          const dobDate = new Date(dateOfBirth);
          if (isNaN(dobDate.getTime())) {
            res.status(400).json({ success: false, message: "Invalid Date of Birth format." });
            return;
          }
          computedAge = calculateAgeFromDob(dobDate);
        } else if (age !== undefined) {
          computedAge = typeof age === "number" ? age : parseInt(age, 10);
        }
        if (isNaN(computedAge) || computedAge < 18 || computedAge > 80) {
          res.status(400).json({ success: false, message: "Age must be between 18 and 80." });
          return;
        }

        if (!gender || typeof gender !== "string" || !gender.trim()) {
          res.status(400).json({ success: false, message: "Gender is required." });
          return;
        }
        if (!education || typeof education !== "string" || education.trim().length < 3) {
          res.status(400).json({ success: false, message: "Education is required (minimum 3 characters)." });
          return;
        }
        if (!experience || typeof experience !== "string" || experience.trim().length < 3) {
          res.status(400).json({ success: false, message: "Experience is required (minimum 3 characters)." });
          return;
        }

        const existing = await nurseProfileRepository.findByUserId(userId);
        if (existing && existing.status === "REJECTED" && (existing.adminNotes || "").includes("[APPLICATION REJECTED]")) {
          res.status(403).json({
            success: false,
            message: "This nurse application has been permanently closed and cannot be resubmitted. Please contact clinical administration.",
          });
          return;
        }

        const isResubmission = existing && existing.status === "REJECTED";
        const isApprovedNurse = existing?.status === "APPROVED";
        const targetStatus: NurseApplicationStatus = isApprovedNurse ? "APPROVED" : "PENDING";

        const profile = await nurseProfileRepository.createOrUpdate({
          userId,
          photoUrl,
          age: computedAge,
          gender: gender.trim(),
          education: education.trim(),
          experience: experience.trim(),
          status: targetStatus,
        });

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
            : isApprovedNurse
            ? "Nurse profile information updated successfully."
            : "Nurse application profile submitted successfully for admin review.",
          data: profile,
        });
        return;
      }

      // 1. Validate First Name and Last Name
      const cleanFirstName = typeof firstName === "string" ? firstName.trim() : "";
      const cleanLastName = typeof lastName === "string" ? lastName.trim() : "";
      if (cleanFirstName || cleanLastName) {
        if (!cleanFirstName || cleanFirstName.length < 2) {
          res.status(400).json({
            success: false,
            message: "First name is required (minimum 2 characters).",
          });
          return;
        }
        if (!cleanLastName || cleanLastName.length < 1) {
          res.status(400).json({
            success: false,
            message: "Last name is required.",
          });
          return;
        }
        await userRepository.update(userId, { fullName: `${cleanFirstName} ${cleanLastName}` });
      }

      // 2. Validate Photo URL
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
          message: "Profile photo must be a valid uploaded photo reference or image URL.",
        });
        return;
      }

      // 3. Validate Father Name (Mandatory)
      const cleanFather = typeof fatherName === "string" ? fatherName.trim() : "";
      if (!cleanFather || cleanFather.length < 2) {
        res.status(400).json({
          success: false,
          message: "Father's name is required (minimum 2 characters).",
        });
        return;
      }

      // 4. Validate Mother Name (Mandatory)
      const cleanMother = typeof motherName === "string" ? motherName.trim() : "";
      if (!cleanMother || cleanMother.length < 2) {
        res.status(400).json({
          success: false,
          message: "Mother's name is required (minimum 2 characters).",
        });
        return;
      }

      // 5. Validate Age & Date of Birth (single source of truth)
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
          message: "Date of Birth is required.",
        });
        return;
      }

      // 6. Validate Gender (Mandatory)
      if (!gender || typeof gender !== "string" || !["Female", "Male", "Other"].includes(gender.trim())) {
        res.status(400).json({
          success: false,
          message: "Gender is required (Female, Male, or Other).",
        });
        return;
      }

      // 7. Validate Present Address (Mandatory)
      if (!presentAddress || typeof presentAddress !== "object") {
        res.status(400).json({
          success: false,
          message: "Present address is required.",
        });
        return;
      }
      const {
        houseRoad: prH,
        villageArea: prV,
        postOffice: prP,
        postCode: prC,
        district: prD,
        division: prDiv,
      } = presentAddress;
      if (
        !prH?.trim() ||
        !prV?.trim() ||
        !prP?.trim() ||
        !prC?.trim() ||
        !prD?.trim() ||
        !prDiv?.trim()
      ) {
        res.status(400).json({
          success: false,
          message: "All present address fields (House/Road, Village/Area, Post Office, Post Code, District, Division) are required.",
        });
        return;
      }

      // 8. Validate Permanent Address (Mandatory)
      const effPerm = isPermanentSameAsPresent ? presentAddress : permanentAddress;
      if (!effPerm || typeof effPerm !== "object") {
        res.status(400).json({
          success: false,
          message: "Permanent address is required.",
        });
        return;
      }
      const {
        houseRoad: pmH,
        villageArea: pmV,
        postOffice: pmP,
        postCode: pmC,
        district: pmD,
        division: pmDiv,
      } = effPerm;
      if (
        !pmH?.trim() ||
        !pmV?.trim() ||
        !pmP?.trim() ||
        !pmC?.trim() ||
        !pmD?.trim() ||
        !pmDiv?.trim()
      ) {
        res.status(400).json({
          success: false,
          message: "All permanent address fields (House/Road, Village/Area, Post Office, Post Code, District, Division) are required.",
        });
        return;
      }

      // 9. Validate Emergency Contact (Mandatory)
      if (!emergencyContact || typeof emergencyContact !== "object") {
        res.status(400).json({
          success: false,
          message: "Emergency contact information is required.",
        });
        return;
      }
      const { contactPersonName, relationship, primaryEmergencyPhone } = emergencyContact;
      if (!contactPersonName?.trim() || contactPersonName.trim().length < 2) {
        res.status(400).json({
          success: false,
          message: "Emergency contact person name is required (minimum 2 characters).",
        });
        return;
      }
      if (!relationship?.trim()) {
        res.status(400).json({
          success: false,
          message: "Emergency contact relationship is required.",
        });
        return;
      }
      if (!primaryEmergencyPhone?.trim()) {
        res.status(400).json({
          success: false,
          message: "Primary emergency phone number is required.",
        });
        return;
      }
      const cleanPhone = primaryEmergencyPhone.trim().replace(/[\s-]/g, "");
      const phoneRegex = /(^01[3-9]\d{8}$)|(^\+8801[3-9]\d{8}$)/;
      if (!phoneRegex.test(cleanPhone)) {
        res.status(400).json({
          success: false,
          message: "Invalid primary emergency phone format. Please enter a valid 11-digit Bangladesh phone number (01XXXXXXXXX).",
        });
        return;
      }

      // 10. Validate Educational Qualification (Mandatory)
      const cleanEducation = typeof education === "string" ? education.trim() : "";
      if (cleanEducation.length < 3 || cleanEducation.length > 500) {
        res.status(400).json({
          success: false,
          message: "Educational qualification is required (minimum 3 characters).",
        });
        return;
      }

      // 11. Validate Work Experience (Mandatory)
      const cleanExperience = typeof experience === "string" ? experience.trim() : "";
      if (cleanExperience.length < 3 || cleanExperience.length > 1000) {
        res.status(400).json({
          success: false,
          message: "Work experience must be between 3 and 1000 characters.",
        });
        return;
      }

      // 12. Validate BNMC Registration Number & Category (Mandatory)
      const cleanBnmcNum = typeof bnmcRegistrationNumber === "string" ? bnmcRegistrationNumber.trim() : "";
      if (!cleanBnmcNum || cleanBnmcNum.length < 2) {
        res.status(400).json({
          success: false,
          message: "BNMC registration number is required (minimum 2 characters).",
        });
        return;
      }
      const cleanBnmcCat = typeof bnmcRegistrationCategory === "string" ? bnmcRegistrationCategory.trim() : "";
      if (!cleanBnmcCat) {
        res.status(400).json({
          success: false,
          message: "BNMC registration category is required.",
        });
        return;
      }

      // 13. Validate Blood Group if provided
      if (bloodGroup && !VALID_BLOOD_GROUPS.includes(bloodGroup.toUpperCase())) {
        res.status(400).json({
          success: false,
          message: `Invalid blood group. Must be one of: ${VALID_BLOOD_GROUPS.join(", ")}.`,
        });
        return;
      }

      // 14. Validate Mandatory Declaration
      if (!declarationConfirmed) {
        res.status(400).json({
          success: false,
          message: "Mandatory applicant declaration must be accepted before submission.",
        });
        return;
      }

      // Check existing application status and documents
      const existing = await nurseProfileRepository.findByUserId(userId);
      if (existing && existing.status === "REJECTED" && (existing.adminNotes || "").includes("[APPLICATION REJECTED]")) {
        res.status(403).json({
          success: false,
          message: "This nurse application has been permanently closed and cannot be resubmitted. Please contact clinical administration.",
        });
        return;
      }
      const isResubmission = existing && existing.status === "REJECTED";
      const isApprovedNurse = existing?.status === "APPROVED";
      const targetStatus: NurseApplicationStatus = isApprovedNurse ? "APPROVED" : "PENDING";

      // 15. Prevent Duplicate Submissions
      if (existing && existing.status === "PENDING" && !isEditing && !isResubmission) {
        res.status(400).json({
          success: false,
          message: "Your application has already been submitted and is currently pending clinical review.",
        });
        return;
      }

      // 16. Verify Mandatory Documents in Private Storage
      const docs = existing?.documents || [];

      // Check Profile Photo document
      const hasPhotoDoc = docs.some((d) => d.documentCategory === "PROFILE_PHOTO") || isDocApi;
      if (!hasPhotoDoc) {
        res.status(400).json({
          success: false,
          message: "Nurse Profile Photo is mandatory. Please upload your profile photo (JPG/PNG, max 15 MB).",
        });
        return;
      }

      // Check NID Front
      const hasNidFront = docs.some((d) => d.documentCategory === "NID_FRONT");
      if (!hasNidFront) {
        res.status(400).json({
          success: false,
          message: "National ID (NID) Front Side document is mandatory. Please upload your NID Front.",
        });
        return;
      }

      // Check NID Back
      const hasNidBack = docs.some((d) => d.documentCategory === "NID_BACK");
      if (!hasNidBack) {
        res.status(400).json({
          success: false,
          message: "National ID (NID) Back Side document is mandatory. Please upload your NID Back.",
        });
        return;
      }

      // Check Educational Certificate (At least 1)
      const hasEduCert = docs.some((d) => d.documentCategory === "EDUCATIONAL_CERTIFICATE");
      if (!hasEduCert) {
        res.status(400).json({
          success: false,
          message: "At least one Educational Qualification Certificate is mandatory. Please upload your educational certificate.",
        });
        return;
      }

      // Check BNMC Nursing Registration Certificate
      const hasRegCert = docs.some((d) => d.documentCategory === "NURSING_REGISTRATION");
      if (!hasRegCert) {
        res.status(400).json({
          success: false,
          message: "BNMC Nursing Registration Certificate is mandatory. Please upload your registration certificate.",
        });
        return;
      }

      // Conditional: Training Certificate (if specialized training entered)
      const hasTrainingInfo = Array.isArray(specializedTrainings) && specializedTrainings.length > 0;
      if (hasTrainingInfo) {
        const hasTrainingDoc = docs.some((d) => d.documentCategory === "TRAINING_CERTIFICATE");
        if (!hasTrainingDoc) {
          res.status(400).json({
            success: false,
            message: "Specialized Training Certificate is mandatory when specialized training records are provided.",
          });
          return;
        }
      }

      // Conditional: Experience Certificate (if clinical experience entered)
      const hasExpRecords = Array.isArray(experiences) && experiences.length > 0;
      if (hasExpRecords) {
        const hasExpDoc = docs.some((d) => d.documentCategory === "EXPERIENCE_CERTIFICATE");
        if (!hasExpDoc) {
          res.status(400).json({
            success: false,
            message: "Work Experience Certificate is mandatory when clinical experience details are provided.",
          });
          return;
        }
      }

      // Create or update complete profile
      const profile = await nurseProfileRepository.createOrUpdate({
        userId,
        photoUrl,
        status: targetStatus,
        age: computedAge,
        dateOfBirth: dateOfBirth ? String(dateOfBirth).slice(0, 10) : undefined,
        gender: gender.trim(),
        education: cleanEducation,
        experience: cleanExperience,
        fatherName: cleanFather,
        motherName: cleanMother,
        bloodGroup: bloodGroup ? bloodGroup.toUpperCase() : undefined,
        nationality: nationality?.trim() || "Bangladeshi",
        secondaryPhone: secondaryPhone?.trim() || undefined,
        presentAddress: presentAddress || undefined,
        permanentAddress: effPerm || undefined,
        isPermanentSameAsPresent: Boolean(isPermanentSameAsPresent),
        emergencyContact: emergencyContact || undefined,
        bnmcRegistrationNumber: cleanBnmcNum,
        bnmcRegistrationCategory: cleanBnmcCat,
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
          : isApprovedNurse
          ? "Nurse profile information updated successfully."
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
        parsed = await parseMultipartRequest(req, MAX_MULTIPART_IMAGE_PAYLOAD_BYTES);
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
          status: "NOT_SUBMITTED",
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
          status: profile.status,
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
