from rest_framework import serializers

from sms.utils import normalize_phone

from .models import Dish, MenuCategory, Restaurant


class DishSerializer(serializers.ModelSerializer):
    class Meta:
        model = Dish
        fields = [
            "id", "restaurant", "category", "name", "description", "price", "image_url",
            "is_available", "is_vegetarian", "is_spicy", "position",
        ]
        read_only_fields = ["restaurant"]


class CategoryWithDishesSerializer(serializers.ModelSerializer):
    dishes = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = ["id", "name", "position", "dishes"]

    def get_dishes(self, obj):
        include_hidden = self.context.get("include_hidden", False)
        dishes = [d for d in obj.dishes.all() if include_hidden or d.is_available]
        return DishSerializer(dishes, many=True).data


class RestaurantCardSerializer(serializers.ModelSerializer):
    """Compact representation for lists."""

    rating = serializers.SerializerMethodField()
    rating_count = serializers.IntegerField(read_only=True, default=0)
    is_open = serializers.BooleanField(read_only=True)

    class Meta:
        model = Restaurant
        fields = [
            "id", "slug", "name", "cuisine", "emoji", "image_url", "description",
            "rating", "rating_count", "is_open", "prep_minutes", "min_order", "address",
        ]

    def get_rating(self, obj):
        avg = getattr(obj, "rating_avg", None)
        return round(float(avg), 1) if avg is not None else None


class RestaurantDetailSerializer(RestaurantCardSerializer):
    class Meta(RestaurantCardSerializer.Meta):
        fields = RestaurantCardSerializer.Meta.fields + [
            "lat", "lng", "open_time", "close_time", "delivery_radius_km",
        ]


class AdminRestaurantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Restaurant
        fields = [
            "id", "name", "slug", "description", "cuisine", "emoji", "image_url", "address", "lat", "lng",
            "phone", "open_time", "close_time", "delivery_radius_km", "prep_minutes", "min_order",
            "is_active", "created_at",
        ]
        read_only_fields = ["slug", "created_at"]

    def validate_phone(self, value):
        try:
            return normalize_phone(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))

    def validate_lat(self, value):
        if not -90 <= value <= 90:
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_lng(self, value):
        if not -180 <= value <= 180:
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value


class AdminCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuCategory
        fields = ["id", "restaurant", "name", "position"]
        read_only_fields = ["restaurant"]
