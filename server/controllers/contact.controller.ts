import type { NextFunction, Request, Response } from "express";
import { contactRepository } from "../repositories/inMemory.repository.js";

export class ContactController {
  async submit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, phone, message } = req.body;
      const saved = await contactRepository.create({ name, phone, message });
      res.status(201).json({
        success: true,
        message: "Message received successfully. Our care team will reach out.",
        data: saved,
        notice: "Notice: Message logged in temporary in-memory store for demonstration.",
      });
    } catch (error) {
      next(error);
    }
  }

  async list(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const messages = await contactRepository.listAll();
      res.status(200).json({
        success: true,
        data: messages,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const contactController = new ContactController();
