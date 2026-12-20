"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, eur } from "@/lib/api";
import type { Order, OrderStatus } from "@/lib/types";
import { StatusBadge, SupportChat } from "../order-views";
import { useToast } from "../providers";

const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }[]>> = {
  pending: [{ status: "cancelled", label: "Cancel" }],
  accepted: [{ status: "on_the_way", label: "Courier picked up" }, { status: "cancelled", label: "Cancel" }],
  on_the_way: [{ status: "delivered", label: "Mark delivered" }],
};

const TABS = [
  { key: "active", label: "Active" },
  { key: "pending", label: "Waiting for restaurant" },
  { key: "support", label: "Support requests" },
  { key: "all", label: "All" },
];

function Inner() {
  const params = useSearchParams();
  const initialTab = params.get("support") ? "support" : params.get("status") === "pending" ? "pending" : "active";
  const [tab, setTab] = useState(initialTab);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const toast = useToast();

  const load = useCallback(() => {
    const q = tab === "pending" ? "?status=pending" : tab === "support" ? "?support=open" : "";
    api<{ results: Order[] }>(`/admin/orders/${q}`)
      .then((d) => setOrders(tab === "active" ? d.results.filter((o) => ["pending", "accepted", "on_the_way"].includes(o.status)) : d.results))
      .catch(() => setOrders([]));
  }, [tab]);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function setStatus(o: Order, status: OrderStatus) {
    try {
      await api(`/admin/orders/${o.id}/status/`, { method: "POST", body: { status } });
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Orders & support</h1>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t.key ? "border-forest bg-forest text-cream" : "border-line bg-white hover:bg-sand"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {orders === null ? (
        <p className="mt-6 text-muted">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="card mt-6 p-6 text-muted">Nothing here.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id} className="card">
              <button className="flex w-full flex-wrap items-center gap-3 p-4 text-left" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                <span className="font-mono text-sm text-muted">#{o.id}</span>
                <span className="font-semibold">{o.restaurant.emoji} {o.restaurant.name}</span>
                <span className="text-sm text-muted">{o.customer?.name || o.customer?.email} · {new Date(o.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
                {o.support_status === "open" && <span className="chip bg-paprika text-white">Support</span>}
                <span className="ml-auto flex items-center gap-3">
                  <StatusBadge order={o} />
                  <strong>{eur(o.total)}</strong>
                </span>
              </button>
              {open === o.id && (
                <div className="grid gap-5 border-t border-line p-4 md:grid-cols-2">
                  <div className="space-y-2 text-sm">
                    <p><strong>Items:</strong> {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
                    <p><strong>Address:</strong> {o.address} {o.address_note && `(${o.address_note})`}</p>
                    <p><strong>Customer phone:</strong> {o.customer?.phone}</p>
                    <p><strong>Cash:</strong> pays {eur(o.cash_given)}, change {eur(o.change_due)} (tip {eur(o.tip)})</p>
                    <p><strong>Delivery:</strong> {o.distance_km} km, {eur(o.delivery_fee)}{Number(o.surge_multiplier) > 1 && ` (×${o.surge_multiplier} ${o.surge_reasons.join(", ")})`}</p>
                    <p><strong>SMS code:</strong> {o.sms_code}</p>
                    {o.reject_reason && <p><strong>Rejection reason:</strong> {o.reject_reason}</p>}
                    <div className="flex flex-wrap gap-2 pt-2">
                      {(NEXT[o.status] ?? []).map((a) => (
                        <button key={a.status} className={a.status === "cancelled" ? "btn-ghost" : "btn-dark"} onClick={() => setStatus(o, a.status)}>
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="font-bold">Support chat</h3>
                      {o.support_status === "open" && (
                        <button
                          className="btn-ghost py-1 text-xs"
                          onClick={async () => {
                            await api(`/admin/orders/${o.id}/support/resolve/`, { method: "POST" });
                            load();
                          }}
                        >
                          Mark resolved
                        </button>
                      )}
                    </div>
                    <SupportChat orderId={o.id} staff />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminOrders() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
