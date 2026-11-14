import { Router, type Request, type Response } from "express";
import { getPool, isDatabaseConfigured } from "../db/client.js";
import { requireAdminAuth, requireAuth, requireRole, requirePermission, requireAnyPermission } from "../middleware/auth.js";
import { employeeRoutes } from "./employee.routes.js";
import { adminServiceController } from "../controllers/adminService.controller.js";
import {
  createCategorySchema,
  createServiceSchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
  approveDeactivationRequestSchema,
  rejectDeactivationRequestSchema,
  listDeactivationRequestsQuerySchema,
  validateBody,
  validateQuery,
} from "../middleware/validate.js";
import { deactivationRequestController } from "../controllers/deactivationRequest.controller.js";
import {
  activityLogRepository,
  bookingRepository,
  contactRepository,
  nurseProfileRepository,
  userRepository,
  type NurseApplicationStatus,
} from "../repositories/index.js";

export const adminRoutes = Router();

// Mount Employee & Custom Permission Administration routes under /api/admin/employees (strictly Admin only)
adminRoutes.use("/employees", requireAdminAuth, employeeRoutes);

// ============================================================================
// Service Category Management: /api/admin/service-categories
// Strictly Admin only (requireAuth, requireRole("ADMIN"))
// ============================================================================
adminRoutes.get(
  "/service-categories",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.getAllCategories(req, res, next);
  },
);

adminRoutes.post(
  "/service-categories",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(createCategorySchema),
  (req, res, next) => {
    adminServiceController.createCategory(req, res, next);
  },
);

adminRoutes.patch(
  "/service-categories/:id",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(updateCategorySchema),
  (req, res, next) => {
    adminServiceController.updateCategory(req, res, next);
  },
);

adminRoutes.patch(
  "/service-categories/:id/status",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(updateCategoryStatusSchema),
  (req, res, next) => {
    adminServiceController.updateCategoryStatus(req, res, next);
  },
);

// Category Image Upload (Standalone)
adminRoutes.post(
  "/service-categories/upload-image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.uploadCategoryImage(req, res, next);
  },
);

// Category Image Upload / Replace (Specific category)
adminRoutes.post(
  "/service-categories/:id/image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.uploadCategoryImage(req, res, next);
  },
);

// Category Image Remove
adminRoutes.delete(
  "/service-categories/:id/image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.removeCategoryImage(req, res, next);
  },
);

// ============================================================================
// Service Catalog & Pricing Management: /api/admin/services
// Strictly Admin only (requireAuth, requireRole("ADMIN"))
// ============================================================================
adminRoutes.get(
  "/services",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.getAllServices(req, res, next);
  },
);

adminRoutes.get(
  "/services/:id",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.getServiceById(req, res, next);
  },
);

adminRoutes.post(
  "/services",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(createServiceSchema),
  (req, res, next) => {
    adminServiceController.createService(req, res, next);
  },
);

adminRoutes.patch(
  "/services/:id",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(updateServiceSchema),
  (req, res, next) => {
    adminServiceController.updateService(req, res, next);
  },
);

adminRoutes.patch(
  "/services/:id/status",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(updateServiceStatusSchema),
  (req, res, next) => {
    adminServiceController.updateServiceStatus(req, res, next);
  },
);

// Service Image Upload (Standalone)
adminRoutes.post(
  "/services/upload-image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.uploadServiceImage(req, res, next);
  },
);

// Service Image Upload / Replace (Specific service)
adminRoutes.post(
  "/services/:id/image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.uploadServiceImage(req, res, next);
  },
);

// Service Image Remove
adminRoutes.delete(
  "/services/:id/image",
  requireAuth,
  requireRole("ADMIN"),
  (req, res, next) => {
    adminServiceController.removeServiceImage(req, res, next);
  },
);

/**
 * Admin Overview Statistics: GET /api/admin/stats
 * Accessible to Admin and active Staff/Employees
 */
adminRoutes.get("/stats", requirePermission(), async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const isAdmin = user?.role === "ADMIN";
    const userPermissions = user?.permissions || [];
    const hasBookingsRead = isAdmin || userPermissions.includes("bookings:read");
    const hasPatientsRead = isAdmin || userPermissions.includes("patients:read");
    const hasNursesRead = isAdmin || userPermissions.includes("nurses:read");
    const hasEmployeesRead = isAdmin;

    const [patients, nurses, employees, allBookings, activities] = await Promise.all([
      hasPatientsRead ? userRepository.listByRole("PATIENT") : Promise.resolve([]),
      hasNursesRead ? userRepository.listByRole("NURSE") : Promise.resolve([]),
      hasEmployeesRead ? userRepository.listByRole("EMPLOYEE") : Promise.resolve([]),
      hasBookingsRead ? bookingRepository.listAll() : Promise.resolve([]),
      isAdmin ? activityLogRepository.listAll(10) : Promise.resolve([]),
    ]);

    const pending = allBookings.filter((b) => b.status === "PENDING").length;
    const confirmed = allBookings.filter((b) => b.status === "CONFIRMED").length;
    const completed = allBookings.filter((b) => b.status === "COMPLETED").length;
    const cancelled = allBookings.filter((b) => b.status === "CANCELLED").length;

    // Date-based operational metrics
    const todayStr = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const todayBookings = allBookings.filter((b) => b.preferredDate === todayStr).length;
    const upcomingBookings = allBookings.filter((b) => b.preferredDate > todayStr && b.status !== "CANCELLED").length;

    // Popular services breakdown
    const serviceCountsMap = new Map<string, number>();
    for (const b of allBookings) {
      if (b.serviceTitle) {
        serviceCountsMap.set(b.serviceTitle, (serviceCountsMap.get(b.serviceTitle) || 0) + 1);
      }
    }
    const serviceBreakdown = Array.from(serviceCountsMap.entries())
      .map(([serviceTitle, count]) => ({ serviceTitle, count }))
      .sort((a, b) => b.count - a.count);

    // If employee, show how many are assigned to them
    const myAssignedCount = user?.id ? allBookings.filter((b) => b.assignedEmployeeId === user.id).length : 0;

    // Privacy-preserving recent bookings: mask phone numbers for non-admin staff
    const sanitizedRecentBookings = allBookings.slice(0, 8).map((b) => ({
      ...b,
      patientPhone: isAdmin
        ? b.patientPhone
        : b.patientPhone
          ? b.patientPhone.length >= 7
            ? `${b.patientPhone.slice(0, 3)}****${b.patientPhone.slice(-4)}`
            : "***"
          : "",
    }));

    res.status(200).json({
      success: true,
      data: {
        counts: {
          totalBookings: hasBookingsRead ? allBookings.length : 0,
          pendingBookings: hasBookingsRead ? pending : 0,
          confirmedBookings: hasBookingsRead ? confirmed : 0,
          completedBookings: hasBookingsRead ? completed : 0,
          cancelledBookings: hasBookingsRead ? cancelled : 0,
          totalPatients: hasPatientsRead ? patients.length : 0,
          totalNurses: hasNursesRead ? nurses.length : 0,
          totalEmployees: hasEmployeesRead ? employees.length : 0,
        },
        operationalSummary: hasBookingsRead
          ? {
              todayBookings,
              upcomingBookings,
              serviceBreakdown,
              myAssignedBookings: myAssignedCount,
            }
          : undefined,
        recentBookings: hasBookingsRead ? sanitizedRecentBookings : [],
        recentActivities: isAdmin ? activities : [],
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
 * Operational Service Request Queue & Care Bookings Management: GET /api/admin/bookings
 */
adminRoutes.get("/bookings", requireAnyPermission("bookings:read", "bookings:write"), async (req: Request, res: Response): Promise<void> => {
  try {
    const all = await bookingRepository.listAll();
    const statusFilter = typeof req.query.status === "string" ? req.query.status.toUpperCase() : null;
    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : null;
    const assignedEmployeeId = typeof req.query.assignedEmployeeId === "string" ? req.query.assignedEmployeeId : null;
    const assignedToMe = req.query.assignedToMe === "true" || req.query.assignedToMe === "1";
    const serviceFilter = typeof req.query.service === "string" ? req.query.service.trim().toLowerCase() : null;
    const dateFilter = typeof req.query.date === "string" ? req.query.date.trim() : null;

    let filtered = all;

    // Filter by status
    if (statusFilter && statusFilter !== "ALL") {
      filtered = filtered.filter((b) => b.status === statusFilter);
    }

    // Filter by assigned employee / My Queue
    if (assignedToMe && req.user?.id) {
      filtered = filtered.filter((b) => b.assignedEmployeeId === req.user?.id);
    } else if (assignedEmployeeId) {
      if (assignedEmployeeId === "unassigned") {
        filtered = filtered.filter((b) => !b.assignedEmployeeId);
      } else {
        filtered = filtered.filter((b) => b.assignedEmployeeId === assignedEmployeeId);
      }
    }

    // Filter by service
    if (serviceFilter && serviceFilter !== "all") {
      filtered = filtered.filter((b) => b.serviceTitle.toLowerCase() === serviceFilter);
    }

    // Filter by preferred date
    if (dateFilter) {
      filtered = filtered.filter((b) => b.preferredDate === dateFilter);
    }

    // Search query: reference code, patient name, phone, service, area, nurse, employee
    if (search) {
      filtered = filtered.filter(
        (b) =>
          b.referenceCode.toLowerCase().includes(search) ||
          b.patientName.toLowerCase().includes(search) ||
          b.patientPhone.includes(search) ||
          b.serviceTitle.toLowerCase().includes(search) ||
          b.area.toLowerCase().includes(search) ||
          (b.assignedNurseName && b.assignedNurseName.toLowerCase().includes(search)) ||
          (b.assignedEmployeeName && b.assignedEmployeeName.toLowerCase().includes(search)),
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
 * Operational Care Record Details & Audit Trail: GET /api/admin/bookings/:id/care-record
 */
adminRoutes.get("/bookings/:id/care-record", requireAnyPermission("bookings:read", "bookings:write"), async (req: Request, res: Response): Promise<void> => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
    const booking = await bookingRepository.findById(id);
    if (!booking) {
      res.status(404).json({ success: false, message: "Booking not found." });
      return;
    }

    // Retrieve activity audit history for this specific booking
    const allLogs = await activityLogRepository.listAll(100);
    const bookingLogs = allLogs.filter((l) => l.targetId === id || l.details?.referenceCode === booking.referenceCode);

    res.status(200).json({
      success: true,
      data: {
        booking,
        auditHistory: bookingLogs,
      },
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch care record details.",
    });
  }
});

/**
 * Operational Update Booking Care Record, Assignments & Status: PATCH /api/admin/bookings/:id/status
 */
adminRoutes.patch("/bookings/:id/status", requirePermission("bookings:write"), async (req: Request, res: Response): Promise<void> => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
    const {
      status,
      assignedNurseId,
      assignedNurseName,
      assignedEmployeeId,
      assignedEmployeeName,
      careNotes,
    } = req.body;

    const existing = await bookingRepository.findById(id);
    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
      return;
    }

    // Preserve previous snapshot values before in-place mutation
    const previousStatus = existing.status;
    const previousNurseId = existing.assignedNurseId;
    const previousNurseName = existing.assignedNurseName;
    const previousEmployeeId = existing.assignedEmployeeId;
    const previousEmployeeName = existing.assignedEmployeeName;
    const previousCareNotes = existing.careNotes;

    // 1. Status Transition Validation
    const allowedStatuses = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];
    let nextStatus = existing.status;
    if (status !== undefined) {
      const upperStatus = status.toUpperCase();
      if (!allowedStatuses.includes(upperStatus)) {
        res.status(400).json({
          success: false,
          message: `Invalid status. Allowed values: ${allowedStatuses.join(", ")}`,
        });
        return;
      }

      // Enforce valid lifecycle transitions for non-admin staff
      const VALID_TRANSITIONS: Record<string, string[]> = {
        PENDING: ["CONFIRMED", "CANCELLED"],
        CONFIRMED: ["COMPLETED", "CANCELLED"],
        COMPLETED: [],
        CANCELLED: [],
      };

      if (req.user?.role !== "ADMIN" && existing.status !== upperStatus) {
        const allowedNext = VALID_TRANSITIONS[existing.status] || [];
        if (!allowedNext.includes(upperStatus)) {
          res.status(400).json({
            success: false,
            message: `Invalid status transition from ${existing.status} to ${upperStatus}. Allowed transitions: ${allowedNext.join(", ") || "None (terminal state)"}.`,
          });
          return;
        }
      }
      nextStatus = upperStatus as any;
    }

    // 2. Employee Assignment Authorization
    let nextEmpId = existing.assignedEmployeeId;
    let nextEmpName = existing.assignedEmployeeName;
    if (assignedEmployeeId !== undefined || assignedEmployeeName !== undefined) {
      if (req.user?.role !== "ADMIN") {
        // Non-admin staff cannot reassign requests already owned by another staff member
        if (existing.assignedEmployeeId && existing.assignedEmployeeId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Forbidden: This care request is already assigned to another staff member. Only an administrator can reassign it.",
          });
          return;
        }
        // Staff members can only assign requests to themselves
        if (assignedEmployeeId && assignedEmployeeId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Forbidden: Staff members can only assign requests to themselves.",
          });
          return;
        }
      }
      nextEmpId = assignedEmployeeId ?? null;
      nextEmpName = assignedEmployeeName ?? null;
    }

    // 3. Nurse Assignment Authorization
    let nextNurseId = existing.assignedNurseId;
    let nextNurseName = existing.assignedNurseName;
    if (assignedNurseId !== undefined || assignedNurseName !== undefined) {
      const canAssignNurse =
        req.user?.role === "ADMIN" ||
        req.user?.permissions?.includes("nurses:write") ||
        req.user?.permissions?.includes("bookings:write");

      if (!canAssignNurse) {
        res.status(403).json({
          success: false,
          message: "Forbidden: Assigning nurses requires nurses:write or bookings:write permission.",
        });
        return;
      }
      nextNurseId = assignedNurseId ?? null;
      nextNurseName = assignedNurseName ?? null;
    }

    // 4. Care Notes Sanitization
    let nextCareNotes = existing.careNotes;
    if (careNotes !== undefined) {
      nextCareNotes = typeof careNotes === "string" ? careNotes.trim().slice(0, 1000) : null;
    }

    const updaterIdentifier = req.user?.phone || req.user?.id || req.user?.role || "Staff";

    const updated = await bookingRepository.updateCareRecord(id, {
      status: nextStatus,
      assignedNurseId: nextNurseId,
      assignedNurseName: nextNurseName,
      assignedEmployeeId: nextEmpId,
      assignedEmployeeName: nextEmpName,
      careNotes: nextCareNotes,
      updatedBy: updaterIdentifier,
    });

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Failed to update booking care record.",
      });
      return;
    }

    // 5. Tamper-evident Audit Logging
    const actorName = req.user?.phone || req.user?.id || "Admin";
    if (status !== undefined && status.toUpperCase() !== previousStatus) {
      await activityLogRepository.create({
        actorId: req.user?.id,
        actorName,
        action: "BOOKING_STATUS_UPDATED",
        targetType: "BOOKING",
        targetId: id,
        details: {
          referenceCode: updated.referenceCode,
          previousStatus,
          newStatus: updated.status,
          actorRole: req.user?.role || "STAFF",
        },
      }).catch(() => {});
    }

    if (
      (assignedNurseId !== undefined || assignedNurseName !== undefined) &&
      (nextNurseId !== previousNurseId || nextNurseName !== previousNurseName)
    ) {
      await activityLogRepository.create({
        actorId: req.user?.id,
        actorName,
        action: "BOOKING_NURSE_ASSIGNED",
        targetType: "BOOKING",
        targetId: id,
        details: {
          referenceCode: updated.referenceCode,
          assignedNurse: nextNurseName,
          assignedNurseId: nextNurseId,
          actorRole: req.user?.role || "STAFF",
        },
      }).catch(() => {});
    }

    if (
      (assignedEmployeeId !== undefined || assignedEmployeeName !== undefined) &&
      (nextEmpId !== previousEmployeeId || nextEmpName !== previousEmployeeName)
    ) {
      await activityLogRepository.create({
        actorId: req.user?.id,
        actorName,
        action: "BOOKING_EMPLOYEE_ASSIGNED",
        targetType: "BOOKING",
        targetId: id,
        details: {
          referenceCode: updated.referenceCode,
          assignedEmployee: nextEmpName,
          assignedEmployeeId: nextEmpId,
          actorRole: req.user?.role || "STAFF",
        },
      }).catch(() => {});
    }

    if (careNotes !== undefined && nextCareNotes !== previousCareNotes) {
      await activityLogRepository.create({
        actorId: req.user?.id,
        actorName,
        action: "BOOKING_CARE_NOTES_UPDATED",
        targetType: "BOOKING",
        targetId: id,
        details: {
          referenceCode: updated.referenceCode,
          notesLength: nextCareNotes?.length || 0,
          actorRole: req.user?.role || "STAFF",
        },
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: "Care booking record and assignments updated successfully.",
      data: updated,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to update booking care record.",
    });
  }
});

/**
 * Operational Patient Directory: GET /api/admin/patients
 */
adminRoutes.get("/patients", requirePermission("patients:read"), async (_req: Request, res: Response): Promise<void> => {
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
 * Operational Nurse Directory: GET /api/admin/nurses
 */
adminRoutes.get("/nurses", requireAnyPermission("nurses:read", "nurses:write", "bookings:write"), async (_req: Request, res: Response): Promise<void> => {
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
 * Nurse Applications Directory: GET /api/admin/nurse-applications
 * Protected: requires nurses:read or nurses:write permission (or ADMIN)
 */
adminRoutes.get(
  "/nurse-applications",
  requireAnyPermission("nurses:read", "nurses:write"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const statusQuery = typeof req.query.status === "string" ? req.query.status.toUpperCase() : undefined;
      
      // Explicitly guard: NOT_SUBMITTED draft profiles must NEVER appear in the Admin Review Queue
      if (statusQuery === "NOT_SUBMITTED") {
        res.status(200).json({
          success: true,
          data: [],
        });
        return;
      }

      const validStatus = statusQuery === "PENDING" || statusQuery === "APPROVED" || statusQuery === "REJECTED"
        ? (statusQuery as NurseApplicationStatus)
        : undefined;

      const applications = await nurseProfileRepository.listAllApplications(validStatus);
      res.status(200).json({
        success: true,
        data: applications,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || "Failed to fetch nurse applications.",
      });
    }
  },
);

/**
 * Nurse Application Decision: PATCH /api/admin/nurse-applications/:id/status
 * Protected: strictly requires nurses:write permission (or ADMIN)
 */
adminRoutes.patch(
  "/nurse-applications/:id/status",
  requireAnyPermission("nurses:write"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id) {
        res.status(400).json({ success: false, message: "Application ID is required." });
        return;
      }

      const { status, adminNotes } = req.body || {};
      if (status !== "APPROVED" && status !== "REJECTED") {
        res.status(400).json({
          success: false,
          message: "Status must be either APPROVED or REJECTED.",
        });
        return;
      }

      const existing = await nurseProfileRepository.findById(id);
      if (!existing) {
        res.status(404).json({
          success: false,
          message: "Nurse application was not found.",
        });
        return;
      }

      if ((existing.status as string) === "NOT_SUBMITTED") {
        res.status(400).json({
          success: false,
          message: "Cannot review or change status of a draft application that has not been submitted.",
        });
        return;
      }

      const reviewerId = req.user?.id || null;
      const cleanNotes = typeof adminNotes === "string" ? adminNotes.trim() : null;

      const updated = await nurseProfileRepository.updateStatus(
        id,
        status,
        reviewerId,
        cleanNotes,
      );

      // Audit Log
      await activityLogRepository.create({
        actorId: reviewerId,
        actorName: req.user?.phone || (req.user?.role === "ADMIN" ? "Administrator" : "Staff Reviewer"),
        action: status === "APPROVED" ? "NURSE_APPLICATION_APPROVED" : "NURSE_APPLICATION_REJECTED",
        targetType: "NURSE_APPLICATION",
        targetId: id,
        details: {
          applicantUserId: existing.userId,
          status,
          adminNotes: cleanNotes,
        },
      }).catch(() => {});

      res.status(200).json({
        success: true,
        message: `Nurse application has been ${status.toLowerCase()} successfully.`,
        data: updated,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err.message || "Failed to update nurse application status.",
      });
    }
  },
);

/**
 * Operational Customer Inquiries: GET /api/admin/messages
 */
adminRoutes.get("/messages", requirePermission("messages:read"), async (_req: Request, res: Response): Promise<void> => {
  try {
    const messages = await contactRepository.listAll();
    res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch contact messages.",
    });
  }
});

/**
 * Admin Activity Logs (Tamper-evident audit trail): GET /api/admin/activity-logs
 * Strictly Admin only
 */
adminRoutes.get("/activity-logs", requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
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
 * Strictly Admin only
 *
 * Security Requirements Satisfied:
 * 1. Requires valid Admin JWT or ADMIN_KEY from environment variables (mandatory in production; no hardcoded fallback).
 * 2. Strictly read-only queries (SELECT 1, information_schema views, COUNT(*)).
 * 3. Never returns passwords, password hashes, DATABASE_URL, JWT secrets, or personal user records.
 * 4. Exposes only schema metadata, table names, constraints, and aggregate row counts.
 * 5. Comprehensive error handling with released database clients.
 */
adminRoutes.get("/db-diagnostics", requireAdminAuth, async (_req: Request, res: Response): Promise<void> => {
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

// ============================================================================
// Dual-Custody Account Deactivation Requests (Module 3 Step 4.3)
// Strictly Admin only (requireAdminAuth with valid Admin JWT)
// ============================================================================

// List all deactivation requests with optional status/target/requester filters and pagination
adminRoutes.get(
  "/deactivation-requests",
  requireAdminAuth,
  validateQuery(listDeactivationRequestsQuerySchema),
  (req: Request, res: Response, next) => {
    deactivationRequestController.listAdminRequests(req, res, next);
  },
);

// Get details of a single deactivation request
adminRoutes.get(
  "/deactivation-requests/:id",
  requireAdminAuth,
  (req: Request, res: Response, next) => {
    deactivationRequestController.getRequestById(req, res, next);
  },
);

// Approve a pending deactivation request (deactivates target and increments token version atomically)
adminRoutes.post(
  "/deactivation-requests/:id/approve",
  requireAdminAuth,
  validateBody(approveDeactivationRequestSchema),
  (req: Request, res: Response, next) => {
    deactivationRequestController.approveRequest(req, res, next);
  },
);

// Reject a pending deactivation request (mandatory notes >= 5 characters)
adminRoutes.post(
  "/deactivation-requests/:id/reject",
  requireAdminAuth,
  validateBody(rejectDeactivationRequestSchema),
  (req: Request, res: Response, next) => {
    deactivationRequestController.rejectRequest(req, res, next);
  },
);
