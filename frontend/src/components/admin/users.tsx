"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth, useToast } from "../providers";

type AdminUser = {
  id: number;
  email: string;
  name: string;
  role: string;
  phone: string;
  phone_verified: boolean;
  is_blocked: boolean;
  block_reason: string;
  blocked_at: string | null;
  date_joined: string;
  order_count: number;
};

function Inner() {
  const params = useSearchParams();
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [onlyBlocked, setOnlyBlocked] = useState(params.get("blocked") === "1");
  const [users, setUsers] = useState<AdminUser[]>([]);

  const load = useCallback(() => {
    api<{ results: AdminUser[] }>(`/admin/users/?q=${encodeURIComponent(q)}${onlyBlocked ? "&blocked=1" : ""}`).then((d) => setUsers(d.results)).catch(() => {});
  }, [q, onlyBlocked]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function toggle(u: AdminUser) {
    let reason = "";
    if (!u.is_blocked) {
      reason = window.prompt(`Block ${u.email}? Give a reason (shown to the user):`, "Abusive behaviour towards couriers") ?? "";
      if (!reason.trim()) return;
    }
    try {
      await api(`/admin/users/${u.id}/${u.is_blocked ? "unblock" : "block"}/`, { method: "POST", body: { reason } });
      toast(u.is_blocked ? "User unblocked" : "User blocked — their session ends immediately", "success");
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold">Users</h1>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label htmlFor="uq" className="sr-only">Search users</label>
        <input id="uq" className="input max-w-sm" placeholder="Search e-mail, name, phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-forest" checked={onlyBlocked} onChange={(e) => setOnlyBlocked(e.target.checked)} /> Blocked only
        </label>
      </div>
      <div className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-sand/60 text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold">{u.name || "—"}</p>
                  <p className="text-muted">{u.email}</p>
                </td>
                <td className="px-4 py-3">{u.phone || "—"} {u.phone_verified && <span title="verified">✅</span>}</td>
                <td className="px-4 py-3">{u.role}</td>
                <td className="px-4 py-3">{u.order_count}</td>
                <td className="px-4 py-3">
                  {u.is_blocked ? (
                    <span className="chip bg-red-100 text-red-800" title={u.block_reason}>Blocked: {u.block_reason}</span>
                  ) : (
                    <span className="chip bg-leaf/15 text-leaf">Active</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {u.id !== me?.id && u.role !== "admin" && (
                    <button className={u.is_blocked ? "btn-ghost py-1.5" : "btn py-1.5 bg-red-600 text-white hover:bg-red-700"} onClick={() => toggle(u)}>
                      {u.is_blocked ? "Unblock" : "Block"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminUsers() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
