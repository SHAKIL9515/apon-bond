import bcrypt from "bcryptjs";
import { activityLogRepository, permissionRepository, userRepository } from "../repositories/index.js";
import {
  ALL_PERMISSIONS,
  isValidPermission,
  type ActivityLog,
  type Permission,
  type User,
} from "../repositories/types.js";

export interface CreateEmployeeDTO {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  permissions?: Permission[];
  isActive?: boolean;
}

export interface SafeEmployee extends Omit<User, "passwordHash"> {
  permissions: Permission[];
}

export class EmployeeService {
  async listEmployees(): Promise<SafeEmployee[]> {
    const employees = await userRepository.listByRole("EMPLOYEE");
    const results: SafeEmployee[] = [];

    for (const emp of employees) {
      const perms = await permissionRepository.getUserPermissions(emp.id);
      const { passwordHash: _, ...safeEmp } = emp;
      results.push({
        ...safeEmp,
        permissions: perms,
      });
    }

    return results;
  }

  async getEmployeeById(id: string): Promise<SafeEmployee> {
    const user = await userRepository.findById(id);
    if (!user || user.role !== "EMPLOYEE") {
      const error: any = new Error("Employee not found.");
      error.status = 404;
      throw error;
    }

    const permissions = await permissionRepository.getUserPermissions(user.id);
    const { passwordHash: _, ...safeUser } = user;
    return {
      ...safeUser,
      permissions,
    };
  }

  async createEmployee(data: CreateEmployeeDTO, adminId?: string): Promise<SafeEmployee> {
    const fullName = data.fullName?.trim();
    const phone = data.phone?.trim();
    const password = data.password;

    if (!fullName || !phone || !password) {
      const error: any = new Error("Full name, phone number, and password are required.");
      error.status = 400;
      throw error;
    }

    if (password.length < 6) {
      const error: any = new Error("Password must be at least 6 characters.");
      error.status = 400;
      throw error;
    }

    // Check duplicate phone
    const existingPhone = await userRepository.findByPhone(phone);
    if (existingPhone) {
      const error: any = new Error("An account with this phone number already exists.");
      error.status = 409;
      throw error;
    }

    // Check duplicate email
    if (data.email && data.email.trim()) {
      const existingEmail = await userRepository.findByEmail(data.email.trim());
      if (existingEmail) {
        const error: any = new Error("An account with this email address already exists.");
        error.status = 409;
        throw error;
      }
    }

    // Validate permissions if provided
    const permissionsToAssign: Permission[] = [];
    if (data.permissions && Array.isArray(data.permissions)) {
      for (const p of data.permissions) {
        if (!isValidPermission(p)) {
          const error: any = new Error(`Invalid permission: ${p}`);
          error.status = 400;
          throw error;
        }
        if (!permissionsToAssign.includes(p)) {
          permissionsToAssign.push(p);
        }
      }
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newEmployee = await userRepository.create({
      fullName,
      phone,
      email: data.email?.trim() || undefined,
      passwordHash,
      role: "EMPLOYEE",
      isActive: data.isActive !== false,
    });

    if (permissionsToAssign.length > 0) {
      await permissionRepository.setUserPermissions(newEmployee.id, permissionsToAssign, adminId);
    }

    const { passwordHash: _, ...safeEmp } = newEmployee;
    return {
      ...safeEmp,
      permissions: permissionsToAssign,
    };
  }

  async updateEmployeePermissions(
    employeeId: string,
    permissions: Permission[],
    adminId?: string,
  ): Promise<Permission[]> {
    const user = await userRepository.findById(employeeId);
    if (!user) {
      const error: any = new Error("Employee not found.");
      error.status = 404;
      throw error;
    }

    if (user.role !== "EMPLOYEE") {
      const error: any = new Error("Custom permissions can only be managed for employee accounts.");
      error.status = 400;
      throw error;
    }

    if (!Array.isArray(permissions)) {
      const error: any = new Error("Permissions must be provided as an array.");
      error.status = 400;
      throw error;
    }

    const sanitized: Permission[] = [];
    for (const p of permissions) {
      if (!isValidPermission(p)) {
        const error: any = new Error(`Invalid permission: ${p}`);
        error.status = 400;
        throw error;
      }
      if (!sanitized.includes(p)) {
        sanitized.push(p);
      }
    }

    return permissionRepository.setUserPermissions(employeeId, sanitized, adminId);
  }

  async updateEmployeeStatus(
    employeeId: string,
    isActive: boolean,
    actor?: { actorId?: string; actorName?: string },
  ): Promise<SafeEmployee> {
    const user = await userRepository.findById(employeeId);
    if (!user) {
      const error: any = new Error("Employee not found.");
      error.status = 404;
      throw error;
    }

    if (user.role !== "EMPLOYEE") {
      const error: any = new Error("Status toggling is only applicable to employee accounts.");
      error.status = 400;
      throw error;
    }

    const previousStatus = user.isActive;

    const auditData: Omit<ActivityLog, "id" | "createdAt"> = {
      actorId: actor?.actorId,
      actorName: actor?.actorName || "Admin",
      action: isActive ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED",
      targetType: "USER",
      targetId: employeeId,
      details: {
        previousStatus,
        newStatus: isActive,
      },
    };

    const updated = await userRepository.updateStatusWithAudit(employeeId, isActive, auditData);
    if (!updated) {
      const error: any = new Error("Failed to update employee status.");
      error.status = 500;
      throw error;
    }

    const permissions = await permissionRepository.getUserPermissions(employeeId);
    const { passwordHash: _, ...safeEmp } = updated;
    return {
      ...safeEmp,
      permissions,
    };
  }

  async updateEmployee(
    id: string,
    data: { fullName?: string; phone?: string; email?: string },
    adminName?: string,
  ): Promise<SafeEmployee> {
    const user = await userRepository.findById(id);
    if (!user || user.role !== "EMPLOYEE") {
      const error: any = new Error("Employee not found.");
      error.status = 404;
      throw error;
    }

    if (data.phone && data.phone !== user.phone) {
      const existing = await userRepository.findByPhone(data.phone);
      if (existing && existing.id !== id) {
        const error: any = new Error("An account with this phone number already exists.");
        error.status = 409;
        throw error;
      }
    }

    if (data.email && data.email !== user.email) {
      const existing = await userRepository.findByEmail(data.email);
      if (existing && existing.id !== id) {
        const error: any = new Error("An account with this email address already exists.");
        error.status = 409;
        throw error;
      }
    }

    const updated = await userRepository.update(id, data);
    if (!updated) {
      const error: any = new Error("Failed to update employee.");
      error.status = 500;
      throw error;
    }

    await activityLogRepository.create({
      actorName: adminName || "Admin",
      action: "EMPLOYEE_UPDATED",
      targetType: "USER",
      targetId: id,
      details: { changedFields: Object.keys(data) },
    }).catch(() => {});

    const permissions = await permissionRepository.getUserPermissions(id);
    const { passwordHash: _, ...safeEmp } = updated;
    return {
      ...safeEmp,
      permissions,
    };
  }

  getPermissionCatalogue(): readonly Permission[] {
    return ALL_PERMISSIONS;
  }
}

export const employeeService = new EmployeeService();
