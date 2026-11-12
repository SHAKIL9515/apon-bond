import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export interface AuthenticatedUser {
  id: string;
  role: string;
  phone?: string;
  email?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Middleware requiring admin authorization.
 * Allows access via:
 * 1. Admin JWT token in Authorization: Bearer <token> with role === "ADMIN"
 * 2. Pre-shared secret key in x-admin-key header strictly matching env.ADMIN_KEY
 *
 * Security Rules:
 * - ADMIN_KEY is mandatory in production (NODE_ENV === "production"). If missing in production, access is strictly denied.
 * - Never falls back to a hardcoded key.
 * - Rejects any unauthenticated or unauthorized requests with 401.
 */
export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const configuredAdminKey = env.ADMIN_KEY?.trim();

  // Rule 1: In production, ADMIN_KEY environment variable is mandatory.
  // If not configured, all administrative access is strictly blocked.
  if (env.NODE_ENV === "production" && (!configuredAdminKey || configuredAdminKey.length === 0)) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: ADMIN_KEY environment variable is mandatory in production.",
    });
    return;
  }

  // Method 1: Check x-admin-key header against env.ADMIN_KEY from environment variables
  const providedKey = req.headers["x-admin-key"];
  if (
    configuredAdminKey &&
    typeof providedKey === "string" &&
    providedKey.trim().length > 0 &&
    providedKey.trim() === configuredAdminKey
  ) {
    return next();
  }

  // Method 2: Check Authorization: Bearer <jwt> with role === "ADMIN"
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as any;
      if (decoded && decoded.role === "ADMIN") {
        req.user = {
          id: decoded.sub,
          role: decoded.role,
          phone: decoded.phone,
          email: decoded.email,
        };
        return next();
      }
    } catch {
      // Fall through to 401
    }
  }

  // Deny access if neither authentication method succeeds
  res.status(401).json({
    success: false,
    message: "Unauthorized: Admin authorization required.",
  });
}
