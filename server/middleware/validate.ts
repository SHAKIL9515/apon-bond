import type { NextFunction, Request, Response } from "express";
import { z, ZodError } from "zod";

export const bdPhoneRegex = /^(?:\+?880|0)1[3-9]\d{8}$/;

export const registerSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name is too long"),
  phone: z
    .string()
    .regex(bdPhoneRegex, "Enter a valid Bangladesh phone number (e.g. 01712345678)"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long"),
  role: z.enum(["PATIENT", "NURSE"]).default("PATIENT"),
});

export const loginSchema = z.object({
  phone: z
    .string()
    .regex(bdPhoneRegex, "Enter a valid Bangladesh phone number"),
  password: z.string().min(1, "Password is required"),
});

export const bookingSchema = z.object({
  patientName: z
    .string()
    .min(2, "Full name must be at least 2 characters"),
  patientPhone: z
    .string()
    .regex(bdPhoneRegex, "Enter a valid Bangladesh mobile number (e.g. 01712345678)"),
  serviceTitle: z
    .string()
    .min(2, "Please select a valid care service"),
  preferredDate: z
    .string()
    .min(4, "Preferred date is required"),
  area: z
    .string()
    .min(2, "Please specify your area (e.g. Dhanmondi, Gulshan)"),
});

export const contactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().regex(bdPhoneRegex, "Enter a valid Bangladesh phone number"),
  message: z.string().max(1000).optional(),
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
