"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "../providers";

type Settings = Record<string, string>;

const GROUPS: { title: string; fields: [string, string][] }[] = [
  {
    title: "Delivery fee",
    fields: [
      ["base_delivery_fee", "Base fee (€)"],
      ["per_km_fee", "Per km (€)"],
      ["min_delivery_fee", "Minimum fee (€)"],
      ["max_delivery_distance_km", "Max distance (km)"],
    ],
  },
  {
    title: "Service fee",
    fields: [
      ["service_fee_percent", "Percent of food (%)"],
      ["min_service_fee", "Minimum (€)"],
      ["max_service_fee", "Maximum (€)"],
    ],
  },
  {
    title: "Bad-weather multipliers",
    fields: [
      ["drizzle_multiplier", "Drizzle ×"],
      ["rain_multiplier", "Rain ×"],
      ["snow_multiplier", "Snow ×"],
      ["storm_multiplier", "Thunderstorm ×"],
      ["wind_multiplier", "Strong wind ×"],
      ["wind_threshold_kmh", "Strong wind from (km/h)"],
      ["frost_multiplier", "Severe frost ×"],
      ["frost_threshold_c", "Severe frost at or below (°C)"],
      ["surge_cap", "Maximum combined ×"],
    ],
  },
];

export function AdminPricing() {
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    api<Settings>("/admin/pricing/").then(setS).catch(() => {});
  }, []);
  if (!s) return <p className="text-muted">Loading…</p>;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          const { updated_at, ...body } = s;
          void updated_at;
          setS(await api<Settings>("/admin/pricing/", { method: "PATCH", body }));
          toast("Pricing saved", "success");
        } catch (err) {
          toast((err as Error).message, "error");
        } finally {
          setSaving(false);
        }
      }}
    >
      <h1 className="text-3xl font-extrabold">Pricing</h1>
      <p className="mt-1 text-sm text-muted">Delivery = max(base + per km × road distance, minimum) × weather multiplier. Multipliers are multiplied together, then capped.</p>
      {GROUPS.map((g) => (
        <fieldset key={g.title} className="card mt-6 p-5">
          <legend className="px-1 font-extrabold">{g.title}</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.fields.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="label">{label}</label>
                <input id={key} className="input" inputMode="decimal" value={s[key] ?? ""} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <button className="btn-primary mt-6" disabled={saving}>Save pricing</button>
    </form>
  );
}
