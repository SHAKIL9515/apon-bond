const API_BASE = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/$/, "")
  : "";

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  notice?: string;
  errors?: Array<{ field: string; message: string }>;
}

export async function request<T = any>(
  endpoint: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  const url = `${API_BASE}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  // Automatically attach stored JWT token if present and not already specified
  if (!headers.has("Authorization")) {
    try {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch {}
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    let json: any;
    try {
      json = await res.json();
    } catch {
      json = {
        success: false,
        message: `HTTP Error ${res.status}: ${res.statusText}`,
      };
    }

    if (!res.ok) {
      // Clear expired or invalid session tokens automatically on 401 Unauthorized
      if (res.status === 401) {
        try {
          localStorage.removeItem("apon-bond-token");
          localStorage.removeItem("apon-bond-user");
        } catch {}
      }

      const errorMessage =
        json.errors && json.errors.length > 0
          ? json.errors.map((e: any) => e.message).join(", ")
          : json.message || `Request failed with status ${res.status}`;
      
      const error: any = new Error(errorMessage);
      error.status = res.status;
      error.details = json;
      throw error;
    }

    return json as ApiResponse<T>;
  } catch (err: any) {
    if (err.name === "TypeError" && err.message.includes("fetch")) {
      console.warn("API request failed (network or server unreachable):", url);
      throw new Error(
        "Unable to connect to the healthcare service API. Please check your connection.",
      );
    }
    throw err;
  }
}

/**
 * Authenticated binary fetcher for protected private documents (JPG, PNG, PDF)
 */
export async function requestBlob(
  endpoint: string,
  options: RequestInit = {},
): Promise<Blob> {
  const url = `${API_BASE}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has("Authorization")) {
    try {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch {}
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      if (res.status === 401) {
        try {
          localStorage.removeItem("apon-bond-token");
          localStorage.removeItem("apon-bond-user");
        } catch {}
      }
      let errorMsg = `HTTP Error ${res.status}: ${res.statusText}`;
      try {
        const json = await res.json();
        if (json.message) errorMsg = json.message;
      } catch {}
      const error: any = new Error(errorMsg);
      error.status = res.status;
      throw error;
    }

    return await res.blob();
  } catch (err: any) {
    if (err.name === "TypeError" && err.message.includes("fetch")) {
      throw new Error("Unable to connect to document storage. Please check your connection.");
    }
    throw err;
  }
}

export const api = {
  get: <T = any>(endpoint: string, options?: RequestInit) =>
    request<T>(endpoint, { ...options, method: "GET" }),
  getBlob: (endpoint: string, options?: RequestInit) =>
    requestBlob(endpoint, { ...options, method: "GET" }),
  post: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    }),
  put: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    }),
  patch: <T = any>(endpoint: string, body?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    }),
  delete: <T = any>(endpoint: string, options?: RequestInit) =>
    request<T>(endpoint, { ...options, method: "DELETE" }),
  postForm: <T = any>(endpoint: string, formData: FormData, options?: RequestInit) =>
    request<T>(endpoint, { ...options, method: "POST", body: formData }),
};
