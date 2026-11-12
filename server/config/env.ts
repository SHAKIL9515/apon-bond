import "dotenv/config";

const rawCors = process.env.CORS_ORIGIN || "http://localhost:5173,http://localhost:8443";
const corsOrigins = rawCors
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  PORT: parseInt(process.env.PORT || "5000", 10),
  HOST: process.env.HOST || "0.0.0.0",
  NODE_ENV: process.env.NODE_ENV || "development",
  CORS_ORIGINS: corsOrigins,
  JWT_SECRET: process.env.JWT_SECRET || "apon-bond-local-dev-secret-key-2026",
  DATABASE_URL: process.env.DATABASE_URL || "",
  ADMIN_KEY: process.env.ADMIN_KEY || "",
};
