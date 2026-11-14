import type { NextFunction, Request, Response } from "express";
import { deactivationRequestService } from "../services/deactivationRequest.service.js";

export class DeactivationRequestController {
  /**
   * POST /api/employee/deactivation-requests
   * Employee creates a deactivation request for a Client or Nurse.
   */
  async createRequest(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const request = await deactivationRequestService.createRequest(
        { id: req.user.id, role: req.user.role },
        req.body,
      );

      res.status(201).json({
        success: true,
        data: request,
        message: "Account deactivation request submitted successfully.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/employee/deactivation-requests
   * Employee lists their own submitted requests with optional pagination and status filter.
   */
  async listMyRequests(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const result = await deactivationRequestService.listMyRequests(
        req.user.id,
        {
          status: req.query.status as any,
          page: req.query.page ? Number(req.query.page) : undefined,
          limit: req.query.limit ? Number(req.query.limit) : undefined,
        },
      );

      res.status(200).json({
        success: true,
        data: result.requests,
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/employee/deactivation-requests/:id
   * Employee cancels their own PENDING deactivation request.
   */
  async cancelMyRequest(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const cancelled = await deactivationRequestService.cancelMyRequest(
        req.user.id,
        String(req.params.id),
      );

      res.status(200).json({
        success: true,
        data: cancelled,
        message: "Deactivation request cancelled successfully.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/deactivation-requests
   * Admin lists all requests with filtering and pagination.
   */
  async listAdminRequests(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await deactivationRequestService.listAdminRequests({
        status: req.query.status as any,
        targetUserId: req.query.targetUserId as string,
        requestedBy: req.query.requestedBy as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });

      res.status(200).json({
        success: true,
        data: result.requests,
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/admin/deactivation-requests/:id
   * Admin fetches details of a single request.
   */
  async getRequestById(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const request = await deactivationRequestService.getRequestById(
        String(req.params.id),
      );

      res.status(200).json({
        success: true,
        data: request,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/admin/deactivation-requests/:id/approve
   * Admin approves a pending deactivation request.
   */
  async approveRequest(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const result = await deactivationRequestService.approveRequest(
        { id: req.user.id },
        String(req.params.id),
        req.body?.reviewNotes,
      );

      res.status(200).json({
        success: true,
        data: result,
        message: "Account deactivation request approved successfully.",
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/admin/deactivation-requests/:id/reject
   * Admin rejects a pending deactivation request with required notes.
   */
  async rejectRequest(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
        return;
      }

      const rejected = await deactivationRequestService.rejectRequest(
        { id: req.user.id },
        String(req.params.id),
        req.body?.rejectionReason,
      );

      res.status(200).json({
        success: true,
        data: rejected,
        message: "Account deactivation request rejected.",
      });
    } catch (error) {
      next(error);
    }
  }
}

export const deactivationRequestController =
  new DeactivationRequestController();
