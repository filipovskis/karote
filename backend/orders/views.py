from django.db.models import Max
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import HasVerifiedPhone
from restaurants.models import Restaurant
from restaurants.serializers import RestaurantCardSerializer
from restaurants.views import rated

from .models import Order, Rating, SupportMessage
from .serializers import (
    OrderSerializer,
    PlaceOrderSerializer,
    QuoteRequestSerializer,
    RatingSerializer,
    SupportMessageSerializer,
)
from .services import build_quote, place_order


def _orders_qs():
    return Order.objects.select_related("restaurant", "user", "rating").prefetch_related("items")


def _get_visible_order(request, pk) -> Order:
    order = get_object_or_404(_orders_qs(), pk=pk)
    if order.user_id != request.user.id and not request.user.is_admin:
        raise PermissionDenied("This is not your order.")
    order.expire_if_overdue()
    return order


class QuoteView(APIView):
    """POST /api/orders/quote/ — price breakdown for a cart (no login needed)."""

    def post(self, request):
        s = QuoteRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        restaurant = get_object_or_404(Restaurant, pk=s.validated_data["restaurant_id"], is_active=True)
        quote = build_quote(restaurant, s.validated_data["items"], s.validated_data["lat"], s.validated_data["lng"])
        return Response(quote.as_dict())


class OrderListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), HasVerifiedPhone()]
        return [IsAuthenticated()]

    def get(self, request):
        orders = list(_orders_qs().filter(user=request.user)[:50])
        for o in orders:
            o.expire_if_overdue()
        return Response({"results": OrderSerializer(orders, many=True, context={"request": request}).data})

    def post(self, request):
        s = PlaceOrderSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        restaurant = get_object_or_404(Restaurant, pk=s.validated_data["restaurant_id"], is_active=True)
        if Order.objects.filter(user=request.user, status=Order.Status.PENDING).count() >= 3:
            raise ValidationError({"detail": "You already have 3 orders waiting for confirmation."})
        order = place_order(request.user, restaurant, s.validated_data)
        order = _orders_qs().get(pk=order.pk)
        return Response(OrderSerializer(order, context={"request": request}).data, status=status.HTTP_201_CREATED)


class OrderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = _get_visible_order(request, pk)
        return Response(OrderSerializer(order, context={"request": request}).data)


class OrderCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = _get_visible_order(request, pk)
        if order.user_id != request.user.id:
            raise PermissionDenied()
        if order.status != Order.Status.PENDING:
            raise ValidationError({"detail": "Only orders waiting for the restaurant can be cancelled."})
        order.status = Order.Status.CANCELLED
        order.save(update_fields=["status", "updated_at"])
        return Response(OrderSerializer(order, context={"request": request}).data)


class OrderRatingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        order = _get_visible_order(request, pk)
        if order.user_id != request.user.id:
            raise PermissionDenied()
        if order.status != Order.Status.DELIVERED:
            raise ValidationError({"detail": "You can rate an order after it has been delivered."})
        if hasattr(order, "rating"):
            raise ValidationError({"detail": "This order has already been rated."})
        s = RatingSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        s.save(order=order)
        return Response(s.data, status=status.HTTP_201_CREATED)


class OrderSupportView(APIView):
    """Support chat attached to an existing order (customer ⇄ administrators)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = _get_visible_order(request, pk)
        msgs = order.support_messages.select_related("author")
        return Response({"support_status": order.support_status, "messages": SupportMessageSerializer(msgs, many=True).data})

    def post(self, request, pk):
        order = _get_visible_order(request, pk)
        text = (request.data.get("text") or "").strip()
        if not text:
            raise ValidationError({"text": "Message cannot be empty."})
        from_staff = request.user.is_admin and order.user_id != request.user.id
        msg = SupportMessage.objects.create(order=order, author=request.user, from_staff=from_staff, text=text[:1000])
        if not from_staff:
            order.support_status = Order.SupportStatus.OPEN
            order.save(update_fields=["support_status", "updated_at"])
        return Response(SupportMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class RecentRestaurantsView(APIView):
    """Restaurants the user ordered from most recently, plus the last order id for 'order again'."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = (
            Order.objects.filter(user=request.user)
            .values("restaurant_id")
            .annotate(last=Max("created_at"))
            .order_by("-last")[:6]
        )
        ids = [r["restaurant_id"] for r in rows]
        restaurants = {r.id: r for r in rated(Restaurant.objects.filter(id__in=ids, is_active=True))}
        last_orders = {}
        for o in Order.objects.filter(user=request.user, restaurant_id__in=ids).order_by("restaurant_id", "-created_at"):
            last_orders.setdefault(o.restaurant_id, o.id)
        out = []
        for rid in ids:
            if rid in restaurants:
                item = RestaurantCardSerializer(restaurants[rid]).data
                item["last_order_id"] = last_orders.get(rid)
                out.append(item)
        return Response({"results": out})


# ---------------------------------------------------------------------------
# Administration
# ---------------------------------------------------------------------------
from accounts.permissions import IsAdmin  # noqa: E402

ALLOWED_ADMIN_TRANSITIONS = {
    Order.Status.ACCEPTED: {Order.Status.ON_THE_WAY, Order.Status.CANCELLED},
    Order.Status.ON_THE_WAY: {Order.Status.DELIVERED},
    Order.Status.PENDING: {Order.Status.CANCELLED},
}


class AdminOrderListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = _orders_qs()
        st = request.query_params.get("status")
        if st:
            qs = qs.filter(status=st)
        support = request.query_params.get("support")
        if support:
            qs = qs.filter(support_status=support)
        orders = list(qs[:200])
        for o in orders:
            o.expire_if_overdue()
        return Response({"results": OrderSerializer(orders, many=True, context={"request": request}).data})


class AdminOrderStatusView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        order = get_object_or_404(_orders_qs(), pk=pk)
        order.expire_if_overdue()
        new = request.data.get("status")
        if new not in ALLOWED_ADMIN_TRANSITIONS.get(order.status, set()):
            raise ValidationError({"status": f"Cannot change status from '{order.status}' to '{new}'."})
        order.status = new
        if new == Order.Status.DELIVERED:
            order.delivered_at = timezone.now()
        order.save(update_fields=["status", "delivered_at", "updated_at"])
        return Response(OrderSerializer(order, context={"request": request}).data)


class AdminSupportResolveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        order.support_status = Order.SupportStatus.RESOLVED
        order.save(update_fields=["support_status", "updated_at"])
        return Response({"support_status": order.support_status})
