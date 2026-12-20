import "server-only";

/** Server-side fetch used by Server Components for SSR (public data only). */
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

export async function serverGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api${path}`, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
