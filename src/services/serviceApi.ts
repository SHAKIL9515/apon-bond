import { request } from "./api";

export interface Category {
  id: string;
  name: string;
  bnName: string;
  bn: string;
  description: string | null;
  icon: string;
  imageUrl: string | null;
  image: string;
  displayOrder: number;
  isActive: boolean;
}

export interface Service {
  id: string;
  categoryId: string;
  category: string;
  title: string;
  bnTitle: string;
  bn: string;
  description: string;
  bnDescription: string;
  price: number;
  pricingUnit: string;
  bnPricingUnit: string;
  duration: string;
  bnDuration: string;
  tag: string;
  includes: string[];
  imageUrl: string | null;
  image: string;
  isActive: boolean;
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await request<Category[]>("/api/categories");
  return res.data || [];
}

export async function fetchServices(categoryFilter?: string): Promise<Service[]> {
  const query =
    categoryFilter && categoryFilter !== "All"
      ? `?category=${encodeURIComponent(categoryFilter)}`
      : "";
  const res = await request<Service[]>(`/api/services${query}`);
  return res.data || [];
}

export async function fetchServiceById(id: string): Promise<Service | null> {
  const res = await request<Service>(`/api/services/${id}`);
  return res.data || null;
}
