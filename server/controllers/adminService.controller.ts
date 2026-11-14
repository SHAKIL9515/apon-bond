import type { NextFunction, Request, Response } from "express";
import { idParamSchema } from "../middleware/validate.js";
import { userRepository } from "../repositories/index.js";
import { serviceService, type ServiceActor } from "../services/service.service.js";
import { parseMultipartRequest, validateServiceImage, MAX_MULTIPART_IMAGE_PAYLOAD_BYTES } from "../services/storage.service.js";

/**
 * Builds a verified ServiceActor strictly from authenticated session context (req.user).
 * Never accepts actor, role, userId, or fullName from req.body, query parameters, or URL.
 */
async function resolveServiceActor(req: Request): Promise<ServiceActor> {
  const reqUser = req.user;
  if (!reqUser) {
    const err: any = new Error("Authentication required.");
    err.status = 401;
    throw err;
  }
  if (reqUser.role !== "ADMIN") {
    const err: any = new Error("Forbidden: Access restricted to administrators.");
    err.status = 403;
    throw err;
  }

  let fullName = "System Administrator";
  if (reqUser.id && reqUser.id !== "admin_service_key") {
    const dbUser = await userRepository.findById(reqUser.id);
    if (dbUser?.fullName) {
      fullName = dbUser.fullName;
    }
  }

  return {
    id: reqUser.id,
    fullName,
    role: reqUser.role,
  };
}

export class AdminServiceController {
  // ==========================================================================
  // Category Management
  // ==========================================================================

  /**
   * Admin: GET /api/admin/service-categories
   * Return all categories, including inactive ones.
   */
  async getAllCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await serviceService.getAllCategories();
      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: GET /api/admin/service-categories/:id
   * Return category by ID (active or inactive).
   */
  async getCategoryById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid category ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const category = await serviceService.getCategoryById(parsedId.data);
      if (!category) {
        res.status(404).json({
          success: false,
          message: `Category with id "${parsedId.data}" was not found.`,
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: category,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: POST /api/admin/service-categories
   * Create a new category.
   */
  async createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = await resolveServiceActor(req);
      const category = await serviceService.createCategory(req.body, actor);
      res.status(201).json({
        success: true,
        message: "Service category created successfully.",
        data: category,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: PATCH /api/admin/service-categories/:id
   * Update category information.
   */
  async updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid category ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.updateCategory(parsedId.data, req.body, actor);
      res.status(200).json({
        success: true,
        message: "Service category updated successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: PATCH /api/admin/service-categories/:id/status
   * Activate or deactivate a category.
   */
  async updateCategoryStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid category ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.activateCategory(parsedId.data, req.body.isActive, actor);
      res.status(200).json({
        success: true,
        message: req.body.isActive
          ? "Category activated successfully."
          : "Category deactivated successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================================================
  // Service Management
  // ==========================================================================

  /**
   * Admin: GET /api/admin/services
   * Return all services, including inactive ones.
   */
  async getAllServices(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const services = await serviceService.getAllServices();
      res.status(200).json({
        success: true,
        data: services,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: GET /api/admin/services/:id
   * Return a service by ID (active or inactive).
   */
  async getServiceById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid service ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const service = await serviceService.getServiceById(parsedId.data);
      if (!service) {
        res.status(404).json({
          success: false,
          message: `Service with id "${parsedId.data}" was not found.`,
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: POST /api/admin/services
   * Create a new service.
   */
  async createService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = await resolveServiceActor(req);
      const service = await serviceService.createService(req.body, actor);
      res.status(201).json({
        success: true,
        message: "Service created successfully.",
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: PATCH /api/admin/services/:id
   * Update service information and pricing.
   */
  async updateService(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid service ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.updateService(parsedId.data, req.body, actor);
      res.status(200).json({
        success: true,
        message: "Service updated successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: PATCH /api/admin/services/:id/status
   * Activate or deactivate a service.
   */
  async updateServiceStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid service ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.activateService(parsedId.data, req.body.isActive, actor);
      res.status(200).json({
        success: true,
        message: req.body.isActive
          ? "Service activated successfully."
          : "Service deactivated successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================================================
  // Image Upload and Removal Endpoints
  // ==========================================================================

  /**
   * Admin: POST /api/admin/service-categories/upload-image OR POST /api/admin/service-categories/:id/image
   */
  async uploadCategoryImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = await resolveServiceActor(req);

      let parsed;
      try {
        parsed = await parseMultipartRequest(req, MAX_MULTIPART_IMAGE_PAYLOAD_BYTES);
      } catch (parseErr: any) {
        res.status(400).json({
          success: false,
          message: parseErr.message || "Failed to parse uploaded form data.",
        });
        return;
      }

      const file = parsed.files.find((f) => f.fieldname === "image" || f.fieldname === "file") || parsed.files[0];
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          success: false,
          message: "No image file was provided.",
        });
        return;
      }

      // Validate image format & size early
      const validation = validateServiceImage(file.buffer);
      if (!validation.valid) {
        res.status(400).json({
          success: false,
          message: validation.error,
        });
        return;
      }

      try {
        const id = req.params.id;
        if (id) {
          const parsedId = idParamSchema.safeParse(id);
          if (!parsedId.success) {
            res.status(400).json({
              success: false,
              message: "Invalid category ID format.",
              errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
            });
            return;
          }
          const updated = await serviceService.uploadCategoryImage(parsedId.data, file.buffer, actor);
          res.status(200).json({
            success: true,
            message: "Category image uploaded successfully.",
            data: updated,
          });
        } else {
          const uploaded = await serviceService.uploadStandaloneImage(file.buffer, "categories", actor);
          res.status(200).json({
            success: true,
            message: "Category image uploaded successfully.",
            data: uploaded,
          });
        }
      } catch (err: any) {
        const status = typeof err.status === "number" ? err.status : 400;
        res.status(status).json({
          success: false,
          message: err.message || "Failed to process category image.",
        });
        return;
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: DELETE /api/admin/service-categories/:id/image
   */
  async removeCategoryImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid category ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.removeCategoryImage(parsedId.data, actor);
      res.status(200).json({
        success: true,
        message: "Category image removed successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: POST /api/admin/services/upload-image OR POST /api/admin/services/:id/image
   */
  async uploadServiceImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actor = await resolveServiceActor(req);

      let parsed;
      try {
        parsed = await parseMultipartRequest(req, MAX_MULTIPART_IMAGE_PAYLOAD_BYTES);
      } catch (parseErr: any) {
        res.status(400).json({
          success: false,
          message: parseErr.message || "Failed to parse uploaded form data.",
        });
        return;
      }

      const file = parsed.files.find((f) => f.fieldname === "image" || f.fieldname === "file") || parsed.files[0];
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          success: false,
          message: "No image file was provided.",
        });
        return;
      }

      // Validate image format & size early
      const validation = validateServiceImage(file.buffer);
      if (!validation.valid) {
        res.status(400).json({
          success: false,
          message: validation.error,
        });
        return;
      }

      try {
        const id = req.params.id;
        if (id) {
          const parsedId = idParamSchema.safeParse(id);
          if (!parsedId.success) {
            res.status(400).json({
              success: false,
              message: "Invalid service ID format.",
              errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
            });
            return;
          }
          const updated = await serviceService.uploadServiceImage(parsedId.data, file.buffer, actor);
          res.status(200).json({
            success: true,
            message: "Service image uploaded successfully.",
            data: updated,
          });
        } else {
          const uploaded = await serviceService.uploadStandaloneImage(file.buffer, "services", actor);
          res.status(200).json({
            success: true,
            message: "Service image uploaded successfully.",
            data: uploaded,
          });
        }
      } catch (err: any) {
        const status = typeof err.status === "number" ? err.status : 400;
        res.status(status).json({
          success: false,
          message: err.message || "Failed to process service image.",
        });
        return;
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: DELETE /api/admin/services/:id/image
   */
  async removeServiceImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedId = idParamSchema.safeParse(req.params.id);
      if (!parsedId.success) {
        res.status(400).json({
          success: false,
          message: "Invalid service ID format.",
          errors: parsedId.error.issues.map((i) => ({ field: "id", message: i.message })),
        });
        return;
      }

      const actor = await resolveServiceActor(req);
      const updated = await serviceService.removeServiceImage(parsedId.data, actor);
      res.status(200).json({
        success: true,
        message: "Service image removed successfully.",
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const adminServiceController = new AdminServiceController();

