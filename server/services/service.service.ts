import type { CategoryData } from "../data/categories.data.js";
import type { ServiceData } from "../data/services.data.js";
import { serviceRepository } from "../repositories/inMemory.repository.js";

export class ServiceService {
  async getCategories(): Promise<CategoryData[]> {
    return serviceRepository.getCategories();
  }

  async getServices(categoryFilter?: string): Promise<ServiceData[]> {
    return serviceRepository.getServices(categoryFilter);
  }

  async getServiceById(id: string): Promise<ServiceData | null> {
    return serviceRepository.getServiceById(id);
  }
}

export const serviceService = new ServiceService();
