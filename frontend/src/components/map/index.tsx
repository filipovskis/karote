"use client";

import dynamic from "next/dynamic";
import { type ComponentProps, useEffect, useRef, useState } from "react";

export type { Pin } from "./leaflet-map";

const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-sand" aria-label="Loading map" />,
});

/** Loads Leaflet (≈40 kB) only when the map scrolls into view, keeping first paint fast. */
export function MapView(props: ComponentProps<typeof LeafletMap>) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref}>{visible ? <LeafletMap {...props} /> : <div className={`w-full rounded-2xl bg-sand ${props.className ?? "h-72"}`} />}</div>;
}

export const RIGA: [number, number] = [56.9496, 24.1052];
