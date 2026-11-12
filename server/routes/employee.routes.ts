import { Router } from "express";
import { employeeController } from "../controllers/employee.controller.js";
import { requireAdminAuth } from "../middleware/auth.js";

export const employeeRoutes = Router();

// Strictly enforce Admin authorization for all employee management endpoints
employeeRoutes.use(requireAdminAuth);

// GET /api/admin/employees/catalogue - list available permission catalogue
employeeRoutes.get("/catalogue", (req, res, next) => {
  employeeController.catalogue(req, res, next);
});

// GET /api/admin/employees - list all employees with their assigned permissions
employeeRoutes.get("/", (req, res, next) => {
  employeeController.list(req, res, next);
});

// POST /api/admin/employees - create a new employee with optional permissions
employeeRoutes.post("/", (req, res, next) => {
  employeeController.create(req, res, next);
});

// GET /api/admin/employees/:id - get single employee profile and permissions
employeeRoutes.get("/:id", (req, res, next) => {
  employeeController.getById(req, res, next);
});

// PUT /api/admin/employees/:id - update employee profile information
employeeRoutes.put("/:id", (req, res, next) => {
  employeeController.update(req, res, next);
});

// PUT /api/admin/employees/:id/permissions - update employee permissions
employeeRoutes.put("/:id/permissions", (req, res, next) => {
  employeeController.updatePermissions(req, res, next);
});

// PATCH /api/admin/employees/:id/status - activate or deactivate an employee account
employeeRoutes.patch("/:id/status", (req, res, next) => {
  employeeController.updateStatus(req, res, next);
});
