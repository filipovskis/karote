"""Administrator API for restaurants and their menus."""
from datetime import timedelta

from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsAdmin

from .models import Dish, MenuCategory, Restaurant
from .serializers import AdminCategorySerializer, AdminRestaurantSerializer, CategoryWithDishesSerializer, DishSerializer


class AdminRestaurantListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = Restaurant.objects.annotate(dish_count=Count("dishes", distinct=True), order_count=Count("orders", distinct=True))
        data = []
        for r in qs:
            item = AdminRestaurantSerializer(r).data
            item.update(dish_count=r.dish_count, order_count=r.order_count)
            data.append(item)
        return Response({"results": data})

    def post(self, request):
        s = AdminRestaurantSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        s.save(created_by=request.user)
        return Response(s.data, status=status.HTTP_201_CREATED)


class AdminRestaurantDetailView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        r = get_object_or_404(Restaurant.objects.prefetch_related("categories__dishes"), pk=pk)
        data = AdminRestaurantSerializer(r).data
        data["menu"] = CategoryWithDishesSerializer(r.categories.all(), many=True, context={"include_hidden": True}).data
        return Response(data)

    def patch(self, request, pk):
        r = get_object_or_404(Restaurant, pk=pk)
        s = AdminRestaurantSerializer(r, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)

    def delete(self, request, pk):
        r = get_object_or_404(Restaurant, pk=pk)
        if r.orders.exists():
            # Keep order history intact; hide the restaurant instead.
            r.is_active = False
            r.save(update_fields=["is_active", "updated_at"])
            return Response({"detail": "Restaurant has orders, so it was deactivated instead of deleted."})
        r.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminCategoryCreateView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        r = get_object_or_404(Restaurant, pk=pk)
        s = AdminCategorySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        s.save(restaurant=r)
        return Response(s.data, status=status.HTTP_201_CREATED)


class AdminCategoryDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        c = get_object_or_404(MenuCategory, pk=pk)
        s = AdminCategorySerializer(c, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)

    def delete(self, request, pk):
        c = get_object_or_404(MenuCategory, pk=pk)
        c.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminDishCreateView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        category = get_object_or_404(MenuCategory, pk=request.data.get("category"))
        s = DishSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data["price"] <= 0:
            raise ValidationError({"price": "Price must be positive."})
        s.save(restaurant=category.restaurant)
        return Response(s.data, status=status.HTTP_201_CREATED)


class AdminDishDetailView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, pk):
        d = get_object_or_404(Dish, pk=pk)
        s = DishSerializer(d, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        if "category" in s.validated_data and s.validated_data["category"].restaurant_id != d.restaurant_id:
            raise ValidationError({"category": "Category belongs to another restaurant."})
        if "price" in s.validated_data and s.validated_data["price"] <= 0:
            raise ValidationError({"price": "Price must be positive."})
        s.save()
        return Response(s.data)

    def delete(self, request, pk):
        get_object_or_404(Dish, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminStatsView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from orders.models import Order

        # Range filter instead of __date: works on MySQL without time-zone tables.
        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        today_orders = Order.objects.filter(created_at__gte=start, created_at__lt=start + timedelta(days=1))
        return Response({
            "restaurants": Restaurant.objects.filter(is_active=True).count(),
            "users": User.objects.count(),
            "blocked_users": User.objects.filter(is_blocked=True).count(),
            "orders_today": today_orders.count(),
            "revenue_today": str(today_orders.exclude(status__in=["rejected", "expired", "cancelled"]).aggregate(s=Sum("total"))["s"] or 0),
            "pending_orders": Order.objects.filter(status="pending").count(),
            "active_deliveries": Order.objects.filter(status__in=["accepted", "on_the_way"]).count(),
            "open_support": Order.objects.filter(support_status="open").count(),
        })
