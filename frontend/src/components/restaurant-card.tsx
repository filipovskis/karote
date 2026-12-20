"use client";

import Link from "next/link";
import { useState } from "react";
import { api, eur } from "@/lib/api";
import type { RestaurantCard as R } from "@/lib/types";
import { useAuth, useToast } from "./providers";

const TILE: Record<string, string> = {
  Italian: "from-[#f8d6b8] to-[#f1a67a]",
  Japanese: "from-[#ffd9d4] to-[#f5a09a]",
  Burgers: "from-[#ffe3a3] to-[#f5b331]",
  Latvian: "from-[#d9ead0] to-[#9cc58a]",
  Vegan: "from-[#d8f0dc] to-[#7fcf95]",
  Indian: "from-[#ffd7a8] to-[#ee8f3d]",
  Vietnamese: "from-[#e5e0c8] to-[#c9b980]",
  Turkish: "from-[#f6d1c2] to-[#d9825d]",
  BBQ: "from-[#e9cdb8] to-[#b8714a]",
  Desserts: "from-[#f8dbe8] to-[#e8a2c0]",
  Seafood: "from-[#d3e8f3] to-[#82b8d6]",
};
export const tileFor = (cuisine: string) => TILE[cuisine] ?? "from-sand to-line";

export function Stars({ value, count }: { value: number | null; count?: number }) {
  if (value == null) return <span className="text-xs text-muted">New</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold" aria-label={`Rated ${value} out of 5${count ? ` from ${count} reviews` : ""}`}>
      <span className="text-saffron" aria-hidden>★</span>
      {value.toFixed(1)}
      {count !== undefined && <span className="font-normal text-muted">({count})</span>}
    </span>
  );
}

export function FavoriteButton({ restaurantId, initial, className = "" }: { restaurantId: number; initial?: boolean; className?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const [fav, setFav] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={fav}
      aria-label={fav ? "Remove from favourites" : "Add to favourites"}
      disabled={busy}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white/90 text-lg shadow-sm transition hover:scale-105 ${fav ? "text-paprika" : "text-muted"} ${className}`}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) return toast("Log in to save favourites.");
        setBusy(true);
        try {
          if (fav) await api(`/favorites/${restaurantId}/`, { method: "DELETE" });
          else await api("/favorites/", { method: "POST", body: { restaurant_id: restaurantId } });
          setFav(!fav);
        } catch (err) {
          toast((err as Error).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      {fav ? "♥" : "♡"}
    </button>
  );
}

export function RestaurantCard({ r, priority }: { r: R; priority?: boolean }) {
  const surge = r.delivery_fee && r.base_delivery_fee && Number(r.delivery_fee) > Number(r.base_delivery_fee);
  return (
    <Link href={`/restaurants/${r.slug}`} className="group block focus-visible:outline-none" prefetch={priority ? true : undefined}>
      <article className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition group-hover:-translate-y-0.5 group-hover:shadow-lg group-focus-visible:ring-4 group-focus-visible:ring-saffron">
        <div className={`relative grid h-36 place-items-center bg-gradient-to-br ${tileFor(r.cuisine)}`}>
          {r.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" loading={priority ? "eager" : "lazy"} />
          ) : (
            <span className="text-6xl drop-shadow-sm transition group-hover:scale-110" aria-hidden>{r.emoji}</span>
          )}
          {!r.is_open && <span className="absolute inset-0 grid place-items-center bg-ink/55 text-sm font-bold uppercase tracking-wider text-white">Closed now</span>}
          <FavoriteButton restaurantId={r.id} initial={r.is_favorite} className="absolute right-3 top-3" />
          {r.eta_minutes !== undefined && r.is_open && (
            <span className="absolute bottom-3 left-3 rounded-full bg-white px-2.5 py-1 text-xs font-bold shadow-sm">{r.eta_minutes}–{r.eta_minutes + 10} min</span>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold leading-tight">{r.name}</h3>
            <Stars value={r.rating} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {r.cuisine}
            {r.distance_km !== undefined && <> · {r.distance_km.toFixed(1)} km</>}
          </p>
          {r.delivery_fee !== undefined && (
            <p className="mt-2 text-sm">
              <span className="font-semibold">{eur(r.delivery_fee)}</span> <span className="text-muted">delivery</span>
              {surge && <span className="ml-2 chip bg-[#e0ecff] text-[#1d4ed8]">🌧 weather</span>}
            </p>
          )}
        </div>
      </article>
    </Link>
  );
}
