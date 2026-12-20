"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { PhoneVerify } from "./phone-verify";
import { useAuth, useToast } from "./providers";

function Inner() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [name, setName] = useState(user?.name ?? "");
  const [changePhone, setChangePhone] = useState(false);
  if (!user) return null;
  return (
    <div className="page max-w-2xl py-8">
      <h1 className="text-3xl font-extrabold">Account</h1>
      <section className="card mt-6 p-5" aria-labelledby="h-phone">
        <h2 id="h-phone" className="font-extrabold">Phone number</h2>
        {user.phone_verified && !changePhone ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <p>✅ <strong>{user.phone}</strong> is confirmed.</p>
            <button className="btn-ghost" onClick={() => setChangePhone(true)}>Change</button>
          </div>
        ) : (
          <div className="mt-3">
            <p className="mb-3 text-sm text-muted">We need a confirmed number before your first order so the courier can reach you.</p>
            <PhoneVerify
              onDone={() => {
                setChangePhone(false);
                if (next && next.startsWith("/") && !next.startsWith("//")) router.push(next);
              }}
            />
          </div>
        )}
      </section>
      <section className="card mt-6 p-5" aria-labelledby="h-profile">
        <h2 id="h-profile" className="font-extrabold">Profile</h2>
        <form
          className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const d = await api<{ user: User }>("/auth/me/", { method: "PATCH", body: { name } });
              setUser(d.user);
              toast("Saved", "success");
            } catch (err) {
              toast((err as Error).message, "error");
            }
          }}
        >
          <div className="flex-1">
            <label htmlFor="name" className="label">Name</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className="btn-dark">Save</button>
        </form>
        <p className="mt-3 text-sm text-muted">E-mail: {user.email}</p>
      </section>
      <div className="mt-6 flex gap-3">
        <Link href="/orders" className="btn-ghost">My orders</Link>
        <Link href="/favorites" className="btn-ghost">Favourites</Link>
      </div>
    </div>
  );
}

export function AccountClient() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
