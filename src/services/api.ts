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
