import type { NextFunction, Request, Response } from "express";
import { authService } from "../services/auth.service.js";
import { permissionRepository, userRepository } from "../repositories/index.js";
import { ALL_PERMISSIONS, type Permission } from "../repositories/types.js";

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.register(req.body);
      res.status(201).json({
        success: true,
        message: "Registration successful",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.login(req.body);
      res.status(200).json({
        success: true,
        message: "Login successful",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const user = await userRepository.findById(req.user.id);
      if (!user) {
        res.status(404).json({
          success: false,
          message: "User account not found.",
        });
        return;
      }

      if (user.isActive === false) {
        res.status(403).json({
          success: false,
          message: "User account is deactivated.",
        });
        return;
      }

      let permissions: Permission[] | undefined;
      if (user.role === "EMPLOYEE") {
        permissions = await permissionRepository.getUserPermissions(user.id);
      } else if (user.role === "ADMIN") {
        permissions = [...ALL_PERMISSIONS];
      }

      const { passwordHash: _, ...safeUser } = user;
      res.status(200).json({
        success: true,
        message: "User profile retrieved successfully",
        data: {
          user: {
            ...safeUser,
            ...(permissions ? { permissions } : {}),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
