import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Karote — food delivery in Riga",
    short_name: "Karote",
    start_url: "/",
    display: "standalone",
    background_color: "#fff8ef",
    theme_color: "#12392b",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
