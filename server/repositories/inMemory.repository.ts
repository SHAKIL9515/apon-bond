import { initialCategories, type CategoryData } from "../data/categories.data.js";
import { initialServices, type ServiceData } from "../data/services.data.js";
import {
  APPROVED_CARE_RELATIONSHIPS,
  type AccountDeactivationRequest,
  ActivityLog,
  ApproveDeactivationInput,
  Booking,
  CancelDeactivationInput,
  CareRecipient,
  ContactMessage,
  CreateBookingWithServiceLockDTO,
  CreateCareRecipientDTO,
  CreateCategoryDTO,
  CreateNurseProfileDTO,
  CreateServiceDTO,
  DeactivationRequestFilter,
  DeactivationRequestStatus,
  IAccountDeactivationRequestRepository,
  IActivityLogRepository,
  IBookingRepository,
  ICareRecipientRepository,
  IContactRepository,
  INurseProfileRepository,
  IPermissionRepository,
  IServiceRepository,
  IUserRepository,
  NurseApplicationDetail,
  NurseApplicationStatus,
  NurseDocument,
  NurseEducation,
  NurseExperience,
  NurseProfile,
  Permission,
  PublicNurseCard,
  RejectDeactivationInput,
  ResolvedDeactivationRequestData,
  Role,
  Service,
  ServiceCategory,
  UpdateCareRecipientDTO,
  UpdateCategoryDTO,
  UpdateClientProfileDTO,
  UpdateServiceDTO,
  User,
  LinkGuestBookingDTO,
  LinkGuestBookingResult,
} from "./types.js";
import { calculateAgeFromDob } from "./types.js";

/**
 * ============================================================================
 * IN-MEMORY DEVELOPMENT & TESTING REPOSITORY:
 * Used as fallback storage in local development and offline unit testing
 * when DATABASE_URL is not configured.
 * In production, PostgreSQL repositories are actively used.
 * ============================================================================
 */

const initialCategoryRecords: ServiceCategory[] = [
  {
    id: "cat-1",
    name: "Home Nursing",
    bnName: "হোম নার্সিং",
    description: "Professional and compassionate home nursing services",
    icon: "plus",
    imageUrl: "/images/nursing.jpg",
    displayOrder: 1,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "cat-2",
    name: "Patient Care",
    bnName: "রোগীর যত্ন",
    description: "Dedicated care assistance for patients at home",
    icon: "heart",
    imageUrl: "/images/patient-care.jpg",
    displayOrder: 2,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "cat-3",
    name: "Elderly Care",
    bnName: "প্রবীণদের যত্ন",
    description: "Compassionate companionship and care for senior citizens",
    icon: "shield",
    imageUrl: "/images/elderly-care.jpg",
    displayOrder: 3,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "cat-4",
    name: "Baby & Mother Care",
    bnName: "মা ও শিশুর যত্ন",
    description: "Specialized care for newborn babies and new mothers",
    icon: "heart",
    imageUrl: "/images/mother-baby.jpg",
    displayOrder: 4,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "cat-5",
    name: "Post-operative Care",
    bnName: "অপারেশন পরবর্তী যত্ন",
    description: "Care and monitoring during recovery after surgery",
    icon: "plus",
    imageUrl: "/images/home-care.jpg",
    displayOrder: 5,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
];

const initialServiceRecords: Service[] = [
  {
    id: "srv-1",
    categoryId: "cat-1",
    title: "Professional Home Nursing",
    bnTitle: "পেশাদার হোম নার্সিং",
    description: "Expert nursing, medication support, and everyday medical care in the comfort of home.",
    bnDescription: "নিজের বাড়িতেই পেশাদার নার্সিং, ওষুধ ব্যবস্থাপনা ও প্রতিদিনের চিকিৎসাসেবা।",
    price: 1200.00,
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "Most popular",
    includes: [
      "Qualified nursing support",
      "Vital signs monitoring",
      "Medication assistance",
      "Daily care updates",
    ],
    imageUrl: "/images/nursing.jpg",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "srv-2",
    categoryId: "cat-3",
    title: "Compassionate Elderly Care",
    bnTitle: "প্রবীণদের জন্য আন্তরিক যত্ন",
    description: "Thoughtful companionship and personal assistance to help your loved ones live well.",
    bnDescription: "আপনার প্রিয়জনের সুন্দর জীবনযাপনে আন্তরিক সঙ্গ ও ব্যক্তিগত সহায়তা।",
    price: 900.00,
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "Family favourite",
    includes: [
      "Personal hygiene assistance",
      "Mobility and meal support",
      "Friendly companionship",
      "Family care updates",
    ],
    imageUrl: "/images/home-care.jpg",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "srv-3",
    categoryId: "cat-4",
    title: "Baby & Mother Care",
    bnTitle: "মা ও শিশুর যত্ন",
    description: "A gentle, helping hand for new mothers and their little ones, every step of the way.",
    bnDescription: "নতুন মা ও শিশুর প্রতিটি ধাপে মমতাময় যত্ন ও প্রয়োজনীয় সহায়তা।",
    price: 1500.00,
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: null,
    includes: [
      "Newborn care assistance",
      "Mother’s daily wellbeing",
      "Feeding support",
      "Hygiene and comfort care",
    ],
    imageUrl: "/images/mother-baby.jpg",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "srv-4",
    categoryId: "cat-2",
    title: "Dedicated Patient Care",
    bnTitle: "নিবেদিত রোগীসেবা",
    description: "Attentive daily support for recovery, comfort, and peace of mind at home.",
    bnDescription: "বাড়িতে সুস্থতা, আরাম ও মানসিক প্রশান্তির জন্য প্রতিদিনের যত্ন।",
    price: 1000.00,
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: null,
    includes: [
      "Daily living assistance",
      "Meal and mobility support",
      "Recovery companionship",
      "Family updates",
    ],
    imageUrl: "/images/patient-care.jpg",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    id: "srv-5",
    categoryId: "cat-5",
    title: "Post-operative Recovery Care",
    bnTitle: "অপারেশন পরবর্তী সেবা",
    description: "Supportive care after a hospital stay, tailored to your doctor’s recovery plan.",
    bnDescription: "হাসপাতাল থেকে ফেরার পর চিকিৎসকের পরামর্শ অনুযায়ী সুস্থতার সহায়তা।",
    price: 1400.00,
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: null,
    includes: [
      "Recovery plan assistance",
      "Personal care support",
      "Mobility assistance",
      "Wellbeing monitoring",
    ],
    imageUrl: "/images/elderly-care.jpg",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
];

export class InMemoryServiceRepository implements IServiceRepository {
  private categories: ServiceCategory[] = initialCategoryRecords.map((c) => ({ ...c }));
  private services: Service[] = initialServiceRecords.map((s) => ({ ...s, includes: [...s.includes] }));

  reset(): void {
    this.categories = initialCategoryRecords.map((c) => ({ ...c }));
    this.services = initialServiceRecords.map((s) => ({ ...s, includes: [...s.includes] }));
  }

  // Category operations
  async getAllCategories(): Promise<ServiceCategory[]> {
    return [...this.categories].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  }

  async getActiveCategories(): Promise<ServiceCategory[]> {
    return this.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  }

  async findCategoryById(id: string): Promise<ServiceCategory | null> {
    return this.categories.find((c) => c.id === id) || null;
  }

  async findCategoryByName(name: string): Promise<ServiceCategory | null> {
    const target = name.trim().toLowerCase();
    return this.categories.find((c) => c.name.toLowerCase() === target) || null;
  }

  async createCategory(data: CreateCategoryDTO): Promise<ServiceCategory> {
    const id = `cat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newCategory: ServiceCategory = {
      id,
      name: data.name.trim(),
      bnName: data.bnName.trim(),
      description: data.description || null,
      icon: data.icon || null,
      imageUrl: data.imageUrl || null,
      displayOrder: data.displayOrder !== undefined ? data.displayOrder : 0,
      isActive: data.isActive !== undefined ? data.isActive : true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.categories.push(newCategory);
    return newCategory;
  }

  async updateCategory(id: string, data: UpdateCategoryDTO): Promise<ServiceCategory | null> {
    const index = this.categories.findIndex((c) => c.id === id);
    if (index === -1) return null;
    const existing = this.categories[index];

    const updated: ServiceCategory = {
      ...existing,
      name: data.name !== undefined ? data.name.trim() : existing.name,
      bnName: data.bnName !== undefined ? data.bnName.trim() : existing.bnName,
      description: data.description !== undefined ? data.description : existing.description,
      icon: data.icon !== undefined ? data.icon : existing.icon,
      imageUrl: data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl,
      displayOrder: data.displayOrder !== undefined ? data.displayOrder : existing.displayOrder,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
      updatedAt: new Date(),
    };
    this.categories[index] = updated;
    return updated;
  }

  async activateCategory(id: string, isActive: boolean): Promise<ServiceCategory | null> {
    const category = await this.findCategoryById(id);
    if (!category) return null;
    category.isActive = isActive;
    category.updatedAt = new Date();
    return category;
  }

  // Service operations
  async getAllServices(): Promise<Service[]> {
    return [...this.services].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async getActiveServices(): Promise<Service[]> {
    return this.services.filter((s) => s.isActive);
  }

  async getServicesByCategory(categoryId: string): Promise<Service[]> {
    return this.services.filter((s) => s.categoryId === categoryId);
  }

  async findServiceById(id: string): Promise<Service | null> {
    return this.services.find((s) => s.id === id) || null;
  }

  async findActiveServiceById(id: string): Promise<Service | null> {
    return this.services.find((s) => s.id === id && s.isActive) || null;
  }

  async findServiceByTitle(title: string): Promise<Service | null> {
    const target = title.trim().toLowerCase();
    return (
      this.services.find(
        (s) => s.title.toLowerCase() === target || s.bnTitle === title.trim(),
      ) || null
    );
  }

  async createService(data: CreateServiceDTO): Promise<Service> {
    const id = `srv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newService: Service = {
      id,
      categoryId: data.categoryId,
      title: data.title.trim(),
      bnTitle: data.bnTitle.trim(),
      description: data.description.trim(),
      bnDescription: data.bnDescription.trim(),
      price: data.price,
      pricingUnit: data.pricingUnit.trim(),
      bnPricingUnit: data.bnPricingUnit.trim(),
      duration: data.duration.trim(),
      bnDuration: data.bnDuration.trim(),
      tag: data.tag || null,
      includes: data.includes || [],
      imageUrl: data.imageUrl || null,
      isActive: data.isActive !== undefined ? data.isActive : true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.services.push(newService);
    return newService;
  }

  async updateService(id: string, data: UpdateServiceDTO): Promise<Service | null> {
    const index = this.services.findIndex((s) => s.id === id);
    if (index === -1) return null;
    const existing = this.services[index];

    const updated: Service = {
      ...existing,
      categoryId: data.categoryId !== undefined ? data.categoryId : existing.categoryId,
      title: data.title !== undefined ? data.title.trim() : existing.title,
      bnTitle: data.bnTitle !== undefined ? data.bnTitle.trim() : existing.bnTitle,
      description: data.description !== undefined ? data.description.trim() : existing.description,
      bnDescription: data.bnDescription !== undefined ? data.bnDescription.trim() : existing.bnDescription,
      price: data.price !== undefined ? data.price : existing.price,
      pricingUnit: data.pricingUnit !== undefined ? data.pricingUnit.trim() : existing.pricingUnit,
      bnPricingUnit: data.bnPricingUnit !== undefined ? data.bnPricingUnit.trim() : existing.bnPricingUnit,
      duration: data.duration !== undefined ? data.duration.trim() : existing.duration,
      bnDuration: data.bnDuration !== undefined ? data.bnDuration.trim() : existing.bnDuration,
      tag: data.tag !== undefined ? data.tag : existing.tag,
      includes: data.includes !== undefined ? [...data.includes] : existing.includes,
      imageUrl: data.imageUrl !== undefined ? data.imageUrl : existing.imageUrl,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
      updatedAt: new Date(),
    };
    this.services[index] = updated;
    return updated;
  }

  async activateService(id: string, isActive: boolean): Promise<Service | null> {
    const service = await this.findServiceById(id);
    if (!service) return null;
    service.isActive = isActive;
    service.updatedAt = new Date();
    return service;
  }

  // Atomic audit-logged operations
  async createCategoryWithAudit(
    data: CreateCategoryDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<ServiceCategory> {
    const category = await this.createCategory(data);
    try {
      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        await activityLogRepository.create({
          ...log,
          targetId: log.targetId || category.id,
        });
      }
      return category;
    } catch (err) {
      const idx = this.categories.findIndex((c) => c.id === category.id);
      if (idx !== -1) {
        this.categories.splice(idx, 1);
      }
      throw err;
    }
  }

  async updateCategoryWithAudit(
    id: string,
    data: UpdateCategoryDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<ServiceCategory | null> {
    const existingIdx = this.categories.findIndex((c) => c.id === id);
    if (existingIdx === -1) return null;
    const backup = { ...this.categories[existingIdx] };

    const updated = await this.updateCategory(id, data);
    if (!updated) return null;

    try {
      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        await activityLogRepository.create({
          ...log,
          targetId: log.targetId || updated.id,
        });
      }
      return updated;
    } catch (err) {
      this.categories[existingIdx] = backup;
      throw err;
    }
  }

  async createServiceWithAudit(
    data: CreateServiceDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<Service> {
    const service = await this.createService(data);
    try {
      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        await activityLogRepository.create({
          ...log,
          targetId: log.targetId || service.id,
        });
      }
      return service;
    } catch (err) {
      const idx = this.services.findIndex((s) => s.id === service.id);
      if (idx !== -1) {
        this.services.splice(idx, 1);
      }
      throw err;
    }
  }

  async updateServiceWithAudit(
    id: string,
    data: UpdateServiceDTO,
    audit: Omit<ActivityLog, "id" | "createdAt"> | Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<Service | null> {
    const existingIdx = this.services.findIndex((s) => s.id === id);
    if (existingIdx === -1) return null;
    const backup = {
      ...this.services[existingIdx],
      includes: [...(this.services[existingIdx].includes || [])],
    };

    const updated = await this.updateService(id, data);
    if (!updated) return null;

    try {
      const auditLogs = Array.isArray(audit) ? audit : [audit];
      for (const log of auditLogs) {
        await activityLogRepository.create({
          ...log,
          targetId: log.targetId || updated.id,
        });
      }
      return updated;
    } catch (err) {
      this.services[existingIdx] = backup;
      throw err;
    }
  }

  // Legacy compatibility methods
  async getCategories(): Promise<CategoryData[]> {
    return this.categories.map((c) => ({
      id: c.id,
      name: c.name,
      bn: c.bnName,
      image: c.imageUrl || "",
      icon: c.icon || "",
    }));
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    let list = this.services;
    if (categoryFilter && categoryFilter !== "All") {
      const target = categoryFilter.toLowerCase();
      list = list.filter((s) => {
        const cat = this.categories.find((c) => c.id === s.categoryId);
        return (
          s.categoryId.toLowerCase() === target ||
          (cat && cat.name.toLowerCase() === target)
        );
      });
    }
    return list.map((s) => {
      const cat = this.categories.find((c) => c.id === s.categoryId);
      return {
        id: s.id,
        title: s.title,
        bn: s.bnTitle,
        category: cat ? cat.name : s.categoryId,
        image: s.imageUrl || "",
        description: s.description,
        bnDescription: s.bnDescription,
        price: Number(s.price).toLocaleString("en-US"),
        duration: s.duration,
        bnDuration: s.bnDuration,
        tag: s.tag || "",
        includes: s.includes,
      };
    });
  }

  async getServiceById(id: string): Promise<ServiceData | null> {
    const s = await this.findServiceById(id);
    if (!s) return null;
    const cat = this.categories.find((c) => c.id === s.categoryId);
    return {
      id: s.id,
      title: s.title,
      bn: s.bnTitle,
      category: cat ? cat.name : s.categoryId,
      image: s.imageUrl || "",
      description: s.description,
      bnDescription: s.bnDescription,
      price: Number(s.price).toLocaleString("en-US"),
      duration: s.duration,
      bnDuration: s.bnDuration,
      tag: s.tag || "",
      includes: s.includes,
    };
  }

  async getServiceByTitle(title: string): Promise<ServiceData | null> {
    const s = await this.findServiceByTitle(title);
    if (!s) return null;
    const cat = this.categories.find((c) => c.id === s.categoryId);
    return {
      id: s.id,
      title: s.title,
      bn: s.bnTitle,
      category: cat ? cat.name : s.categoryId,
      image: s.imageUrl || "",
      description: s.description,
      bnDescription: s.bnDescription,
      price: Number(s.price).toLocaleString("en-US"),
      duration: s.duration,
      bnDuration: s.bnDuration,
      tag: s.tag || "",
      includes: s.includes,
    };
  }

  async isImageUrlReferenced(
    imageUrl: string,
    excludeType?: "service" | "category",
    excludeId?: string,
  ): Promise<boolean> {
    const inServices = this.services.some(
      (s) => s.imageUrl === imageUrl && !(excludeType === "service" && s.id === excludeId),
    );
    const inCategories = this.categories.some(
      (c) => c.imageUrl === imageUrl && !(excludeType === "category" && c.id === excludeId),
    );
    return inServices || inCategories;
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
      careRecipientId: data.careRecipientId || null,
      serviceId: data.serviceId || null,
      servicePrice: data.servicePrice !== undefined && data.servicePrice !== null ? data.servicePrice : null,
      pricingUnit: data.pricingUnit || null,
    };
    this.bookings.push(booking);
    return booking;
  }

  async createWithServiceLock(data: CreateBookingWithServiceLockDTO): Promise<Booking> {
    let serviceId: string | null = null;
    let serviceTitle = data.serviceTitle ? data.serviceTitle.trim() : "";
    let servicePrice: number | null = null;
    let pricingUnit: string | null = null;

    if (data.serviceId) {
      const srv = await serviceRepository.findServiceById(data.serviceId);
      if (!srv) {
        const err: any = new Error("Selected service not found.");
        err.status = 404;
        throw err;
      }
      if (!srv.isActive) {
        const err: any = new Error("Selected service is inactive or unavailable.");
        err.status = 400;
        throw err;
      }
      serviceId = srv.id;
      serviceTitle = srv.title;
      servicePrice = typeof srv.price === "number" ? srv.price : parseFloat(String(srv.price));
      pricingUnit = srv.pricingUnit;
    } else if (serviceTitle) {
      const srv = await serviceRepository.findServiceByTitle(serviceTitle);
      if (srv) {
        if (!srv.isActive) {
          const err: any = new Error("Selected service is inactive or unavailable.");
          err.status = 400;
          throw err;
        }
        serviceId = srv.id;
        serviceTitle = srv.title;
        servicePrice = typeof srv.price === "number" ? srv.price : parseFloat(String(srv.price));
        pricingUnit = srv.pricingUnit;
      } else {
        const legacy = await serviceRepository.getServiceByTitle(serviceTitle);
        if (legacy) {
          serviceId = legacy.id;
          serviceTitle = legacy.title;
          const parsed = parseFloat(String(legacy.price).replace(/,/g, ""));
          servicePrice = !isNaN(parsed) ? parsed : null;
          pricingUnit = legacy.duration || null;
        }
      }
    } else {
      const err: any = new Error("Service selection is required.");
      err.status = 400;
      throw err;
    }

    return this.create({
      userId: data.userId || null,
      careRecipientId: data.careRecipientId || null,
      referenceCode: data.referenceCode,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      serviceTitle,
      preferredDate: data.preferredDate,
      area: data.area,
      serviceId,
      servicePrice,
      pricingUnit,
    });
  }

  async findByReference(referenceCode: string): Promise<Booking | null> {
    if (!referenceCode) return null;
    const target = referenceCode.toUpperCase();
    return (
      this.bookings.find(
        (b) => b.referenceCode && b.referenceCode.toUpperCase() === target,
      ) || null
    );
  }

  async listByUserId(userId: string): Promise<Booking[]> {
    return this.bookings
      .filter((b) => b.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listByNurseId(nurseId: string): Promise<Booking[]> {
    return this.bookings
      .filter((b) => b.assignedNurseId === nurseId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listAll(): Promise<Booking[]> {
    return [...this.bookings];
  }

  async findById(id: string): Promise<Booking | null> {
    return this.bookings.find((b) => b.id === id) || null;
  }

  async updateStatus(
    id: string,
    status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
    assignedNurseId?: string | null,
    assignedNurseName?: string | null,
    assignedEmployeeId?: string | null,
    assignedEmployeeName?: string | null,
    careNotes?: string | null,
    updatedBy?: string | null,
  ): Promise<Booking | null> {
    const booking = this.bookings.find((b) => b.id === id);
    if (!booking) return null;
    if (status !== undefined) booking.status = status;
    if (assignedNurseId !== undefined) booking.assignedNurseId = assignedNurseId;
    if (assignedNurseName !== undefined) booking.assignedNurseName = assignedNurseName;
    if (assignedEmployeeId !== undefined) booking.assignedEmployeeId = assignedEmployeeId;
    if (assignedEmployeeName !== undefined) booking.assignedEmployeeName = assignedEmployeeName;
    if (careNotes !== undefined) booking.careNotes = careNotes;
    if (updatedBy !== undefined) booking.updatedBy = updatedBy;
    booking.updatedAt = new Date();
    return booking;
  }

  async updateCareRecord(
    id: string,
    data: {
      status?: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
      assignedNurseId?: string | null;
      assignedNurseName?: string | null;
      assignedEmployeeId?: string | null;
      assignedEmployeeName?: string | null;
      careNotes?: string | null;
      updatedBy?: string | null;
    },
  ): Promise<Booking | null> {
    return this.updateStatus(
      id,
      data.status as any,
      data.assignedNurseId,
      data.assignedNurseName,
      data.assignedEmployeeId,
      data.assignedEmployeeName,
      data.careNotes,
      data.updatedBy,
    );
  }

  async linkGuestBookingToClient(data: LinkGuestBookingDTO): Promise<LinkGuestBookingResult> {
    const booking = this.bookings.find((b) => b.id === data.bookingId);
    if (!booking) {
      const err: any = new Error("Booking not found.");
      err.status = 404;
      throw err;
    }

    if (booking.userId !== null && booking.userId !== undefined && booking.userId !== "") {
      const err: any = new Error(
        `Conflict: Booking #${booking.referenceCode} is already linked to client ${booking.userId}. Accidental relinking prevented.`,
      );
      err.status = 409;
      throw err;
    }

    const targetUser = await userRepository.findById(data.clientId);
    if (!targetUser) {
      const err: any = new Error("Target client account not found.");
      err.status = 404;
      throw err;
    }
    if (targetUser.role !== "PATIENT") {
      const err: any = new Error("Target user account is not a Client (PATIENT role required).");
      err.status = 400;
      throw err;
    }
    if (targetUser.isActive === false) {
      const err: any = new Error("Target client account is deactivated or suspended.");
      err.status = 400;
      throw err;
    }

    let targetRecipient: CareRecipient;
    if (data.newCareRecipient) {
      targetRecipient = await careRecipientRepository.create({
        ...data.newCareRecipient,
        clientId: targetUser.id,
      });
    } else if (data.careRecipientId) {
      const rec = await careRecipientRepository.findByIdAndClientId(data.careRecipientId, targetUser.id);
      if (!rec) {
        const err: any = new Error("Care recipient not found or does not belong to target client.");
        err.status = 404;
        throw err;
      }
      if (rec.isActive === false) {
        const err: any = new Error("Selected care recipient is inactive or archived. Cannot link booking.");
        err.status = 400;
        throw err;
      }
      targetRecipient = rec;
    } else {
      const err: any = new Error(
        "A guest booking must be linked to an existing active Care Recipient or a newly created Care Recipient.",
      );
      err.status = 400;
      throw err;
    }

    // Atomic simulation: If activity log fails, booking state is rolled back
    const originalUserId = booking.userId;
    const originalCareRecipientId = booking.careRecipientId;
    const originalUpdatedBy = booking.updatedBy;
    const originalUpdatedAt = booking.updatedAt;

    booking.userId = targetUser.id;
    booking.careRecipientId = targetRecipient.id;
    booking.updatedBy = data.actor.fullName;
    booking.updatedAt = new Date();

    try {
      const logDetails = {
        referenceCode: booking.referenceCode,
        previousUserId: null,
        newUserId: targetUser.id,
        clientUniqueId: targetUser.uniqueId,
        careRecipientId: targetRecipient.id,
        careRecipientName: targetRecipient.fullName,
        verificationMethod: data.verificationMethod,
        referenceCodeVerified: true,
        reason: data.reason.trim(),
      };
      const activityLog = await activityLogRepository.create({
        actorId: data.actor.id,
        actorName: data.actor.fullName,
        action: "BOOKING_LINKED_TO_CLIENT",
        targetType: "BOOKING",
        targetId: data.bookingId,
        details: logDetails,
      });

      return { booking, careRecipient: targetRecipient, activityLog };
    } catch (logErr) {
      booking.userId = originalUserId;
      booking.careRecipientId = originalCareRecipientId;
      booking.updatedBy = originalUpdatedBy;
      booking.updatedAt = originalUpdatedAt;
      throw logErr;
    }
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

export class InMemoryUserRepository implements IUserRepository {
  private users: User[] = [];
  private nurseCounter = 0;
  private clientCounter = 0;
  private employeeCounter = 0;

  generateUniqueId(role: Role): string {
    if (role === "NURSE") {
      this.nurseCounter++;
      return `AB-NUR-${String(this.nurseCounter).padStart(6, "0")}`;
    }
    if (role === "PATIENT") {
      this.clientCounter++;
      return `AB-CLI-${String(this.clientCounter).padStart(6, "0")}`;
    }
    this.employeeCounter++;
    return `AB-EMP-${String(this.employeeCounter).padStart(6, "0")}`;
  }

  async create(
    data: Omit<User, "id" | "createdAt" | "isActive" | "uniqueId" | "tokenVersion"> & {
      isActive?: boolean;
      uniqueId?: string;
      tokenVersion?: number;
    },
  ): Promise<User> {
    const role: Role = data.role || "PATIENT";
    const uniqueId = data.uniqueId || this.generateUniqueId(role);
    const user: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      uniqueId,
      createdAt: new Date(),
      ...data,
      role,
      isActive: data.isActive !== false,
      tokenVersion: typeof data.tokenVersion === "number" ? data.tokenVersion : 1,
      phone: normalizeBDPhone(data.phone),
      email: data.email ? data.email.toLowerCase().trim() : undefined,
    };
    this.users.push(user);
    return user;
  }

  async findByUniqueId(uniqueId: string): Promise<User | null> {
    const normalized = uniqueId.trim().toUpperCase();
    return this.users.find((u) => u.uniqueId.toUpperCase() === normalized) || null;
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

  async updateStatus(id: string, isActive: boolean): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    const currentActive = user.isActive !== false;
    const newActive = isActive !== false;
    if (currentActive && !newActive) {
      user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    }
    user.isActive = newActive;
    return user;
  }

  async updateStatusWithAudit(
    id: string,
    isActive: boolean,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<User | null> {
    const existingIdx = this.users.findIndex((u) => u.id === id);
    if (existingIdx === -1) return null;

    const backup = { ...this.users[existingIdx] };
    const currentActive = this.users[existingIdx].isActive !== false;
    const newActive = isActive !== false;

    if (currentActive && !newActive) {
      this.users[existingIdx].tokenVersion = (this.users[existingIdx].tokenVersion ?? 1) + 1;
    }
    this.users[existingIdx].isActive = newActive;

    try {
      await inMemoryActivityLogRepository.create({
        ...audit,
        targetId: id,
        details: audit.details
          ? { ...audit.details, tokenVersion: this.users[existingIdx].tokenVersion }
          : { tokenVersion: this.users[existingIdx].tokenVersion },
      });
      return this.users[existingIdx];
    } catch (err) {
      this.users[existingIdx] = backup;
      throw err;
    }
  }

  async listByRole(role: Role): Promise<User[]> {
    if (role === "NURSE") {
      const nurseProfiles = (inMemoryNurseProfileRepository as any)?.profiles || [];
      const profileMap = new Map<string, any>(nurseProfiles.map((p: any) => [p.userId, p]));
      return this.users
        .filter((u) => u.role === "NURSE")
        .map((u) => {
          const profile = profileMap.get(u.id);
          return {
            ...u,
            profilePictureUrl: u.profilePictureUrl || profile?.photoUrl || null,
          };
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }
    return this.users
      .filter((u) => u.role === role)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async update(
    id: string,
    data: Partial<Pick<User, "fullName" | "phone" | "email" | "address" | "emergencyContactName" | "emergencyContactPhone">>,
  ): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    if (data.fullName !== undefined) user.fullName = data.fullName;
    if (data.phone !== undefined) user.phone = normalizeBDPhone(data.phone);
    if (data.email !== undefined) user.email = data.email ? data.email.toLowerCase().trim() : undefined;
    if (data.address !== undefined) user.address = data.address;
    if (data.emergencyContactName !== undefined) user.emergencyContactName = data.emergencyContactName;
    if (data.emergencyContactPhone !== undefined) {
      user.emergencyContactPhone = data.emergencyContactPhone ? normalizeBDPhone(data.emergencyContactPhone) : null;
    }
    return user;
  }

  async updateClientProfile(id: string, data: UpdateClientProfileDTO): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    if (data.address !== undefined) user.address = data.address;
    if (data.emergencyContactName !== undefined) user.emergencyContactName = data.emergencyContactName;
    if (data.emergencyContactPhone !== undefined) {
      user.emergencyContactPhone = data.emergencyContactPhone ? normalizeBDPhone(data.emergencyContactPhone) : null;
    }
    if (data.profilePictureUrl !== undefined) user.profilePictureUrl = data.profilePictureUrl;
    return user;
  }

  async updateProfilePicture(id: string, profilePictureUrl: string | null): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    user.profilePictureUrl = profilePictureUrl;
    return user;
  }
}

class InMemoryPermissionRepository implements IPermissionRepository {
  private permissions: Map<string, Set<Permission>> = new Map();

  async getUserPermissions(userId: string): Promise<Permission[]> {
    const set = this.permissions.get(userId);
    if (!set) return [];
    return Array.from(set).sort();
  }

  async assignPermissions(
    userId: string,
    permissions: Permission[],
    _assignedBy?: string,
  ): Promise<Permission[]> {
    let set = this.permissions.get(userId);
    if (!set) {
      set = new Set();
      this.permissions.set(userId, set);
    }
    for (const perm of permissions) {
      set.add(perm);
    }
    return this.getUserPermissions(userId);
  }

  async revokePermissions(userId: string, permissions: Permission[]): Promise<void> {
    const set = this.permissions.get(userId);
    if (!set) return;
    for (const perm of permissions) {
      set.delete(perm);
    }
  }

  async setUserPermissions(
    userId: string,
    permissions: Permission[],
    _assignedBy?: string,
  ): Promise<Permission[]> {
    const set = new Set<Permission>(permissions);
    this.permissions.set(userId, set);
    return this.getUserPermissions(userId);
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

export class InMemoryActivityLogRepository implements IActivityLogRepository {
  private logs: ActivityLog[] = [];

  async create(data: Omit<ActivityLog, "id" | "createdAt">): Promise<ActivityLog> {
    const log: ActivityLog = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date(),
      ...data,
      details: data.details || undefined,
    };
    this.logs.unshift(log);
    return log;
  }

  async listAll(limit = 100): Promise<ActivityLog[]> {
    return this.logs.slice(0, limit);
  }
}

class InMemoryNurseProfileRepository implements INurseProfileRepository {
  private profiles: NurseProfile[] = [];
  private educations: NurseEducation[] = [];
  private experiences: NurseExperience[] = [];
  private documents: NurseDocument[] = [];

  private enrichProfile(profile: NurseProfile): NurseProfile {
    const profileEducations = this.educations.filter((e) => e.nurseProfileId === profile.id);
    const profileExperiences = this.experiences.filter((e) => e.nurseProfileId === profile.id);
    const profileDocuments = this.documents.filter((d) => d.nurseProfileId === profile.id);

    return {
      ...profile,
      educations: profileEducations,
      experiences: profileExperiences,
      documents: profileDocuments,
    };
  }

  async createOrUpdate(data: CreateNurseProfileDTO): Promise<NurseProfile> {
    const existingIndex = this.profiles.findIndex((p) => p.userId === data.userId);
    const now = new Date();

    const computedAge = data.dateOfBirth
      ? calculateAgeFromDob(data.dateOfBirth)
      : data.age !== undefined
      ? data.age
      : 25;

    let profileId: string;

    if (existingIndex >= 0) {
      const existing = this.profiles[existingIndex];
      profileId = existing.id;
      const isApprovedExisting = existing.status === "APPROVED";
      const targetStatus: NurseApplicationStatus =
        isApprovedExisting
          ? "APPROVED"
          : (data.status as NurseApplicationStatus) || existing.status;
      const isPendingResubmit = targetStatus === "PENDING" && !isApprovedExisting;
      const updated: NurseProfile = {
        ...existing,
        photoUrl: data.photoUrl,
        age: computedAge,
        gender: data.gender,
        education: data.education,
        experience: data.experience,
        status: targetStatus,
        reviewedBy: isApprovedExisting ? existing.reviewedBy : (isPendingResubmit ? null : existing.reviewedBy),
        reviewedAt: isApprovedExisting ? existing.reviewedAt : (isPendingResubmit ? null : existing.reviewedAt),
        updatedAt: now,
        fatherName: data.fatherName ?? existing.fatherName,
        motherName: data.motherName ?? existing.motherName,
        dateOfBirth: data.dateOfBirth ?? existing.dateOfBirth,
        bloodGroup: data.bloodGroup ?? existing.bloodGroup,
        nationality: data.nationality ?? existing.nationality ?? "Bangladeshi",
        secondaryPhone: data.secondaryPhone ?? existing.secondaryPhone,
        presentAddress: data.presentAddress ?? existing.presentAddress,
        permanentAddress: data.permanentAddress ?? existing.permanentAddress,
        isPermanentSameAsPresent: data.isPermanentSameAsPresent ?? existing.isPermanentSameAsPresent,
        emergencyContact: data.emergencyContact ?? existing.emergencyContact,
        bnmcRegistrationNumber: data.bnmcRegistrationNumber ?? existing.bnmcRegistrationNumber,
        bnmcRegistrationCategory: data.bnmcRegistrationCategory ?? existing.bnmcRegistrationCategory,
        licenseExpiryDate: data.licenseExpiryDate ?? existing.licenseExpiryDate,
        clinicalSkills: data.clinicalSkills ?? existing.clinicalSkills,
        specializedTrainings: data.specializedTrainings ?? existing.specializedTrainings,
        referencesInfo: data.referencesInfo ?? existing.referencesInfo,
        socialLinks: data.socialLinks ?? existing.socialLinks,
        declarationConfirmed: data.declarationConfirmed ?? existing.declarationConfirmed,
        declarationDate: data.declarationConfirmed ? now : existing.declarationDate,
        submissionStep: data.submissionStep ?? existing.submissionStep ?? 1,
      };
      this.profiles[existingIndex] = updated;
    } else {
      profileId = `np_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const profile: NurseProfile = {
        id: profileId,
        userId: data.userId,
        photoUrl: data.photoUrl,
        age: computedAge,
        gender: data.gender,
        education: data.education,
        experience: data.experience,
        status: (data.status as any) || "NOT_SUBMITTED",
        adminNotes: null,
        reviewedBy: null,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now,
        fatherName: data.fatherName,
        motherName: data.motherName,
        dateOfBirth: data.dateOfBirth,
        bloodGroup: data.bloodGroup,
        nationality: data.nationality || "Bangladeshi",
        secondaryPhone: data.secondaryPhone,
        presentAddress: data.presentAddress,
        permanentAddress: data.permanentAddress,
        isPermanentSameAsPresent: data.isPermanentSameAsPresent,
        emergencyContact: data.emergencyContact,
        bnmcRegistrationNumber: data.bnmcRegistrationNumber,
        bnmcRegistrationCategory: data.bnmcRegistrationCategory,
        licenseExpiryDate: data.licenseExpiryDate,
        clinicalSkills: data.clinicalSkills,
        specializedTrainings: data.specializedTrainings,
        referencesInfo: data.referencesInfo,
        socialLinks: data.socialLinks,
        declarationConfirmed: data.declarationConfirmed,
        declarationDate: data.declarationConfirmed ? now : undefined,
        submissionStep: data.submissionStep || 1,
      };
      this.profiles.push(profile);
    }

    // Replace child educations if provided
    if (data.educations && Array.isArray(data.educations)) {
      this.educations = this.educations.filter((e) => e.nurseProfileId !== profileId);
      for (const edu of data.educations) {
        if (!edu.degreeName?.trim() || !edu.instituteName?.trim()) continue;
        this.educations.push({
          id: `nedu_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          nurseProfileId: profileId,
          degreeName: edu.degreeName.trim(),
          instituteName: edu.instituteName.trim(),
          passingYear: parseInt(String(edu.passingYear), 10) || new Date().getFullYear(),
          resultGrade: edu.resultGrade?.trim() || undefined,
          isHighest: edu.isHighest ?? false,
          createdAt: now,
        });
      }
    }

    // Replace child experiences if provided
    if (data.experiences && Array.isArray(data.experiences)) {
      this.experiences = this.experiences.filter((e) => e.nurseProfileId !== profileId);
      for (const exp of data.experiences) {
        if (!exp.organizationName?.trim() || !exp.designation?.trim()) continue;
        this.experiences.push({
          id: `nexp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          nurseProfileId: profileId,
          organizationName: exp.organizationName.trim(),
          department: exp.department?.trim() || undefined,
          designation: exp.designation.trim(),
          startDate: exp.startDate ? String(exp.startDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
          endDate: exp.endDate ? String(exp.endDate).slice(0, 10) : undefined,
          isCurrent: exp.isCurrent ?? false,
          responsibilities: exp.responsibilities?.trim() || undefined,
          createdAt: now,
        });
      }
    }

    const saved = this.profiles.find((p) => p.id === profileId)!;
    return this.enrichProfile(saved);
  }

  async findByUserId(userId: string): Promise<NurseProfile | null> {
    const profile = this.profiles.find((p) => p.userId === userId);
    if (!profile) return null;
    const user = await inMemoryUserRepository.findById(userId);
    return { ...this.enrichProfile(profile), uniqueId: user?.uniqueId };
  }

  async findById(id: string): Promise<NurseProfile | null> {
    const profile = this.profiles.find((p) => p.id === id);
    if (!profile) return null;
    const user = await inMemoryUserRepository.findById(profile.userId);
    return { ...this.enrichProfile(profile), uniqueId: user?.uniqueId };
  }

  async listApproved(): Promise<PublicNurseCard[]> {
    const users = await inMemoryUserRepository.listByRole("NURSE");
    const userMap = new Map(users.map((u) => [u.id, u]));

    return this.profiles
      .filter((p) => {
        const user = userMap.get(p.userId);
        return p.status === "APPROVED" && user && user.isActive !== false;
      })
      .map((p) => {
        const user = userMap.get(p.userId)!;
        return {
          id: p.id,
          uniqueId: user.uniqueId,
          fullName: user.fullName,
          photoUrl: p.photoUrl,
          age: p.dateOfBirth ? calculateAgeFromDob(p.dateOfBirth) : p.age,
          gender: p.gender,
          education: p.education,
          experience: p.experience,
        };
      });
  }

  async listAllApplications(statusFilter?: NurseApplicationStatus): Promise<NurseApplicationDetail[]> {
    // NOT_SUBMITTED draft profiles must NEVER appear in the Admin Review Queue
    if (statusFilter === "NOT_SUBMITTED") {
      return [];
    }

    const users = await inMemoryUserRepository.listByRole("NURSE");
    const userMap = new Map(users.map((u) => [u.id, u]));

    let filtered = this.profiles.filter((p) => (p.status as string) !== "NOT_SUBMITTED");
    if (statusFilter) {
      filtered = filtered.filter((p) => p.status === statusFilter);
    }

    return filtered.map((p) => {
      const user = userMap.get(p.userId);
      const enriched = this.enrichProfile(p);
      return {
        ...enriched,
        uniqueId: user?.uniqueId,
        fullName: user?.fullName || "Nurse",
        phone: user?.phone || "",
        email: user?.email,
        userCreatedAt: user?.createdAt || new Date(),
        userIsActive: user?.isActive !== false,
      };
    });
  }

  async updateStatus(
    id: string,
    status: NurseApplicationStatus,
    reviewedBy?: string | null,
    adminNotes?: string | null,
  ): Promise<NurseProfile | null> {
    const index = this.profiles.findIndex((p) => p.id === id);
    if (index === -1) return null;

    const existing = this.profiles[index];
    const updated: NurseProfile = {
      ...existing,
      status,
      reviewedBy: reviewedBy || null,
      reviewedAt: new Date(),
      adminNotes: adminNotes !== undefined ? adminNotes : existing.adminNotes,
      updatedAt: new Date(),
    };
    this.profiles[index] = updated;
    return this.enrichProfile(updated);
  }

  // Document attachments
  async saveDocument(data: Omit<NurseDocument, "id" | "createdAt">): Promise<NurseDocument> {
    const doc: NurseDocument = {
      id: `ndoc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      nurseProfileId: data.nurseProfileId,
      documentCategory: data.documentCategory,
      storageKey: data.storageKey,
      originalFilename: data.originalFilename,
      mimeType: data.mimeType,
      fileSizeBytes: data.fileSizeBytes,
      createdAt: new Date(),
    };
    this.documents.push(doc);
    return doc;
  }

  async findDocumentById(id: string): Promise<NurseDocument | null> {
    return this.documents.find((d) => d.id === id) || null;
  }

  async listDocuments(nurseProfileId: string): Promise<NurseDocument[]> {
    return this.documents.filter((d) => d.nurseProfileId === nurseProfileId);
  }

  async deleteDocument(id: string): Promise<boolean> {
    const initialLen = this.documents.length;
    this.documents = this.documents.filter((d) => d.id !== id);
    return this.documents.length < initialLen;
  }
}

export class InMemoryCareRecipientRepository implements ICareRecipientRepository {
  private recipients: CareRecipient[] = [];

  async create(data: CreateCareRecipientDTO): Promise<CareRecipient> {
    if (!APPROVED_CARE_RELATIONSHIPS.includes(data.relationship as any)) {
      const err: any = new Error(
        `Invalid relationship: "${data.relationship}". Violates check constraint chk_care_recipients_relationship. Allowed values: ${APPROVED_CARE_RELATIONSHIPS.join(", ")}.`,
      );
      err.status = 400;
      throw err;
    }

    const dob = data.dateOfBirth && data.dateOfBirth.trim().length > 0 ? data.dateOfBirth.trim() : null;
    const age = dob ? null : (data.approximateAge !== undefined && data.approximateAge !== null ? Number(data.approximateAge) : null);

    const recipient: CareRecipient = {
      id: `cr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      clientId: data.clientId,
      fullName: data.fullName.trim(),
      relationship: data.relationship,
      gender: data.gender,
      dateOfBirth: dob,
      approximateAge: age,
      primaryPhone: data.primaryPhone ? normalizeBDPhone(data.primaryPhone) : null,
      address: data.address.trim(),
      emergencyContactName: data.emergencyContactName ? data.emergencyContactName.trim() : null,
      emergencyContactPhone: data.emergencyContactPhone ? normalizeBDPhone(data.emergencyContactPhone) : null,
      specialInstructions: data.specialInstructions ? data.specialInstructions.trim() : null,
      isActive: data.isActive !== false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.recipients.push(recipient);
    return recipient;
  }

  async findById(id: string): Promise<CareRecipient | null> {
    return this.recipients.find((r) => r.id === id) || null;
  }

  async findByIdAndClientId(id: string, clientId: string): Promise<CareRecipient | null> {
    return this.recipients.find((r) => r.id === id && r.clientId === clientId) || null;
  }

  async findByClientId(clientId: string): Promise<CareRecipient[]> {
    return this.recipients
      .filter((r) => r.clientId === clientId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findActiveByClientId(clientId: string): Promise<CareRecipient[]> {
    return this.recipients
      .filter((r) => r.clientId === clientId && r.isActive === true)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async update(id: string, clientId: string, data: UpdateCareRecipientDTO): Promise<CareRecipient | null> {
    const recipient = this.recipients.find((r) => r.id === id && r.clientId === clientId);
    if (!recipient) return null;

    if (data.relationship !== undefined && !APPROVED_CARE_RELATIONSHIPS.includes(data.relationship as any)) {
      const err: any = new Error(
        `Invalid relationship: "${data.relationship}". Violates check constraint chk_care_recipients_relationship. Allowed values: ${APPROVED_CARE_RELATIONSHIPS.join(", ")}.`,
      );
      err.status = 400;
      throw err;
    }

    if (data.fullName !== undefined) recipient.fullName = data.fullName.trim();
    if (data.relationship !== undefined) recipient.relationship = data.relationship;
    if (data.gender !== undefined) recipient.gender = data.gender;

    if (data.dateOfBirth !== undefined) {
      recipient.dateOfBirth = data.dateOfBirth && data.dateOfBirth.trim().length > 0 ? data.dateOfBirth.trim() : null;
      if (recipient.dateOfBirth) {
        recipient.approximateAge = null;
      } else if (data.approximateAge !== undefined) {
        recipient.approximateAge = data.approximateAge !== null ? Number(data.approximateAge) : null;
      }
    } else if (data.approximateAge !== undefined) {
      if (!recipient.dateOfBirth) {
        recipient.approximateAge = data.approximateAge !== null ? Number(data.approximateAge) : null;
      }
    }

    if (data.primaryPhone !== undefined) {
      recipient.primaryPhone = data.primaryPhone ? normalizeBDPhone(data.primaryPhone) : null;
    }
    if (data.address !== undefined) recipient.address = data.address.trim();
    if (data.emergencyContactName !== undefined) {
      recipient.emergencyContactName = data.emergencyContactName ? data.emergencyContactName.trim() : null;
    }
    if (data.emergencyContactPhone !== undefined) {
      recipient.emergencyContactPhone = data.emergencyContactPhone ? normalizeBDPhone(data.emergencyContactPhone) : null;
    }
    if (data.specialInstructions !== undefined) {
      recipient.specialInstructions = data.specialInstructions ? data.specialInstructions.trim() : null;
    }
    if (data.isActive !== undefined) recipient.isActive = data.isActive;

    recipient.updatedAt = new Date();
    return recipient;
  }

  async softDelete(id: string, clientId: string): Promise<boolean> {
    const recipient = this.recipients.find((r) => r.id === id && r.clientId === clientId);
    if (!recipient) return false;
    recipient.isActive = false;
    recipient.updatedAt = new Date();
    return true;
  }
}

/**
 * ============================================================================
 * Module 3: Account Deactivation Request In-Memory Repository
 * Provides full parity with PostgreSQL implementation for testing & offline mode.
 * ============================================================================
 */

export class InMemoryAccountDeactivationRequestRepository
  implements IAccountDeactivationRequestRepository
{
  private requests: AccountDeactivationRequest[] = [];

  clear(): void {
    this.requests = [];
  }

  async findById(id: string): Promise<AccountDeactivationRequest | null> {
    const req = this.requests.find((r) => r.id === id);
    return req ? { ...req } : null;
  }

  async findPendingByTargetUserId(
    targetUserId: string,
  ): Promise<AccountDeactivationRequest | null> {
    const req = this.requests.find(
      (r) => r.targetUserId === targetUserId && r.status === "PENDING",
    );
    return req ? { ...req } : null;
  }

  async list(
    filter?: DeactivationRequestFilter,
  ): Promise<AccountDeactivationRequest[]> {
    let result = [...this.requests];

    if (filter?.status) {
      result = result.filter((r) => r.status === filter.status);
    }
    if (filter?.targetUserId) {
      result = result.filter((r) => r.targetUserId === filter.targetUserId);
    }
    if (filter?.requestedBy) {
      result = result.filter((r) => r.requestedBy === filter.requestedBy);
    }

    result.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const offset = filter?.offset || 0;
    if (filter?.limit) {
      return result.slice(offset, offset + filter.limit).map((r) => ({ ...r }));
    }
    return result.slice(offset).map((r) => ({ ...r }));
  }

  async count(filter?: DeactivationRequestFilter): Promise<number> {
    const items = await this.list({
      status: filter?.status,
      targetUserId: filter?.targetUserId,
      requestedBy: filter?.requestedBy,
    });
    return items.length;
  }

  async createWithAudit(
    data: ResolvedDeactivationRequestData,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    // Validate authoritative target user
    const targetUser = await userRepository.findById(data.targetUserId);
    if (!targetUser) {
      throw new Error(`Target user ${data.targetUserId} not found.`);
    }
    if (targetUser.role !== "PATIENT" && targetUser.role !== "NURSE") {
      throw new Error(
        `Cannot request deactivation for user role '${targetUser.role}'. Only PATIENT and NURSE accounts are eligible.`,
      );
    }
    if (!targetUser.isActive) {
      throw new Error(`User account is already deactivated.`);
    }

    // Validate authoritative requester user
    const requester = await userRepository.findById(data.requestedBy);
    if (!requester) {
      throw new Error(`Requester user ${data.requestedBy} not found.`);
    }
    if (!requester.isActive) {
      throw new Error(`Requester account is deactivated.`);
    }

    // Validate reason length
    const cleanReason = (data.reason || "").trim();
    if (cleanReason.length < 10) {
      throw new Error(
        "Deactivation request reason must be at least 10 characters.",
      );
    }

    // Prevent multiple pending requests for the same target user
    const existingPending = this.requests.find(
      (r) => r.targetUserId === data.targetUserId && r.status === "PENDING",
    );
    if (existingPending) {
      throw new Error(
        `A pending deactivation request already exists for target user ${data.targetUserId}.`,
      );
    }

    const now = new Date();
    const newRequest: AccountDeactivationRequest = {
      id: `deact_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      targetUserId: targetUser.id,
      targetRole: targetUser.role as "PATIENT" | "NURSE",
      targetName: targetUser.fullName,
      targetPhone: targetUser.phone,
      targetUniqueId: targetUser.uniqueId || null,
      requestedBy: requester.id,
      requestedByName: requester.fullName,
      requestedByPhone: requester.phone,
      reason: cleanReason,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    };

    this.requests.push(newRequest);

    // Atomic audit log insertion
    try {
      await activityLogRepository.create({
        actorId: requester.id,
        actorName: audit.actorName || requester.fullName,
        action: audit.action || "ACCOUNT_DEACTIVATION_REQUESTED",
        targetType: audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
        targetId: newRequest.id,
        details: audit.details || {
          targetUserId: targetUser.id,
          targetRole: targetUser.role,
          targetUniqueId: targetUser.uniqueId,
          reason: cleanReason,
        },
      });
      return { ...newRequest };
    } catch (err) {
      // Roll back request addition
      const idx = this.requests.findIndex((r) => r.id === newRequest.id);
      if (idx !== -1) {
        this.requests.splice(idx, 1);
      }
      throw err;
    }
  }

  async cancelWithAudit(
    input: CancelDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    const request = this.requests.find((r) => r.id === input.requestId);
    if (!request) {
      throw new Error(`Deactivation request ${input.requestId} not found.`);
    }

    if (request.requestedBy !== input.requesterId) {
      throw new Error(
        "Forbidden: You can only cancel deactivation requests that you submitted.",
      );
    }

    if (request.status !== "PENDING") {
      throw new Error(
        `Cannot cancel request: current status is '${request.status}' (expected 'PENDING').`,
      );
    }

    // Save snapshot for rollback
    const prevStatus = request.status;
    const prevCancelledBy = request.cancelledBy;
    const prevCancelledAt = request.cancelledAt;
    const prevUpdatedAt = request.updatedAt;

    const now = new Date();
    request.status = "CANCELLED";
    request.cancelledBy = input.requesterId;
    request.cancelledAt = now;
    request.updatedAt = now;

    try {
      await activityLogRepository.create({
        actorId: input.requesterId,
        actorName: audit.actorName || input.requesterName,
        action: audit.action || "ACCOUNT_DEACTIVATION_CANCELLED",
        targetType: audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
        targetId: request.id,
        details: audit.details || {
          targetUserId: request.targetUserId,
          status: "CANCELLED",
        },
      });
      return { ...request };
    } catch (err) {
      // Rollback
      request.status = prevStatus;
      request.cancelledBy = prevCancelledBy;
      request.cancelledAt = prevCancelledAt;
      request.updatedAt = prevUpdatedAt;
      throw err;
    }
  }

  async approveTransaction(
    input: ApproveDeactivationInput,
    auditLogs: Array<Omit<ActivityLog, "id" | "createdAt">>,
  ): Promise<{ request: AccountDeactivationRequest; targetUser: User }> {
    const request = this.requests.find((r) => r.id === input.requestId);
    if (!request) {
      throw new Error(`Deactivation request ${input.requestId} not found.`);
    }

    if (request.status !== "PENDING") {
      throw new Error(
        `Cannot approve request: current status is '${request.status}' (expected 'PENDING').`,
      );
    }

    if (request.targetUserId === input.adminId) {
      throw new Error("Admin cannot deactivate their own account.");
    }

    const targetUser = await userRepository.findById(request.targetUserId!);
    if (!targetUser) {
      throw new Error(`Target user ${request.targetUserId} not found.`);
    }

    // Save previous state for atomic rollback
    const prevUserActive = targetUser.isActive;
    const prevUserTokenVersion = targetUser.tokenVersion ?? 1;
    const prevReqStatus = request.status;
    const prevReviewedBy = request.reviewedBy;
    const prevReviewedByName = request.reviewedByName;
    const prevReviewNotes = request.reviewNotes;
    const prevReviewedAt = request.reviewedAt;
    const prevUpdatedAt = request.updatedAt;

    const now = new Date();
    // Update user state
    targetUser.isActive = false;
    targetUser.tokenVersion = prevUserTokenVersion + 1;

    // Update request state
    request.status = "APPROVED";
    request.reviewedBy = input.adminId;
    request.reviewedByName = input.adminName;
    request.reviewNotes = input.reviewNotes ? input.reviewNotes.trim() : null;
    request.reviewedAt = now;
    request.updatedAt = now;

    try {
      for (const log of auditLogs) {
        await activityLogRepository.create({
          actorId: input.adminId,
          actorName: log.actorName || input.adminName,
          action: log.action,
          targetType: log.targetType,
          targetId:
            log.targetId ||
            (log.targetType === "USER" ? targetUser.id : request.id),
          details: log.details || undefined,
        });
      }
      return {
        request: { ...request },
        targetUser: { ...targetUser },
      };
    } catch (err) {
      // Rollback both user and request
      targetUser.isActive = prevUserActive;
      targetUser.tokenVersion = prevUserTokenVersion;
      request.status = prevReqStatus;
      request.reviewedBy = prevReviewedBy;
      request.reviewedByName = prevReviewedByName;
      request.reviewNotes = prevReviewNotes;
      request.reviewedAt = prevReviewedAt;
      request.updatedAt = prevUpdatedAt;
      throw err;
    }
  }

  async rejectTransaction(
    input: RejectDeactivationInput,
    audit: Omit<ActivityLog, "id" | "createdAt">,
  ): Promise<AccountDeactivationRequest> {
    const request = this.requests.find((r) => r.id === input.requestId);
    if (!request) {
      throw new Error(`Deactivation request ${input.requestId} not found.`);
    }

    if (request.status !== "PENDING") {
      throw new Error(
        `Cannot reject request: current status is '${request.status}' (expected 'PENDING').`,
      );
    }

    const cleanNotes = (input.rejectionReason || "").trim();
    if (cleanNotes.length < 5) {
      throw new Error(
        "Rejection notes are mandatory and must be at least 5 characters.",
      );
    }

    // Save previous state for rollback
    const prevReqStatus = request.status;
    const prevReviewedBy = request.reviewedBy;
    const prevReviewedByName = request.reviewedByName;
    const prevReviewNotes = request.reviewNotes;
    const prevReviewedAt = request.reviewedAt;
    const prevUpdatedAt = request.updatedAt;

    const now = new Date();
    request.status = "REJECTED";
    request.reviewedBy = input.adminId;
    request.reviewedByName = input.adminName;
    request.reviewNotes = cleanNotes;
    request.reviewedAt = now;
    request.updatedAt = now;

    try {
      await activityLogRepository.create({
        actorId: input.adminId,
        actorName: audit.actorName || input.adminName,
        action: audit.action || "ACCOUNT_DEACTIVATION_REJECTED",
        targetType: audit.targetType || "ACCOUNT_DEACTIVATION_REQUEST",
        targetId: request.id,
        details: audit.details || {
          targetUserId: request.targetUserId,
          rejectionReason: cleanNotes,
        },
      });
      return { ...request };
    } catch (err) {
      // Rollback
      request.status = prevReqStatus;
      request.reviewedBy = prevReviewedBy;
      request.reviewedByName = prevReviewedByName;
      request.reviewNotes = prevReviewNotes;
      request.reviewedAt = prevReviewedAt;
      request.updatedAt = prevUpdatedAt;
      throw err;
    }
  }
}

// Singletons for the in-memory runtime
export const serviceRepository = new InMemoryServiceRepository();
export const bookingRepository = new InMemoryBookingRepository();
export const userRepository = new InMemoryUserRepository();
export const permissionRepository = new InMemoryPermissionRepository();
export const contactRepository = new InMemoryContactRepository();
export const activityLogRepository = new InMemoryActivityLogRepository();
export const nurseProfileRepository = new InMemoryNurseProfileRepository();
export const careRecipientRepository = new InMemoryCareRecipientRepository();
export const accountDeactivationRequestRepository =
  new InMemoryAccountDeactivationRequestRepository();

export const inMemoryServiceRepository = serviceRepository;
export const inMemoryBookingRepository = bookingRepository;
export const inMemoryUserRepository = userRepository;
export const inMemoryPermissionRepository = permissionRepository;
export const inMemoryContactRepository = contactRepository;
export const inMemoryActivityLogRepository = activityLogRepository;
export const inMemoryNurseProfileRepository = nurseProfileRepository;
export const inMemoryCareRecipientRepository = careRecipientRepository;
export const inMemoryAccountDeactivationRequestRepository =
  accountDeactivationRequestRepository;
