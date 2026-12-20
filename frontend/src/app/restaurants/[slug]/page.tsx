import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { RestaurantClient } from "@/components/restaurant-client";
import { serverGet, SITE_URL } from "@/lib/server-api";
import type { RestaurantDetail } from "@/lib/types";

export const dynamic = "force-dynamic";

// Deduplicates the request between generateMetadata and the page.
const getRestaurant = cache((slug: string) => serverGet<RestaurantDetail>(`/restaurants/${encodeURIComponent(slug)}/`));

export async function generateMetadata({ params }: PageProps<"/restaurants/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const r = await getRestaurant(slug);
  if (!r) return { title: "Restaurant not found", robots: { index: false } };
  const dishes = r.menu.flatMap((c) => c.dishes).slice(0, 4).map((d) => d.name).join(", ");
  const description = `Order ${r.cuisine.toLowerCase()} food from ${r.name} in Riga with Karote. ${dishes ? `Popular: ${dishes}.` : ""} See delivery price to your address, pay cash on delivery.`;
  return {
    title: `${r.name} — ${r.cuisine} delivery in Riga`,
    description,
    alternates: { canonical: `/restaurants/${r.slug}` },
    openGraph: { title: `${r.name} | Karote`, description, url: `/restaurants/${r.slug}`, type: "website" },
  };
}

export default async function RestaurantPage({ params }: PageProps<"/restaurants/[slug]">) {
  const { slug } = await params;
  const r = await getRestaurant(slug);
  if (!r) notFound();

  // schema.org structured data: lets search engines show rating, address and menu.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: r.name,
    description: r.description,
    servesCuisine: r.cuisine,
    url: `${SITE_URL}/restaurants/${r.slug}`,
    address: { "@type": "PostalAddress", streetAddress: r.address, addressCountry: "LV" },
    geo: { "@type": "GeoCoordinates", latitude: Number(r.lat), longitude: Number(r.lng) },
    priceRange: "€€",
    ...(r.rating ? { aggregateRating: { "@type": "AggregateRating", ratingValue: r.rating, reviewCount: r.rating_count } } : {}),
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: r.menu.map((c) => ({
        "@type": "MenuSection",
        name: c.name,
        hasMenuItem: c.dishes.map((d) => ({
          "@type": "MenuItem",
          name: d.name,
          description: d.description,
          offers: { "@type": "Offer", price: d.price, priceCurrency: "EUR" },
        })),
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <RestaurantClient restaurant={r} />
    </>
  );
}
