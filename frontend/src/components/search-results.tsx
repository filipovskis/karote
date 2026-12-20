"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DishHit } from "@/app/search/page";
import { api, eur } from "@/lib/api";
import { useCart, useDeliveryLocation, useToast } from "./providers";

/** Server-rendered results; once an address is known, re-queried to hide restaurants that are too far. */
export function SearchResults({ query, initial }: { query: string; initial: DishHit[] }) {
  const { location } = useDeliveryLocation();
  const { add } = useCart();
  const toast = useToast();
  const [local, setLocal] = useState<{ key: string; hits: DishHit[] } | null>(null);
  const key = location ? `${query}|${location.lat},${location.lng}` : "";

  useEffect(() => {
    if (!location) return;
    const k = `${query}|${location.lat},${location.lng}`;
    api<{ results: DishHit[] }>(`/search/?q=${encodeURIComponent(query)}&lat=${location.lat}&lng=${location.lng}`)
      .then((d) => setLocal({ key: k, hits: d.results }))
      .catch(() => {});
  }, [location, query]);

  // Server-rendered results until the address-filtered ones for this query arrive.
  const hits = local && local.key === key ? local.hits : initial;

  if (hits.length === 0)
    return (
      <div className="card mt-6 p-8 text-center">
        <p className="text-4xl" aria-hidden>🔎</p>
        <p className="mt-2 font-semibold">No dishes found{location ? " that deliver to your address" : ""}.</p>
        <p className="text-sm text-muted">Try another word, e.g. “chicken”, “vegan” or “soup”.</p>
      </div>
    );

  return (
    <section className="mt-8" aria-labelledby="h-dishes">
      <h2 id="h-dishes" className="text-lg font-extrabold">{hits.length} dish{hits.length > 1 ? "es" : ""}</h2>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {hits.map((d) => (
          <li key={d.id} className="flex gap-4 rounded-2xl border border-line bg-white p-4">
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {d.name}
                {d.is_vegetarian && <span className="ml-2 text-xs text-leaf">🌱</span>}
                {d.is_spicy && <span className="ml-1 text-xs">🌶</span>}
              </p>
              <p className="line-clamp-2 text-sm text-muted">{d.description}</p>
              <p className="mt-2 text-sm">
                <span className="font-semibold">{eur(d.price)}</span> ·{" "}
                <Link href={`/restaurants/${d.restaurant.slug}`} className="underline">{d.restaurant.emoji} {d.restaurant.name}</Link>
                {d.approx_distance_km !== null && <span className="text-muted"> · ~{d.approx_distance_km} km</span>}
                {!d.restaurant.is_open && <span className="ml-1 text-paprika-dark">(closed)</span>}
              </p>
            </div>
            <button
              className="btn-primary h-10 w-10 self-end p-0 text-xl"
              disabled={!d.restaurant.is_open}
              aria-label={`Add ${d.name} to cart`}
              onClick={() => {
                if (add({ id: d.restaurant.id, slug: d.restaurant.slug, name: d.restaurant.name }, d)) toast(`${d.name} added to cart`, "success");
              }}
            >
              +
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
