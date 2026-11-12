import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { userRepository } from "../repositories/inMemory.repository.js";
import type { Role, User } from "../repositories/types.js";

export interface RegisterDTO {
  fullName: string;
  phone: string;
  password: string;
  role?: Role;
}

export interface LoginDTO {
  phone: string;
  password: string;
}

export class AuthService {
  async register(data: RegisterDTO): Promise<{
    user: Omit<User, "passwordHash">;
    token: string;
    notice: string;
  }> {
    const existing = await userRepository.findByPhone(data.phone);
    if (existing) {
      const error: any = new Error("An account with this phone number is already registered.");
      error.status = 409;
      throw error;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    const newUser = await userRepository.create({
      fullName: data.fullName,
      phone: data.phone,
      passwordHash,
      role: data.role || "PATIENT",
    });

    const token = jwt.sign(
      { sub: newUser.id, role: newUser.role, phone: newUser.phone },
      env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const { passwordHash: _, ...userWithoutPassword } = newUser;

    return {
      user: userWithoutPassword,
      token,
      notice: "Demo account created in temporary in-memory store. Data will reset on server restart.",
    };
  }

  async login(data: LoginDTO): Promise<{
    user: Omit<User, "passwordHash">;
    token: string;
    notice: string;
  }> {
    const user = await userRepository.findByPhone(data.phone);
    if (!user) {
      const error: any = new Error("Invalid phone number or password.");
      error.status = 401;
      throw error;
    }

    const matches = await bcrypt.compare(data.password, user.passwordHash);
    if (!matches) {
      const error: any = new Error("Invalid phone number or password.");
      error.status = 401;
      throw error;
    }

    const token = jwt.sign(
      { sub: user.id, role: user.role, phone: user.phone },
      env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    const { passwordHash: _, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
      token,
      notice: "Authenticated via temporary in-memory store.",
    };
  }
}

export const authService = new AuthService();
