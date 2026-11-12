import { Router } from "express";
import { serviceController } from "../controllers/service.controller.js";

export const serviceRoutes = Router();

// /api/categories
serviceRoutes.get("/categories", (req, res, next) => {
  serviceController.getCategories(req, res, next);
});

// /api/services
serviceRoutes.get("/services", (req, res, next) => {
  serviceController.getServices(req, res, next);
});

// /api/services/:id
serviceRoutes.get("/services/:id", (req, res, next) => {
  serviceController.getServiceById(req, res, next);
});
