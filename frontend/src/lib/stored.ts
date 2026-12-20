/**
 * Small localStorage-backed store for React's useSyncExternalStore.
 * Server render and first hydration see `null`; afterwards the browser value
 * is used. Changes are shared between components and between browser tabs.
 */
export type StoredStore<T> = {
  subscribe: (listener: () => void) => () => void;
  get: () => T | null;
  getServer: () => T | null;
  set: (value: T | null) => void;
};

export function createStoredStore<T>(key: string): StoredStore<T> {
  const listeners = new Set<() => void>();
  let memory: T | null = null; // fallback when storage is blocked (private mode)
  let cache: { raw: string | null; value: T | null } | null = null;

  const get = (): T | null => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return memory;
    }
    if (!cache || cache.raw !== raw) {
      let value: T | null = null;
      try {
        value = raw ? (JSON.parse(raw) as T) : null;
      } catch {
        value = null;
      }
      cache = { raw, value };
    }
    return cache.value;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (e: StorageEvent) => e.key === key && listener();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    get,
    getServer: () => null,
    set(value) {
      memory = value;
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* keep in memory only */
      }
      listeners.forEach((l) => l());
    },
  };
}
