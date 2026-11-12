import type { NextFunction, Request, Response } from "express";

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error("Unhandled API Error:", err);
  const status = typeof err.status === "number" ? err.status : 500;
  res.status(status).json({
    success: false,
    message: err.message || "An internal server error occurred",
    ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}),
  });
}
