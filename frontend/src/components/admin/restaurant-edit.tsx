"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, eur } from "@/lib/api";
import type { Dish, MenuCategory } from "@/lib/types";
import { useToast } from "../providers";
import { RestaurantForm, type AdminRestaurant } from "./restaurant-form";

type Detail = AdminRestaurant & { id: number; menu: MenuCategory[] };
type DishDraft = { id?: number; category: number; name: string; description: string; price: string; is_vegetarian: boolean; is_spicy: boolean; is_available: boolean };

function DishEditor({ draft, onCancel, onSaved }: { draft: DishDraft; onCancel: () => void; onSaved: () => void }) {
  const [d, setD] = useState(draft);
  const toast = useToast();
  return (
    <form
      className="grid gap-3 rounded-2xl bg-sand/60 p-4 sm:grid-cols-[1fr_120px]"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(d.id ? `/admin/dishes/${d.id}/` : "/admin/dishes/", { method: d.id ? "PATCH" : "POST", body: d });
          onSaved();
        } catch (err) {
          toast((err as Error).message, "error");
        }
      }}
    >
      <div>
        <label className="label" htmlFor={`dn-${d.id ?? "new"}`}>Dish name</label>
        <input id={`dn-${d.id ?? "new"}`} className="input" required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor={`dp-${d.id ?? "new"}`}>Price (€)</label>
        <input id={`dp-${d.id ?? "new"}`} className="input" required inputMode="decimal" value={d.price} onChange={(e) => setD({ ...d, price: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`dd-${d.id ?? "new"}`}>Description</label>
        <input id={`dd-${d.id ?? "new"}`} className="input" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm font-medium sm:col-span-2">
        {(["is_vegetarian", "is_spicy", "is_available"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-forest" checked={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked })} />
            {k === "is_vegetarian" ? "Vegetarian" : k === "is_spicy" ? "Spicy" : "Available"}
          </label>
        ))}
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-dark">Save dish</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function AdminRestaurantEdit({ id }: { id: number }) {
  const [r, setR] = useState<Detail | null>(null);
  const [editing, setEditing] = useState<DishDraft | null>(null);
  const [newCat, setNewCat] = useState("");
  const toast = useToast();
  const load = useCallback(() => api<Detail>(`/admin/restaurants/${id}/`).then(setR).catch((e) => toast(e.message, "error")), [id, toast]);
  useEffect(() => {
    load();
  }, [load]);
  if (!r) return <p className="text-muted">Loading…</p>;

  const toDraft = (dish: Dish): DishDraft => ({ id: dish.id, category: dish.category, name: dish.name, description: dish.description, price: dish.price, is_vegetarian: dish.is_vegetarian, is_spicy: dish.is_spicy, is_available: dish.is_available });

  return (
    <div>
      <Link href="/admin/restaurants" className="text-sm text-muted hover:underline">← All restaurants</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{r.emoji} {r.name}</h1>
        {r.slug && <Link href={`/restaurants/${r.slug}`} className="btn-ghost py-1.5 text-xs" target="_blank">View public page ↗</Link>}
      </div>

      <section className="card mt-6 p-5">
        <h2 className="mb-4 text-xl font-extrabold">Details</h2>
        <RestaurantForm key={r.id} initial={r} onSaved={() => load()} />
      </section>

      <section className="card mt-6 p-5" aria-labelledby="h-menu">
        <h2 id="h-menu" className="text-xl font-extrabold">Menu</h2>
        {r.menu.map((c) => (
          <div key={c.id} className="mt-6">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{c.name}</h3>
              <button
                className="text-xs font-semibold text-muted underline"
                onClick={async () => {
                  const name = prompt("Rename category", c.name);
                  if (name) await api(`/admin/categories/${c.id}/`, { method: "PATCH", body: { name } }).then(load);
                }}
              >
                rename
              </button>
              <button
                className="text-xs font-semibold text-red-700 underline"
                onClick={async () => {
                  if (confirm(`Delete category "${c.name}" and its ${c.dishes.length} dishes?`)) await api(`/admin/categories/${c.id}/`, { method: "DELETE" }).then(load);
                }}
              >
                delete
              </button>
              <button className="btn-ghost ml-auto py-1.5 text-xs" onClick={() => setEditing({ category: c.id, name: "", description: "", price: "", is_vegetarian: false, is_spicy: false, is_available: true })}>
                + Add dish
              </button>
            </div>
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
              {c.dishes.map((dish) =>
                editing?.id === dish.id ? (
                  <li key={dish.id} className="p-3"><DishEditor draft={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /></li>
                ) : (
                  <li key={dish.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${dish.is_available ? "" : "opacity-50"}`}>
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{dish.name}</span> {dish.is_vegetarian && "🌱"} {dish.is_spicy && "🌶"}
                      <span className="block truncate text-sm text-muted">{dish.description}</span>
                    </span>
                    <span className="font-semibold">{eur(dish.price)}</span>
                    <button className="btn-ghost py-1 text-xs" onClick={() => api(`/admin/dishes/${dish.id}/`, { method: "PATCH", body: { is_available: !dish.is_available } }).then(load)}>
                      {dish.is_available ? "Hide" : "Show"}
                    </button>
                    <button className="btn-ghost py-1 text-xs" onClick={() => setEditing(toDraft(dish))}>Edit</button>
                    <button className="btn-ghost py-1 text-xs text-red-700" onClick={() => confirm(`Delete ${dish.name}?`) && api(`/admin/dishes/${dish.id}/`, { method: "DELETE" }).then(load)}>Delete</button>
                  </li>
                ),
              )}
              {editing && !editing.id && editing.category === c.id && (
                <li className="p-3"><DishEditor draft={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /></li>
              )}
              {c.dishes.length === 0 && !(editing && editing.category === c.id) && <li className="px-4 py-3 text-sm text-muted">No dishes yet.</li>}
            </ul>
          </div>
        ))}
        <form
          className="mt-6 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newCat.trim()) return;
            await api(`/admin/restaurants/${r.id}/categories/`, { method: "POST", body: { name: newCat, position: r.menu.length } });
            setNewCat("");
            load();
          }}
        >
          <label htmlFor="newcat" className="sr-only">New category</label>
          <input id="newcat" className="input max-w-xs" placeholder="New category, e.g. Soups" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <button className="btn-dark">Add category</button>
        </form>
      </section>
    </div>
  );
}
