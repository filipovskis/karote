"use client";

/* Leaflet touches `window`, so this file is only ever loaded through next/dynamic with ssr:false. */
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";

export type Pin = { lat: number; lng: number; emoji?: string; color?: string; label?: string };

const pinIcon = (emoji = "📍", color = "#cc4410") =>
  L.divIcon({
    className: "karote-pin",
    iconSize: [40, 48],
    iconAnchor: [20, 46],
    html: `<div style="display:flex;flex-direction:column;align-items:center">
      <div style="width:40px;height:40px;border-radius:9999px;background:${color};display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 4px 12px rgba(0,0,0,.25);border:3px solid #fff">${emoji}</div>
      <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:9px solid ${color};margin-top:-2px"></div>
    </div>`,
  });

function ClickHandler({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function FitTo({ pins, center }: { pins: Pin[]; center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (pins.length >= 2) {
      map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 15 });
    } else {
      map.setView(center, map.getZoom() < 13 ? 14 : map.getZoom());
    }
  }, [map, pins, center]);
  return null;
}

export default function LeafletMap({
  center,
  pins,
  onPick,
  draggablePin,
  line,
  className = "h-72",
}: {
  center: [number, number];
  pins: Pin[];
  onPick?: (lat: number, lng: number) => void;
  draggablePin?: boolean;
  line?: boolean;
  className?: string;
}) {
  return (
    <MapContainer center={center} zoom={14} scrollWheelZoom className={`w-full rounded-2xl ${className}`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {pins.map((p, i) => (
        <Marker
          key={`${i}-${p.lat}-${p.lng}`}
          position={[p.lat, p.lng]}
          icon={pinIcon(p.emoji, p.color)}
          title={p.label}
          draggable={draggablePin && i === 0}
          eventHandlers={
            draggablePin && i === 0
              ? {
                  dragend: (e) => {
                    const ll = (e.target as L.Marker).getLatLng();
                    onPick?.(ll.lat, ll.lng);
                  },
                }
              : undefined
          }
        />
      ))}
      {line && pins.length >= 2 && (
        <Polyline positions={pins.map((p) => [p.lat, p.lng] as [number, number])} pathOptions={{ color: "#12392b", dashArray: "6 8", weight: 3 }} />
      )}
      <ClickHandler onPick={onPick} />
      <FitTo pins={pins} center={center} />
    </MapContainer>
  );
}
