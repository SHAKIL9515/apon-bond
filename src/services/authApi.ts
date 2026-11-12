import { request } from "./api";

export interface RegisterInput {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  role?: "PATIENT" | "NURSE";
}

export interface LoginInput {
  identifier?: string;
  phone?: string;
  password: string;
}

export interface AuthUser {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  role: "PATIENT" | "NURSE" | "ADMIN";
  createdAt: string;
}

export interface AuthResult {
  user: AuthUser;
  token: string;
  notice: string;
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const res = await request<AuthResult>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });

  if (!res.data) {
    throw new Error(res.message || "Registration failed");
  }

  return res.data;
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const payload = {
    identifier: (input.identifier || input.phone || "").trim(),
    password: input.password,
  };

  const res = await request<AuthResult>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!res.data) {
    throw new Error(res.message || "Login failed");
  }

  return res.data;
}
