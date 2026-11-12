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
 * IN-MEMORY DEVELOPMENT & TESTING REPOSITORY:
 * Used as fallback storage in local development and offline unit testing
 * when DATABASE_URL is not configured.
 * In production, PostgreSQL repositories are actively used.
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
      userId: data.userId || null,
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

function normalizeBDPhone(phone: string): string {
  let cleaned = phone.replace(/[\s-]/g, "");
  if (cleaned.startsWith("+880")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("880") && cleaned.length === 13) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

class InMemoryUserRepository implements IUserRepository {
  private users: User[] = [];

  async create(data: Omit<User, "id" | "createdAt">): Promise<User> {
    const user: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
      phone: normalizeBDPhone(data.phone),
      email: data.email ? data.email.toLowerCase().trim() : undefined,
    };
    this.users.push(user);
    return user;
  }

  async findByPhone(phone: string): Promise<User | null> {
    const normalized = normalizeBDPhone(phone);
    return (
      this.users.find(
        (u) => normalizeBDPhone(u.phone) === normalized,
      ) || null
    );
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.toLowerCase().trim();
    return (
      this.users.find(
        (u) => u.email && u.email.toLowerCase().trim() === normalized,
      ) || null
    );
  }

  async findByIdentifier(identifier: string): Promise<User | null> {
    const trimmed = identifier.trim();
    if (trimmed.includes("@")) {
      return this.findByEmail(trimmed);
    }
    return this.findByPhone(trimmed);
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

export const inMemoryServiceRepository = serviceRepository;
export const inMemoryBookingRepository = bookingRepository;
export const inMemoryUserRepository = userRepository;
export const inMemoryContactRepository = contactRepository;
