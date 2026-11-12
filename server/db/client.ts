import pg from "pg";
import { env } from "../config/env.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;
let isConnected = false;

export function isDatabaseConfigured(): boolean {
  return Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
}

export function getPool(): pg.Pool | null {
  if (!isDatabaseConfigured()) {
    return null;
  }

  if (!pool) {
    const isLocal =
      env.DATABASE_URL.includes("localhost") ||
      env.DATABASE_URL.includes("127.0.0.1");
    const hasSslDisable = env.DATABASE_URL.includes("sslmode=disable");
    const ssl = isLocal || hasSslDisable ? false : { rejectUnauthorized: false };

    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    pool.on("error", (err) => {
      console.error("Unexpected error on idle PostgreSQL client:", err.message);
    });
  }

  return pool;
}

export async function testConnection(): Promise<boolean> {
  const p = getPool();
  if (!p) return false;

  try {
    const client = await p.connect();
    try {
      await client.query("SELECT 1;");
      isConnected = true;
      return true;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error("PostgreSQL connection attempt failed:", err.message);
    isConnected = false;
    return false;
  }
}

export function isDatabaseConnected(): boolean {
  return isConnected;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    isConnected = false;
  }
}
