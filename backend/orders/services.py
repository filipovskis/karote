"""Order pricing and placement — the server is the single source of truth for money."""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from pricing import services as ps
from pricing.models import PricingSettings
from restaurants.delivery import delivery_for_restaurants
from restaurants.models import Dish, Restaurant
from sms.models import SmsMessage
from sms.providers import send_sms

from .models import Order, OrderItem


@dataclass
class Quote:
    restaurant: Restaurant
    lines: list[dict]
    subtotal: Decimal
    distance_km: float
    distance_source: str
    eta_minutes: int
    base_delivery_fee: Decimal
    delivery_fee: Decimal
    surge_multiplier: Decimal
    surge_reasons: list[str]
    weather_summary: str
    service_fee: Decimal
    in_range: bool

    @property
    def total_before_tip(self) -> Decimal:
        return self.subtotal + self.delivery_fee + self.service_fee

    def as_dict(self) -> dict:
        return {
            "restaurant_id": self.restaurant.id,
            "lines": [{**l, "unit_price": str(l["unit_price"]), "line_total": str(l["line_total"])} for l in self.lines],
            "subtotal": str(self.subtotal),
            "distance_km": self.distance_km,
            "distance_source": self.distance_source,
            "eta_minutes": self.eta_minutes,
            "base_delivery_fee": str(self.base_delivery_fee),
            "delivery_fee": str(self.delivery_fee),
            "surge_multiplier": str(self.surge_multiplier),
            "surge_reasons": self.surge_reasons,
            "weather_summary": self.weather_summary,
            "service_fee": str(self.service_fee),
            "total": str(self.total_before_tip),
            "in_range": self.in_range,
            "min_order": str(self.restaurant.min_order),
            "is_open": self.restaurant.is_open,
        }


def build_quote(restaurant: Restaurant, items: list[dict], lat: float, lng: float) -> Quote:
    if not items:
        raise ValidationError({"items": "The cart is empty."})
    quantities: dict[int, int] = {}
    for it in items:
        try:
            dish_id, qty = int(it["dish_id"]), int(it["quantity"])
        except (KeyError, TypeError, ValueError):
            raise ValidationError({"items": "Each item needs dish_id and quantity."})
        if not 1 <= qty <= 50:
            raise ValidationError({"items": "Quantity must be between 1 and 50."})
        quantities[dish_id] = quantities.get(dish_id, 0) + qty

    dishes = {d.id: d for d in Dish.objects.filter(id__in=quantities, restaurant=restaurant)}
    missing = set(quantities) - set(dishes)
    if missing:
        raise ValidationError({"items": "Some dishes do not belong to this restaurant."})
    unavailable = [d.name for d in dishes.values() if not d.is_available]
    if unavailable:
        raise ValidationError({"items": f"Not available right now: {', '.join(unavailable)}."})

    lines, subtotal = [], Decimal("0")
    for dish_id, qty in quantities.items():
        d = dishes[dish_id]
        line_total = d.price * qty
        subtotal += line_total
        lines.append({"dish_id": d.id, "name": d.name, "unit_price": d.price, "quantity": qty, "line_total": line_total})

    cfg = PricingSettings.load()
    info, surge, weather = delivery_for_restaurants([restaurant], lat, lng, cfg)
    d = info[restaurant.id]
    summary = weather.description
    if weather.available and weather.temperature_c is not None:
        summary = f"{weather.description}, {weather.temperature_c:.0f}°C"
    return Quote(
        restaurant=restaurant,
        lines=lines,
        subtotal=ps.money(subtotal),
        distance_km=d.distance_km,
        distance_source=d.distance_source,
        eta_minutes=d.eta_minutes,
        base_delivery_fee=d.base_fee,
        delivery_fee=d.fee,
        surge_multiplier=surge.multiplier,
        surge_reasons=surge.reasons,
        weather_summary=summary[:120],
        service_fee=ps.service_fee(subtotal, cfg),
        in_range=d.in_range,
    )


def order_sms_text(order: Order) -> str:
    items = ", ".join(f"{i.quantity}x {i.name}" for i in order.items.all())
    return (
        f"Karote order {order.sms_code}: {items}. "
        f"Food total EUR {order.subtotal}. Deliver to: {order.address}"
        f"{' (' + order.address_note + ')' if order.address_note else ''}. "
        f"Reply '{order.sms_code} YES' to accept or '{order.sms_code} NO' to reject."
    )


def place_order(user, restaurant: Restaurant, data: dict) -> Order:
    quote = build_quote(restaurant, data["items"], data["lat"], data["lng"])
    if not restaurant.is_open:
        raise ValidationError({"detail": "The restaurant is closed right now."})
    if not quote.in_range:
        raise ValidationError({"detail": "This address is outside the restaurant's delivery area."})
    if quote.subtotal < restaurant.min_order:
        raise ValidationError({"detail": f"Minimum order for this restaurant is EUR {restaurant.min_order}."})

    tip = ps.money(data.get("tip") or 0)
    if tip < 0:
        raise ValidationError({"tip": "Tip cannot be negative."})
    total = quote.total_before_tip + tip
    cash_given = ps.money(data["cash_given"])
    if cash_given < total:
        raise ValidationError({"cash_given": f"Cash must cover the total of EUR {total}."})
    if cash_given > total + Decimal("500"):
        raise ValidationError({"cash_given": "Please enter a realistic cash amount."})

    with transaction.atomic():
        order = Order.objects.create(
            user=user,
            restaurant=restaurant,
            sms_code=Order.new_sms_code(),
            address=data["address"],
            address_note=data.get("address_note", ""),
            lat=Decimal(str(round(data["lat"], 6))),
            lng=Decimal(str(round(data["lng"], 6))),
            customer_phone=user.phone,
            distance_km=Decimal(str(quote.distance_km)),
            distance_source=quote.distance_source,
            eta_minutes=quote.eta_minutes,
            subtotal=quote.subtotal,
            base_delivery_fee=quote.base_delivery_fee,
            surge_multiplier=quote.surge_multiplier,
            surge_reasons=quote.surge_reasons,
            weather_summary=quote.weather_summary,
            delivery_fee=quote.delivery_fee,
            service_fee=quote.service_fee,
            tip=tip,
            total=total,
            cash_given=cash_given,
            change_due=cash_given - total,
        )
        OrderItem.objects.bulk_create([
            OrderItem(order=order, dish_id=l["dish_id"], name=l["name"], unit_price=l["unit_price"],
                      quantity=l["quantity"], line_total=l["line_total"])
            for l in quote.lines
        ])
        user.address, user.lat, user.lng = order.address, order.lat, order.lng
        user.save(update_fields=["address", "lat", "lng"])
        transaction.on_commit(
            lambda: send_sms(restaurant.phone, order_sms_text(order), kind=SmsMessage.Kind.ORDER_REQUEST, order=order)
        )
    return order
