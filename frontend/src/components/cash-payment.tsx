"use client";

import { eur } from "@/lib/api";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type CashState = { cash: string; tipMode: "none" | "round1" | "round5" | "custom"; customTip: string };

export function computeTip(total: number, s: CashState): number {
  if (s.tipMode === "round1") return round2(Math.ceil(total + 0.0001) - total);
  if (s.tipMode === "round5") return round2(Math.ceil((total + 0.0001) / 5) * 5 - total);
  if (s.tipMode === "custom") return Math.max(0, round2(Number(s.customTip.replace(",", ".")) || 0));
  return 0;
}

/** Cash on delivery: tip by rounding up, amount handed over, change calculation. */
export function CashPayment({ total, state, onChange }: { total: number; state: CashState; onChange: (s: CashState) => void }) {
  const tip = computeTip(total, state);
  const toPay = round2(total + tip);
  const cash = Number(state.cash.replace(",", ".")) || 0;
  const change = round2(cash - toPay);
  const notes = [toPay, Math.ceil(toPay / 5) * 5, Math.ceil(toPay / 10) * 10, Math.ceil(toPay / 20) * 20, 50, 100]
    .map(round2)
    .filter((v, i, a) => v >= toPay && a.indexOf(v) === i)
    .slice(0, 5);

  const tipOptions: { mode: CashState["tipMode"]; label: string; hint?: string }[] = [
    { mode: "none", label: "No tip" },
    { mode: "round1", label: `Round to ${eur(Math.ceil(total + 0.0001))}`, hint: `+${eur(computeTip(total, { ...state, tipMode: "round1" }))}` },
    { mode: "round5", label: `Round to ${eur(Math.ceil((total + 0.0001) / 5) * 5)}`, hint: `+${eur(computeTip(total, { ...state, tipMode: "round5" }))}` },
    { mode: "custom", label: "Custom" },
  ];

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="label">Tip for the courier</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tipOptions.map((o) => (
            <button
              type="button"
              key={o.mode}
              aria-pressed={state.tipMode === o.mode}
              onClick={() => onChange({ ...state, tipMode: o.mode })}
              className={`rounded-xl border px-3 py-2 text-left text-sm transition ${state.tipMode === o.mode ? "border-forest bg-forest text-cream" : "border-line bg-white hover:bg-sand"}`}
            >
              <span className="block font-semibold">{o.label}</span>
              {o.hint && <span className="block text-xs opacity-75">{o.hint}</span>}
            </button>
          ))}
        </div>
        {state.tipMode === "custom" && (
          <div className="mt-2 max-w-40">
            <label htmlFor="tip" className="sr-only">Tip amount in euro</label>
            <input id="tip" className="input" inputMode="decimal" placeholder="€ 0.00" value={state.customTip} onChange={(e) => onChange({ ...state, customTip: e.target.value })} />
          </div>
        )}
      </fieldset>

      <div>
        <label htmlFor="cash" className="label">I will pay with (cash)</label>
        <div className="flex flex-wrap gap-2">
          {notes.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => onChange({ ...state, cash: n.toFixed(2) })}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${Number(state.cash) === n ? "border-forest bg-forest text-cream" : "border-line bg-white hover:bg-sand"}`}
            >
              {n === toPay ? `Exact ${eur(n)}` : eur(n)}
            </button>
          ))}
        </div>
        <input id="cash" className="input mt-2 max-w-48" inputMode="decimal" placeholder="Amount in €" value={state.cash} onChange={(e) => onChange({ ...state, cash: e.target.value })} aria-describedby="change-info" />
      </div>

      <div id="change-info" className="rounded-2xl bg-sand p-4 text-sm" aria-live="polite">
        <div className="flex justify-between"><span>To pay (incl. tip)</span><strong>{eur(toPay)}</strong></div>
        <div className="flex justify-between"><span>You give the courier</span><strong>{cash ? eur(cash) : "—"}</strong></div>
        <div className={`mt-2 flex justify-between border-t border-line pt-2 text-base ${cash && change < 0 ? "text-red-700" : ""}`}>
          <span>Your change</span>
          <strong>{!cash ? "—" : change < 0 ? `${eur(-change)} missing` : eur(change)}</strong>
        </div>
      </div>
    </div>
  );
}
