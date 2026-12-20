"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { MapView, RIGA } from "./map";
import { useDeliveryLocation, useToast } from "./providers";

type Suggestion = { label: string; lat: number; lng: number };

/** Modal for choosing the delivery point: address search, map click/drag, or device location. */
export function AddressPicker() {
  const { pickerOpen } = useDeliveryLocation();
  // Mounted only while open, so every opening starts with fresh state.
  return pickerOpen ? <PickerDialog /> : null;
}

function PickerDialog() {
  const { location, setLocation, openPicker } = useDeliveryLocation();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [point, setPoint] = useState<Suggestion | null>(location);
  const [resolving, setResolving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openPicker(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPicker]);

  // Debounced address autocomplete through the backend (Nominatim).
  useEffect(() => {
    if (query.trim().length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api<{ results: Suggestion[] }>(`/geo/search/?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then((d) => setSuggestions(d.results))
        .catch(() => {});
    }, 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  async function pickOnMap(lat: number, lng: number) {
    setPoint({ label: "Finding address…", lat, lng });
    setResolving(true);
    try {
      const d = await api<{ label: string }>(`/geo/reverse/?lat=${lat}&lng=${lng}`);
      setPoint({ label: d.label, lat, lng });
    } catch {
      setPoint({ label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
    } finally {
      setResolving(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) return toast("Your browser does not share location.", "error");
    navigator.geolocation.getCurrentPosition(
      (pos) => pickOnMap(pos.coords.latitude, pos.coords.longitude),
      () => toast("Location permission was denied. Pick the point on the map instead.", "error"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  const visibleSuggestions = query.trim().length >= 3 ? suggestions : [];
  const center: [number, number] = point ? [point.lat, point.lng] : RIGA;

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-ink/50 md:items-center" onClick={() => openPicker(false)}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        className="max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-cream p-5 shadow-2xl md:rounded-3xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="picker-title" className="text-xl font-bold">Where should we deliver?</h2>
            <p className="text-sm text-muted">Search for an address or tap the map. You can drag the pin.</p>
          </div>
          <button className="rounded-full p-2 text-2xl leading-none hover:bg-sand" onClick={() => openPicker(false)} aria-label="Close">
            ×
          </button>
        </div>

        <div className="relative">
          <label htmlFor="addr" className="sr-only">Address</label>
          <input id="addr" className="input pr-28" placeholder="e.g. Brīvības iela 40" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          <button type="button" onClick={useMyLocation} className="absolute right-1.5 top-1.5 rounded-lg bg-sand px-3 py-1.5 text-xs font-semibold hover:bg-line">
            📍 Locate me
          </button>
          {visibleSuggestions.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-lg">
              {visibleSuggestions.map((s) => (
                <li key={`${s.lat}-${s.lng}`}>
                  <button
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-sand"
                    onClick={() => {
                      setPoint(s);
                      setSuggestions([]);
                      setQuery("");
                    }}
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4">
          <MapView center={center} pins={point ? [{ lat: point.lat, lng: point.lng, emoji: "🏠", color: "#12392b" }] : []} onPick={pickOnMap} draggablePin className="h-72 md:h-80" />
        </div>

        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm">
            {point ? (
              <>
                <span className="text-muted">Deliver to: </span>
                <strong>{point.label}</strong>
              </>
            ) : (
              <span className="text-muted">No point selected yet.</span>
            )}
          </p>
          <button
            className="btn-primary"
            disabled={!point || resolving}
            onClick={() => {
              if (!point) return;
              setLocation(point);
              openPicker(false);
            }}
          >
            Confirm address
          </button>
        </div>
      </div>
    </div>
  );
}
