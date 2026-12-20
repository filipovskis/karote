import type { NextConfig } from "next";

// The Django backend. In the browser every /api/* call goes to the Next.js
// server, which forwards it here. Frontend and API therefore share one
// origin, so the session cookie is first-party and CSRF protection works
// without CORS.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // Classic request-time SSR (see report, section on rendering): every
  // restaurant page is rendered on the server with fresh data.
  cacheComponents: false,
  poweredByHeader: false,
  // Django URLs end with "/" — keep them intact when proxying /api/*.
  skipTrailingSlashRedirect: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Trailing slash must survive the proxy (Django redirects otherwise, which breaks POST).
      { source: "/api/:path*/", destination: `${BACKEND_URL}/api/:path*/` },
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      { source: "/django-admin/:path*/", destination: `${BACKEND_URL}/django-admin/:path*/` },
      { source: "/django-admin/:path*", destination: `${BACKEND_URL}/django-admin/:path*` },
      { source: "/static/:path*", destination: `${BACKEND_URL}/static/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
