import type { Metadata, Viewport } from "next";
import { AddressPicker } from "@/components/address-picker";
import { Footer, Header, MobileNav } from "@/components/header";
import { Providers } from "@/components/providers";
import { SITE_URL } from "@/lib/server-api";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Karote — food delivery in Riga",
    template: "%s | Karote",
  },
  description:
    "Order food from restaurants across Riga: pizza, sushi, burgers, Latvian cuisine and more. See the delivery price to your address before you order and pay in cash.",
  keywords: ["food delivery Riga", "restaurants Riga", "order food online", "pizza delivery", "sushi delivery", "Latvia"],
  applicationName: "Karote",
  openGraph: {
    type: "website",
    siteName: "Karote",
    locale: "en_LV",
    title: "Karote — food delivery in Riga",
    description: "Restaurants of Riga at your door. Transparent delivery prices, cash on delivery.",
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#fff8ef",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[2000] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
          Skip to content
        </a>
        <Providers>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
          <MobileNav />
          <AddressPicker />
        </Providers>
      </body>
    </html>
  );
}
