import { Router } from "express";
import { authController } from "../controllers/auth.controller.js";
import { loginSchema, registerSchema, validateBody } from "../middleware/validate.js";

export const authRoutes = Router();

authRoutes.post("/register", validateBody(registerSchema), (req, res, next) => {
  authController.register(req, res, next);
});

authRoutes.post("/login", validateBody(loginSchema), (req, res, next) => {
  authController.login(req, res, next);
});
