import type { MetadataRoute } from "next";
import { serverGet, SITE_URL } from "@/lib/server-api";

export const dynamic = "force-dynamic";

/** sitemap.xml: home, popular searches and every active restaurant page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await serverGet<{ restaurants: { slug: string; updated_at: string }[] }>("/sitemap-data/");
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...["pizza", "sushi", "burger", "vegan", "soup"].map((q) => ({
      url: `${SITE_URL}/search?q=${q}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...(data?.restaurants ?? []).map((r) => ({
      url: `${SITE_URL}/restaurants/${r.slug}`,
      lastModified: new Date(r.updated_at),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
