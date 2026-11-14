import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { permissionRepository, userRepository } from "../repositories/index.js";
import { ALL_PERMISSIONS, type Permission, type Role } from "../repositories/types.js";

export interface AuthenticatedUser {
  id: string;
  role: Role | string;
  phone?: string;
  email?: string;
  permissions?: Permission[];
  tokenVersion?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export interface JwtValidationResult {
  valid: boolean;
  status?: number;
  message?: string;
  user?: import("../repositories/types.js").User;
}

/**
 * Validates a Bearer JWT token against cryptographic signature, expiration,
 * required payload claims (sub, role, tokenVersion), and authoritative database state.
 *
 * Rules:
 * 1. Signature & expiration check via env.JWT_SECRET.
 * 2. Payload validation: sub and role must be strings; tokenVersion must be number.
 *    Legacy tokens without tokenVersion are strictly rejected.
 * 3. Authoritative account lookup: user must exist in database.
 * 4. Active status check: inactive accounts (isActive === false) are rejected with 403 Forbidden.
 * 5. Role check: JWT role must strictly match database role.
 * 6. Token version check: JWT tokenVersion must strictly match database token_version.
 */
export async function validateBearerToken(token: string): Promise<JwtValidationResult> {
  let decoded: any;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as any;
  } catch (err: any) {
    const isExpired = err.name === "TokenExpiredError";
    return {
      valid: false,
      status: 401,
      message: isExpired
        ? "Authentication failed: Session token has expired."
        : "Authentication failed: Invalid token.",
    };
  }

  if (
    !decoded ||
    !decoded.sub ||
    typeof decoded.sub !== "string" ||
    !decoded.role ||
    typeof decoded.role !== "string"
  ) {
    return {
      valid: false,
      status: 401,
      message: "Authentication failed: Invalid token payload.",
    };
  }

  // Reject legacy tokens without tokenVersion or non-number tokenVersion
  if (
    decoded.tokenVersion === undefined ||
    decoded.tokenVersion === null ||
    typeof decoded.tokenVersion !== "number"
  ) {
    return {
      valid: false,
      status: 401,
      message: "Authentication failed: Token version is missing or invalid. Please log in again.",
    };
  }

  const user = await userRepository.findById(decoded.sub);
  if (!user) {
    return {
      valid: false,
      status: 401,
      message: "Authentication failed: User account not found.",
    };
  }

  if (user.isActive === false) {
    return {
      valid: false,
      status: 403,
      message: "Forbidden: Account is deactivated. Please contact an administrator.",
    };
  }

  if (user.role !== decoded.role) {
    return {
      valid: false,
      status: 401,
      message: "Authentication failed: Token role mismatch.",
    };
  }

  if (decoded.tokenVersion !== user.tokenVersion) {
    return {
      valid: false,
      status: 401,
      message: "Authentication failed: Session has been revoked or invalidated. Please log in again.",
    };
  }

  return {
    valid: true,
    user,
  };
}

/**
 * Middleware requiring authenticated JWT user.
 * Validates the Authorization: Bearer <token> header against env.JWT_SECRET and authoritative DB user state.
 * On success, attaches decoded user { id, role, phone, email, tokenVersion } to req.user.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required: Missing or invalid Authorization header.",
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      message: "Authentication required: Missing token.",
    });
    return;
  }

  try {
    const result = await validateBearerToken(token);
    if (!result.valid || !result.user) {
      res.status(result.status || 401).json({
        success: false,
        message: result.message || "Authentication failed.",
      });
      return;
    }

    req.user = {
      id: result.user.id,
      role: result.user.role,
      phone: result.user.phone,
      email: result.user.email,
      tokenVersion: result.user.tokenVersion,
    };
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Optional authentication middleware.
 * If Authorization: Bearer <token> is present and valid in database, sets req.user.
 * If absent, invalid, or revoked, simply proceeds without rejecting (req.user remains undefined).
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.slice(7).trim();
  if (!token) return next();

  try {
    const result = await validateBearerToken(token);
    if (result.valid && result.user) {
      req.user = {
        id: result.user.id,
        role: result.user.role,
        phone: result.user.phone,
        email: result.user.email,
        tokenVersion: result.user.tokenVersion,
      };
    }
  } catch {
    // Non-blocking for optional authentication
  }
  next();
}

/**
 * Role-based access control middleware.
 * Ensures that the authenticated user possesses one of the allowed roles (e.g. PATIENT, NURSE, ADMIN).
 * Returns 401 if unauthenticated, or 403 Forbidden if user does not have permission.
 */
export function requireRole(...allowedRoles: (Role | string)[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted to ${allowedRoles.join(" or ")}.`,
      });
      return;
    }

    next();
  };
}

/**
 * Middleware requiring admin authorization.
 * Strictly requires a valid Admin JWT token in Authorization: Bearer <token> with role === "ADMIN".
 * Static service keys (x-admin-key) are strictly rejected from all administrative APIs.
 */
export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Missing or invalid Authorization header. Valid Admin JWT required.",
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Missing token.",
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    if (!decoded || decoded.role !== "ADMIN") {
      res.status(401).json({
        success: false,
        message: "Unauthorized: Administrative privileges required.",
      });
      return;
    }

    req.user = {
      id: decoded.sub,
      role: decoded.role,
      phone: decoded.phone,
      email: decoded.email,
      tokenVersion: decoded.tokenVersion,
    };
    return next();
  } catch (err: any) {
    res.status(401).json({
      success: false,
      message:
        err?.name === "TokenExpiredError"
          ? "Unauthorized: Session token has expired."
          : "Unauthorized: Invalid token.",
    });
  }
}

/**
 * Permission-based access control middleware.
 * Enforces custom permissions for EMPLOYEE role, while granting inherent full authority to ADMIN.
 *
 * Rules:
 * 1. Requires valid authentication (req.user). If not populated, attempts Bearer token verification.
 *    If unauthenticated -> 401 Unauthorized.
 * 2. If req.user.role === "ADMIN", full system authority is granted immediately (bypass).
 * 3. Non-ADMIN and non-EMPLOYEE roles (e.g. PATIENT, NURSE) -> 403 Forbidden.
 * 4. Checks active account status from the database. If user is deactivated (isActive === false) -> 403 Forbidden.
 * 5. Fetches verified permissions from the repository for the authenticated user ID.
 * 6. Checks if all required permissions are possessed. If any is missing -> 403 Forbidden.
 * 7. Attaches permissions array to req.user.permissions.
 */
export function requirePermission(...requiredPermissions: Permission[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // 1. Ensure user is authenticated
    if (!req.user || !req.user.id) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        try {
          const result = await validateBearerToken(token);
          if (result.valid && result.user) {
            req.user = {
              id: result.user.id,
              role: result.user.role,
              phone: result.user.phone,
              email: result.user.email,
              tokenVersion: result.user.tokenVersion,
            };
          }
        } catch {
          // Token invalid or expired
        }
      }
    }

    if (!req.user || !req.user.id) {
      res.status(401).json({
        success: false,
        message: "Authentication required: Please log in to access this resource.",
      });
      return;
    }

    // 2. ADMIN possesses full system authority (business owner)
    if (req.user.role === "ADMIN") {
      req.user.permissions = [...ALL_PERMISSIONS];
      return next();
    }

    // 3. Deny non-EMPLOYEE roles by default
    if (req.user.role !== "EMPLOYEE") {
      res.status(403).json({
        success: false,
        message: "Forbidden: Access restricted to authorized personnel.",
      });
      return;
    }

    // 4. Verify account is still active in database
    const user = await userRepository.findById(req.user.id);
    if (!user || user.isActive === false) {
      res.status(403).json({
        success: false,
        message: "Forbidden: User account is deactivated or no longer exists.",
      });
      return;
    }

    // 5. Fetch granted permissions from database repository
    const grantedPermissions = await permissionRepository.getUserPermissions(req.user.id);
    req.user.permissions = grantedPermissions;

    // 6. Deny by default: check that all required permissions are granted
    const missingPermissions = requiredPermissions.filter((p) => !grantedPermissions.includes(p));
    if (missingPermissions.length > 0) {
      res.status(403).json({
        success: false,
        message: `Forbidden: Missing required permission(s): ${missingPermissions.join(", ")}.`,
      });
      return;
    }

    next();
  };
}

/**
 * Middleware requiring at least ONE of the specified permissions.
 * Standard deny-by-default behavior:
 * - Admin has full authority.
 * - Employees must have at least one of the listed permissions.
 * - Deactivated accounts are rejected.
 */
export function requireAnyPermission(...allowedPermissions: Permission[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // 1. Ensure user is authenticated
    if (!req.user || !req.user.id) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        try {
          const result = await validateBearerToken(token);
          if (result.valid && result.user) {
            req.user = {
              id: result.user.id,
              role: result.user.role,
              phone: result.user.phone,
              email: result.user.email,
              tokenVersion: result.user.tokenVersion,
            };
          }
        } catch {
          // Token invalid or expired
        }
      }
    }

    if (!req.user || !req.user.id) {
      res.status(401).json({
        success: false,
        message: "Authentication required: Please log in to access this resource.",
      });
      return;
    }

    // 2. ADMIN possesses full system authority
    if (req.user.role === "ADMIN") {
      req.user.permissions = [...ALL_PERMISSIONS];
      return next();
    }

    // 3. Deny non-EMPLOYEE roles by default
    if (req.user.role !== "EMPLOYEE") {
      res.status(403).json({
        success: false,
        message: "Forbidden: Access restricted to authorized personnel.",
      });
      return;
    }

    // 4. Verify account is still active
    const user = await userRepository.findById(req.user.id);
    if (!user || user.isActive === false) {
      res.status(403).json({
        success: false,
        message: "Forbidden: User account is deactivated or no longer exists.",
      });
      return;
    }

    // 5. Fetch granted permissions
    const grantedPermissions = await permissionRepository.getUserPermissions(req.user.id);
    req.user.permissions = grantedPermissions;

    // 6. Deny by default: check if user possesses ANY of the allowed permissions
    const hasAny = allowedPermissions.some((p) => grantedPermissions.includes(p));
    if (!hasAny) {
      res.status(403).json({
        success: false,
        message: `Forbidden: Missing required permission. Requires at least one of: ${allowedPermissions.join(", ")}.`,
      });
      return;
    }

    next();
  };
}

/**
 * Authentication middleware for private avatar streaming endpoint.
 * Strictly validates Bearer JWT token in Authorization header.
 * Static service keys (x-admin-key) are rejected.
 *
 * If missing or invalid -> returns 401 Unauthorized.
 * On success -> attaches decoded user to req.user and proceeds.
 */
export async function requireAvatarAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user && req.user.id) {
    return next();
  }

  // Check Authorization: Bearer <token>
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required: Missing or invalid Authorization header.",
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      message: "Authentication required: Missing token.",
    });
    return;
  }

  try {
    const result = await validateBearerToken(token);
    if (!result.valid || !result.user) {
      res.status(result.status || 401).json({
        success: false,
        message: result.message || "Authentication failed.",
      });
      return;
    }

    req.user = {
      id: result.user.id,
      role: result.user.role,
      phone: result.user.phone,
      email: result.user.email,
      tokenVersion: result.user.tokenVersion,
    };
    next();
  } catch (err) {
    next(err);
  }
}
