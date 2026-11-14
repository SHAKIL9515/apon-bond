import type { NextFunction, Request, Response } from "express";
import { nurseProfileRepository, userRepository } from "../repositories/index.js";

// Rate limiter tracking: IP -> array of timestamps in milliseconds
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 30; // 30 requests per minute

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) || [];
  const validTimestamps = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (validTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    rateLimitMap.set(ip, validTimestamps);
    return false;
  }

  validTimestamps.push(now);
  rateLimitMap.set(ip, validTimestamps);
  return true;
}

export const UNIQUE_ID_REGEX = /^AB-(NUR|CLI|EMP)-\d{6}$/i;

export class VerificationController {
  /**
   * Public Identity Verification: GET /api/verify/:uniqueId
   * Publicly accessible, rate-limited, zero-sensitive-data disclosure.
   */
  async verifyIdentity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || "unknown_ip";
      if (!checkRateLimit(clientIp)) {
        res.status(429).json({
          success: false,
          message: "Too many verification requests. Please wait a moment before trying again.",
        });
        return;
      }

      const rawParam = req.params.uniqueId;
      const rawId = Array.isArray(rawParam) ? rawParam[0] : (rawParam || "");
      const normalizedId = rawId.trim().toUpperCase();

      if (!UNIQUE_ID_REGEX.test(normalizedId)) {
        res.status(400).json({
          success: false,
          message: "Invalid Apon Bond Unique ID format. Expected format: AB-NUR-000001, AB-CLI-000001, or AB-EMP-000001.",
        });
        return;
      }

      const user = await userRepository.findByUniqueId(normalizedId);
      if (!user) {
        res.status(404).json({
          success: false,
          message: `No registered Apon Bond identity found with ID "${normalizedId}". Please verify the number and try again.`,
        });
        return;
      }

      // Determine category
      let accountCategory: "Nurse" | "Client" | "Employee" = "Client";
      if (user.role === "NURSE") {
        accountCategory = "Nurse";
      } else if (user.role === "EMPLOYEE" || user.role === "ADMIN") {
        accountCategory = "Employee";
      }

      // Privacy-Safe Display Name
      let displayName = user.fullName;
      if (accountCategory === "Client") {
        // Protect Client/Patient privacy: mask name
        const firstLetter = user.fullName.trim().charAt(0).toUpperCase();
        displayName = `Client (${firstLetter}***)`;
      }

      // Check clinical approval if Nurse
      let clinicalStatus: string | null = null;
      let isClinicalApproved = false;
      let bnmcCategory: string | undefined = undefined;
      let photoUrl: string | undefined = undefined;

      if (accountCategory === "Nurse") {
        const profile = await nurseProfileRepository.findByUserId(user.id);
        if (profile) {
          clinicalStatus = profile.status;
          isClinicalApproved = profile.status === "APPROVED";
          if (isClinicalApproved) {
            bnmcCategory = profile.bnmcRegistrationCategory || "Registered Nurse";
            photoUrl = profile.photoUrl;
          }
        } else {
          clinicalStatus = "NOT_SUBMITTED";
          isClinicalApproved = false;
        }
      }

      const isAccountActive = user.isActive !== false;
      const host = (typeof req.get === "function" ? req.get("host") : req.headers?.host) || "localhost:5173";
      const protocol = req.protocol === "https" ? "https" : "http";
      const qrVerificationUrl = `${protocol}://${host}/verify?id=${user.uniqueId}`;

      res.status(200).json({
        success: true,
        data: {
          uniqueId: user.uniqueId,
          accountCategory,
          displayName,
          accountStatus: isAccountActive ? "ACTIVE" : "SUSPENDED",
          isAccountActive,
          statusBadge: isAccountActive ? "VERIFIED_ACTIVE" : "SUSPENDED",
          issuedAt: user.createdAt,
          clinicalStatus,
          isClinicalApproved,
          bnmcCategory,
          photoUrl,
          qrVerificationUrl,
          disclaimer:
            "This identity verification confirms registration on the Apon Bond Healthcare platform. Clinical care privileges require approved clinical status and BNMC certification.",
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Physical ID Card Readiness Payload: GET /api/identity/card-data/:uniqueId
   * Exposes structured safe metadata for printing official physical cards.
   */
  async getIdCardData(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawParam = req.params.uniqueId;
      const rawId = Array.isArray(rawParam) ? rawParam[0] : (rawParam || "");
      const normalizedId = rawId.trim().toUpperCase();

      if (!UNIQUE_ID_REGEX.test(normalizedId)) {
        res.status(400).json({
          success: false,
          message: "Invalid Apon Bond Unique ID format.",
        });
        return;
      }

      const user = await userRepository.findByUniqueId(normalizedId);
      if (!user) {
        res.status(404).json({
          success: false,
          message: `User with ID "${normalizedId}" was not found.`,
        });
        return;
      }

      let accountCategory: "Nurse" | "Client" | "Employee" = "Client";
      if (user.role === "NURSE") {
        accountCategory = "Nurse";
      } else if (user.role === "EMPLOYEE" || user.role === "ADMIN") {
        accountCategory = "Employee";
      }

      let photoUrl: string | undefined = undefined;
      let clinicalStatus = "NOT_APPLICABLE";
      let bnmcCategory: string | undefined = undefined;

      if (accountCategory === "Nurse") {
        const profile = await nurseProfileRepository.findByUserId(user.id);
        if (profile) {
          clinicalStatus = profile.status;
          bnmcCategory = profile.bnmcRegistrationCategory;
          photoUrl = profile.photoUrl;
        }
      }

      const host = (typeof req.get === "function" ? req.get("host") : req.headers?.host) || "localhost:5173";
      const protocol = req.protocol === "https" ? "https" : "http";
      const qrVerificationUrl = `${protocol}://${host}/verify?id=${user.uniqueId}`;

      res.status(200).json({
        success: true,
        data: {
          fullName: user.fullName,
          uniqueId: user.uniqueId,
          accountCategory,
          role: user.role,
          accountStatus: user.isActive ? "ACTIVE" : "SUSPENDED",
          isAccountActive: user.isActive,
          issueDate: user.createdAt,
          photoUrl,
          clinicalStatus,
          bnmcCategory,
          qrVerificationUrl,
          organization: "Apon Bond Healthcare Services Ltd.",
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const verificationController = new VerificationController();
