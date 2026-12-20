"""Combines restaurants with the customer's location: distance, fee, ETA, visibility."""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from pricing import services as ps
from pricing.models import PricingSettings


@dataclass
class DeliveryInfo:
    distance_km: float
    distance_source: str
    eta_minutes: int
    base_fee: Decimal
    fee: Decimal
    in_range: bool


def delivery_for_restaurants(restaurants, lat: float, lng: float, cfg: PricingSettings | None = None):
    """Return (info_by_restaurant_id, surge, weather).

    Step 1: cheap straight-line filter removes clearly-too-far restaurants
            without calling any API.
    Step 2: one OSRM table request gives road distance for the rest.
    Step 3: restaurants whose road distance exceeds their radius are hidden.
    """
    cfg = cfg or PricingSettings.load()
    weather = ps.current_weather(lat, lng)
    surge = ps.weather_surge(weather, cfg)

    candidates = []
    info: dict[int, DeliveryInfo] = {}
    for r in restaurants:
        straight = ps.haversine_km(lat, lng, r.lat, r.lng)
        limit = ps.max_distance_for(r, cfg)
        if straight > limit:
            info[r.id] = DeliveryInfo(round(straight, 2), "straight", 0, Decimal(0), Decimal(0), False)
        else:
            candidates.append(r)

    routes = ps.road_routes((lat, lng), [(r.lat, r.lng) for r in candidates])
    for r, route in zip(candidates, routes):
        base, fee = ps.delivery_fee(route.km, surge, cfg)
        eta = int(round(r.prep_minutes + route.minutes + 5))
        info[r.id] = DeliveryInfo(route.km, route.source, eta, base, fee, route.km <= ps.max_distance_for(r, cfg))
    return info, surge, weather
