"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { EMPTY_RESTAURANT, RestaurantForm, type AdminRestaurant } from "./restaurant-form";

type Row = AdminRestaurant & { id: number; dish_count: number; order_count: number };

export function AdminRestaurants() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  useEffect(() => {
    api<{ results: Row[] }>("/admin/restaurants/").then((d) => setRows(d.results)).catch(() => setRows([]));
  }, []);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Restaurants</h1>
        <button className="btn-primary" onClick={() => setCreating((c) => !c)}>{creating ? "Close form" : "+ New restaurant"}</button>
      </div>
      {creating && (
        <section className="card mt-6 p-5">
          <h2 className="mb-4 text-xl font-extrabold">New restaurant</h2>
          <RestaurantForm initial={EMPTY_RESTAURANT} onSaved={(r) => router.push(`/admin/restaurants/${r.id}`)} />
        </section>
      )}
      <div className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-sand/60 text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Restaurant</th>
              <th className="px-4 py-3">SMS phone</th>
              <th className="px-4 py-3">Hours</th>
              <th className="px-4 py-3">Dishes</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Visible</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(rows ?? []).map((r) => (
              <tr key={r.id} className="hover:bg-sand/30">
                <td className="px-4 py-3">
                  <Link href={`/admin/restaurants/${r.id}`} className="font-semibold underline">{r.emoji} {r.name}</Link>
                  <p className="text-muted">{r.cuisine} · {r.address}</p>
                </td>
                <td className="px-4 py-3 font-mono">{r.phone}</td>
                <td className="px-4 py-3">{r.open_time.slice(0, 5) === r.close_time.slice(0, 5) ? "24h" : `${r.open_time.slice(0, 5)}–${r.close_time.slice(0, 5)}`}</td>
                <td className="px-4 py-3">{r.dish_count}</td>
                <td className="px-4 py-3">{r.order_count}</td>
                <td className="px-4 py-3">{r.is_active ? "✅" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows === null && <p className="p-4 text-muted">Loading…</p>}
      </div>
    </div>
  );
}
