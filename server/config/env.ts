import path from "path";
import "dotenv/config";

const rawCors = process.env.CORS_ORIGIN || "http://localhost:5173,http://localhost:8443";
const corsOrigins = rawCors
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || "development";

/**
 * Resolves and validates JWT_SECRET based on runtime environment.
 *
 * Security Requirements:
 * 1. In production (NODE_ENV=production), JWT_SECRET is mandatory from environment variables.
 * 2. In production, JWT_SECRET must be at least 32 characters for HMAC-SHA256 security.
 * 3. Never falls back to a default or hardcoded secret in production.
 * 4. Error messages never expose or log the secret value.
 * 5. Preserves a development fallback for local testing and non-production environments.
 */
export function resolveJwtSecret(currentEnv: string, rawSecret?: string): string {
  const isProduction = currentEnv === "production";
  const trimmed = rawSecret?.trim();

  if (isProduction) {
    if (!trimmed) {
      throw new Error(
        "FATAL CONFIGURATION ERROR: JWT_SECRET environment variable is mandatory in production.",
      );
    }
    if (trimmed.length < 32) {
      throw new Error(
        "FATAL CONFIGURATION ERROR: JWT_SECRET must be at least 32 characters in production for cryptographic security.",
      );
    }
    return trimmed;
  }

  // Development and test fallback
  return trimmed || "apon-bond-local-dev-secret-key-2026";
}

export const env = {
  PORT: parseInt(process.env.PORT || "5000", 10),
  HOST: process.env.HOST || "0.0.0.0",
  NODE_ENV: nodeEnv,
  CORS_ORIGINS: corsOrigins,
  JWT_SECRET: resolveJwtSecret(nodeEnv, process.env.JWT_SECRET),
  DATABASE_URL: process.env.DATABASE_URL || "",
  ADMIN_KEY: process.env.ADMIN_KEY || "",
  STORAGE_ROOT: process.env.STORAGE_ROOT || path.resolve(process.cwd(), "storage", "uploads"),
};
