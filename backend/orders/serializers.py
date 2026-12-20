from decimal import Decimal

from rest_framework import serializers

from .models import Order, OrderItem, Rating, SupportMessage


class CartItemSerializer(serializers.Serializer):
    dish_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=50)


class QuoteRequestSerializer(serializers.Serializer):
    restaurant_id = serializers.IntegerField(min_value=1)
    items = CartItemSerializer(many=True, allow_empty=False)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)


class PlaceOrderSerializer(QuoteRequestSerializer):
    address = serializers.CharField(max_length=255)
    address_note = serializers.CharField(max_length=255, required=False, allow_blank=True)
    cash_given = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=Decimal("0"))
    tip = serializers.DecimalField(max_digits=7, decimal_places=2, min_value=Decimal("0"), required=False, default=Decimal("0"))


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "dish", "name", "unit_price", "quantity", "line_total"]


class RatingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rating
        fields = ["stars", "comment", "created_at"]
        read_only_fields = ["created_at"]


class SupportMessageSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = SupportMessage
        fields = ["id", "text", "from_staff", "author_name", "created_at"]
        read_only_fields = ["from_staff", "author_name", "created_at"]

    def get_author_name(self, obj):
        return "Karote Support" if obj.from_staff else (obj.author.name or obj.author.email)


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    rating = RatingSerializer(read_only=True)
    restaurant = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    confirm_deadline = serializers.DateTimeField(read_only=True)
    customer = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id", "status", "status_label", "sms_code", "restaurant", "items", "address", "address_note",
            "lat", "lng", "distance_km", "distance_source", "eta_minutes", "subtotal", "base_delivery_fee",
            "surge_multiplier", "surge_reasons", "weather_summary", "delivery_fee", "service_fee", "tip",
            "total", "payment_method", "cash_given", "change_due", "support_status", "reject_reason",
            "rating", "created_at", "responded_at", "delivered_at", "confirm_deadline", "customer",
        ]

    def get_restaurant(self, obj):
        r = obj.restaurant
        return {"id": r.id, "slug": r.slug, "name": r.name, "emoji": r.emoji, "address": r.address}

    def get_customer(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated and request.user.is_admin:
            return {"id": obj.user_id, "email": obj.user.email, "name": obj.user.name, "phone": obj.customer_phone}
        return None
