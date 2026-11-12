import type { NextFunction, Request, Response } from "express";
import { serviceService } from "../services/service.service.js";

export class ServiceController {
  async getCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await serviceService.getCategories();
      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }

  async getServices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categoryFilter = typeof req.query.category === "string" ? req.query.category : undefined;
      const services = await serviceService.getServices(categoryFilter);
      res.status(200).json({
        success: true,
        data: services,
      });
    } catch (error) {
      next(error);
    }
  }

  async getServiceById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id) {
        res.status(400).json({ success: false, message: "Service id is required" });
        return;
      }
      const service = await serviceService.getServiceById(id);
      if (!service) {
        res.status(404).json({
          success: false,
          message: `Service with id "${id}" was not found.`,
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
}

export const serviceController = new ServiceController();
