import {
  accountDeactivationRequestRepository,
  permissionRepository,
  userRepository,
} from "../repositories/index.js";
import {
  type AccountDeactivationRequest,
  type ActivityLog,
  type DeactivationRequestStatus,
  type ResolvedDeactivationRequestData,
  type User,
} from "../repositories/types.js";

export interface CreateDeactivationRequestInput {
  targetUserId: string;
  reason: string;
}

export interface ListRequestsFilter {
  status?: DeactivationRequestStatus;
  targetUserId?: string;
  requestedBy?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedDeactivationRequests {
  requests: AccountDeactivationRequest[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SafeTargetUser extends Omit<User, "passwordHash"> {}

export interface ApprovedDeactivationResult {
  request: AccountDeactivationRequest;
  targetUser: SafeTargetUser;
}

export class DeactivationRequestService {
  /**
   * Create a dual-custody account deactivation request.
   *
   * Business Rules:
   * 1. Requester identity is derived authoritatively from validated JWT (callerId), never client body.
   * 2. Requester account must exist and be active.
   * 3. Target account must exist, be active, and hold role PATIENT or NURSE.
   * 4. Granular permission enforcement:
   *    - Target = PATIENT -> Requester must possess 'patients:request_deactivate'.
   *    - Target = NURSE   -> Requester must possess 'nurses:request_deactivate'.
   *    - Admin callers possess inherent full authority.
   * 5. Reason must have at least 10 non-whitespace characters.
   * 6. Target cannot have an existing PENDING request (returns 409 Conflict).
   * 7. Snapshots requester and target authoritative profile data into the request.
   * 8. Uses repository createWithAudit to atomically create request and activity log.
   */
  async createRequest(
    caller: { id: string; role: string },
    input: CreateDeactivationRequestInput,
  ): Promise<AccountDeactivationRequest> {
    const callerId = caller.id;
    const cleanReason = (input.reason || "").trim();

    if (cleanReason.length < 10) {
      const error: any = new Error(
        "Deactivation request reason must be at least 10 characters.",
      );
      error.status = 400;
      throw error;
    }

    // 1. Fetch and validate authoritative target user
    const targetUser = await userRepository.findById(input.targetUserId);
    if (!targetUser) {
      const error: any = new Error(
        `Target user ${input.targetUserId} not found.`,
      );
      error.status = 404;
      throw error;
    }

    if (targetUser.role !== "PATIENT" && targetUser.role !== "NURSE") {
      const error: any = new Error(
        `Cannot request deactivation for user role '${targetUser.role}'. Only PATIENT and NURSE accounts are eligible.`,
      );
      error.status = 400;
      throw error;
    }

    if (!targetUser.isActive) {
      const error: any = new Error("User account is already deactivated.");
      error.status = 409;
      throw error;
    }

    // 2. Fetch and validate authoritative requester user
    const requesterUser = await userRepository.findById(callerId);
    if (!requesterUser) {
      const error: any = new Error("Requester user account not found.");
      error.status = 401;
      throw error;
    }

    if (!requesterUser.isActive) {
      const error: any = new Error(
        "Forbidden: Your staff account is deactivated.",
      );
      error.status = 403;
      throw error;
    }

    // 3. Granular permission enforcement for non-admin employees
    if (caller.role !== "ADMIN") {
      const callerPerms = await permissionRepository.getUserPermissions(callerId);

      if (targetUser.role === "PATIENT") {
        if (!callerPerms.includes("patients:request_deactivate")) {
          const error: any = new Error(
            "Forbidden: Missing required permission 'patients:request_deactivate' to request patient deactivation.",
          );
          error.status = 403;
          throw error;
        }
      } else if (targetUser.role === "NURSE") {
        if (!callerPerms.includes("nurses:request_deactivate")) {
          const error: any = new Error(
            "Forbidden: Missing required permission 'nurses:request_deactivate' to request nurse deactivation.",
          );
          error.status = 403;
          throw error;
        }
      }
    }

    // 4. Pre-check for duplicate pending request
    const existingPending =
      await accountDeactivationRequestRepository.findPendingByTargetUserId(
        targetUser.id,
      );
    if (existingPending) {
      const error: any = new Error(
        `A pending deactivation request already exists for target user ${targetUser.id}.`,
      );
      error.status = 409;
      throw error;
    }

    // 5. Construct resolved snapshot data and atomic audit entry
    const resolvedData: ResolvedDeactivationRequestData = {
      targetUserId: targetUser.id,
      targetRole: targetUser.role as "PATIENT" | "NURSE",
      targetName: targetUser.fullName,
      targetPhone: targetUser.phone,
      targetUniqueId: targetUser.uniqueId || null,
      requestedBy: requesterUser.id,
      requestedByName: requesterUser.fullName,
      requestedByPhone: requesterUser.phone,
      reason: cleanReason,
    };

    const audit: Omit<ActivityLog, "id" | "createdAt"> = {
      actorId: requesterUser.id,
      actorName: requesterUser.fullName,
      action: "ACCOUNT_DEACTIVATION_REQUESTED",
      targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      details: {
        targetUserId: targetUser.id,
        targetRole: targetUser.role,
        targetName: targetUser.fullName,
        targetUniqueId: targetUser.uniqueId,
        reason: cleanReason,
      },
    };

    try {
      return await accountDeactivationRequestRepository.createWithAudit(
        resolvedData,
        audit,
      );
    } catch (err: any) {
      if (
        err.message?.includes("already exists") ||
        err.code === "23505" ||
        err.message?.includes("idx_unique_pending_deactivation_target")
      ) {
        const conflictErr: any = new Error(
          `A pending deactivation request already exists for target user ${targetUser.id}.`,
        );
        conflictErr.status = 409;
        throw conflictErr;
      }
      throw err;
    }
  }

  /**
   * List requests submitted by the authenticated Employee.
   * Scoped strictly to requested_by = callerId. Never exposes other employees' requests.
   */
  async listMyRequests(
    callerId: string,
    filter?: { status?: DeactivationRequestStatus; page?: number; limit?: number },
  ): Promise<PaginatedDeactivationRequests> {
    const page = Math.max(1, filter?.page || 1);
    const limit = Math.min(100, Math.max(1, filter?.limit || 20));
    const offset = (page - 1) * limit;

    const queryFilter = {
      requestedBy: callerId,
      status: filter?.status,
      limit,
      offset,
    };

    const [requests, total] = await Promise.all([
      accountDeactivationRequestRepository.list(queryFilter),
      accountDeactivationRequestRepository.count({
        requestedBy: callerId,
        status: filter?.status,
      }),
    ]);

    return {
      requests,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Cancel own pending request.
   *
   * Business Rules:
   * 1. Request must exist (404 if not found).
   * 2. Caller must be the original requester (403 if requested_by !== callerId).
   * 3. Current status must be 'PENDING' (409 if already APPROVED, REJECTED, or CANCELLED).
   * 4. Updates status to 'CANCELLED', sets cancelled_by & cancelled_at, and writes audit log.
   */
  async cancelMyRequest(
    callerId: string,
    requestId: string,
  ): Promise<AccountDeactivationRequest> {
    const request = await accountDeactivationRequestRepository.findById(requestId);
    if (!request) {
      const error: any = new Error(
        `Deactivation request ${requestId} not found.`,
      );
      error.status = 404;
      throw error;
    }

    if (request.requestedBy !== callerId) {
      const error: any = new Error(
        "Forbidden: You can only cancel deactivation requests that you submitted.",
      );
      error.status = 403;
      throw error;
    }

    if (request.status !== "PENDING") {
      const error: any = new Error(
        `Cannot cancel request: current status is '${request.status}' (expected 'PENDING').`,
      );
      error.status = 409;
      throw error;
    }

    const requesterUser = await userRepository.findById(callerId);
    const requesterName = requesterUser?.fullName || request.requestedByName;

    return await accountDeactivationRequestRepository.cancelWithAudit(
      {
        requestId,
        requesterId: callerId,
        requesterName,
      },
      {
        actorId: callerId,
        actorName: requesterName,
        action: "ACCOUNT_DEACTIVATION_CANCELLED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        targetId: requestId,
        details: {
          targetUserId: request.targetUserId,
          targetRole: request.targetRole,
          status: "CANCELLED",
        },
      },
    );
  }

  /**
   * Admin: List all deactivation requests with filtering and pagination.
   */
  async listAdminRequests(
    filter?: ListRequestsFilter,
  ): Promise<PaginatedDeactivationRequests> {
    const page = Math.max(1, filter?.page || 1);
    const limit = Math.min(100, Math.max(1, filter?.limit || 20));
    const offset = (page - 1) * limit;

    const queryFilter = {
      status: filter?.status,
      targetUserId: filter?.targetUserId,
      requestedBy: filter?.requestedBy,
      limit,
      offset,
    };

    const countFilter = {
      status: filter?.status,
      targetUserId: filter?.targetUserId,
      requestedBy: filter?.requestedBy,
    };

    const [requests, total] = await Promise.all([
      accountDeactivationRequestRepository.list(queryFilter),
      accountDeactivationRequestRepository.count(countFilter),
    ]);

    return {
      requests,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Admin: Get request details by ID.
   */
  async getRequestById(requestId: string): Promise<AccountDeactivationRequest> {
    const request = await accountDeactivationRequestRepository.findById(requestId);
    if (!request) {
      const error: any = new Error(
        `Deactivation request ${requestId} not found.`,
      );
      error.status = 404;
      throw error;
    }
    return request;
  }

  /**
   * Admin: Approve a pending deactivation request.
   *
   * Business Rules:
   * 1. Request must exist (404).
   * 2. Status must be 'PENDING' (409).
   * 3. Admin cannot deactivate their own account (400).
   * 4. Target user must still exist (404) and be ACTIVE at approval time.
   *    If target was already deactivated while request was pending, aborts with 409 Conflict.
   * 5. Calls repository approveTransaction which atomically:
   *    - Deactivates target (is_active = FALSE)
   *    - Increments target token_version (invalidating active sessions)
   *    - Sets request status = 'APPROVED' with admin reviewer metadata
   *    - Writes Activity Logs
   * 6. Returns sanitized target user (no passwordHash).
   */
  async approveRequest(
    admin: { id: string; fullName?: string },
    requestId: string,
    reviewNotes?: string,
  ): Promise<ApprovedDeactivationResult> {
    const request = await accountDeactivationRequestRepository.findById(requestId);
    if (!request) {
      const error: any = new Error(
        `Deactivation request ${requestId} not found.`,
      );
      error.status = 404;
      throw error;
    }

    if (request.status !== "PENDING") {
      const error: any = new Error(
        `Cannot approve request: current status is '${request.status}' (expected 'PENDING').`,
      );
      error.status = 409;
      throw error;
    }

    if (request.targetUserId === admin.id) {
      const error: any = new Error("Admin cannot deactivate their own account.");
      error.status = 400;
      throw error;
    }

    if (!request.targetUserId) {
      const error: any = new Error("Target user ID is missing on the request.");
      error.status = 400;
      throw error;
    }

    const targetUser = await userRepository.findById(request.targetUserId);
    if (!targetUser) {
      const error: any = new Error(
        `Target user ${request.targetUserId} no longer exists.`,
      );
      error.status = 404;
      throw error;
    }

    if (!targetUser.isActive) {
      const error: any = new Error(
        "Cannot approve deactivation: target account is already inactive.",
      );
      error.status = 409;
      throw error;
    }

    const adminUser = await userRepository.findById(admin.id);
    const adminName = adminUser?.fullName || admin.fullName || "Administrator";
    const cleanNotes = reviewNotes ? reviewNotes.trim() : undefined;

    const result = await accountDeactivationRequestRepository.approveTransaction(
      {
        requestId,
        adminId: admin.id,
        adminName,
        reviewNotes: cleanNotes,
      },
      [
        {
          actorId: admin.id,
          actorName: adminName,
          action: "ACCOUNT_DEACTIVATION_APPROVED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
          targetId: requestId,
          details: {
            targetUserId: targetUser.id,
            targetRole: targetUser.role,
            targetName: targetUser.fullName,
            reviewNotes: cleanNotes || null,
          },
        },
        {
          actorId: admin.id,
          actorName: adminName,
          action: "USER_DEACTIVATED",
          targetType: "USER",
          targetId: targetUser.id,
          details: {
            previousStatus: true,
            newStatus: false,
            deactivatedVia: "ACCOUNT_DEACTIVATION_REQUEST",
            requestId,
          },
        },
      ],
    );

    const { passwordHash: _, ...safeTargetUser } = result.targetUser;

    return {
      request: result.request,
      targetUser: safeTargetUser,
    };
  }

  /**
   * Admin: Reject a pending deactivation request.
   *
   * Business Rules:
   * 1. Request must exist (404).
   * 2. Status must be 'PENDING' (409).
   * 3. Rejection notes are mandatory and must be at least 5 non-whitespace characters (400).
   * 4. Target account remains completely unchanged.
   * 5. Sets request status = 'REJECTED' with reviewer metadata and writes audit log.
   */
  async rejectRequest(
    admin: { id: string; fullName?: string },
    requestId: string,
    rejectionReason: string,
  ): Promise<AccountDeactivationRequest> {
    const request = await accountDeactivationRequestRepository.findById(requestId);
    if (!request) {
      const error: any = new Error(
        `Deactivation request ${requestId} not found.`,
      );
      error.status = 404;
      throw error;
    }

    if (request.status !== "PENDING") {
      const error: any = new Error(
        `Cannot reject request: current status is '${request.status}' (expected 'PENDING').`,
      );
      error.status = 409;
      throw error;
    }

    const cleanNotes = (rejectionReason || "").trim();
    if (cleanNotes.length < 5) {
      const error: any = new Error(
        "Rejection notes are mandatory and must be at least 5 characters.",
      );
      error.status = 400;
      throw error;
    }

    const adminUser = await userRepository.findById(admin.id);
    const adminName = adminUser?.fullName || admin.fullName || "Administrator";

    return await accountDeactivationRequestRepository.rejectTransaction(
      {
        requestId,
        adminId: admin.id,
        adminName,
        rejectionReason: cleanNotes,
      },
      {
        actorId: admin.id,
        actorName: adminName,
        action: "ACCOUNT_DEACTIVATION_REJECTED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        targetId: requestId,
        details: {
          targetUserId: request.targetUserId,
          rejectionReason: cleanNotes,
        },
      },
    );
  }
}

export const deactivationRequestService = new DeactivationRequestService();
