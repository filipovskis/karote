"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, eur } from "@/lib/api";

type Stats = {
  restaurants: number;
  users: number;
  blocked_users: number;
  orders_today: number;
  revenue_today: string;
  pending_orders: number;
  active_deliveries: number;
  open_support: number;
};

export function AdminOverview() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    const load = () => api<Stats>("/admin/stats/").then(setS).catch(() => {});
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);
  const tiles: [string, string | number, string, string?][] = s
    ? [
        ["Orders today", s.orders_today, "/admin/orders"],
        ["Turnover today", eur(s.revenue_today), "/admin/orders"],
        ["Waiting for restaurant", s.pending_orders, "/admin/orders?status=pending", s.pending_orders ? "text-paprika" : ""],
        ["Active deliveries", s.active_deliveries, "/admin/orders"],
        ["Open support requests", s.open_support, "/admin/orders?support=open", s.open_support ? "text-paprika" : ""],
        ["Restaurants", s.restaurants, "/admin/restaurants"],
        ["Users", s.users, "/admin/users"],
        ["Blocked users", s.blocked_users, "/admin/users?blocked=1"],
      ]
    : [];
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Overview</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map(([label, value, href, tone]) => (
          <Link key={label} href={href} className="card p-5 hover:bg-sand/40">
            <p className="text-sm text-muted">{label}</p>
            <p className={`mt-1 text-3xl font-extrabold ${tone ?? ""}`}>{value}</p>
          </Link>
        ))}
        {!s && Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-sand" />)}
      </div>
    </div>
  );
}
