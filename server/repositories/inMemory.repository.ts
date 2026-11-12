import { initialCategories, type CategoryData } from "../data/categories.data.js";
import { initialServices, type ServiceData } from "../data/services.data.js";
import type {
  Booking,
  ContactMessage,
  IBookingRepository,
  IContactRepository,
  IServiceRepository,
  IUserRepository,
  User,
} from "./types.js";

/**
 * ============================================================================
 * TEMPORARY IN-MEMORY STORAGE NOTICE:
 * All user registrations, bookings, and inquiries are held in memory during the
 * Node.js runtime for demonstration and preview purposes.
 * NO permanent database is attached. Data will reset upon server restart.
 * Designed with strict interface separation to support future database integration.
 * ============================================================================
 */

class InMemoryServiceRepository implements IServiceRepository {
  private categories: CategoryData[] = [...initialCategories];
  private services: ServiceData[] = [...initialServices];

  async getCategories(): Promise<CategoryData[]> {
    return this.categories;
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    if (!categoryFilter || categoryFilter === "All") {
      return this.services;
    }
    return this.services.filter(
      (s) => s.category.toLowerCase() === categoryFilter.toLowerCase(),
    );
  }

  async getServiceById(id: string): Promise<ServiceData | null> {
    return this.services.find((s) => s.id === id) || null;
  }

  async getServiceByTitle(title: string): Promise<ServiceData | null> {
    return (
      this.services.find(
        (s) => s.title.toLowerCase() === title.toLowerCase() || s.bn === title,
      ) || null
    );
  }
}

class InMemoryBookingRepository implements IBookingRepository {
  private bookings: Booking[] = [];

  async create(data: Omit<Booking, "id" | "createdAt" | "status">): Promise<Booking> {
    const booking: Booking = {
      id: `bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      status: "PENDING",
      createdAt: new Date(),
      ...data,
    };
    this.bookings.push(booking);
    return booking;
  }

  async findByReference(referenceCode: string): Promise<Booking | null> {
    return (
      this.bookings.find(
        (b) => b.referenceCode.toUpperCase() === referenceCode.toUpperCase(),
      ) || null
    );
  }

  async listAll(): Promise<Booking[]> {
    return [...this.bookings];
  }
}

class InMemoryUserRepository implements IUserRepository {
  private users: User[] = [];

  async create(data: Omit<User, "id" | "createdAt">): Promise<User> {
    const user: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
    };
    this.users.push(user);
    return user;
  }

  async findByPhone(phone: string): Promise<User | null> {
    // Normalize phone (strip whitespace and common prefixes)
    const normalized = phone.replace(/[\s-]/g, "");
    return (
      this.users.find(
        (u) => u.phone.replace(/[\s-]/g, "") === normalized,
      ) || null
    );
  }

  async findById(id: string): Promise<User | null> {
    return this.users.find((u) => u.id === id) || null;
  }
}

class InMemoryContactRepository implements IContactRepository {
  private messages: ContactMessage[] = [];

  async create(data: Omit<ContactMessage, "id" | "createdAt">): Promise<ContactMessage> {
    const message: ContactMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
    };
    this.messages.push(message);
    return message;
  }

  async listAll(): Promise<ContactMessage[]> {
    return [...this.messages];
  }
}

// Singletons for the in-memory runtime
export const serviceRepository = new InMemoryServiceRepository();
export const bookingRepository = new InMemoryBookingRepository();
export const userRepository = new InMemoryUserRepository();
export const contactRepository = new InMemoryContactRepository();
