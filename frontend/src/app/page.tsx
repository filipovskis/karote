import { HomeClient } from "@/components/home-client";
import { serverGet, SITE_URL } from "@/lib/server-api";
import type { RestaurantCard } from "@/lib/types";

export const dynamic = "force-dynamic";

type ListResponse = { results: RestaurantCard[]; cuisines: string[] };
type Pricing = { base_delivery_fee: string; per_km_fee: string; min_delivery_fee: string; service_fee_percent: string; max_delivery_distance_km: string };

export default async function HomePage() {
  // Rendered on the server so search engines receive the full restaurant list as HTML.
  const [list, pricing] = await Promise.all([serverGet<ListResponse>("/restaurants/"), serverGet<Pricing>("/pricing/")]);
  const restaurants = list?.results ?? [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "Karote",
        url: SITE_URL,
        potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search?q={query}`, "query-input": "required name=query" },
      },
      {
        "@type": "ItemList",
        name: "Restaurants delivering in Riga",
        itemListElement: restaurants.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/restaurants/${r.slug}`, name: r.name })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative overflow-hidden bg-forest text-cream">
        <div className="page relative grid gap-6 py-10 md:grid-cols-[1.4fr_1fr] md:py-14">
          <div>
            <p className="chip bg-paprika text-white">Riga · cash on delivery</p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
              Riga&rsquo;s kitchens,
              <br />
              <span className="text-saffron">at your door.</span>
            </h1>
            <p className="mt-4 max-w-lg text-cream/80 md:text-lg">
              {restaurants.length} restaurants, one cart. Drop a pin on the map and see the exact delivery price before you order — no surprises.
            </p>
          </div>
          <div aria-hidden className="hidden select-none items-center justify-center text-[7rem] leading-none md:flex">
            <span className="-rotate-12">🍕</span>
            <span className="translate-y-6 rotate-6">🍣</span>
            <span className="-translate-y-4 -rotate-3">🥟</span>
          </div>
        </div>
      </section>

      <HomeClient initial={restaurants} cuisines={list?.cuisines ?? []} />

      {pricing && (
        <section id="how-pricing-works" className="page mt-14 scroll-mt-24">
          <h2 className="text-2xl font-extrabold">How pricing works</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="card p-5">
              <p className="text-3xl" aria-hidden>📏</p>
              <h3 className="mt-2 font-bold">Distance</h3>
              <p className="mt-1 text-sm text-muted">
                Delivery costs €{pricing.base_delivery_fee} + €{pricing.per_km_fee} per km of road distance (minimum €{pricing.min_delivery_fee}). Restaurants further than{" "}
                {Number(pricing.max_delivery_distance_km)} km are hidden.
              </p>
            </div>
            <div className="card p-5">
              <p className="text-3xl" aria-hidden>🌧️</p>
              <h3 className="mt-2 font-bold">Weather</h3>
              <p className="mt-1 text-sm text-muted">In rain, snow, storms, strong wind or hard frost couriers work harder, so delivery gets a weather multiplier. You always see it before ordering.</p>
            </div>
            <div className="card p-5">
              <p className="text-3xl" aria-hidden>🧾</p>
              <h3 className="mt-2 font-bold">Service fee</h3>
              <p className="mt-1 text-sm text-muted">A {Number(pricing.service_fee_percent)}% service fee keeps the platform running. Pay in cash — we calculate your change and you can round up as a tip.</p>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
