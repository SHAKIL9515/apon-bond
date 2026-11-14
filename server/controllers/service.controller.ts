import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import { idParamSchema } from "../middleware/validate.js";
import { serviceService } from "../services/service.service.js";
import { resolvePublicImagePath } from "../services/storage.service.js";

export class ServiceController {
  /**
   * Public: GET /api/categories
   * Returns active categories only.
   */
  async getCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await serviceService.getActiveCategories();
      const formatted = categories.map((c) => ({
        id: c.id,
        name: c.name,
        bnName: c.bnName,
        bn: c.bnName,
        description: c.description,
        icon: c.icon,
        imageUrl: c.imageUrl,
        image: c.imageUrl || "",
        displayOrder: c.displayOrder,
        isActive: c.isActive,
      }));

      res.status(200).json({
        success: true,
        data: formatted,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Public: GET /api/services
   * Returns active services only, with optional category filter.
   */
  async getServices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawCategory = req.query.category;
      let categoryFilter: string | undefined;

      if (typeof rawCategory === "string") {
        const trimmed = rawCategory.trim();
        if (trimmed.length > 64) {
          res.status(400).json({
            success: false,
            message: "Category query filter is too long (maximum 64 characters).",
          });
          return;
        }
        if (trimmed.length > 0) {
          categoryFilter = trimmed;
        }
      }

      const services = await serviceService.getActiveServices(categoryFilter);
      const activeCategories = await serviceService.getActiveCategories();
      const catMap = new Map(activeCategories.map((c) => [c.id, c.name]));

      const formatted = services.map((s) => ({
        id: s.id,
        categoryId: s.categoryId,
        category: catMap.get(s.categoryId) || s.categoryId,
        title: s.title,
        bnTitle: s.bnTitle,
        bn: s.bnTitle,
        description: s.description,
        bnDescription: s.bnDescription,
        price: typeof s.price === "number" ? s.price : parseFloat(String(s.price)),
        pricingUnit: s.pricingUnit,
        bnPricingUnit: s.bnPricingUnit,
        duration: s.duration,
        bnDuration: s.bnDuration,
        tag: s.tag,
        includes: s.includes,
        imageUrl: s.imageUrl,
        image: s.imageUrl || "",
        isActive: s.isActive,
      }));

      res.status(200).json({
        success: true,
        data: formatted,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Public: GET /api/services/:id
   * Returns active service by ID. Returns 404 if not found or inactive.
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
      const id = parsedId.data;

      const service = await serviceService.getActiveServiceById(id);
      if (!service) {
        res.status(404).json({
          success: false,
          message: `Service with id "${id}" was not found or is unavailable.`,
        });
        return;
      }

      const category = await serviceService.getCategoryById(service.categoryId);

      res.status(200).json({
        success: true,
        data: {
          id: service.id,
          categoryId: service.categoryId,
          category: category?.name || service.categoryId,
          title: service.title,
          bnTitle: service.bnTitle,
          bn: service.bnTitle,
          description: service.description,
          bnDescription: service.bnDescription,
          price: typeof service.price === "number" ? service.price : parseFloat(String(service.price)),
          pricingUnit: service.pricingUnit,
          bnPricingUnit: service.bnPricingUnit,
          duration: service.duration,
          bnDuration: service.bnDuration,
          tag: service.tag,
          includes: service.includes,
          imageUrl: service.imageUrl,
          image: service.imageUrl || "",
          isActive: service.isActive,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Public: GET /api/uploads/:type/:filename
   * Stream public uploaded service and category images with cache & security headers.
   */
  async servePublicImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const type = Array.isArray(req.params.type) ? req.params.type[0] : req.params.type;
      const filename = Array.isArray(req.params.filename) ? req.params.filename[0] : req.params.filename;

      if (!type || !filename) {
        res.status(400).json({ success: false, message: "Type and filename are required." });
        return;
      }

      let resolved;
      try {
        resolved = resolvePublicImagePath(type, filename);
      } catch (pathErr: any) {
        res.status(400).json({ success: false, message: pathErr.message || "Invalid path." });
        return;
      }

      if (!fs.existsSync(resolved.filePath)) {
        res.status(404).json({ success: false, message: "Image not found." });
        return;
      }

      res.setHeader("Content-Type", resolved.mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");

      const stream = fs.createReadStream(resolved.filePath);
      stream.on("error", (err) => next(err));
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }
}

export const serviceController = new ServiceController();
