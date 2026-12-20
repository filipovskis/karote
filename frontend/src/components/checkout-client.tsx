"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, eur } from "@/lib/api";
import type { Order, Quote } from "@/lib/types";
import { CashPayment, computeTip, type CashState } from "./cash-payment";
import { PhoneVerify } from "./phone-verify";
import { useAuth, useCart, useDeliveryLocation, useToast } from "./providers";

export function PriceBreakdown({ q, tip }: { q: Pick<Quote, "subtotal" | "delivery_fee" | "base_delivery_fee" | "surge_multiplier" | "surge_reasons" | "service_fee" | "distance_km">; tip?: number }) {
  const surge = Number(q.surge_multiplier) > 1;
  const total = Number(q.subtotal) + Number(q.delivery_fee) + Number(q.service_fee) + (tip ?? 0);
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between"><dt>Food</dt><dd>{eur(q.subtotal)}</dd></div>
      <div className="flex justify-between gap-3">
        <dt>
          Delivery · {Number(q.distance_km).toFixed(1)} km
          {surge && (
            <span className="mt-0.5 block text-xs text-[#1d4ed8]">
              🌧 {q.surge_reasons.join(", ")}: {eur(q.base_delivery_fee)} × {q.surge_multiplier}
            </span>
          )}
        </dt>
        <dd>{eur(q.delivery_fee)}</dd>
      </div>
      <div className="flex justify-between"><dt>Service fee</dt><dd>{eur(q.service_fee)}</dd></div>
      {tip !== undefined && tip > 0 && <div className="flex justify-between"><dt>Tip</dt><dd>{eur(tip)}</dd></div>}
      <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><dt>Total</dt><dd>{eur(total)}</dd></div>
    </dl>
  );
}

export function CheckoutClient() {
  const { cart, setQuantity, clear } = useCart();
  const { user, loading } = useAuth();
  const { location, openPicker } = useDeliveryLocation();
  const toast = useToast();
  const router = useRouter();
  const [quoteState, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [note, setNote] = useState("");
  const [cash, setCash] = useState<CashState>({ cash: "", tipMode: "none", customTip: "" });
  const [placing, setPlacing] = useState(false);

  const cartKey = JSON.stringify(cart?.items.map((i) => [i.dishId, i.quantity]));
  useEffect(() => {
    if (!cart || !location) return;
    const ctrl = new AbortController();
    api<Quote>("/orders/quote/", {
      method: "POST",
      body: { restaurant_id: cart.restaurantId, items: cart.items.map((i) => ({ dish_id: i.dishId, quantity: i.quantity })), lat: location.lat, lng: location.lng },
      signal: ctrl.signal,
    })
      .then((q) => {
        setQuote(q);
        setQuoteError("");
      })
      .catch((e) => e.name !== "AbortError" && setQuoteError(e.message));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, cart?.restaurantId, location]);

  // A stale quote (other restaurant or no address) is never shown.
  const quote = cart && location && quoteState?.restaurant_id === cart.restaurantId ? quoteState : null;

  if (!cart || cart.items.length === 0)
    return (
      <div className="page py-16 text-center">
        <p className="text-6xl" aria-hidden>🛒</p>
        <h1 className="mt-4 text-2xl font-extrabold">Your cart is empty</h1>
        <p className="mt-2 text-muted">Pick a restaurant and add a few dishes.</p>
        <Link href="/" className="btn-primary mt-6">Browse restaurants</Link>
      </div>
    );

  const totalBeforeTip = quote ? Number(quote.total) : 0;
  const tip = quote ? computeTip(totalBeforeTip, cash) : 0;
  const toPay = Math.round((totalBeforeTip + tip) * 100) / 100;
  const cashNum = Number(cash.cash.replace(",", ".")) || 0;

  const blockers: string[] = [];
  if (!location) blockers.push("Choose a delivery address.");
  if (quote && !quote.is_open) blockers.push("The restaurant is closed right now.");
  if (quote && !quote.in_range) blockers.push("The restaurant does not deliver to this address.");
  if (quote && Number(quote.subtotal) < Number(quote.min_order)) blockers.push(`Minimum order is ${eur(quote.min_order)}.`);
  if (!user) blockers.push("Log in to place the order.");
  else if (!user.phone_verified) blockers.push("Confirm your phone number.");
  if (quote && cashNum < toPay) blockers.push("Enter the cash amount you will pay with.");

  async function placeOrder() {
    if (!cart || !location || !quote) return;
    setPlacing(true);
    try {
      const order = await api<Order>("/orders/", {
        method: "POST",
        body: {
          restaurant_id: cart.restaurantId,
          items: cart.items.map((i) => ({ dish_id: i.dishId, quantity: i.quantity })),
          lat: location.lat,
          lng: location.lng,
          address: location.label,
          address_note: note,
          tip: tip.toFixed(2),
          cash_given: cashNum.toFixed(2),
        },
      });
      clear();
      toast("Order sent to the restaurant!", "success");
      router.push(`/orders/${order.id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="page py-8 pb-28 md:pb-8">
      <h1 className="text-3xl font-extrabold">Checkout</h1>
      <p className="mt-1 text-muted">
        From <Link href={`/restaurants/${cart.restaurantSlug}`} className="font-semibold text-ink underline">{cart.restaurantName}</Link>
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="card p-5" aria-labelledby="h-addr">
            <h2 id="h-addr" className="font-extrabold">1. Delivery address</h2>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p>{location ? <strong>{location.label}</strong> : <span className="text-muted">No address yet</span>}</p>
              <button className="btn-ghost" onClick={() => openPicker()}>{location ? "Change" : "Choose on map"}</button>
            </div>
            <label htmlFor="note" className="label mt-4">Apartment, entrance, door code (optional)</label>
            <input id="note" className="input" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Flat 12, code 4512" />
          </section>

          <section className="card p-5" aria-labelledby="h-items">
            <h2 id="h-items" className="font-extrabold">2. Your items</h2>
            <ul className="mt-3 divide-y divide-line">
              {cart.items.map((i) => (
                <li key={i.dishId} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{i.name}</p>
                    <p className="text-sm text-muted">{eur(i.price)}</p>
                  </div>
                  <div className="flex items-center gap-2" role="group" aria-label={`Quantity of ${i.name}`}>
                    <button className="btn-ghost h-9 w-9 p-0" onClick={() => setQuantity(i.dishId, i.quantity - 1)} aria-label="Remove one">−</button>
                    <span className="w-6 text-center font-bold" aria-live="polite">{i.quantity}</span>
                    <button className="btn-ghost h-9 w-9 p-0" onClick={() => setQuantity(i.dishId, i.quantity + 1)} aria-label="Add one">+</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5" aria-labelledby="h-phone">
            <h2 id="h-phone" className="font-extrabold">3. Contact</h2>
            {loading ? (
              <p className="mt-3 text-sm text-muted">Checking your session…</p>
            ) : !user ? (
              <p className="mt-3 text-sm">
                <Link href="/login?next=/checkout" className="font-semibold underline">Log in</Link> or{" "}
                <Link href="/register?next=/checkout" className="font-semibold underline">create an account</Link> to order. Your cart will be kept.
              </p>
            ) : user.phone_verified ? (
              <p className="mt-3 text-sm">✅ The courier will call <strong>{user.phone}</strong> if needed.</p>
            ) : (
              <div className="mt-3">
                <p className="mb-3 text-sm text-muted">Orders can only be placed with a confirmed phone number.</p>
                <PhoneVerify />
              </div>
            )}
          </section>

          <section className="card p-5" aria-labelledby="h-pay">
            <h2 id="h-pay" className="font-extrabold">4. Payment — cash on delivery</h2>
            <div className="mt-4">{quote ? <CashPayment total={totalBeforeTip} state={cash} onChange={setCash} /> : <p className="text-sm text-muted">Choose an address to calculate the price.</p>}</div>
          </section>
        </div>

        <aside>
          <div className="card sticky top-24 p-5">
            <h2 className="font-extrabold">Summary</h2>
            {quoteError && <p className="mt-3 text-sm text-red-700" role="alert">{quoteError}</p>}
            {quote ? (
              <div className="mt-4">
                <PriceBreakdown q={quote} tip={tip} />
                {quote.weather_summary && <p className="mt-3 text-xs text-muted">Weather now: {quote.weather_summary}. Weather data by Open-Meteo.com</p>}
                <p className="mt-1 text-xs text-muted">Estimated delivery {quote.eta_minutes}–{quote.eta_minutes + 10} min{quote.distance_source === "estimate" ? " (approximate distance)" : ""}.</p>
              </div>
            ) : (
              !quoteError && <p className="mt-3 text-sm text-muted">{location ? "Calculating…" : "Set an address to see delivery cost."}</p>
            )}
            {blockers.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm text-paprika-dark">
                {blockers.map((b) => <li key={b}>• {b}</li>)}
              </ul>
            )}
            <button className="btn-primary mt-5 w-full py-3 text-base" disabled={blockers.length > 0 || !quote || placing} onClick={placeOrder}>
              {placing ? "Sending…" : quote ? `Place order · ${eur(toPay)}` : "Place order"}
            </button>
            <p className="mt-3 text-xs text-muted">The restaurant confirms your order by SMS. You will see the status live.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
