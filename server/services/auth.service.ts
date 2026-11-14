import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { permissionRepository, userRepository } from "../repositories/index.js";
import { ALL_PERMISSIONS, type Permission, type Role, type User } from "../repositories/types.js";

export interface RegisterDTO {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  role?: Role;
}

export interface LoginDTO {
  identifier?: string;
  phone?: string;
  email?: string;
  password: string;
}

export class AuthService {
  async register(data: RegisterDTO): Promise<{
    user: Omit<User, "passwordHash">;
    token: string;
    notice: string;
  }> {
    const existingPhone = await userRepository.findByPhone(data.phone);
    if (existingPhone) {
      const error: any = new Error("An account with this phone number is already registered.");
      error.status = 409;
      throw error;
    }

    if (data.email && data.email.trim()) {
      const existingEmail = await userRepository.findByEmail(data.email.trim());
      if (existingEmail) {
        const error: any = new Error("An account with this email address is already registered.");
        error.status = 409;
        throw error;
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    // Enforce role safety: public registration can only create PATIENT or NURSE accounts (never ADMIN)
    const assignedRole: Role = data.role === "NURSE" ? "NURSE" : "PATIENT";

    const newUser = await userRepository.create({
      fullName: data.fullName,
      phone: data.phone,
      email: data.email?.trim() || undefined,
      passwordHash,
      role: assignedRole,
    });

    const token = jwt.sign(
      {
        sub: newUser.id,
        role: newUser.role,
        phone: newUser.phone,
        email: newUser.email,
        tokenVersion: newUser.tokenVersion,
      },
      env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const { passwordHash: _, ...userWithoutPassword } = newUser;

    return {
      user: userWithoutPassword,
      token,
      notice: "Account registered successfully and stored securely.",
    };
  }

  async login(data: LoginDTO): Promise<{
    user: Omit<User, "passwordHash">;
    token: string;
    notice: string;
  }> {
    const rawIdentifier = (data.identifier || data.phone || data.email || "").trim();
    if (!rawIdentifier) {
      const error: any = new Error("Phone number or email address is required.");
      error.status = 400;
      throw error;
    }

    const user = await userRepository.findByIdentifier(rawIdentifier);
    if (!user) {
      const error: any = new Error("Invalid phone number/email or password.");
      error.status = 401;
      throw error;
    }

    const matches = await bcrypt.compare(data.password, user.passwordHash);
    if (!matches) {
      const error: any = new Error("Invalid phone number/email or password.");
      error.status = 401;
      throw error;
    }

    if (user.isActive === false) {
      const error: any = new Error("Account is deactivated. Please contact an administrator.");
      error.status = 403;
      throw error;
    }

    const token = jwt.sign(
      {
        sub: user.id,
        role: user.role,
        phone: user.phone,
        email: user.email,
        tokenVersion: user.tokenVersion,
      },
      env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const { passwordHash: _, ...userWithoutPassword } = user;

    let permissions: Permission[] | undefined;
    if (user.role === "EMPLOYEE") {
      permissions = await permissionRepository.getUserPermissions(user.id);
    } else if (user.role === "ADMIN") {
      permissions = [...ALL_PERMISSIONS];
    }

    return {
      user: {
        ...userWithoutPassword,
        ...(permissions ? { permissions } : {}),
      },
      token,
      notice: "Authenticated successfully.",
    };
  }
}

export const authService = new AuthService();
