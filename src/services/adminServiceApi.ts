import { api } from "./api";

export interface AdminCategory {
  id: string;
  name: string;
  bnName: string;
  description?: string;
  icon?: string;
  imageUrl?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  serviceCount?: number;
}

export interface CreateCategoryPayload {
  name: string;
  bnName: string;
  description?: string;
  icon?: string;
  imageUrl?: string;
  displayOrder?: number;
}

export interface UpdateCategoryPayload {
  name?: string;
  bnName?: string;
  description?: string;
  icon?: string;
  imageUrl?: string;
  displayOrder?: number;
}

export interface AdminService {
  id: string;
  categoryId: string;
  title: string;
  bnTitle: string;
  description: string;
  bnDescription: string;
  price: number;
  pricingUnit: string;
  bnPricingUnit: string;
  duration: string;
  bnDuration: string;
  tag?: string | null;
  includes: string[];
  imageUrl?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateServicePayload {
  categoryId: string;
  title: string;
  bnTitle: string;
  description: string;
  bnDescription: string;
  price: number;
  pricingUnit: string;
  bnPricingUnit: string;
  duration: string;
  bnDuration: string;
  tag?: string | null;
  includes?: string[];
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface UpdateServicePayload {
  categoryId?: string;
  title?: string;
  bnTitle?: string;
  description?: string;
  bnDescription?: string;
  price?: number;
  pricingUnit?: string;
  bnPricingUnit?: string;
  duration?: string;
  bnDuration?: string;
  tag?: string | null;
  includes?: string[];
  imageUrl?: string | null;
  isActive?: boolean;
}

export async function getAdminCategories(): Promise<AdminCategory[]> {
  const res = await api.get<AdminCategory[]>("/api/admin/service-categories");
  return res.data || [];
}

export async function getAdminCategoryById(id: string): Promise<AdminCategory> {
  const res = await api.get<AdminCategory>(`/api/admin/service-categories/${id}`);
  if (!res.data) throw new Error(res.message || "Failed to fetch category details.");
  return res.data;
}

export async function createAdminCategory(data: CreateCategoryPayload): Promise<AdminCategory> {
  const res = await api.post<AdminCategory>("/api/admin/service-categories", data);
  if (!res.data) throw new Error(res.message || "Failed to create category.");
  return res.data;
}

export async function updateAdminCategory(id: string, data: UpdateCategoryPayload): Promise<AdminCategory> {
  const res = await api.patch<AdminCategory>(`/api/admin/service-categories/${id}`, data);
  if (!res.data) throw new Error(res.message || "Failed to update category.");
  return res.data;
}

export async function updateAdminCategoryStatus(id: string, isActive: boolean): Promise<AdminCategory> {
  const res = await api.patch<AdminCategory>(`/api/admin/service-categories/${id}/status`, { isActive });
  if (!res.data) throw new Error(res.message || "Failed to update category status.");
  return res.data;
}

export async function getAdminServices(): Promise<AdminService[]> {
  const res = await api.get<AdminService[]>("/api/admin/services");
  return res.data || [];
}

export async function getAdminServiceById(id: string): Promise<AdminService> {
  const res = await api.get<AdminService>(`/api/admin/services/${id}`);
  if (!res.data) throw new Error(res.message || "Failed to fetch service details.");
  return res.data;
}

export async function createAdminService(data: CreateServicePayload): Promise<AdminService> {
  const res = await api.post<AdminService>("/api/admin/services", data);
  if (!res.data) throw new Error(res.message || "Failed to create service.");
  return res.data;
}

export async function updateAdminService(id: string, data: UpdateServicePayload): Promise<AdminService> {
  const res = await api.patch<AdminService>(`/api/admin/services/${id}`, data);
  if (!res.data) throw new Error(res.message || "Failed to update service.");
  return res.data;
}

export async function updateAdminServiceStatus(id: string, isActive: boolean): Promise<AdminService> {
  const res = await api.patch<AdminService>(`/api/admin/services/${id}/status`, { isActive });
  if (!res.data) throw new Error(res.message || "Failed to update service status.");
  return res.data;
}

// ============================================================================
// Service & Category Image Upload & Management APIs
// ============================================================================

export interface ImageUploadResponse {
  imageUrl: string;
  filename?: string;
  service?: AdminService;
  category?: AdminCategory;
}

/**
 * Upload an image for a service (either standalone for creation, or directly attaching to existing service).
 */
export async function uploadAdminServiceImage(
  file: File,
  serviceId?: string,
): Promise<ImageUploadResponse> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
  const formData = new FormData();
  formData.append("image", file);

  const endpoint = serviceId
    ? `/api/admin/services/${serviceId}/image`
    : "/api/admin/services/upload-image";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });

  const json = await response.json();
  if (!response.ok || !json.data) {
    throw new Error(json.message || "Failed to upload service image.");
  }

  return {
    imageUrl: json.data.imageUrl || json.data.image_url,
    filename: json.data.filename,
    service: serviceId ? json.data : undefined,
  };
}

/**
 * Remove image from an existing service.
 */
export async function deleteAdminServiceImage(serviceId: string): Promise<AdminService> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
  const response = await fetch(`/api/admin/services/${serviceId}/image`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const json = await response.json();
  if (!response.ok || !json.data) {
    throw new Error(json.message || "Failed to remove service image.");
  }
  return json.data;
}

/**
 * Upload an image for a category (either standalone for creation, or directly attaching to existing category).
 */
export async function uploadAdminCategoryImage(
  file: File,
  categoryId?: string,
): Promise<ImageUploadResponse> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
  const formData = new FormData();
  formData.append("image", file);

  const endpoint = categoryId
    ? `/api/admin/service-categories/${categoryId}/image`
    : "/api/admin/service-categories/upload-image";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });

  const json = await response.json();
  if (!response.ok || !json.data) {
    throw new Error(json.message || "Failed to upload category image.");
  }

  return {
    imageUrl: json.data.imageUrl || json.data.image_url,
    filename: json.data.filename,
    category: categoryId ? json.data : undefined,
  };
}

/**
 * Remove image from an existing category.
 */
export async function deleteAdminCategoryImage(categoryId: string): Promise<AdminCategory> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
  const response = await fetch(`/api/admin/service-categories/${categoryId}/image`, {
    method: "DELETE",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const json = await response.json();
  if (!response.ok || !json.data) {
    throw new Error(json.message || "Failed to remove category image.");
  }
  return json.data;
}
