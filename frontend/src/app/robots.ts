import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/server-api";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/checkout", "/orders", "/account", "/favorites", "/sms-simulator", "/api/", "/django-admin/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
