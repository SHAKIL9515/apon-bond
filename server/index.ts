import cors, { type CorsOptions } from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authRoutes } from "./routes/auth.routes.js";
import { bookingRoutes } from "./routes/booking.routes.js";
import { contactRoutes } from "./routes/contact.routes.js";
import { serviceRoutes } from "./routes/service.routes.js";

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
app.use(express.json());

// System Health & In-Memory Storage Status
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "Apon Bond Healthcare API",
    storage: "temporary_in_memory",
    notice:
      "All bookings, registrations, and inquiries are stored in temporary in-memory store. Data will reset on server restart.",
    timestamp: new Date().toISOString(),
  });
});

// Mount modular REST API routes
app.use("/api/auth", authRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api", serviceRoutes);
app.use("/api/contact", contactRoutes);

// Centralized error handler
app.use(errorHandler);

// Start server
const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`
=====================================================
  Apon Bond Healthcare API running on port ${env.PORT}
  Host: ${env.HOST}
  Environment: ${env.NODE_ENV}
  Storage Mode: In-Memory (No database attached)
  Notice: User accounts & bookings reset on restart
=====================================================
  `);
});

export default app;
export { server };
