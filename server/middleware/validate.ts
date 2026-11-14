import type { NextFunction, Request, Response } from "express";
import { z, ZodError } from "zod";
import { APPROVED_CARE_RELATIONSHIPS } from "../repositories/types.js";

export const bdPhoneRegex = /^(?:\+?880|0)1[3-9]\d{8}$/;

export const registerSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name is too long"),
  phone: z
    .string()
    .regex(bdPhoneRegex, "Enter a valid Bangladesh phone number (e.g. 01712345678)"),
  email: z
    .string()
    .email("Enter a valid email address (e.g. user@gmail.com)")
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long"),
  role: z.enum(["PATIENT", "NURSE"]).default("PATIENT"),
});

export const loginSchema = z
  .object({
    identifier: z.string().optional(),
    phone: z.string().optional(),
    password: z.string().min(1, "Password is required"),
  })
  .superRefine((data, ctx) => {
    const raw = (data.identifier || data.phone || "").trim();
    if (!raw) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Phone number or email address is required",
        path: ["identifier"],
      });
      return;
    }

    if (raw.includes("@")) {
      const emailResult = z.string().email().safeParse(raw);
      if (!emailResult.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid email address (e.g. user@gmail.com)",
          path: ["identifier"],
        });
      }
    } else {
      const cleaned = raw.replace(/[\s-]/g, "");
      if (!bdPhoneRegex.test(cleaned)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid Bangladesh mobile number (e.g. 01712345678)",
          path: ["identifier"],
        });
      }
    }
  });

export const bookingSchema = z
  .object({
    userId: z.string().nullable().optional(),
    careRecipientId: z.string().nullable().optional(),
    serviceId: z.string().nullable().optional(),
    patientName: z
      .string()
      .min(2, "Full name must be at least 2 characters")
      .optional(),
    patientPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid Bangladesh mobile number (e.g. 01712345678)")
      .optional(),
    serviceTitle: z.string().min(2, "Please select a valid care service").optional(),
    preferredDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Preferred date must be in YYYY-MM-DD format"),
    area: z.string().min(2, "Please specify your area (e.g. Dhanmondi, Gulshan)"),
  })
  .superRefine((data, ctx) => {
    // If neither serviceId nor serviceTitle is provided
    if (!data.serviceId && (!data.serviceTitle || data.serviceTitle.trim().length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please select a valid care service",
        path: ["serviceTitle"],
      });
    }

    // If careRecipientId is absent, patientName and patientPhone are mandatory
    if (!data.careRecipientId) {
      if (!data.patientName || data.patientName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Patient name is required when care recipient is not selected",
          path: ["patientName"],
        });
      }
      if (!data.patientPhone || !bdPhoneRegex.test(data.patientPhone.replace(/[\s-]/g, ""))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "A valid Bangladesh phone number is required when care recipient is not selected",
          path: ["patientPhone"],
        });
      }
    }
  });

export const careRelationshipEnum = z.enum(APPROVED_CARE_RELATIONSHIPS);

export const recipientGenderEnum = z.enum(["MALE", "FEMALE", "OTHER"]);

export const createCareRecipientSchema = z
  .object({
    fullName: z
      .string({ required_error: "Full name is required" })
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name is too long")
      .transform((val) => val.trim()),
    relationship: careRelationshipEnum,
    gender: recipientGenderEnum,
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be in YYYY-MM-DD format")
      .optional()
      .nullable()
      .or(z.literal("")),
    approximateAge: z
      .number()
      .int("Approximate age must be an integer")
      .min(0, "Age cannot be negative")
      .max(125, "Age must be 125 or less")
      .optional()
      .nullable(),
    primaryPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid Bangladesh mobile number")
      .optional()
      .nullable()
      .or(z.literal("")),
    address: z
      .string({ required_error: "Service address is required" })
      .min(2, "Service address must be at least 2 characters")
      .max(500, "Service address is too long")
      .transform((val) => val.trim()),
    emergencyContactName: z
      .string()
      .max(100, "Emergency contact name is too long")
      .optional()
      .nullable()
      .or(z.literal("")),
    emergencyContactPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid emergency contact phone number")
      .optional()
      .nullable()
      .or(z.literal("")),
    specialInstructions: z
      .string()
      .max(2000, "Special instructions cannot exceed 2000 characters")
      .optional()
      .nullable()
      .or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    // Validate DOB range: not in future, not older than 125 years
    if (data.dateOfBirth && data.dateOfBirth.trim() !== "") {
      const birthDate = new Date(data.dateOfBirth);
      const now = new Date();
      if (isNaN(birthDate.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid date of birth",
          path: ["dateOfBirth"],
        });
        return;
      }
      if (birthDate > now) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date of birth cannot be in the future",
          path: ["dateOfBirth"],
        });
      }
      const minDate = new Date();
      minDate.setFullYear(now.getFullYear() - 125);
      if (birthDate < minDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date of birth cannot be older than 125 years",
          path: ["dateOfBirth"],
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    approximateAge:
      data.dateOfBirth && data.dateOfBirth.trim() !== "" ? null : data.approximateAge ?? null,
  }));

export const updateCareRecipientSchema = z
  .object({
    fullName: z
      .string()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name is too long")
      .transform((val) => val.trim())
      .optional(),
    relationship: careRelationshipEnum.optional(),
    gender: recipientGenderEnum.optional(),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be in YYYY-MM-DD format")
      .optional()
      .nullable()
      .or(z.literal("")),
    approximateAge: z
      .number()
      .int("Approximate age must be an integer")
      .min(0, "Age cannot be negative")
      .max(125, "Age must be 125 or less")
      .optional()
      .nullable(),
    primaryPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid Bangladesh mobile number")
      .optional()
      .nullable()
      .or(z.literal("")),
    address: z
      .string()
      .min(2, "Service address must be at least 2 characters")
      .max(500, "Service address is too long")
      .transform((val) => val.trim())
      .optional(),
    emergencyContactName: z
      .string()
      .max(100, "Emergency contact name is too long")
      .optional()
      .nullable()
      .or(z.literal("")),
    emergencyContactPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid emergency contact phone number")
      .optional()
      .nullable()
      .or(z.literal("")),
    specialInstructions: z
      .string()
      .max(2000, "Special instructions cannot exceed 2000 characters")
      .optional()
      .nullable()
      .or(z.literal("")),
    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    // Check non-empty update
    const keys = Object.keys(data).filter((k) => (data as any)[k] !== undefined);
    if (keys.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided for update",
        path: [],
      });
      return;
    }
    // Validate DOB range
    if (data.dateOfBirth && data.dateOfBirth.trim() !== "") {
      const birthDate = new Date(data.dateOfBirth);
      const now = new Date();
      if (isNaN(birthDate.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid date of birth",
          path: ["dateOfBirth"],
        });
        return;
      }
      if (birthDate > now) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date of birth cannot be in the future",
          path: ["dateOfBirth"],
        });
      }
      const minDate = new Date();
      minDate.setFullYear(now.getFullYear() - 125);
      if (birthDate < minDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date of birth cannot be older than 125 years",
          path: ["dateOfBirth"],
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    approximateAge:
      data.dateOfBirth && data.dateOfBirth.trim() !== "" ? null : data.approximateAge ?? null,
  }));

export const updateClientProfileSchema = z
  .object({
    address: z
      .string()
      .max(500, "Address is too long")
      .optional()
      .nullable()
      .or(z.literal("")),
    emergencyContactName: z
      .string()
      .max(100, "Emergency contact name is too long")
      .optional()
      .nullable()
      .or(z.literal("")),
    emergencyContactPhone: z
      .string()
      .regex(bdPhoneRegex, "Enter a valid emergency contact phone number")
      .optional()
      .nullable()
      .or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    const keys = Object.keys(data).filter((k) => (data as any)[k] !== undefined);
    if (keys.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one profile field must be provided for update",
        path: [],
      });
    }
  });

export const approvedVerificationMethods = [
  "PHONE_CALL_INBOUND",
  "SMS_OTP_CONFIRMED",
  "IN_PERSON_GOVT_ID",
] as const;

export const linkGuestBookingSchema = z
  .object({
    clientId: z.string().min(1, "Target Client ID is required"),
    careRecipientId: z.string().min(1).optional().nullable(),
    newCareRecipient: createCareRecipientSchema.optional().nullable(),
    referenceCodeVerified: z.literal(true, {
      errorMap: () => ({ message: "Booking reference code verification is mandatory" }),
    }),
    verificationMethod: z.enum(approvedVerificationMethods, {
      errorMap: () => ({
        message:
          "CARE_DESK_INTAKE alone is not an approved verification method. Approved methods: PHONE_CALL_INBOUND, SMS_OTP_CONFIRMED, IN_PERSON_GOVT_ID.",
      }),
    }),
    reason: z
      .string({ required_error: "Audit reason is required" })
      .min(10, "A meaningful audit reason of at least 10 characters is required")
      .max(1000, "Audit reason is too long")
      .transform((val) => val.trim()),
  })
  .superRefine((data, ctx) => {
    const hasExisting = Boolean(data.careRecipientId && data.careRecipientId.trim().length > 0);
    const hasNew = Boolean(data.newCareRecipient);
    if (!hasExisting && !hasNew) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A guest booking must be linked to an existing active Care Recipient or a newly created Care Recipient.",
        path: ["careRecipientId"],
      });
    }
  });

export const contactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().regex(bdPhoneRegex, "Enter a valid Bangladesh phone number"),
  message: z.string().max(1000).optional(),
});

// ============================================================================
// Service Management & Pricing Schemas (Module 2 Step 3)
// ============================================================================

export const idParamSchema = z
  .string({ required_error: "ID parameter is required" })
  .trim()
  .min(1, "ID parameter cannot be empty")
  .max(64, "ID parameter is too long")
  .regex(/^[a-zA-Z0-9_-]+$/, "ID parameter contains invalid characters");

export const createCategorySchema = z
  .object({
    name: z
      .string({ required_error: "Category name is required" })
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(100, "Category name cannot exceed 100 characters"),
    bnName: z
      .string({ required_error: "Bengali category name is required" })
      .trim()
      .min(2, "Bengali category name must be at least 2 characters")
      .max(150, "Bengali category name cannot exceed 150 characters"),
    description: z
      .string()
      .trim()
      .max(1000, "Description cannot exceed 1000 characters")
      .optional()
      .nullable(),
    icon: z
      .string()
      .trim()
      .max(100, "Icon identifier is too long")
      .optional()
      .nullable(),
    imageUrl: z
      .string()
      .trim()
      .max(500, "Image URL is too long")
      .optional()
      .nullable(),
    displayOrder: z
      .number({ invalid_type_error: "Display order must be a number" })
      .int("Display order must be an integer")
      .min(0, "Display order must be non-negative")
      .optional()
      .default(0),
    isActive: z.boolean().optional().default(true),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(100, "Category name cannot exceed 100 characters")
      .optional(),
    bnName: z
      .string()
      .trim()
      .min(2, "Bengali category name must be at least 2 characters")
      .max(150, "Bengali category name cannot exceed 150 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, "Description cannot exceed 1000 characters")
      .optional()
      .nullable(),
    icon: z
      .string()
      .trim()
      .max(100, "Icon identifier is too long")
      .optional()
      .nullable(),
    imageUrl: z
      .string()
      .trim()
      .max(500, "Image URL is too long")
      .optional()
      .nullable(),
    displayOrder: z
      .number({ invalid_type_error: "Display order must be a number" })
      .int("Display order must be an integer")
      .min(0, "Display order must be non-negative")
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" })
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided for update",
      });
    }
  });

export const updateCategoryStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: "isActive boolean status is required" }),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const createServiceSchema = z
  .object({
    categoryId: z
      .string({ required_error: "Category ID is required" })
      .trim()
      .min(1, "Category ID is required")
      .max(64, "Invalid category ID"),
    title: z
      .string({ required_error: "Service title is required" })
      .trim()
      .min(2, "Service title must be at least 2 characters")
      .max(150, "Service title cannot exceed 150 characters"),
    bnTitle: z
      .string({ required_error: "Bengali service title is required" })
      .trim()
      .min(2, "Bengali service title must be at least 2 characters")
      .max(200, "Bengali service title cannot exceed 200 characters"),
    description: z
      .string({ required_error: "Service description is required" })
      .trim()
      .min(5, "Service description must be at least 5 characters")
      .max(2000, "Service description cannot exceed 2000 characters"),
    bnDescription: z
      .string({ required_error: "Bengali service description is required" })
      .trim()
      .min(5, "Bengali service description must be at least 5 characters")
      .max(2500, "Bengali service description cannot exceed 2500 characters"),
    price: z
      .number({ invalid_type_error: "Price must be a valid number" })
      .min(0, "Service price cannot be negative")
      .max(1000000, "Service price exceeds maximum allowed limit"),
    pricingUnit: z
      .string({ required_error: "Pricing unit is required" })
      .trim()
      .min(1, "Pricing unit is required")
      .max(50, "Pricing unit cannot exceed 50 characters"),
    bnPricingUnit: z
      .string({ required_error: "Bengali pricing unit is required" })
      .trim()
      .min(1, "Bengali pricing unit is required")
      .max(100, "Bengali pricing unit cannot exceed 100 characters"),
    duration: z
      .string({ required_error: "Duration is required" })
      .trim()
      .min(1, "Duration is required")
      .max(50, "Duration cannot exceed 50 characters"),
    bnDuration: z
      .string({ required_error: "Bengali duration is required" })
      .trim()
      .min(1, "Bengali duration is required")
      .max(100, "Bengali duration cannot exceed 100 characters"),
    tag: z
      .string()
      .trim()
      .max(100, "Tag cannot exceed 100 characters")
      .optional()
      .nullable(),
    includes: z
      .array(
        z
          .string()
          .trim()
          .min(1, "Included item cannot be empty")
          .max(200, "Included item cannot exceed 200 characters"),
      )
      .optional()
      .default([]),
    imageUrl: z
      .string()
      .trim()
      .max(500, "Image URL is too long")
      .optional()
      .nullable(),
    isActive: z.boolean().optional().default(true),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const updateServiceSchema = z
  .object({
    categoryId: z.string().trim().min(1).max(64).optional(),
    title: z.string().trim().min(2, "Service title must be at least 2 characters").max(150).optional(),
    bnTitle: z.string().trim().min(2, "Bengali service title must be at least 2 characters").max(200).optional(),
    description: z.string().trim().min(5, "Service description must be at least 5 characters").max(2000).optional(),
    bnDescription: z.string().trim().min(5, "Bengali service description must be at least 5 characters").max(2500).optional(),
    price: z
      .number({ invalid_type_error: "Price must be a valid number" })
      .min(0, "Service price cannot be negative")
      .max(1000000, "Service price exceeds maximum allowed limit")
      .optional(),
    pricingUnit: z.string().trim().min(1).max(50).optional(),
    bnPricingUnit: z.string().trim().min(1).max(100).optional(),
    duration: z.string().trim().min(1).max(50).optional(),
    bnDuration: z.string().trim().min(1).max(100).optional(),
    tag: z.string().trim().max(100).optional().nullable(),
    includes: z
      .array(z.string().trim().min(1).max(200))
      .optional(),
    imageUrl: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" })
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided for update",
      });
    }
  });

export const updateServiceStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: "isActive boolean status is required" }),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

// ============================================================================
// Account Deactivation Request Schemas (Module 3 Step 4.3)
// ============================================================================

export const createDeactivationRequestSchema = z
  .object({
    targetUserId: z
      .string({ required_error: "targetUserId is required" })
      .trim()
      .min(1, "targetUserId cannot be empty")
      .max(64, "targetUserId is too long"),
    reason: z
      .string({ required_error: "reason is required" })
      .trim()
      .min(10, "Deactivation request reason must be at least 10 characters")
      .max(2000, "Reason cannot exceed 2000 characters"),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const rejectDeactivationRequestSchema = z
  .object({
    rejectionReason: z
      .string({ required_error: "rejectionReason is required" })
      .trim()
      .min(5, "Rejection notes are mandatory and must be at least 5 characters")
      .max(2000, "Rejection notes cannot exceed 2000 characters"),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const approveDeactivationRequestSchema = z
  .object({
    reviewNotes: z
      .string()
      .trim()
      .max(2000, "Review notes cannot exceed 2000 characters")
      .optional(),
  })
  .strict({ message: "Unrecognized or privileged fields are not permitted" });

export const listDeactivationRequestsQuerySchema = z
  .object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional(),
    targetUserId: z.string().trim().max(64).optional(),
    requestedBy: z.string().trim().max(64).optional(),
    page: z.coerce.number().int().min(1).default(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
  });

export function validateBody(schema: z.ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: error.issues.map((err) => ({
            field: err.path.join("."),
            message: err.message,
          })),
        });
        return;
      }
      next(error);
    }
  };
}

export function validateQuery(schema: z.ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      req.query = (await schema.parseAsync(req.query)) as any;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        res.status(400).json({
          success: false,
          message: "Query validation failed",
          errors: error.issues.map((err) => ({
            field: err.path.join("."),
            message: err.message,
          })),
        });
        return;
      }
      next(error);
    }
  };
}
