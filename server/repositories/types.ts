import type { CategoryData } from "../data/categories.data.js";
import type { ServiceData } from "../data/services.data.js";

export type Role = "PATIENT" | "NURSE" | "ADMIN";

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export interface Booking {
  id: string;
  userId?: string | null;
  referenceCode: string;
  patientName: string;
  patientPhone: string;
  serviceTitle: string;
  preferredDate: string;
  area: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  createdAt: Date;
}

export interface ContactMessage {
  id: string;
  name: string;
  phone: string;
  message?: string;
  createdAt: Date;
}

export interface IServiceRepository {
  getCategories(): Promise<CategoryData[]>;
  getServices(categoryFilter?: string): Promise<ServiceData[]>;
  getServiceById(id: string): Promise<ServiceData | null>;
  getServiceByTitle(title: string): Promise<ServiceData | null>;
}

export interface IBookingRepository {
  create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking>;
  findByReference(referenceCode: string): Promise<Booking | null>;
  listAll(): Promise<Booking[]>;
}

export interface IUserRepository {
  create(data: Omit<User, "id" | "createdAt">): Promise<User>;
  findByPhone(phone: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findByIdentifier(identifier: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
}

export interface IContactRepository {
  create(data: Omit<ContactMessage, "id" | "createdAt">): Promise<ContactMessage>;
  listAll(): Promise<ContactMessage[]>;
}
