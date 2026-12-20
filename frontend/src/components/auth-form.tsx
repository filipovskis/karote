"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { Logo } from "./header";
import { useAuth, useToast } from "./providers";

function safeNext(raw: string | null) {
  // Only allow same-site relative paths (prevents open redirects).
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

function Form({ mode }: { mode: "login" | "register" }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";
  const pwTooShort = isRegister && password.length > 0 && password.length < 8;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isRegister && password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      const user = await api<User>(isRegister ? "/auth/register/" : "/auth/login/", {
        method: "POST",
        body: isRegister ? { email, name, password } : { email, password },
      });
      setUser(user);
      toast(isRegister ? "Welcome to Karote!" : `Welcome back${user.name ? `, ${user.name.split(" ")[0]}` : ""}!`, "success");
      router.push(isRegister && !user.phone_verified ? `/account?next=${encodeURIComponent(next)}` : next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page flex justify-center py-12">
      <div className="card w-full max-w-md p-6 md:p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-extrabold">{isRegister ? "Create your account" : "Log in"}</h1>
        <p className="mt-1 text-sm text-muted">{isRegister ? "It takes a minute. You will confirm your phone before the first order." : "Good to see you again."}</p>
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          {isRegister && (
            <div>
              <label htmlFor="name" className="label">Name</label>
              <input id="name" className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div>
            <label htmlFor="email" className="label">E-mail</label>
            <input id="email" type="email" className="input" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <div className="relative">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                className="input pr-16"
                autoComplete={isRegister ? "new-password" : "current-password"}
                minLength={isRegister ? 8 : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={isRegister ? "pw-hint" : undefined}
                aria-invalid={pwTooShort}
              />
              <button type="button" className="absolute right-2 top-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-sand" onClick={() => setShowPw((s) => !s)}>
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
            {isRegister && (
              <p id="pw-hint" className={`mt-1 text-xs ${pwTooShort ? "text-red-700" : "text-muted"}`}>
                At least 8 characters; not only numbers and not a common password.
              </p>
            )}
          </div>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? "Please wait…" : isRegister ? "Create account" : "Log in"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          {isRegister ? "Already have an account? " : "New to Karote? "}
          <Link href={`${isRegister ? "/login" : "/register"}?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline">
            {isRegister ? "Log in" : "Create an account"}
          </Link>
        </p>
        {!isRegister && <p className="mt-4 rounded-xl bg-sand p-3 text-xs text-muted">Demo customer: demo@karote.lv / Demo12345! · Admin: admin@karote.lv / Admin12345!</p>}
      </div>
    </div>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  return (
    <Suspense>
      <Form mode={mode} />
    </Suspense>
  );
}
