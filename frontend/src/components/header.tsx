"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth, useCart, useDeliveryLocation } from "./providers";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2 font-extrabold tracking-tight text-forest ${className}`} aria-label="Karote home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-paprika text-lg text-white" aria-hidden>
        🥄
      </span>
      <span className="text-xl">karote</span>
    </Link>
  );
}

function SearchBox({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim().length >= 2) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <label htmlFor="dish-search" className="sr-only">Search dishes</label>
      <input id="dish-search" className="input rounded-full bg-sand/60 py-2" placeholder="Search dishes — pizza, pho, ribs…" value={q} onChange={(e) => setQ(e.target.value)} />
    </form>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  if (!user)
    return (
      <Link href="/login" className="btn-dark whitespace-nowrap px-4 py-2">
        Log in
      </Link>
    );
  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost py-2" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="grid h-6 w-6 place-items-center rounded-full bg-forest text-xs text-cream">{(user.name || user.email)[0].toUpperCase()}</span>
        <span className="hidden max-w-48 truncate lg:inline">{user.name || user.email}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-xl">
          {[
            ["/orders", "My orders"],
            ["/favorites", "Favourites"],
            ["/account", "Account & phone"],
            ...(user.is_admin ? [["/admin", "Admin panel"], ["/sms-simulator", "SMS simulator"]] : []),
          ].map(([href, label]) => (
            <Link key={href} href={href} role="menuitem" className="block px-4 py-2.5 text-sm hover:bg-sand" onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
          <button
            role="menuitem"
            className="block w-full border-t border-line px-4 py-2.5 text-left text-sm text-paprika-dark hover:bg-sand"
            onClick={async () => {
              setOpen(false);
              await logout();
              router.push("/");
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const { location, openPicker } = useDeliveryLocation();
  const { count } = useCart();
  return (
    <header className="sticky top-0 z-[500] border-b border-line bg-cream/90 backdrop-blur">
      <div className="page flex h-16 items-center gap-3">
        <Logo />
        <button
          onClick={() => openPicker()}
          className="ml-1 flex min-w-0 items-center gap-2 rounded-full px-3 py-1.5 text-left hover:bg-sand"
          aria-haspopup="dialog"
        >
          <span aria-hidden>📍</span>
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">Deliver to</span>
            <span className="block max-w-[34vw] truncate text-sm font-semibold md:max-w-56">{location ? location.label : "Choose address"}</span>
          </span>
        </button>
        <SearchBox className="ml-auto hidden flex-1 md:block md:max-w-sm" />
        <Link href="/checkout" className="relative hidden rounded-full p-2.5 hover:bg-sand md:block" aria-label={`Cart, ${count} items`}>
          <span aria-hidden className="text-xl">🛒</span>
          {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-paprika px-1 text-[11px] font-bold text-white">{count}</span>}
        </Link>
        <div className="ml-auto md:ml-0">
          <UserMenu />
        </div>
      </div>
      <div className="page pb-3 md:hidden">
        <SearchBox />
      </div>
    </header>
  );
}

/** Bottom tab bar on phones — thumb-reachable primary navigation. */
export function MobileNav() {
  const pathname = usePathname();
  const { count } = useCart();
  const { user } = useAuth();
  const items = [
    { href: "/", label: "Home", icon: "🏠" },
    { href: "/favorites", label: "Saved", icon: "♥" },
    { href: "/checkout", label: "Cart", icon: "🛒", badge: count },
    { href: user ? "/orders" : "/login", label: "Orders", icon: "🧾" },
  ];
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-[600] border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-4">
        {items.map((it) => {
          const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
          return (
            <li key={it.label}>
              <Link href={it.href} className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-paprika" : "text-muted"}`} aria-current={active ? "page" : undefined}>
                <span aria-hidden className="text-lg leading-none">{it.icon}</span>
                {it.label}
                {!!it.badge && <span className="absolute right-[28%] top-1 grid h-4 min-w-4 place-items-center rounded-full bg-paprika px-1 text-[10px] text-white">{it.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-sand/50 pb-24 pt-10 md:pb-10">
      <div className="page grid gap-6 text-sm text-muted md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs">Food from the best kitchens of Riga, delivered to your door. Pay in cash on delivery.</p>
        </div>
        <div>
          <p className="font-semibold text-ink">Explore</p>
          <ul className="mt-2 space-y-1">
            <li><Link href="/" className="hover:underline">All restaurants</Link></li>
            <li><Link href="/search?q=pizza" className="hover:underline">Pizza in Riga</Link></li>
            <li><Link href="/search?q=sushi" className="hover:underline">Sushi delivery</Link></li>
            <li><Link href="/#how-pricing-works" className="hover:underline">How pricing works</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-ink">About this project</p>
          <p className="mt-2">Student coursework (TSI). Maps © OpenStreetMap contributors. Weather data by Open-Meteo.com.</p>
        </div>
      </div>
    </footer>
  );
}
