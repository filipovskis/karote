"""External API integrations and delivery-price calculation.

All third-party calls happen here, on the server, so that
* API usage can be cached and rate-limited centrally,
* the browser never talks to third parties directly (no keys or fair-use
  limits exposed, one place to swap providers),
* prices are always computed by the server and cannot be tampered with.

Every integration degrades gracefully: if a service is down the app keeps
working with a safe fallback (straight-line distance, "no surcharge").
"""
from __future__ import annotations

import hashlib
import logging
import math
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

import requests
from django.conf import settings
from django.core.cache import cache

from .models import PricingSettings

log = logging.getLogger(__name__)
CENT = Decimal("0.01")
ROAD_FACTOR = 1.3  # typical ratio road distance / straight line in a city
FALLBACK_SPEED_KMH = 22.0


def money(value) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def _http_get(url: str, params: dict) -> requests.Response:
    return requests.get(
        url,
        params=params,
        timeout=settings.EXTERNAL_HTTP_TIMEOUT,
        headers={"User-Agent": settings.EXTERNAL_USER_AGENT, "Accept-Language": "en"},
    )


# --------------------------------------------------------------------------
# Geometry
# --------------------------------------------------------------------------
def haversine_km(lat1, lng1, lat2, lng2) -> float:
    lat1, lng1, lat2, lng2 = map(float, (lat1, lng1, lat2, lng2))
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# --------------------------------------------------------------------------
# Geocoding — OpenStreetMap Nominatim
# --------------------------------------------------------------------------
def geocode_search(query: str, country: str = "lv") -> list[dict]:
    query = query.strip()
    if len(query) < 3:
        return []
    key = "geo:s:" + hashlib.sha1(f"{country}|{query.lower()}".encode()).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return cached
    try:
        resp = _http_get(
            f"{settings.NOMINATIM_URL}/search",
            {"q": query, "format": "jsonv2", "limit": 6, "countrycodes": country, "addressdetails": 0},
        )
        resp.raise_for_status()
        results = [
            {"label": item["display_name"], "lat": float(item["lat"]), "lng": float(item["lon"])}
            for item in resp.json()
        ]
    except (requests.RequestException, ValueError, KeyError) as exc:
        log.warning("Nominatim search failed: %s", exc)
        return []
    cache.set(key, results, 60 * 60 * 24)
    return results


def geocode_reverse(lat: float, lng: float) -> str | None:
    key = f"geo:r:{round(lat, 5)}:{round(lng, 5)}"
    cached = cache.get(key)
    if cached is not None:
        return cached
    try:
        resp = _http_get(f"{settings.NOMINATIM_URL}/reverse", {"lat": lat, "lon": lng, "format": "jsonv2", "zoom": 18})
        resp.raise_for_status()
        data = resp.json()
        addr = data.get("address", {})
        street = " ".join(x for x in [addr.get("road"), addr.get("house_number")] if x)
        city = addr.get("city") or addr.get("town") or addr.get("village") or ""
        label = ", ".join(x for x in [street, city] if x) or data.get("display_name")
    except (requests.RequestException, ValueError) as exc:
        log.warning("Nominatim reverse failed: %s", exc)
        return None
    cache.set(key, label, 60 * 60 * 24)
    return label


# --------------------------------------------------------------------------
# Routing — OSRM table service (road distance & duration)
# --------------------------------------------------------------------------
@dataclass
class Route:
    km: float
    minutes: float
    source: str  # "osrm" or "estimate"


def road_routes(origin: tuple[float, float], destinations: list[tuple[float, float]]) -> list[Route]:
    """Road distance from every destination (restaurant) to the origin (customer).

    One OSRM *table* request covers all restaurants at once, which keeps the
    restaurant list fast. Results are cached per ~100 m customer location.
    """
    if not destinations:
        return []
    o_lat, o_lng = map(float, origin)
    fallback = [
        Route(
            km=round(haversine_km(o_lat, o_lng, d_lat, d_lng) * ROAD_FACTOR, 2),
            minutes=round(haversine_km(o_lat, o_lng, d_lat, d_lng) * ROAD_FACTOR / FALLBACK_SPEED_KMH * 60, 1),
            source="estimate",
        )
        for d_lat, d_lng in destinations
    ]
    if not settings.ROUTING_ENABLED:
        return fallback

    sig = hashlib.sha1(
        (f"{round(o_lat, 3)},{round(o_lng, 3)}|" + ";".join(f"{float(a):.5f},{float(b):.5f}" for a, b in destinations)).encode()
    ).hexdigest()
    key = f"osrm:{sig}"
    cached = cache.get(key)
    if cached is not None:
        return [Route(**r) for r in cached]

    # OSRM expects lng,lat. Index 0 = customer, others = restaurants.
    coords = ";".join([f"{o_lng:.6f},{o_lat:.6f}"] + [f"{float(lng):.6f},{float(lat):.6f}" for lat, lng in destinations])
    try:
        resp = _http_get(
            f"{settings.OSRM_URL}/table/v1/driving/{coords}",
            {"destinations": "0", "annotations": "distance,duration"},
        )
        resp.raise_for_status()
        data = resp.json()
        if data.get("code") != "Ok":
            raise ValueError(data.get("code"))
        routes = []
        for i, fb in enumerate(fallback, start=1):
            dist = data["distances"][i][0]
            dur = data["durations"][i][0]
            if dist is None or dur is None:
                routes.append(fb)
            else:
                routes.append(Route(km=round(dist / 1000, 2), minutes=round(dur / 60, 1), source="osrm"))
    except (requests.RequestException, ValueError, KeyError, IndexError, TypeError) as exc:
        log.warning("OSRM failed, using straight-line estimate: %s", exc)
        return fallback
    cache.set(key, [r.__dict__ for r in routes], 60 * 30)
    return routes


# --------------------------------------------------------------------------
# Weather — Open-Meteo
# --------------------------------------------------------------------------
WMO_DESCRIPTIONS = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
    80: "Rain showers", 81: "Rain showers", 82: "Violent rain showers", 85: "Snow showers", 86: "Heavy snow showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
}


@dataclass
class Weather:
    available: bool
    code: int | None = None
    description: str = "Weather data unavailable"
    temperature_c: float | None = None
    wind_kmh: float | None = None
    precipitation_mm: float | None = None


def current_weather(lat: float, lng: float) -> Weather:
    """Current conditions, cached for WEATHER_CACHE_SECONDS per ~5 km cell."""
    cell = (round(float(lat) * 20) / 20, round(float(lng) * 20) / 20)
    key = f"weather:{cell[0]}:{cell[1]}"
    cached = cache.get(key)
    if cached is not None:
        return Weather(**cached)
    try:
        resp = _http_get(
            settings.OPEN_METEO_URL,
            {
                "latitude": cell[0],
                "longitude": cell[1],
                "current": "temperature_2m,precipitation,weather_code,wind_speed_10m",
                "wind_speed_unit": "kmh",
                "timezone": "auto",
            },
        )
        resp.raise_for_status()
        cur = resp.json()["current"]
        code = int(cur["weather_code"])
        weather = Weather(
            available=True,
            code=code,
            description=WMO_DESCRIPTIONS.get(code, "Unknown"),
            temperature_c=cur.get("temperature_2m"),
            wind_kmh=cur.get("wind_speed_10m"),
            precipitation_mm=cur.get("precipitation"),
        )
    except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
        log.warning("Open-Meteo failed, no weather surcharge applied: %s", exc)
        weather = Weather(available=False)
        cache.set(key, weather.__dict__, 60)  # retry soon
        return weather
    cache.set(key, weather.__dict__, settings.WEATHER_CACHE_SECONDS)
    return weather


@dataclass
class Surge:
    multiplier: Decimal = Decimal("1.00")
    reasons: list[str] = field(default_factory=list)


def weather_surge(weather: Weather, cfg: PricingSettings) -> Surge:
    """Translate weather into a delivery-fee multiplier (capped by cfg.surge_cap)."""
    if not weather.available:
        return Surge()
    factors: list[tuple[Decimal, str]] = []
    code = weather.code or 0
    if code >= 95:
        factors.append((cfg.storm_multiplier, "Thunderstorm"))
    elif code in (71, 73, 75, 77, 85, 86):
        factors.append((cfg.snow_multiplier, "Snowfall"))
    elif code in (61, 63, 65, 66, 67, 80, 81, 82):
        factors.append((cfg.rain_multiplier, "Rain"))
    elif code in (51, 53, 55, 56, 57):
        factors.append((cfg.drizzle_multiplier, "Drizzle"))
    if weather.wind_kmh is not None and Decimal(str(weather.wind_kmh)) >= cfg.wind_threshold_kmh:
        factors.append((cfg.wind_multiplier, "Strong wind"))
    if weather.temperature_c is not None and Decimal(str(weather.temperature_c)) <= cfg.frost_threshold_c:
        factors.append((cfg.frost_multiplier, "Severe frost"))

    multiplier = Decimal("1")
    for factor, _ in factors:
        multiplier *= factor
    multiplier = min(multiplier, cfg.surge_cap).quantize(CENT, rounding=ROUND_HALF_UP)
    return Surge(multiplier=multiplier, reasons=[r for _, r in factors])


# --------------------------------------------------------------------------
# Price calculation
# --------------------------------------------------------------------------
def delivery_fee(distance_km: float, surge: Surge, cfg: PricingSettings) -> tuple[Decimal, Decimal]:
    """Returns (fee before surge, fee after surge)."""
    base = cfg.base_delivery_fee + cfg.per_km_fee * Decimal(str(distance_km))
    base = max(base, cfg.min_delivery_fee)
    return money(base), money(base * surge.multiplier)


def service_fee(subtotal: Decimal, cfg: PricingSettings) -> Decimal:
    if subtotal <= 0:
        return Decimal("0.00")
    fee = subtotal * cfg.service_fee_percent / Decimal(100)
    return money(min(max(fee, cfg.min_service_fee), cfg.max_service_fee))


def max_distance_for(restaurant, cfg: PricingSettings) -> float:
    return float(min(restaurant.delivery_radius_km, cfg.max_delivery_distance_km))


def surge_payload(weather: Weather, surge: Surge) -> dict:
    return {
        "available": weather.available,
        "description": weather.description,
        "temperature_c": weather.temperature_c,
        "wind_kmh": weather.wind_kmh,
        "multiplier": str(surge.multiplier),
        "reasons": surge.reasons,
        "attribution": "Weather data by Open-Meteo.com",
    }
