"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, eur } from "@/lib/api";
import type { Dish, RestaurantDetail } from "@/lib/types";
import { WeatherBanner } from "./home-client";
import { MapView } from "./map";
import { useCart, useDeliveryLocation, useToast } from "./providers";
import { FavoriteButton, Stars, tileFor } from "./restaurant-card";

const hhmm = (t: string) => t.slice(0, 5);

function DishRow({ dish, onAdd, inCart, disabled }: { dish: Dish; onAdd: () => void; inCart: number; disabled: boolean }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-line bg-white p-4">
      <div className="min-w-0 flex-1">
        <h3 className="font-bold leading-snug">
          {dish.name}
          {dish.is_vegetarian && <span className="ml-2 align-middle text-xs font-semibold text-leaf" title="Vegetarian">🌱 veg</span>}
          {dish.is_spicy && <span className="ml-2 align-middle text-xs font-semibold text-paprika-dark" title="Spicy">🌶 spicy</span>}
        </h3>
        {dish.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{dish.description}</p>}
        <p className="mt-2 font-semibold">{eur(dish.price)}</p>
      </div>
      <div className="flex flex-col items-end justify-between">
        {inCart > 0 && <span className="chip bg-forest text-cream">{inCart} in cart</span>}
        <button className="btn-primary mt-auto h-10 w-10 p-0 text-xl" onClick={onAdd} disabled={disabled} aria-label={`Add ${dish.name} to cart`}>
          +
        </button>
      </div>
    </li>
  );
}

export function RestaurantClient({ restaurant: initial }: { restaurant: RestaurantDetail }) {
  const { location, openPicker } = useDeliveryLocation();
  const { cart, add, count, subtotal } = useCart();
  const toast = useToast();
  const [r, setR] = useState(initial);

  // Personalised delivery price for the chosen address (the SSR version has no location).
  useEffect(() => {
    if (!location) return;
    api<RestaurantDetail>(`/restaurants/${initial.slug}/?lat=${location.lat}&lng=${location.lng}`)
      .then(setR)
      .catch(() => {});
  }, [location, initial.slug]);

  const cartHere = cart?.restaurantId === r.id;
  const qtyOf = (id: number) => (cartHere ? cart!.items.find((i) => i.dishId === id)?.quantity ?? 0 : 0);
  const tooFar = r.delivery && !r.delivery.in_range;

  return (
    <div className="pb-28 md:pb-8">
      <section className={`bg-gradient-to-br ${tileFor(r.cuisine)}`}>
        <div className="page flex flex-col gap-5 py-8 md:flex-row md:items-end">
          <div className="grid h-24 w-24 shrink-0 place-items-center rounded-3xl bg-white text-6xl shadow-md" aria-hidden>
            {r.emoji}
          </div>
          <div className="min-w-0 flex-1">
            <nav aria-label="Breadcrumb" className="text-sm text-ink/70">
              <Link href="/" className="hover:underline">Restaurants</Link> <span aria-hidden>›</span> {r.cuisine}
            </nav>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">{r.name}</h1>
            <p className="mt-1 max-w-2xl text-ink/80">{r.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="chip bg-white"><Stars value={r.rating} count={r.rating_count} /></span>
              <span className={`chip ${r.is_open ? "bg-white text-leaf" : "bg-ink text-white"}`}>
                {r.is_open ? "● Open" : "Closed"} · {hhmm(r.open_time) === hhmm(r.close_time) ? "24 hours" : `${hhmm(r.open_time)}–${hhmm(r.close_time)}`}
              </span>
              <span className="chip bg-white">⏱ {r.delivery ? `${r.delivery.eta_minutes}–${r.delivery.eta_minutes + 10}` : `${r.prep_minutes + 15}–${r.prep_minutes + 30}`} min</span>
              {r.delivery && <span className="chip bg-white">🛵 {eur(r.delivery.delivery_fee)} · {r.delivery.distance_km.toFixed(1)} km</span>}
            </div>
          </div>
          <FavoriteButton restaurantId={r.id} initial={r.is_favorite} className="h-11 w-11 self-start md:self-end" />
        </div>
      </section>

      <div className="page mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {!location && (
            <button onClick={() => openPicker()} className="mb-5 w-full rounded-2xl border border-dashed border-forest/40 bg-white p-4 text-left text-sm hover:bg-sand/40">
              📍 <strong>Set your address</strong> to see the delivery price and time for this restaurant.
            </button>
          )}
          {r.weather && <div className="mb-5"><WeatherBanner weather={r.weather} /></div>}
          {tooFar && (
            <p className="mb-5 rounded-2xl bg-red-50 p-4 text-sm text-red-800" role="alert">
              This restaurant does not deliver to your address ({r.delivery!.distance_km.toFixed(1)} km away). Choose another address or restaurant.
            </p>
          )}
          {!r.is_open && (
            <p className="mb-5 rounded-2xl bg-sand p-4 text-sm" role="status">
              The restaurant is closed now. You can browse the menu; ordering opens at {hhmm(r.open_time)}.
            </p>
          )}

          <nav aria-label="Menu sections" className="sticky top-16 z-10 -mx-4 mb-4 flex gap-2 overflow-x-auto bg-cream/95 px-4 py-2 backdrop-blur md:top-16">
            {r.menu.map((c) => (
              <a key={c.id} href={`#cat-${c.id}`} className="shrink-0 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-semibold hover:bg-sand">
                {c.name}
              </a>
            ))}
          </nav>

          {r.menu.map((c) => (
            <section key={c.id} id={`cat-${c.id}`} className="mb-8 scroll-mt-32" aria-labelledby={`h-cat-${c.id}`}>
              <h2 id={`h-cat-${c.id}`} className="mb-3 text-xl font-extrabold">{c.name}</h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {c.dishes.map((d) => (
                  <DishRow
                    key={d.id}
                    dish={d}
                    inCart={qtyOf(d.id)}
                    disabled={!r.is_open || !!tooFar}
                    onAdd={() => {
                      if (add({ id: r.id, slug: r.slug, name: r.name }, d)) toast(`${d.name} added to cart`, "success");
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}

          <section aria-labelledby="about" className="mt-10">
            <h2 id="about" className="text-xl font-extrabold">About {r.name}</h2>
            <p className="mt-2 text-sm text-muted">{r.address}</p>
            <div className="mt-4">
              <MapView
                center={[Number(r.lat), Number(r.lng)]}
                pins={[
                  { lat: Number(r.lat), lng: Number(r.lng), emoji: r.emoji, color: "#cc4410", label: r.name },
                  ...(location ? [{ lat: location.lat, lng: location.lng, emoji: "🏠", color: "#12392b", label: "You" }] : []),
                ]}
                line
                className="h-64"
              />
            </div>
          </section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 card p-5">
            <h2 className="font-extrabold">Your order</h2>
            {cartHere && count > 0 ? (
              <>
                <ul className="mt-3 space-y-2 text-sm">
                  {cart!.items.map((i) => (
                    <li key={i.dishId} className="flex justify-between gap-2">
                      <span>{i.quantity}× {i.name}</span>
                      <span className="font-semibold">{eur(Number(i.price) * i.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex justify-between border-t border-line pt-3 font-bold">
                  <span>Food</span>
                  <span>{eur(subtotal)}</span>
                </p>
                <Link href="/checkout" className="btn-primary mt-4 w-full">Go to checkout</Link>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">Your cart is empty. Tap + on a dish to add it.</p>
            )}
          </div>
        </aside>
      </div>

      {cartHere && count > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-[550] px-4 lg:hidden">
          <Link href="/checkout" className="btn-primary w-full justify-between rounded-2xl py-3.5 shadow-xl">
            <span>View cart · {count} item{count > 1 ? "s" : ""}</span>
            <span>{eur(subtotal)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
