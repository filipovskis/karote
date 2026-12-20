import type { Metadata } from "next";
import { FavoritesClient } from "@/components/favorites-client";

export const metadata: Metadata = { title: "Favourites", robots: { index: false } };

export default function FavoritesPage() {
  return <FavoritesClient />;
}
