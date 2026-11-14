import type { NextFunction, Request, Response } from "express";
import { employeeService } from "../services/employee.service.js";

export class EmployeeController {
  async list(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const employees = await employeeService.listEmployees();
      res.status(200).json({
        success: true,
        data: employees,
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
      const employee = await employeeService.getEmployeeById(id);
      res.status(200).json({
        success: true,
        data: employee,
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user?.id;
      const employee = await employeeService.createEmployee(req.body, adminId);
      res.status(201).json({
        success: true,
        message: "Employee account created successfully.",
        data: employee,
      });
    } catch (error) {
      next(error);
    }
  }

  async updatePermissions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
      const { permissions } = req.body;
      const adminId = req.user?.id;
      const updatedPermissions = await employeeService.updateEmployeePermissions(
        id,
        permissions,
        adminId,
      );
      res.status(200).json({
        success: true,
        message: "Employee permissions updated successfully.",
        data: {
          employeeId: id,
          permissions: updatedPermissions,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
      const { isActive } = req.body;
      if (typeof isActive !== "boolean") {
        res.status(400).json({
          success: false,
          message: "isActive boolean value is required.",
        });
        return;
      }
      const actorId = req.user?.id;
      const actorName =
        req.user?.id === "admin_service_key"
          ? "System Administrator"
          : req.user?.phone || req.user?.email || "Admin";
      const employee = await employeeService.updateEmployeeStatus(id, isActive, {
        actorId,
        actorName,
      });
      res.status(200).json({
        success: true,
        message: `Employee account ${isActive ? "activated" : "deactivated"} successfully.`,
        data: employee,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : String(req.params.id);
      const adminName = req.user?.id || "Admin";
      const employee = await employeeService.updateEmployee(id, req.body, adminName);
      res.status(200).json({
        success: true,
        message: "Employee profile updated successfully.",
        data: employee,
      });
    } catch (error) {
      next(error);
    }
  }

  async catalogue(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const permissions = employeeService.getPermissionCatalogue();
      res.status(200).json({
        success: true,
        data: permissions,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const employeeController = new EmployeeController();
