import { request } from "./api";

export interface Category {
  id: string;
  name: string;
  bn: string;
  image: string;
  icon: string;
}

export interface Service {
  id: string;
  title: string;
  bn: string;
  category: string;
  image: string;
  description: string;
  bnDescription: string;
  price: string;
  duration: string;
  bnDuration: string;
  tag: string;
  includes: string[];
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
