import { Router } from "express";
import { authController } from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { loginSchema, registerSchema, validateBody } from "../middleware/validate.js";

export const authRoutes = Router();

authRoutes.post("/register", validateBody(registerSchema), (req, res, next) => {
  authController.register(req, res, next);
});

authRoutes.post("/login", validateBody(loginSchema), (req, res, next) => {
  authController.login(req, res, next);
});

authRoutes.get("/me", requireAuth, (req, res, next) => {
  authController.me(req, res, next);
});
