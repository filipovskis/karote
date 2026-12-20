"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api, ensureCsrf } from "@/lib/api";
import { createStoredStore } from "@/lib/stored";
import type { User } from "@/lib/types";

/* ---------------------------------------------------------------- Toasts */
type Toast = { id: number; text: string; tone: "info" | "error" | "success" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/* ------------------------------------------------------------------ Auth */
type AuthState = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
};
const AuthCtx = createContext<AuthState>({ user: null, loading: true, refresh: async () => {}, setUser: () => {}, logout: async () => {} });
export const useAuth = () => useContext(AuthCtx);

/* -------------------------------------------------------------- Location */
export type DeliveryLocation = { label: string; lat: number; lng: number };
type LocationState = { location: DeliveryLocation | null; setLocation: (l: DeliveryLocation) => void; pickerOpen: boolean; openPicker: (open?: boolean) => void };
const LocationCtx = createContext<LocationState>({ location: null, setLocation: () => {}, pickerOpen: false, openPicker: () => {} });
export const useDeliveryLocation = () => useContext(LocationCtx);

/* ------------------------------------------------------------------ Cart */
export type CartItem = { dishId: number; name: string; price: string; quantity: number };
export type Cart = { restaurantId: number; restaurantSlug: string; restaurantName: string; items: CartItem[] } | null;
type CartState = {
  cart: Cart;
  count: number;
  subtotal: number;
  add: (r: { id: number; slug: string; name: string }, dish: { id: number; name: string; price: string }, qty?: number) => boolean;
  setQuantity: (dishId: number, qty: number) => void;
  replace: (cart: Cart) => void;
  clear: () => void;
};
const CartCtx = createContext<CartState>({ cart: null, count: 0, subtotal: 0, add: () => false, setQuantity: () => {}, replace: () => {}, clear: () => {} });
export const useCart = () => useContext(CartCtx);


const locationStore = createStoredStore<DeliveryLocation>("karote.location");
const cartStore = createStoredStore<NonNullable<Cart>>("karote.cart");

export function Providers({ children }: { children: React.ReactNode }) {
  /* toasts */
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  /* auth */
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: User | null }>("/auth/me/");
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  const logout = useCallback(async () => {
    await api("/auth/logout/", { method: "POST" }).catch(() => {});
    setUser(null);
  }, []);
  useEffect(() => {
    ensureCsrf();
    api<{ user: User | null }>("/auth/me/")
      .then((d) => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    const onBlocked = (e: Event) => {
      const reason = (e as CustomEvent).detail?.reason;
      setUser(null);
      toast(`Your account has been blocked${reason ? `: ${reason}` : ""}.`, "error");
    };
    window.addEventListener("karote:blocked", onBlocked);
    return () => window.removeEventListener("karote:blocked", onBlocked);
  }, [refresh, toast]);

  /* location */
  const storedLocation = useSyncExternalStore(locationStore.subscribe, locationStore.get, locationStore.getServer);
  const [pickerOpen, setPickerOpen] = useState(false);
  // A logged-in user's last delivery address is the default on a new device.
  const userLat = user?.lat, userLng = user?.lng, userAddress = user?.address;
  const location = useMemo<DeliveryLocation | null>(
    () => storedLocation ?? (userLat && userLng && userAddress ? { label: userAddress, lat: Number(userLat), lng: Number(userLng) } : null),
    [storedLocation, userLat, userLng, userAddress],
  );
  const setLocation = useCallback((l: DeliveryLocation) => locationStore.set(l), []);
  const openPicker = useCallback((open = true) => setPickerOpen(open), []);

  /* cart */
  const cart: Cart = useSyncExternalStore(cartStore.subscribe, cartStore.get, cartStore.getServer);
  const replace = useCallback((c: Cart) => cartStore.set(c), []);
  const add = useCallback<CartState["add"]>(
    (r, dish, qty = 1) => {
      let current = cart;
      if (current && current.restaurantId !== r.id) {
        if (!window.confirm(`Your cart has items from ${current.restaurantName}. Start a new cart from ${r.name}?`)) return false;
        current = null;
      }
      const base = current ?? { restaurantId: r.id, restaurantSlug: r.slug, restaurantName: r.name, items: [] };
      const existing = base.items.find((i) => i.dishId === dish.id);
      const items = existing
        ? base.items.map((i) => (i.dishId === dish.id ? { ...i, quantity: Math.min(50, i.quantity + qty) } : i))
        : [...base.items, { dishId: dish.id, name: dish.name, price: dish.price, quantity: qty }];
      replace({ ...base, items });
      return true;
    },
    [cart, replace],
  );
  const setQuantity = useCallback(
    (dishId: number, qty: number) => {
      if (!cart) return;
      const items = cart.items.map((i) => (i.dishId === dishId ? { ...i, quantity: Math.min(50, qty) } : i)).filter((i) => i.quantity > 0);
      replace(items.length ? { ...cart, items } : null);
    },
    [cart, replace],
  );
  const clear = useCallback(() => replace(null), [replace]);
  const cartValue = useMemo<CartState>(() => {
    const count = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
    const subtotal = cart?.items.reduce((s, i) => s + Number(i.price) * i.quantity, 0) ?? 0;
    return { cart, count, subtotal, add, setQuantity, replace, clear };
  }, [cart, add, setQuantity, replace, clear]);

  return (
    <ToastCtx.Provider value={toast}>
      <AuthCtx.Provider value={{ user, loading, refresh, setUser, logout }}>
        <LocationCtx.Provider value={{ location, setLocation, pickerOpen, openPicker }}>
          <CartCtx.Provider value={cartValue}>
            {children}
            <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-32 z-[1100] flex flex-col items-center gap-2 px-4 md:bottom-6 md:top-auto">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  role="status"
                  className={`pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${
                    t.tone === "error" ? "bg-red-600 text-white" : t.tone === "success" ? "bg-forest text-cream" : "bg-ink text-cream"
                  }`}
                >
                  {t.text}
                </div>
              ))}
            </div>
          </CartCtx.Provider>
        </LocationCtx.Provider>
      </AuthCtx.Provider>
    </ToastCtx.Provider>
  );
}
