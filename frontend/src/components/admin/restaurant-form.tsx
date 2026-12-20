"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { MapView, RIGA } from "../map";
import { useToast } from "../providers";

export type AdminRestaurant = {
  id?: number;
  name: string;
  slug?: string;
  description: string;
  cuisine: string;
  emoji: string;
  image_url: string;
  address: string;
  lat: string;
  lng: string;
  phone: string;
  open_time: string;
  close_time: string;
  delivery_radius_km: string;
  prep_minutes: number;
  min_order: string;
  is_active: boolean;
};

export const EMPTY_RESTAURANT: AdminRestaurant = {
  name: "",
  description: "",
  cuisine: "",
  emoji: "🍽️",
  image_url: "",
  address: "",
  lat: "",
  lng: "",
  phone: "+371 ",
  open_time: "10:00",
  close_time: "22:00",
  delivery_radius_km: "8",
  prep_minutes: 20,
  min_order: "0",
  is_active: true,
};

export function RestaurantForm({ initial, onSaved }: { initial: AdminRestaurant; onSaved: (r: AdminRestaurant) => void }) {
  const [r, setR] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState<{ label: string; lat: number; lng: number }[]>([]);
  const toast = useToast();
  const set = (k: keyof AdminRestaurant, v: string | number | boolean) => setR((x) => ({ ...x, [k]: v }));

  async function findAddress() {
    try {
      const d = await api<{ results: { label: string; lat: number; lng: number }[] }>(`/geo/search/?q=${encodeURIComponent(r.address)}`);
      setLookup(d.results);
      if (!d.results.length) toast("Address not found — click the location on the map instead.");
    } catch {
      toast("Geocoding unavailable — click the location on the map.", "error");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const saved = await api<AdminRestaurant>(r.id ? `/admin/restaurants/${r.id}/` : "/admin/restaurants/", { method: r.id ? "PATCH" : "POST", body: r });
      toast("Restaurant saved", "success");
      onSaved(saved);
    } catch (err) {
      const data = (err as { data?: Record<string, string[]> }).data ?? {};
      setErrors(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.join(" ") : String(v)])));
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof AdminRestaurant, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`f-${k}`} className="label">{label}</label>
      <input id={`f-${k}`} className="input" value={String(r[k] ?? "")} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-red-700">{errors[k]}</p>}
    </div>
  );

  const hasPoint = r.lat !== "" && r.lng !== "";
  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">{field("name", "Name", { required: true })}</div>
        {field("cuisine", "Cuisine", { required: true, placeholder: "e.g. Italian" })}
        {field("emoji", "Icon (emoji)", { maxLength: 8 })}
        <div className="sm:col-span-2">
          <label htmlFor="f-description" className="label">Description</label>
          <textarea id="f-description" className="input" rows={2} value={r.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        {field("phone", "Official SMS phone", { required: true, type: "tel" })}
        {field("min_order", "Minimum order (€)", { inputMode: "decimal" })}
        {field("open_time", "Opens", { type: "time" })}
        {field("close_time", "Closes (= opens for 24h)", { type: "time" })}
        {field("delivery_radius_km", "Delivery radius (km)", { inputMode: "decimal" })}
        {field("prep_minutes", "Preparation time (min)", { type: "number", min: 0 })}
        <div className="sm:col-span-2">{field("image_url", "Image URL (optional)", { type: "url" })}</div>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-forest" checked={r.is_active} onChange={(e) => set("is_active", e.target.checked)} /> Visible to customers
        </label>
      </div>
      <div>
        <label htmlFor="f-address" className="label">Address</label>
        <div className="flex gap-2">
          <input id="f-address" className="input" required value={r.address} onChange={(e) => set("address", e.target.value)} />
          <button type="button" className="btn-ghost" onClick={findAddress}>Find</button>
        </div>
        {lookup.length > 0 && (
          <ul className="mt-1 overflow-hidden rounded-xl border border-line bg-white text-sm">
            {lookup.map((l) => (
              <li key={`${l.lat}${l.lng}`}>
                <button type="button" className="w-full px-3 py-2 text-left hover:bg-sand" onClick={() => { setR((x) => ({ ...x, lat: l.lat.toFixed(6), lng: l.lng.toFixed(6) })); setLookup([]); }}>
                  {l.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">Click on the map to set the exact location{hasPoint && ` (${Number(r.lat).toFixed(5)}, ${Number(r.lng).toFixed(5)})`}.</p>
        {(errors.lat || errors.lng) && <p className="text-xs text-red-700">Location is required.</p>}
        <div className="mt-2">
          <MapView
            center={hasPoint ? [Number(r.lat), Number(r.lng)] : RIGA}
            pins={hasPoint ? [{ lat: Number(r.lat), lng: Number(r.lng), emoji: r.emoji, color: "#cc4410" }] : []}
            onPick={(lat, lng) => setR((x) => ({ ...x, lat: lat.toFixed(6), lng: lng.toFixed(6) }))}
            draggablePin
            className="h-80"
          />
        </div>
        <button className="btn-primary mt-5 w-full" disabled={busy}>{r.id ? "Save changes" : "Create restaurant"}</button>
      </div>
    </form>
  );
}
