/**
 * Browser-side API client. Requests go to the same origin (/api/...), which
 * Next.js forwards to Django. The session cookie is HttpOnly and sent
 * automatically; for unsafe methods the CSRF token from the readable
 * `fh_csrftoken` cookie is sent in the X-CSRFToken header.
 */
export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(status: number, data: Record<string, unknown>) {
    super(ApiError.describe(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }

  /** Turns DRF error bodies ({"field": ["msg"]} or {"detail": "msg"}) into one readable sentence. */
  static describe(data: Record<string, unknown>): string {
    if (!data) return "";
    if (typeof data.detail === "string") return data.detail;
    const parts: string[] = [];
    for (const [key, value] of Object.entries(data)) {
      const text = Array.isArray(value) ? value.join(" ") : typeof value === "string" ? value : "";
      if (text) parts.push(key === "non_field_errors" || key === "detail" ? text : `${text}`);
    }
    return parts.join(" ");
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

let csrfReady: Promise<void> | null = null;
export function ensureCsrf(): Promise<void> {
  if (readCookie("fh_csrftoken")) return Promise.resolve();
  csrfReady ??= fetch("/api/auth/csrf/", { credentials: "same-origin" }).then(() => undefined);
  return csrfReady;
}

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") {
    await ensureCsrf();
    headers["X-CSRFToken"] = readCookie("fh_csrftoken") ?? "";
  }
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: "same-origin",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });
  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new ApiError(res.status, (data as Record<string, unknown>) ?? {});
    if (res.status === 403 && (data as { code?: string })?.code === "blocked" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("karote:blocked", { detail: data }));
    }
    throw err;
  }
  return data as T;
}

export const eur = (value: string | number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(Number(value));
