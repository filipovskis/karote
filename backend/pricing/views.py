from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from restaurants.views import parse_location

from . import services as ps
from .models import PricingSettings


class GeoSearchView(APIView):
    """GET /api/geo/search/?q= — address autocomplete (proxy to Nominatim)."""

    throttle_scope = "geo"

    def get(self, request):
        return Response({"results": ps.geocode_search(request.query_params.get("q", ""))})


class GeoReverseView(APIView):
    """GET /api/geo/reverse/?lat=&lng= — address for a point chosen on the map."""

    throttle_scope = "geo"

    def get(self, request):
        lat, lng = parse_location(request.query_params, required=True)
        label = ps.geocode_reverse(lat, lng)
        return Response({"label": label or f"{lat:.5f}, {lng:.5f}", "resolved": label is not None, "lat": lat, "lng": lng})


class WeatherView(APIView):
    """GET /api/weather/?lat=&lng= — current weather and resulting surcharge."""

    def get(self, request):
        lat, lng = parse_location(request.query_params, required=True)
        weather = ps.current_weather(lat, lng)
        return Response(ps.surge_payload(weather, ps.weather_surge(weather, PricingSettings.load())))


class PricingSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = PricingSettings
        exclude = ["id"]
        read_only_fields = ["updated_at"]

    def validate(self, attrs):
        for key, value in attrs.items():
            if hasattr(value, "is_signed") and value < 0:
                raise serializers.ValidationError({key: "Must not be negative."})
            if key.endswith("_multiplier") and value < 1:
                raise serializers.ValidationError({key: "Multipliers must be at least 1.00."})
        return attrs


class PublicPricingView(APIView):
    """Tariff parameters shown on the 'How pricing works' section."""

    def get(self, request):
        cfg = PricingSettings.load()
        return Response({
            "base_delivery_fee": str(cfg.base_delivery_fee),
            "per_km_fee": str(cfg.per_km_fee),
            "min_delivery_fee": str(cfg.min_delivery_fee),
            "service_fee_percent": str(cfg.service_fee_percent),
            "max_delivery_distance_km": str(cfg.max_delivery_distance_km),
        })


class AdminPricingView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        return Response(PricingSettingsSerializer(PricingSettings.load()).data)

    def patch(self, request):
        s = PricingSettingsSerializer(PricingSettings.load(), data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)
