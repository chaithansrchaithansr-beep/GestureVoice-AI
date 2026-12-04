const DEFAULT_VERCEL_BACKEND_API = "https://gesture-voice-ai-5g9z.vercel.app/api";

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    const trimmed = configured.replace(/\/+$/, "");
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        const url = new URL(trimmed);
        if (!url.pathname || url.pathname === "/") {
          return `${trimmed}/api`;
        }
      } catch {
        // use trimmed value as provided
      }
    }
    return trimmed;
  }

  if (typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app")) {
    return DEFAULT_VERCEL_BACKEND_API;
  }
  return "/api";
}

const API_BASE = resolveApiBase();
const TOKEN_STORAGE_KEY = "gesturevoice_access_token";

export function resolveAssetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  if (API_BASE.startsWith("http")) {
    const origin = new URL(API_BASE).origin;
    return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
  }
  return path;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data?.detail === "string" ? data.detail : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  del: <T = void>(path: string) => request<T>(path, { method: "DELETE" }),
  wsUrl: (path: string) => {
    const token = getAuthToken() || "";
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    if (API_BASE.startsWith("http")) {
      const url = new URL(API_BASE);
      const wsProto = url.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${url.host}${url.pathname}${path}?token=${encodeURIComponent(token)}`;
    }
    return `${proto}//${window.location.host}${API_BASE}${path}?token=${encodeURIComponent(token)}`;
  },
};
