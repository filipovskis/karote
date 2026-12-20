"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { RestaurantCard as R, Weather } from "@/lib/types";
import { useAuth, useDeliveryLocation } from "./providers";
import { RestaurantCard } from "./restaurant-card";

type ListResponse = { results: R[]; hidden_too_far: number; weather: Weather | null; cuisines: string[] };

export function WeatherBanner({ weather }: { weather: Weather | null }) {
  if (!weather) return null;
  const surge = Number(weather.multiplier) > 1;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-3 text-sm ${surge ? "bg-[#e0ecff] text-[#1e3a8a]" : "bg-sand text-ink"}`} role="status">
      <span className="text-lg" aria-hidden>{surge ? "🌧️" : weather.available ? "⛅" : "❔"}</span>
      {weather.available ? (
        <span>
          <strong>{weather.description}</strong>
          {weather.temperature_c !== null && `, ${Math.round(weather.temperature_c)}°C`}
          {weather.wind_kmh !== null && `, wind ${Math.round(weather.wind_kmh)} km/h`}
        </span>
      ) : (
        <span>Weather service unavailable — standard delivery prices apply.</span>
      )}
      {surge && (
        <span className="font-semibold">
          Bad-weather pricing ×{weather.multiplier} ({weather.reasons.join(", ")})
        </span>
      )}
      <span className="ml-auto text-xs opacity-70">{weather.attribution}</span>
    </div>
  );
}

function Strip({ title, items, action }: { title: string; items: R[]; action?: (r: R) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <ul className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((r) => (
          <li key={r.id} className="w-60 shrink-0 snap-start">
            <Link href={`/restaurants/${r.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:bg-sand/40">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sand text-2xl" aria-hidden>{r.emoji}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block text-xs text-muted">{r.cuisine}{r.is_open ? "" : " · closed"}</span>
              </span>
            </Link>
            {action?.(r)}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomeClient({ initial, cuisines }: { initial: R[]; cuisines: string[] }) {
  const { location, openPicker } = useDeliveryLocation();
  const { user } = useAuth();
  const [result, setResult] = useState<{ key: string; data: ListResponse } | null>(null);
  const [cuisine, setCuisine] = useState<string>("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [favorites, setFavorites] = useState<R[]>([]);
  const [recent, setRecent] = useState<R[]>([]);

  useEffect(() => {
    if (!location) return;
    const ctrl = new AbortController();
    const key = `${location.lat},${location.lng}`;
    api<ListResponse>(`/restaurants/?lat=${location.lat}&lng=${location.lng}`, { signal: ctrl.signal })
      .then((data) => setResult({ key, data }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [location]);

  useEffect(() => {
    if (!user) return;
    api<{ results: R[] }>("/favorites/").then((d) => setFavorites(d.results)).catch(() => {});
    api<{ results: R[] }>("/orders/recent-restaurants/").then((d) => setRecent(d.results)).catch(() => {});
  }, [user]);

  const currentKey = location ? `${location.lat},${location.lng}` : null;
  const data = location && result ? result.data : null;
  const loading = !!currentKey && result?.key !== currentKey;
  const list = data?.results ?? initial;
  const shown = useMemo(() => list.filter((r) => (!cuisine || r.cuisine === cuisine) && (!onlyOpen || r.is_open)), [list, cuisine, onlyOpen]);

  return (
    <div className="page">
      {!location && (
        <div className="-mt-6 relative z-10 flex flex-col items-start gap-3 rounded-3xl border border-line bg-white p-5 shadow-lg md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-bold">Where are you?</p>
            <p className="text-sm text-muted">Choose your address to see delivery prices and only the restaurants that reach you.</p>
          </div>
          <button className="btn-primary" onClick={() => openPicker()}>📍 Set delivery address</button>
        </div>
      )}

      {location && data && (
        <div className="mt-6">
          <WeatherBanner weather={data.weather} />
        </div>
      )}

      {user && <Strip title="Order again" items={recent} />}
      {user && <Strip title="Your favourites" items={favorites.filter((f) => list.some((r) => r.id === f.id) || !location)} />}

      <section className="mt-8" aria-labelledby="all-restaurants">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="all-restaurants" className="text-2xl font-extrabold">
            {location ? "Restaurants near you" : "All restaurants"}
          </h2>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4 accent-forest" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
            Open now
          </label>
        </div>

        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by cuisine">
          {["", ...cuisines].map((c) => (
            <button
              key={c || "all"}
              onClick={() => setCuisine(c)}
              aria-pressed={cuisine === c}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${cuisine === c ? "border-forest bg-forest text-cream" : "border-line bg-white hover:bg-sand"}`}
            >
              {c || "All"}
            </button>
          ))}
        </div>

        {data && data.hidden_too_far > 0 && (
          <p className="mt-4 text-sm text-muted">
            {data.hidden_too_far} restaurant{data.hidden_too_far > 1 ? "s are" : " is"} too far from your address and hidden.
          </p>
        )}

        <div className={`mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {shown.map((r, i) => (
            <RestaurantCard key={r.id} r={r} priority={i < 3} />
          ))}
        </div>
        {shown.length === 0 && (
          <div className="card mt-5 p-8 text-center">
            <p className="text-4xl" aria-hidden>🛵</p>
            <p className="mt-2 font-semibold">No restaurants match.</p>
            <p className="text-sm text-muted">Try another cuisine or a different address.</p>
          </div>
        )}
      </section>
    </div>
  );
}
