import type { CategoryData } from "../data/categories.data.js";
import type { ServiceData } from "../data/services.data.js";
import { activityLogRepository, serviceRepository } from "../repositories/index.js";
import { saveServiceImage, safeDeleteUploadedImage } from "./storage.service.js";
import type {
  CreateCategoryDTO,
  CreateServiceDTO,
  Service,
  ServiceCategory,
  UpdateCategoryDTO,
  UpdateServiceDTO,
} from "../repositories/types.js";

export interface ServiceActor {
  id: string;
  fullName: string;
  role: string;
}

function ensureAdmin(actor?: ServiceActor): void {
  if (!actor || actor.role !== "ADMIN") {
    const err: any = new Error("Forbidden: Only administrators can modify service catalog and pricing.");
    err.status = 403;
    throw err;
  }
}

export class ServiceService {
  // ==========================================================================
  // Category Management (Admin Operations)
  // ==========================================================================

  async createCategory(data: CreateCategoryDTO, actor: ServiceActor): Promise<ServiceCategory> {
    ensureAdmin(actor);

    const name = data.name ? data.name.trim() : "";
    const bnName = data.bnName ? data.bnName.trim() : "";

    if (name.length < 2) {
      const err: any = new Error("Category name is required (minimum 2 characters).");
      err.status = 400;
      throw err;
    }
    if (bnName.length < 2) {
      const err: any = new Error("Category Bengali name is required (minimum 2 characters).");
      err.status = 400;
      throw err;
    }

    if (data.displayOrder !== undefined && (!Number.isInteger(data.displayOrder) || data.displayOrder < 0)) {
      const err: any = new Error("Display order must be a non-negative integer.");
      err.status = 400;
      throw err;
    }

    // Check duplicate name
    const existing = await serviceRepository.findCategoryByName(name);
    if (existing) {
      const err: any = new Error(`Category with name "${name}" already exists.`);
      err.status = 409;
      throw err;
    }

    const category = await serviceRepository.createCategoryWithAudit(
      {
        ...data,
        name,
        bnName,
      },
      {
        actorId: actor.id,
        actorName: actor.fullName,
        action: "CATEGORY_CREATED",
        targetType: "CATEGORY",
        targetId: "",
        details: {
          name,
          bnName,
          displayOrder: data.displayOrder !== undefined ? data.displayOrder : 0,
        },
      },
    );

    return category;
  }

  async updateCategory(
    id: string,
    data: UpdateCategoryDTO,
    actor: ServiceActor,
  ): Promise<ServiceCategory> {
    ensureAdmin(actor);

    const existing = await serviceRepository.findCategoryById(id);
    if (!existing) {
      const err: any = new Error("Category not found.");
      err.status = 404;
      throw err;
    }

    if (data.name !== undefined) {
      const name = data.name.trim();
      if (name.length < 2) {
        const err: any = new Error("Category name must be at least 2 characters.");
        err.status = 400;
        throw err;
      }
      if (name.toLowerCase() !== existing.name.toLowerCase()) {
        const dup = await serviceRepository.findCategoryByName(name);
        if (dup && dup.id !== id) {
          const err: any = new Error(`Category with name "${name}" already exists.`);
          err.status = 409;
          throw err;
        }
      }
    }

    if (data.bnName !== undefined && data.bnName.trim().length < 2) {
      const err: any = new Error("Category Bengali name must be at least 2 characters.");
      err.status = 400;
      throw err;
    }

    if (data.displayOrder !== undefined && (!Number.isInteger(data.displayOrder) || data.displayOrder < 0)) {
      const err: any = new Error("Display order must be a non-negative integer.");
      err.status = 400;
      throw err;
    }

    // Unsafe deactivation protection: cannot deactivate category that has active services
    if (data.isActive === false && existing.isActive) {
      const services = await serviceRepository.getServicesByCategory(id);
      const activeCount = services.filter((s) => s.isActive).length;
      if (activeCount > 0) {
        const err: any = new Error(
          `Cannot deactivate category with ${activeCount} active service(s). Please deactivate or reassign services first.`,
        );
        err.status = 400;
        throw err;
      }
    }

    const action =
      data.isActive === false
        ? "CATEGORY_DEACTIVATED"
        : data.isActive === true && !existing.isActive
          ? "CATEGORY_ACTIVATED"
          : "CATEGORY_UPDATED";

    const updated = await serviceRepository.updateCategoryWithAudit(
      id,
      data,
      {
        actorId: actor.id,
        actorName: actor.fullName,
        action,
        targetType: "CATEGORY",
        targetId: id,
        details: {
          categoryName: data.name ? data.name.trim() : existing.name,
          changedFields: Object.keys(data),
        },
      },
    );
    if (!updated) {
      const err: any = new Error("Failed to update category.");
      err.status = 500;
      throw err;
    }

    // Safely clean up old uploaded image if it was replaced or removed and is unreferenced elsewhere
    if (data.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== data.imageUrl) {
      const oldImg = existing.imageUrl;
      setTimeout(() => {
        safeDeleteUploadedImage(oldImg, () =>
          serviceRepository.isImageUrlReferenced(oldImg, "category", id),
        ).catch(() => {});
      }, 0);
    }

    return updated;
  }

  async activateCategory(id: string, isActive: boolean, actor: ServiceActor): Promise<ServiceCategory> {
    return this.updateCategory(id, { isActive }, actor);
  }

  // Category Read Operations
  async getAllCategories(): Promise<ServiceCategory[]> {
    return serviceRepository.getAllCategories();
  }

  async getActiveCategories(): Promise<ServiceCategory[]> {
    return serviceRepository.getActiveCategories();
  }

  async getCategoryById(id: string): Promise<ServiceCategory | null> {
    return serviceRepository.findCategoryById(id);
  }

  // ==========================================================================
  // Service Management (Admin Operations)
  // ==========================================================================

  async createService(data: CreateServiceDTO, actor: ServiceActor): Promise<Service> {
    ensureAdmin(actor);

    const title = data.title ? data.title.trim() : "";
    const bnTitle = data.bnTitle ? data.bnTitle.trim() : "";
    const description = data.description ? data.description.trim() : "";
    const bnDescription = data.bnDescription ? data.bnDescription.trim() : "";
    const pricingUnit = data.pricingUnit ? data.pricingUnit.trim() : "";
    const bnPricingUnit = data.bnPricingUnit ? data.bnPricingUnit.trim() : "";
    const duration = data.duration ? data.duration.trim() : "";
    const bnDuration = data.bnDuration ? data.bnDuration.trim() : "";

    if (title.length < 2) {
      const err: any = new Error("Service title is required (minimum 2 characters).");
      err.status = 400;
      throw err;
    }
    if (bnTitle.length < 2) {
      const err: any = new Error("Service Bengali title is required (minimum 2 characters).");
      err.status = 400;
      throw err;
    }
    if (description.length < 5) {
      const err: any = new Error("Service description is required (minimum 5 characters).");
      err.status = 400;
      throw err;
    }
    if (bnDescription.length < 5) {
      const err: any = new Error("Service Bengali description is required (minimum 5 characters).");
      err.status = 400;
      throw err;
    }
    if (pricingUnit.length === 0) {
      const err: any = new Error("Pricing unit is required.");
      err.status = 400;
      throw err;
    }
    if (bnPricingUnit.length === 0) {
      const err: any = new Error("Bengali pricing unit is required.");
      err.status = 400;
      throw err;
    }
    if (duration.length === 0) {
      const err: any = new Error("Duration is required.");
      err.status = 400;
      throw err;
    }
    if (bnDuration.length === 0) {
      const err: any = new Error("Bengali duration is required.");
      err.status = 400;
      throw err;
    }

    // Validate category existence and active status
    if (!data.categoryId) {
      const err: any = new Error("Category ID is required.");
      err.status = 400;
      throw err;
    }
    const category = await serviceRepository.findCategoryById(data.categoryId);
    if (!category) {
      const err: any = new Error("Category not found.");
      err.status = 400;
      throw err;
    }
    if (data.isActive !== false && !category.isActive) {
      const err: any = new Error("Cannot create an active service under an inactive category.");
      err.status = 400;
      throw err;
    }

    // Validate price
    const numPrice = Number(data.price);
    if (data.price === undefined || data.price === null || isNaN(numPrice) || numPrice < 0) {
      const err: any = new Error("Service price must be a non-negative number.");
      err.status = 400;
      throw err;
    }

    // Check duplicate service title
    const existing = await serviceRepository.findServiceByTitle(title);
    if (existing) {
      const err: any = new Error(`Service with title "${title}" already exists.`);
      err.status = 409;
      throw err;
    }

    const service = await serviceRepository.createServiceWithAudit(
      {
        ...data,
        title,
        bnTitle,
        description,
        bnDescription,
        price: numPrice,
        pricingUnit,
        bnPricingUnit,
        duration,
        bnDuration,
      },
      {
        actorId: actor.id,
        actorName: actor.fullName,
        action: "SERVICE_CREATED",
        targetType: "SERVICE",
        targetId: "",
        details: {
          title,
          categoryId: data.categoryId,
          price: numPrice,
          pricingUnit,
        },
      },
    );

    return service;
  }

  async updateService(
    id: string,
    data: UpdateServiceDTO,
    actor: ServiceActor,
  ): Promise<Service> {
    ensureAdmin(actor);

    const existing = await serviceRepository.findServiceById(id);
    if (!existing) {
      const err: any = new Error("Service not found.");
      err.status = 404;
      throw err;
    }

    if (data.title !== undefined) {
      const title = data.title.trim();
      if (title.length < 2) {
        const err: any = new Error("Service title must be at least 2 characters.");
        err.status = 400;
        throw err;
      }
      if (title.toLowerCase() !== existing.title.toLowerCase()) {
        const dup = await serviceRepository.findServiceByTitle(title);
        if (dup && dup.id !== id) {
          const err: any = new Error(`Service with title "${title}" already exists.`);
          err.status = 409;
          throw err;
        }
      }
    }

    if (data.bnTitle !== undefined && data.bnTitle.trim().length < 2) {
      const err: any = new Error("Service Bengali title must be at least 2 characters.");
      err.status = 400;
      throw err;
    }
    if (data.description !== undefined && data.description.trim().length < 5) {
      const err: any = new Error("Service description must be at least 5 characters.");
      err.status = 400;
      throw err;
    }
    if (data.bnDescription !== undefined && data.bnDescription.trim().length < 5) {
      const err: any = new Error("Service Bengali description must be at least 5 characters.");
      err.status = 400;
      throw err;
    }

    // Category assignment check
    if (data.categoryId !== undefined) {
      const category = await serviceRepository.findCategoryById(data.categoryId);
      if (!category) {
        const err: any = new Error("Category not found.");
        err.status = 400;
        throw err;
      }
      const willBeActive = data.isActive !== undefined ? data.isActive : existing.isActive;
      if (willBeActive && !category.isActive) {
        const err: any = new Error("Cannot assign service to an inactive category.");
        err.status = 400;
        throw err;
      }
    } else if (data.isActive === true && !existing.isActive) {
      const category = await serviceRepository.findCategoryById(existing.categoryId);
      if (category && !category.isActive) {
        const err: any = new Error("Cannot activate service under an inactive category.");
        err.status = 400;
        throw err;
      }
    }

    // Validate price
    let parsedPrice: number | undefined;
    if (data.price !== undefined) {
      const numPrice = Number(data.price);
      if (isNaN(numPrice) || numPrice < 0) {
        const err: any = new Error("Service price must be a non-negative number.");
        err.status = 400;
        throw err;
      }
      parsedPrice = numPrice;
    }

    const priceChanged = parsedPrice !== undefined && parsedPrice !== existing.price;
    const statusChanged = data.isActive !== undefined && data.isActive !== existing.isActive;

    const auditLogs: Array<Omit<import("../repositories/types.js").ActivityLog, "id" | "createdAt">> = [];

    if (priceChanged) {
      auditLogs.push({
        actorId: actor.id,
        actorName: actor.fullName,
        action: "SERVICE_PRICE_CHANGED",
        targetType: "SERVICE",
        targetId: id,
        details: {
          title: data.title !== undefined ? data.title.trim() : existing.title,
          oldPrice: existing.price,
          newPrice: parsedPrice!,
          pricingUnit: data.pricingUnit !== undefined ? data.pricingUnit.trim() : existing.pricingUnit,
        },
      });
    }

    if (statusChanged) {
      const newStatus = data.isActive !== undefined ? data.isActive : existing.isActive;
      auditLogs.push({
        actorId: actor.id,
        actorName: actor.fullName,
        action: newStatus ? "SERVICE_ACTIVATED" : "SERVICE_DEACTIVATED",
        targetType: "SERVICE",
        targetId: id,
        details: {
          title: data.title !== undefined ? data.title.trim() : existing.title,
          isActive: newStatus,
        },
      });
    }

    if (!priceChanged && !statusChanged) {
      auditLogs.push({
        actorId: actor.id,
        actorName: actor.fullName,
        action: "SERVICE_UPDATED",
        targetType: "SERVICE",
        targetId: id,
        details: {
          title: data.title !== undefined ? data.title.trim() : existing.title,
          changedFields: Object.keys(data),
        },
      });
    }

    const updated = await serviceRepository.updateServiceWithAudit(
      id,
      {
        ...data,
        price: parsedPrice,
      },
      auditLogs,
    );
    if (!updated) {
      const err: any = new Error("Failed to update service.");
      err.status = 500;
      throw err;
    }

    // Safely clean up old uploaded image if it was replaced or removed and is unreferenced elsewhere
    if (data.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== data.imageUrl) {
      const oldImg = existing.imageUrl;
      setTimeout(() => {
        safeDeleteUploadedImage(oldImg, () =>
          serviceRepository.isImageUrlReferenced(oldImg, "service", id),
        ).catch(() => {});
      }, 0);
    }

    return updated;
  }

  async activateService(id: string, isActive: boolean, actor: ServiceActor): Promise<Service> {
    return this.updateService(id, { isActive }, actor);
  }

  // Service Read Operations
  async getAllServices(): Promise<Service[]> {
    return serviceRepository.getAllServices();
  }

  async getActiveServices(categoryFilter?: string): Promise<Service[]> {
    const allActive = await serviceRepository.getActiveServices();
    const activeCategories = await serviceRepository.getActiveCategories();
    const activeCategoryIds = new Set(activeCategories.map((c) => c.id));
    const validActiveServices = allActive.filter((s) => activeCategoryIds.has(s.categoryId));

    if (!categoryFilter || categoryFilter.trim() === "" || categoryFilter === "All") {
      return validActiveServices;
    }

    const target = categoryFilter.trim().toLowerCase();
    const matchedCategory = activeCategories.find(
      (c) => c.id.toLowerCase() === target || c.name.toLowerCase() === target || c.bnName.toLowerCase() === target,
    );
    const targetCatId = matchedCategory ? matchedCategory.id : categoryFilter.trim();

    return validActiveServices.filter(
      (s) => s.categoryId === targetCatId || s.categoryId.toLowerCase() === target,
    );
  }

  async getServicesByCategory(categoryId: string): Promise<Service[]> {
    return serviceRepository.getServicesByCategory(categoryId);
  }

  async getServiceById(id: string): Promise<Service | null> {
    return serviceRepository.findServiceById(id);
  }

  async getActiveServiceById(id: string): Promise<Service | null> {
    const service = await serviceRepository.findActiveServiceById(id);
    if (!service) return null;
    const category = await serviceRepository.findCategoryById(service.categoryId);
    if (!category || !category.isActive) {
      return null;
    }
    return service;
  }

  // ==========================================================================
  // Legacy Read Methods (Backward Compatibility)
  // ==========================================================================

  async getCategories(): Promise<CategoryData[]> {
    return serviceRepository.getCategories();
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    return serviceRepository.getServices(categoryFilter);
  }

  async getLegacyServiceById(id: string): Promise<ServiceData | null> {
    return serviceRepository.getServiceById(id);
  }

  // ==========================================================================
  // Image Upload and Management
  // ==========================================================================

  async uploadStandaloneImage(
    buffer: Buffer,
    type: "services" | "categories",
    actor: ServiceActor,
  ): Promise<{ imageUrl: string; filename: string }> {
    ensureAdmin(actor);
    const saved = await saveServiceImage(buffer, type);
    return { imageUrl: saved.publicUrl, filename: saved.filename };
  }

  async uploadCategoryImage(
    id: string,
    buffer: Buffer,
    actor: ServiceActor,
  ): Promise<ServiceCategory> {
    ensureAdmin(actor);
    const existing = await serviceRepository.findCategoryById(id);
    if (!existing) {
      const err: any = new Error("Category not found.");
      err.status = 404;
      throw err;
    }
    const saved = await saveServiceImage(buffer, "categories");
    return this.updateCategory(id, { imageUrl: saved.publicUrl }, actor);
  }

  async removeCategoryImage(id: string, actor: ServiceActor): Promise<ServiceCategory> {
    ensureAdmin(actor);
    const existing = await serviceRepository.findCategoryById(id);
    if (!existing) {
      const err: any = new Error("Category not found.");
      err.status = 404;
      throw err;
    }
    return this.updateCategory(id, { imageUrl: null }, actor);
  }

  async uploadServiceImage(
    id: string,
    buffer: Buffer,
    actor: ServiceActor,
  ): Promise<Service> {
    ensureAdmin(actor);
    const existing = await serviceRepository.findServiceById(id);
    if (!existing) {
      const err: any = new Error("Service not found.");
      err.status = 404;
      throw err;
    }
    const saved = await saveServiceImage(buffer, "services");
    return this.updateService(id, { imageUrl: saved.publicUrl }, actor);
  }

  async removeServiceImage(id: string, actor: ServiceActor): Promise<Service> {
    ensureAdmin(actor);
    const existing = await serviceRepository.findServiceById(id);
    if (!existing) {
      const err: any = new Error("Service not found.");
      err.status = 404;
      throw err;
    }
    return this.updateService(id, { imageUrl: null }, actor);
  }
}

export const serviceService = new ServiceService();
