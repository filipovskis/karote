"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { RestaurantCard as R } from "@/lib/types";
import { useAuth } from "./providers";
import { RestaurantCard } from "./restaurant-card";

export function FavoritesClient() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<R[] | null>(null);
  const [recent, setRecent] = useState<R[]>([]);
  useEffect(() => {
    if (!user) return;
    api<{ results: R[] }>("/favorites/").then((d) => setItems(d.results)).catch(() => setItems([]));
    api<{ results: R[] }>("/orders/recent-restaurants/").then((d) => setRecent(d.results)).catch(() => {});
  }, [user]);

  if (loading) return <div className="page py-16 text-center text-muted">Loading…</div>;
  if (!user)
    return (
      <div className="page py-16 text-center">
        <p className="text-5xl" aria-hidden>♥</p>
        <h1 className="mt-3 text-2xl font-extrabold">Save your favourite places</h1>
        <p className="mt-2 text-muted">Log in and tap the heart on any restaurant to find it here quickly.</p>
        <Link href="/login?next=/favorites" className="btn-primary mt-6">Log in</Link>
      </div>
    );
  return (
    <div className="page py-8">
      <h1 className="text-3xl font-extrabold">Favourites</h1>
      {items === null ? (
        <p className="mt-6 text-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-muted">No favourites yet — tap ♡ on a restaurant.</p>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((r) => <RestaurantCard key={r.id} r={r} />)}
        </div>
      )}
      {recent.length > 0 && (
        <>
          <h2 className="mt-12 text-2xl font-extrabold">Recently ordered</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((r) => (
              <div key={r.id}>
                <RestaurantCard r={r} />
                {r.last_order_id && (
                  <Link href={`/orders/${r.last_order_id}`} className="mt-2 inline-block text-sm font-semibold underline">
                    View last order →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
