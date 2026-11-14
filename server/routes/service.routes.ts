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

// /api/uploads/:type/:filename (Public streaming for uploaded service and category images)
serviceRoutes.get("/uploads/:type/:filename", (req, res, next) => {
  serviceController.servePublicImage(req, res, next);
});
