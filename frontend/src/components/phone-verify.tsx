"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { useAuth, useToast } from "./providers";

/** Two-step phone confirmation: request an SMS code, then enter it. */
export function PhoneVerify({ onDone }: { onDone?: () => void }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [phone, setPhone] = useState(user?.phone || "+371 ");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api<{ phone: string }>("/auth/phone/send/", { method: "POST", body: { phone } });
      setSentTo(d.phone);
      toast("Code sent by SMS", "success");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api<{ user: User }>("/auth/phone/verify/", { method: "POST", body: { code } });
      setUser(d.user);
      toast("Phone number confirmed", "success");
      onDone?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {!sentTo ? (
        <form onSubmit={send} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="phone" className="label">Mobile number</label>
            <input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          <button className="btn-dark" disabled={busy}>Send code</button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="otp" className="label">6-digit code sent to {sentTo}</label>
            <input id="otp" className="input tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
          </div>
          <button className="btn-dark" disabled={busy || code.length !== 6}>Confirm</button>
          <button type="button" className="btn-ghost" onClick={() => setSentTo(null)}>Change number</button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
      <p className="mt-2 text-xs text-muted">
        Demo mode: SMS are not sent to real phones. Open the{" "}
        <Link href="/sms-simulator" target="_blank" className="font-semibold underline">SMS simulator</Link> to read the code.
      </p>
    </div>
  );
}
