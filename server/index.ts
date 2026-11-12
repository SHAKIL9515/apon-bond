import cors, { type CorsOptions } from "cors";
import express from "express";
import { env } from "./config/env.js";
import { isDatabaseConfigured, isDatabaseConnected, testConnection } from "./db/client.js";
import { initializeDatabase } from "./db/schema.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authRoutes } from "./routes/auth.routes.js";
import { bookingRoutes } from "./routes/booking.routes.js";
import { contactRoutes } from "./routes/contact.routes.js";
import { serviceRoutes } from "./routes/service.routes.js";
import { nurseRoutes } from "./routes/nurse.routes.js";
import { adminRoutes } from "./routes/admin.routes.js";

const app = express();

// Dynamically handle CORS for local dev (Vite default & preview) and production Vercel frontend
const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests or matching origins
    if (!origin) return callback(null, true);
    if (env.NODE_ENV === "development") return callback(null, true);

    const isAllowed = env.CORS_ORIGINS.some(
      (allowed) => origin === allowed || origin.endsWith(".vercel.app"),
    );

    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error(`CORS origin '${origin}' is not permitted.`));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));

// Scoped JSON body parser strictly for nurse profile uploads (allows up to 2.5MB for expanded profile and photo payloads)
app.use("/api/nurse/profile", express.json({ limit: "2500kb" }));

// Standard global JSON body parser for all other application routes (default 100kb preserved)
app.use(express.json());

// System Health & Storage Status
app.get("/api/health", (_req, res) => {
  const dbActive = isDatabaseConfigured() && isDatabaseConnected();
  res.status(200).json({
    status: "ok",
    service: "Apon Bond Healthcare API",
    storage: dbActive ? "postgresql" : "temporary_in_memory",
    database: isDatabaseConfigured()
      ? dbActive
        ? "connected"
        : "configured_initializing"
      : "not_configured",
    notice: dbActive
      ? "Persistent storage enabled via PostgreSQL."
      : "Development mode: in-memory fallback storage active (DATABASE_URL not configured).",
    timestamp: new Date().toISOString(),
  });
});

// Mount modular REST API routes
app.use("/api/auth", authRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api", serviceRoutes);
app.use("/api", nurseRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/admin", adminRoutes);

// Centralized error handler
app.use(errorHandler);

// Attempt database initialization if configured
if (isDatabaseConfigured()) {
  testConnection()
    .then((connected) => {
      if (connected) {
        initializeDatabase().catch((err) => {
          console.error("PostgreSQL schema initialization error:", err.message);
        });
      } else {
        console.warn("PostgreSQL connection failed. Using in-memory fallback.");
      }
    })
    .catch((err) => {
      console.error("Database connection probe error:", err.message);
    });
}

// Start server
const server = app.listen(env.PORT, env.HOST, () => {
  const mode = isDatabaseConfigured()
    ? "PostgreSQL (Persistent Storage)"
    : "In-Memory (Demo Mode - No database attached)";

  console.log(`
=====================================================
  Apon Bond Healthcare API running on port ${env.PORT}
  Host: ${env.HOST}
  Environment: ${env.NODE_ENV}
  Storage Mode: ${mode}
=====================================================
  `);
});

export default app;
export { server };
