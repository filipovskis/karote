"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "./providers";

type Phone = { phone: string; label: string; kind: "restaurant" | "customer"; last: string | null; count: number; pending: number };
type Msg = { id: number; direction: "in" | "out"; kind: string; body: string; result: string; created_at: string; order_id: number | null; order_status: string | null; order_code: string | null };

/**
 * Stands in for real phones during the demo. Outgoing SMS from Karote appear
 * here; a reply typed here is processed by the same code as a real gateway webhook.
 */
export function SmsSimulator() {
  const [phones, setPhones] = useState<Phone[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const toast = useToast();
  const endRef = useRef<HTMLDivElement>(null);

  const loadPhones = useCallback(() => {
    api<{ results: Phone[] }>("/sms/simulator/phones/")
      .then((d) => {
        setPhones(d.results);
        setActive((a) => a ?? d.results[0]?.phone ?? null);
      })
      .catch((e) => setError(e.message));
  }, []);
  const loadMsgs = useCallback(() => {
    if (!active) return;
    api<{ results: Msg[] }>(`/sms/simulator/messages/?phone=${encodeURIComponent(active)}`).then((d) => setMsgs(d.results)).catch(() => {});
  }, [active]);

  useEffect(() => {
    loadPhones();
    const t = setInterval(loadPhones, 4000);
    return () => clearInterval(t);
  }, [loadPhones]);
  useEffect(() => {
    loadMsgs();
    const t = setInterval(loadMsgs, 3000);
    return () => clearInterval(t);
  }, [loadMsgs]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  const current = phones.find((p) => p.phone === active);
  const pendingCode = [...msgs].reverse().find((m) => m.kind === "order_request" && m.order_status === "pending")?.order_code;

  async function send(body: string) {
    if (!active || !body.trim()) return;
    try {
      const r = await api<{ result: string }>("/sms/simulator/reply/", { method: "POST", body: { phone: active, text: body } });
      toast(`Processed: ${r.result}`, "success");
      setText("");
      loadMsgs();
      loadPhones();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  if (error) return <div className="page py-16 text-center text-muted">{error}</div>;

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-extrabold">SMS simulator</h1>
      <p className="mt-1 max-w-3xl text-muted">
        Demo stand-in for the mobile network. Every SMS Karote sends (order requests to restaurants, verification codes to customers) appears here.
        Replying as a restaurant goes through the same handler as the real SMS gateway webhook.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-[280px_1fr]">
        <ul className="card max-h-[70vh] divide-y divide-line overflow-y-auto" aria-label="Phones">
          {phones.map((p) => (
            <li key={p.phone}>
              <button onClick={() => setActive(p.phone)} aria-current={p.phone === active} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${p.phone === active ? "bg-sand" : "hover:bg-sand/50"}`}>
                <span aria-hidden className="text-xl">{p.kind === "restaurant" ? "🍽️" : "👤"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.label}</span>
                  <span className="block text-xs text-muted">{p.phone}</span>
                </span>
                {p.pending > 0 && <span className="chip bg-paprika text-white">{p.pending}</span>}
              </button>
            </li>
          ))}
        </ul>

        <section className="mx-auto flex h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-[2.2rem] border-8 border-ink bg-[#f2f2f7] shadow-xl" aria-label="Phone screen">
          <header className="border-b border-black/10 bg-white/80 px-4 py-3 text-center">
            <p className="text-sm font-semibold">{current?.label ?? "—"}</p>
            <p className="text-xs text-muted">{active}</p>
          </header>
          <div className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
            {msgs.length === 0 && <p className="mt-10 text-center text-sm text-muted">No messages yet.</p>}
            {msgs.map((m) => (
              <div key={m.id} className={`flex ${m.direction === "in" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.direction === "in" ? "bg-[#0a84ff] text-white" : "bg-white text-ink"}`}>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className="mt-1 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                    {m.result && ` · ${m.result}`}
                  </p>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {current?.kind === "restaurant" && pendingCode && (
            <div className="flex gap-2 border-t border-black/10 bg-white px-3 pt-2">
              <button className="btn flex-1 bg-leaf py-1.5 text-white" onClick={() => send(`${pendingCode} YES`)}>Reply “{pendingCode} YES”</button>
              <button className="btn flex-1 bg-red-600 py-1.5 text-white" onClick={() => send(`${pendingCode} NO`)}>“{pendingCode} NO”</button>
            </div>
          )}
          <form className="flex gap-2 bg-white p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <label htmlFor="sms-text" className="sr-only">Reply text</label>
            <input id="sms-text" className="input rounded-full py-2" placeholder="Text message" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn-dark px-4" aria-label="Send SMS">↑</button>
          </form>
        </section>
      </div>
    </div>
  );
}
