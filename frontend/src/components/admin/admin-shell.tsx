"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../providers";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/orders", "Orders & support"],
  ["/admin/restaurants", "Restaurants"],
  ["/admin/users", "Users"],
  ["/admin/pricing", "Pricing"],
  ["/sms-simulator", "SMS simulator"],
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);
  if (loading || !user) return <div className="page py-16 text-center text-muted">Loading…</div>;
  if (!user.is_admin)
    return (
      <div className="page py-16 text-center">
        <h1 className="text-2xl font-extrabold">Administrators only</h1>
        <p className="mt-2 text-muted">Your account does not have access to the admin panel.</p>
      </div>
    );
  return (
    <div className="page py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="chip bg-forest text-cream">Admin panel</p>
        <nav aria-label="Admin" className="-mx-4 flex gap-1 overflow-x-auto px-4">
          {NAV.map(([href, label]) => {
            const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${active ? "bg-ink text-cream" : "hover:bg-sand"}`}>
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
      {children}
    </div>
  );
}
