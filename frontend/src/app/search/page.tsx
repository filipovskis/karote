import type { Metadata } from "next";
import Link from "next/link";
import { SearchResults } from "@/components/search-results";
import { serverGet } from "@/lib/server-api";
import type { RestaurantCard } from "@/lib/types";

export const dynamic = "force-dynamic";

export type DishHit = {
  id: number;
  name: string;
  description: string;
  price: string;
  is_vegetarian: boolean;
  is_spicy: boolean;
  restaurant: { id: number; slug: string; name: string; emoji: string; is_open: boolean };
  approx_distance_km: number | null;
};

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const q = String((await searchParams).q ?? "").trim();
  return q
    ? { title: `${q[0].toUpperCase()}${q.slice(1)} delivery in Riga`, description: `Order ${q} from restaurants in Riga with Karote. Compare dishes and prices, pay cash on delivery.`, alternates: { canonical: `/search?q=${encodeURIComponent(q.toLowerCase())}` } }
    : { title: "Search dishes", robots: { index: false } };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const q = String((await searchParams).q ?? "").trim();
  const [dishes, restaurants] = q.length >= 2
    ? await Promise.all([
        serverGet<{ results: DishHit[] }>(`/search/?q=${encodeURIComponent(q)}`),
        serverGet<{ results: RestaurantCard[] }>(`/restaurants/?q=${encodeURIComponent(q)}`),
      ])
    : [null, null];

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-extrabold">{q ? <>Results for “{q}”</> : "Search dishes"}</h1>
      {!q && <p className="mt-2 text-muted">Use the search box above to find a dish across all restaurants.</p>}
      {q && restaurants && restaurants.results.length > 0 && (
        <section className="mt-6" aria-labelledby="h-rest">
          <h2 id="h-rest" className="text-lg font-extrabold">Restaurants</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {restaurants.results.map((r) => (
              <li key={r.id}>
                <Link href={`/restaurants/${r.slug}`} className="chip bg-white py-2 text-sm hover:bg-sand">{r.emoji} {r.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {q && <SearchResults query={q} initial={dishes?.results ?? []} />}
    </div>
  );
}
