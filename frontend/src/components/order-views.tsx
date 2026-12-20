"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, eur } from "@/lib/api";
import type { Order, OrderStatus, SupportMessage } from "@/lib/types";
import { PriceBreakdown } from "./checkout-client";
import { MapView } from "./map";
import { useAuth, useCart, useToast } from "./providers";

export const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-saffron/25 text-[#7a4b00]",
  accepted: "bg-leaf/15 text-leaf",
  on_the_way: "bg-[#e0ecff] text-[#1d4ed8]",
  delivered: "bg-forest text-cream",
  rejected: "bg-red-100 text-red-800",
  expired: "bg-red-100 text-red-800",
  cancelled: "bg-sand text-muted",
};

export function StatusBadge({ order }: { order: Pick<Order, "status" | "status_label"> }) {
  return <span className={`chip ${STATUS_STYLE[order.status]}`}>{order.status_label}</span>;
}

export function RequireLogin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [loading, user, router]);
  if (loading || !user) return <div className="page py-16 text-center text-muted">Loading…</div>;
  return <>{children}</>;
}

/* ------------------------------------------------------------- My orders */
export function OrdersList() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    api<{ results: Order[] }>("/orders/").then((d) => setOrders(d.results)).catch(() => setOrders([]));
  }, []);
  return (
    <div className="page py-8">
      <h1 className="text-3xl font-extrabold">My orders</h1>
      {orders === null ? (
        <p className="mt-6 text-muted">Loading…</p>
      ) : orders.length === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <p className="text-4xl" aria-hidden>🧾</p>
          <p className="mt-2 font-semibold">No orders yet</p>
          <Link href="/" className="btn-primary mt-4">Find something tasty</Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="card flex items-center gap-4 p-4 hover:bg-sand/40">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sand text-2xl" aria-hidden>{o.restaurant.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{o.restaurant.name}</p>
                  <p className="truncate text-sm text-muted">
                    {new Date(o.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge order={o} />
                  <p className="mt-1 font-semibold">{eur(o.total)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- Order detail */
const STEPS: { key: OrderStatus; label: string }[] = [
  { key: "pending", label: "Sent to restaurant" },
  { key: "accepted", label: "Accepted & cooking" },
  { key: "on_the_way", label: "On the way" },
  { key: "delivered", label: "Delivered" },
];

function Timeline({ order }: { order: Order }) {
  const failed = ["rejected", "expired", "cancelled"].includes(order.status);
  const idx = STEPS.findIndex((s) => s.key === order.status);
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
      {STEPS.map((s, i) => {
        const done = !failed && i <= idx;
        return (
          <li key={s.key} className="flex flex-col gap-2" aria-current={i === idx ? "step" : undefined}>
            <span className={`h-2 rounded-full ${done ? "bg-forest" : "bg-line"} ${i === idx && order.status !== "delivered" ? "animate-pulse" : ""}`} />
            <span className={`text-xs font-semibold ${done ? "text-ink" : "text-muted"}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Countdown({ deadline }: { deadline: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((new Date(deadline).getTime() - now) / 1000));
  return <span className="font-mono">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

export function SupportChat({ orderId, staff }: { orderId: number; staff?: boolean }) {
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [status, setStatus] = useState("none");
  const [text, setText] = useState("");
  const toast = useToast();
  const load = useCallback(() => {
    api<{ messages: SupportMessage[]; support_status: string }>(`/orders/${orderId}/support/`)
      .then((d) => {
        setMessages(d.messages);
        setStatus(d.support_status);
      })
      .catch(() => {});
  }, [orderId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);
  return (
    <div>
      {status !== "none" && <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Request {status}</p>}
      <ul className="max-h-72 space-y-2 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && <li className="text-sm text-muted">{staff ? "No messages." : "Problem with this order? Write to us — a support agent will reply here."}</li>}
        {messages.map((m) => {
          const mine = staff ? m.from_staff : !m.from_staff;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-forest text-cream" : "bg-sand"}`}>
                <p className="text-[11px] font-semibold opacity-75">{m.author_name} · {new Date(m.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
                <p className="whitespace-pre-wrap">{m.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          try {
            await api(`/orders/${orderId}/support/`, { method: "POST", body: { text } });
            setText("");
            load();
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        <label htmlFor={`msg-${orderId}`} className="sr-only">Message</label>
        <input id={`msg-${orderId}`} className="input" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={staff ? "Reply to customer…" : "Describe the problem…"} />
        <button className="btn-dark">Send</button>
      </form>
    </div>
  );
}

function RatingForm({ order, onRated }: { order: Order; onRated: () => void }) {
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const toast = useToast();
  if (order.rating)
    return (
      <p className="text-sm">
        You rated this order <strong className="text-saffron">{"★".repeat(order.rating.stars)}</strong>
        {order.rating.comment && <> — “{order.rating.comment}”</>}
      </p>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/orders/${order.id}/rating/`, { method: "POST", body: { stars, comment } });
          toast("Thanks for your feedback!", "success");
          onRated();
        } catch (err) {
          toast((err as Error).message, "error");
        }
      }}
    >
      <fieldset>
        <legend className="label">How was it?</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              className={`text-3xl transition ${(hover || stars) >= n ? "text-saffron" : "text-line"}`}
              onMouseEnter={() => setHover(n)}
              onClick={() => setStars(n)}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              aria-pressed={stars === n}
            >
              ★
            </button>
          ))}
        </div>
      </fieldset>
      <label htmlFor="comment" className="sr-only">Comment</label>
      <textarea id="comment" className="input mt-3" rows={2} maxLength={500} placeholder="Anything to add? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <button className="btn-dark mt-3" disabled={!stars}>Submit rating</button>
    </form>
  );
}

export function OrderDetail({ id }: { id: number }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const { replace } = useCart();
  const router = useRouter();
  const toast = useToast();

  const load = useCallback(() => {
    api<Order>(`/orders/${id}/`)
      .then(setOrder)
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Short polling while the order is active, so the SMS answer of the restaurant appears without reload.
  useEffect(() => {
    if (!order || ["delivered", "rejected", "expired", "cancelled"].includes(order.status)) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [order, load]);

  if (error) return <div className="page py-16 text-center"><p className="font-semibold">{error}</p><Link href="/orders" className="btn-ghost mt-4">Back to orders</Link></div>;
  if (!order) return <div className="page py-16 text-center text-muted">Loading order…</div>;

  const message: Record<OrderStatus, string> = {
    pending: "We sent your order to the restaurant by SMS. Waiting for their confirmation.",
    accepted: "The restaurant accepted your order and is cooking it.",
    on_the_way: "Your courier is on the way. Have your cash ready!",
    delivered: "Delivered. Enjoy your meal!",
    rejected: `The restaurant could not accept your order${order.reject_reason ? `: ${order.reject_reason}` : "."}`,
    expired: "The restaurant did not answer in time, so the order was cancelled. Nothing to pay.",
    cancelled: "This order was cancelled.",
  };

  return (
    <div className="page py-8">
      <Link href="/orders" className="text-sm text-muted hover:underline">← My orders</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">Order #{order.id}</h1>
        <StatusBadge order={order} />
      </div>
      <p className="mt-1 text-muted">
        <Link href={`/restaurants/${order.restaurant.slug}`} className="font-semibold text-ink underline">{order.restaurant.emoji} {order.restaurant.name}</Link> ·{" "}
        {new Date(order.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card p-5" aria-live="polite">
            <Timeline order={order} />
            <p className="mt-4 font-semibold">{message[order.status]}</p>
            {order.status === "pending" && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
                <span>Restaurant has <Countdown deadline={order.confirm_deadline} /> to answer.</span>
                <button
                  className="btn-ghost py-1.5"
                  onClick={async () => {
                    if (!confirm("Cancel this order?")) return;
                    try {
                      setOrder(await api<Order>(`/orders/${order.id}/cancel/`, { method: "POST" }));
                    } catch (e) {
                      toast((e as Error).message, "error");
                    }
                  }}
                >
                  Cancel order
                </button>
              </div>
            )}
            {["accepted", "on_the_way"].includes(order.status) && <p className="mt-2 text-sm text-muted">Estimated arrival: {order.eta_minutes}–{order.eta_minutes + 10} min after acceptance.</p>}
          </section>

          {order.status === "delivered" && (
            <section className="card p-5" aria-labelledby="h-rate">
              <h2 id="h-rate" className="mb-3 font-extrabold">Rate your order</h2>
              <RatingForm order={order} onRated={load} />
            </section>
          )}

          <section className="card p-5" aria-labelledby="h-support">
            <h2 id="h-support" className="mb-3 font-extrabold">Support</h2>
            <SupportChat orderId={order.id} />
          </section>

          <section className="card overflow-hidden p-5">
            <h2 className="mb-3 font-extrabold">Delivery</h2>
            <p className="text-sm">{order.address}{order.address_note && ` · ${order.address_note}`}</p>
            <div className="mt-3">
              <MapView center={[Number(order.lat), Number(order.lng)]} pins={[{ lat: Number(order.lat), lng: Number(order.lng), emoji: "🏠", color: "#12392b" }]} className="h-52" />
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="font-extrabold">Items</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {order.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-2"><span>{i.quantity}× {i.name}</span><span>{eur(i.line_total)}</span></li>
              ))}
            </ul>
            <div className="mt-4 border-t border-line pt-4">
              <PriceBreakdown q={{ ...order, distance_km: Number(order.distance_km) }} tip={Number(order.tip)} />
            </div>
            {order.weather_summary && <p className="mt-2 text-xs text-muted">Weather at order time: {order.weather_summary}</p>}
          </section>
          <section className="card p-5 text-sm">
            <h2 className="font-extrabold">Cash payment</h2>
            <div className="mt-3 flex justify-between"><span>You pay with</span><strong>{eur(order.cash_given)}</strong></div>
            <div className="flex justify-between"><span>Courier gives change</span><strong>{eur(order.change_due)}</strong></div>
          </section>
          <button
            className="btn-dark w-full"
            onClick={() => {
              const items = order.items.filter((i) => i.dish).map((i) => ({ dishId: i.dish!, name: i.name, price: i.unit_price, quantity: i.quantity }));
              replace({ restaurantId: order.restaurant.id, restaurantSlug: order.restaurant.slug, restaurantName: order.restaurant.name, items });
              router.push("/checkout");
            }}
          >
            ↻ Order again
          </button>
        </aside>
      </div>
    </div>
  );
}
