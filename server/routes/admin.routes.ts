import { Router, type Request, type Response } from "express";
import { getPool, isDatabaseConfigured } from "../db/client.js";
import { requireAdminAuth } from "../middleware/auth.js";
import { employeeRoutes } from "./employee.routes.js";
import {
  activityLogRepository,
  bookingRepository,
  userRepository,
} from "../repositories/index.js";

export const adminRoutes = Router();

// Enforce admin authentication on all routes in this router
adminRoutes.use(requireAdminAuth);

// Mount Employee & Custom Permission Administration routes under /api/admin/employees
adminRoutes.use("/employees", employeeRoutes);

/**
 * Admin Overview Statistics: GET /api/admin/stats
 */
adminRoutes.get("/stats", async (_req: Request, res: Response): Promise<void> => {
  try {
    const [patients, nurses, employees, allBookings, activities] = await Promise.all([
      userRepository.listByRole("PATIENT"),
      userRepository.listByRole("NURSE"),
      userRepository.listByRole("EMPLOYEE"),
      bookingRepository.listAll(),
      activityLogRepository.listAll(10),
    ]);

    const pending = allBookings.filter((b) => b.status === "PENDING").length;
    const confirmed = allBookings.filter((b) => b.status === "CONFIRMED").length;
    const completed = allBookings.filter((b) => b.status === "COMPLETED").length;
    const cancelled = allBookings.filter((b) => b.status === "CANCELLED").length;

    res.status(200).json({
      success: true,
      data: {
        counts: {
          totalBookings: allBookings.length,
          pendingBookings: pending,
          confirmedBookings: confirmed,
          completedBookings: completed,
          cancelledBookings: cancelled,
          totalPatients: patients.length,
          totalNurses: nurses.length,
          totalEmployees: employees.length,
        },
        recentBookings: allBookings.slice(0, 8),
        recentActivities: activities,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to retrieve admin stats.",
    });
  }
});

/**
 * Admin Bookings Management: GET /api/admin/bookings
 */
adminRoutes.get("/bookings", async (req: Request, res: Response): Promise<void> => {
  try {
    const all = await bookingRepository.listAll();
    const statusFilter = typeof req.query.status === "string" ? req.query.status.toUpperCase() : null;
    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : null;

    let filtered = all;
    if (statusFilter && statusFilter !== "ALL") {
      filtered = filtered.filter((b) => b.status === statusFilter);
    }
    if (search) {
      filtered = filtered.filter(
        (b) =>
          b.referenceCode.toLowerCase().includes(search) ||
          b.patientName.toLowerCase().includes(search) ||
          b.patientPhone.includes(search) ||
          b.serviceTitle.toLowerCase().includes(search),
      );
    }

    res.status(200).json({
      success: true,
      data: filtered,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch bookings.",
    });
  }
});

/**
 * Admin Update Booking Status & Nurse Assignment: PATCH /api/admin/bookings/:id/status
 */
adminRoutes.patch("/bookings/:id/status", async (req: Request, res: Response): Promise<void> => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
    const { status, assignedNurseId, assignedNurseName } = req.body;

    const allowed = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];
    if (!status || !allowed.includes(status.toUpperCase())) {
      res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${allowed.join(", ")}`,
      });
      return;
    }

    const updated = await bookingRepository.updateStatus(
      id,
      status.toUpperCase() as any,
      assignedNurseId,
      assignedNurseName,
    );

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
      return;
    }

    await activityLogRepository.create({
      actorName: req.user?.id || "Admin",
      action: "BOOKING_STATUS_UPDATED",
      targetType: "BOOKING",
      targetId: id,
      details: {
        referenceCode: updated.referenceCode,
        newStatus: updated.status,
        assignedNurse: assignedNurseName || null,
      },
    }).catch(() => {});

    res.status(200).json({
      success: true,
      message: "Booking status updated successfully.",
      data: updated,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to update booking status.",
    });
  }
});

/**
 * Admin Patient Directory: GET /api/admin/patients
 */
adminRoutes.get("/patients", async (_req: Request, res: Response): Promise<void> => {
  try {
    const patients = await userRepository.listByRole("PATIENT");
    const safePatients = patients.map(({ passwordHash: _, ...safe }) => safe);
    res.status(200).json({
      success: true,
      data: safePatients,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch patients.",
    });
  }
});

/**
 * Admin Nurse Directory: GET /api/admin/nurses
 */
adminRoutes.get("/nurses", async (_req: Request, res: Response): Promise<void> => {
  try {
    const nurses = await userRepository.listByRole("NURSE");
    const safeNurses = nurses.map(({ passwordHash: _, ...safe }) => safe);
    res.status(200).json({
      success: true,
      data: safeNurses,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch nurses.",
    });
  }
});

/**
 * Admin Activity Logs (Tamper-evident audit trail): GET /api/admin/activity-logs
 */
adminRoutes.get("/activity-logs", async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = typeof req.query.limit === "string" ? Math.min(parseInt(req.query.limit, 10) || 50, 200) : 50;
    const logs = await activityLogRepository.listAll(limit);
    res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch activity logs.",
    });
  }
});

/**
 * Secure Database Diagnostic Endpoint: GET /api/admin/db-diagnostics
 *
 * Security Requirements Satisfied:
 * 1. Requires valid Admin JWT or ADMIN_KEY from environment variables (mandatory in production; no hardcoded fallback).
 * 2. Strictly read-only queries (SELECT 1, information_schema views, COUNT(*)).
 * 3. Never returns passwords, password hashes, DATABASE_URL, JWT secrets, or personal user records.
 * 4. Exposes only schema metadata, table names, constraints, and aggregate row counts.
 * 5. Comprehensive error handling with released database clients.
 */
adminRoutes.get("/db-diagnostics", async (_req: Request, res: Response): Promise<void> => {
  const dbConfigured = isDatabaseConfigured();
  if (!dbConfigured) {
    res.status(200).json({
      success: true,
      storage: "in_memory",
      database: "not_configured",
      connected: false,
      message: "Running in local development mode without PostgreSQL.",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  const pool = getPool();
  if (!pool) {
    res.status(500).json({
      success: false,
      storage: "postgresql",
      database: "pool_not_initialized",
      connected: false,
      message: "Database connection pool is not initialized.",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  let client;
  try {
    client = await pool.connect();

    // 1. Connection check (Read-only probe)
    await client.query("SELECT 1;");

    // 2. Table existence check (Read-only from information_schema)
    const tablesResult = await client.query(
      `SELECT table_name 
       FROM information_schema.tables 
       WHERE table_schema = 'public' 
       ORDER BY table_name;`
    );
    const existingTables: string[] = tablesResult.rows.map((r: any) => r.table_name);

    // 3. Schema column metadata (Read-only, no personal records or data values)
    const columnsResult = await client.query(
      `SELECT 
         table_name, 
         column_name, 
         data_type, 
         is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public' 
         AND table_name IN ('users', 'bookings', 'contact_messages', 'user_permissions')
       ORDER BY table_name, ordinal_position;`
    );

    // 4. Primary keys, foreign keys and unique constraints (Read-only metadata)
    const constraintsResult = await client.query(
      `SELECT 
         tc.table_name, 
         tc.constraint_name, 
         tc.constraint_type,
         kcu.column_name
       FROM information_schema.table_constraints tc
       LEFT JOIN information_schema.key_column_usage kcu 
         ON tc.constraint_name = kcu.constraint_name 
         AND tc.table_schema = kcu.table_schema
       WHERE tc.table_schema = 'public' 
         AND tc.table_name IN ('users', 'bookings', 'contact_messages', 'user_permissions')
       ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name;`
    );

    // 5. Aggregate record counts (Read-only COUNT queries)
    let userCount = 0;
    let bookingCount = 0;
    let contactCount = 0;

    if (existingTables.includes("users")) {
      const uRes = await client.query("SELECT COUNT(*)::int as count FROM users;");
      userCount = uRes.rows[0]?.count ?? 0;
    }

    if (existingTables.includes("bookings")) {
      const bRes = await client.query("SELECT COUNT(*)::int as count FROM bookings;");
      bookingCount = bRes.rows[0]?.count ?? 0;
    }

    if (existingTables.includes("contact_messages")) {
      const cRes = await client.query("SELECT COUNT(*)::int as count FROM contact_messages;");
      contactCount = cRes.rows[0]?.count ?? 0;
    }

    let permissionCount = 0;
    if (existingTables.includes("user_permissions")) {
      const pRes = await client.query("SELECT COUNT(*)::int as count FROM user_permissions;");
      permissionCount = pRes.rows[0]?.count ?? 0;
    }

    // Role breakdown (anonymized aggregates only, no names, phones, or emails)
    let usersByRole: Array<{ role: string; count: number }> = [];
    if (existingTables.includes("users")) {
      const roleRes = await client.query(
        "SELECT role, COUNT(*)::int as count FROM users GROUP BY role ORDER BY role;"
      );
      usersByRole = roleRes.rows;
    }

    // Booking status breakdown (anonymized aggregates only)
    let bookingsByStatus: Array<{ status: string; count: number }> = [];
    if (existingTables.includes("bookings")) {
      const statusRes = await client.query(
        "SELECT status, COUNT(*)::int as count FROM bookings GROUP BY status ORDER BY status;"
      );
      bookingsByStatus = statusRes.rows;
    }

    res.status(200).json({
      success: true,
      storage: "postgresql",
      database: "connected",
      connected: true,
      schema: {
        tables: existingTables,
        columns: columnsResult.rows.map((r: any) => ({
          tableName: r.table_name,
          columnName: r.column_name,
          dataType: r.data_type,
          isNullable: r.is_nullable,
        })),
        constraints: constraintsResult.rows.map((r: any) => ({
          tableName: r.table_name,
          constraintName: r.constraint_name,
          constraintType: r.constraint_type,
          columnName: r.column_name,
        })),
      },
      counts: {
        users: userCount,
        bookings: bookingCount,
        contactMessages: contactCount,
        userPermissions: permissionCount,
      },
      breakdowns: {
        usersByRole,
        bookingsByStatus,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      storage: "postgresql",
      database: "query_failed",
      connected: false,
      error: err.message || "Database diagnostic query failed.",
      timestamp: new Date().toISOString(),
    });
  } finally {
    if (client) {
      client.release();
    }
  }
});
