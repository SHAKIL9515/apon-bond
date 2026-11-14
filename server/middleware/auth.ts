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
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Middleware requiring authenticated JWT user.
 * Validates the Authorization: Bearer <token> header against env.JWT_SECRET.
 * On success, attaches decoded user { id, role, phone, email } to req.user.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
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
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    if (!decoded || !decoded.sub) {
      res.status(401).json({
        success: false,
        message: "Authentication failed: Invalid token payload.",
      });
      return;
    }

    req.user = {
      id: decoded.sub,
      role: decoded.role,
      phone: decoded.phone,
      email: decoded.email,
    };
    next();
  } catch (err: any) {
    const isExpired = err.name === "TokenExpiredError";
    res.status(401).json({
      success: false,
      message: isExpired
        ? "Authentication failed: Session token has expired."
        : "Authentication failed: Invalid token.",
    });
  }
}

/**
 * Optional authentication middleware.
 * If Authorization: Bearer <token> is present and valid, sets req.user.
 * If absent or invalid, simply proceeds without rejecting (req.user remains undefined).
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.slice(7).trim();
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    if (decoded && decoded.sub) {
      req.user = {
        id: decoded.sub,
        role: decoded.role,
        phone: decoded.phone,
        email: decoded.email,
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
    req.user = {
      id: "admin_service_key",
      role: "ADMIN",
    };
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
      const configuredAdminKey = env.ADMIN_KEY?.trim();
      const providedKey = req.headers["x-admin-key"];
      if (
        configuredAdminKey &&
        typeof providedKey === "string" &&
        providedKey.trim().length > 0 &&
        providedKey.trim() === configuredAdminKey
      ) {
        req.user = {
          id: "admin_service_key",
          role: "ADMIN",
          permissions: [...ALL_PERMISSIONS],
        };
        return next();
      }

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET) as any;
          if (decoded && decoded.sub) {
            req.user = {
              id: decoded.sub,
              role: decoded.role,
              phone: decoded.phone,
              email: decoded.email,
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
      const configuredAdminKey = env.ADMIN_KEY?.trim();
      const providedKey = req.headers["x-admin-key"];
      if (
        configuredAdminKey &&
        typeof providedKey === "string" &&
        providedKey.trim().length > 0 &&
        providedKey.trim() === configuredAdminKey
      ) {
        req.user = {
          id: "admin_service_key",
          role: "ADMIN",
          permissions: [...ALL_PERMISSIONS],
        };
        return next();
      }

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        try {
          const decoded = jwt.verify(token, env.JWT_SECRET) as any;
          if (decoded && decoded.sub) {
            req.user = {
              id: decoded.sub,
              role: decoded.role,
              phone: decoded.phone,
              email: decoded.email,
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
 * Validates either:
 * 1. Bearer JWT token in Authorization header.
 * 2. x-admin-key header strictly matching env.ADMIN_KEY.
 *
 * If missing or invalid -> returns 401 Unauthorized.
 * On success -> attaches decoded user to req.user and proceeds.
 */
export async function requireAvatarAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.user && req.user.id) {
    return next();
  }

  // 1. Check x-admin-key
  const configuredAdminKey = env.ADMIN_KEY?.trim();
  const providedKey = req.headers["x-admin-key"];
  if (
    configuredAdminKey &&
    typeof providedKey === "string" &&
    providedKey.trim().length > 0 &&
    providedKey.trim() === configuredAdminKey
  ) {
    req.user = {
      id: "admin_service_key",
      role: "ADMIN",
      permissions: [...ALL_PERMISSIONS],
    };
    return next();
  }

  // 2. Check Authorization: Bearer <token>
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
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    if (!decoded || !decoded.sub) {
      res.status(401).json({
        success: false,
        message: "Authentication failed: Invalid token payload.",
      });
      return;
    }
    req.user = {
      id: decoded.sub,
      role: decoded.role,
      phone: decoded.phone,
      email: decoded.email,
    };
    next();
  } catch (err: any) {
    const isExpired = err.name === "TokenExpiredError";
    res.status(401).json({
      success: false,
      message: isExpired
        ? "Authentication failed: Session token has expired."
        : "Authentication failed: Invalid token.",
    });
  }
}
