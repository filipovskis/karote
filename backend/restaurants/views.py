from django.db import connection
from django.db.models import Avg, Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from pricing import services as ps
from pricing.models import PricingSettings

from .delivery import delivery_for_restaurants
from .models import Dish, Favorite, MenuCategory, Restaurant
from .serializers import CategoryWithDishesSerializer, RestaurantCardSerializer, RestaurantDetailSerializer


def parse_location(params, required=False):
    lat, lng = params.get("lat"), params.get("lng")
    if lat in (None, "") or lng in (None, ""):
        if required:
            raise ValidationError({"detail": "lat and lng are required."})
        return None
    try:
        lat, lng = float(lat), float(lng)
    except ValueError:
        raise ValidationError({"detail": "lat and lng must be numbers."})
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise ValidationError({"detail": "Coordinates out of range."})
    return lat, lng


def rated(qs):
    return qs.annotate(
        rating_avg=Avg("orders__rating__stars"),
        rating_count=Count("orders__rating", distinct=True),
    )


def delivery_payload(info):
    return {
        "distance_km": info.distance_km,
        "distance_source": info.distance_source,
        "eta_minutes": info.eta_minutes,
        "delivery_fee": str(info.fee),
        "base_delivery_fee": str(info.base_fee),
        "in_range": info.in_range,
    }


class RestaurantListView(APIView):
    """GET /api/restaurants/?lat=&lng=&cuisine=&q=

    Without a location: every active restaurant (used for SSR / SEO).
    With a location: distance, delivery fee and ETA per restaurant; restaurants
    outside their delivery range are hidden and only counted.
    """

    def get(self, request):
        qs = rated(Restaurant.objects.filter(is_active=True))
        cuisine = request.query_params.get("cuisine")
        if cuisine:
            qs = qs.filter(cuisine__iexact=cuisine)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(cuisine__icontains=q) | Q(description__icontains=q))
        restaurants = list(qs)

        favorite_ids = set()
        if request.user.is_authenticated:
            favorite_ids = set(Favorite.objects.filter(user=request.user).values_list("restaurant_id", flat=True))

        loc = parse_location(request.query_params)
        weather_block, hidden = None, 0
        items = []
        if loc:
            info, surge, weather = delivery_for_restaurants(restaurants, *loc)
            weather_block = ps.surge_payload(weather, surge)
            for r in restaurants:
                d = info[r.id]
                if not d.in_range:
                    hidden += 1
                    continue
                data = RestaurantCardSerializer(r).data
                data.update(delivery_payload(d), is_favorite=r.id in favorite_ids)
                items.append(data)
            items.sort(key=lambda x: (not x["is_open"], x["distance_km"]))
        else:
            for r in restaurants:
                data = RestaurantCardSerializer(r).data
                data["is_favorite"] = r.id in favorite_ids
                items.append(data)

        cuisines = sorted(set(Restaurant.objects.filter(is_active=True).values_list("cuisine", flat=True)))
        return Response({"results": items, "hidden_too_far": hidden, "weather": weather_block, "cuisines": cuisines})


class RestaurantDetailView(APIView):
    """GET /api/restaurants/<slug>/?lat=&lng= — restaurant info and full menu."""

    def get(self, request, slug):
        restaurant = get_object_or_404(
            rated(Restaurant.objects.filter(is_active=True)).prefetch_related(
                Prefetch("categories", queryset=MenuCategory.objects.prefetch_related("dishes"))
            ),
            slug=slug,
        )
        data = RestaurantDetailSerializer(restaurant).data
        data["menu"] = [c for c in CategoryWithDishesSerializer(restaurant.categories.all(), many=True).data if c["dishes"]]
        data["is_favorite"] = (
            request.user.is_authenticated and Favorite.objects.filter(user=request.user, restaurant=restaurant).exists()
        )
        loc = parse_location(request.query_params)
        if loc:
            info, surge, weather = delivery_for_restaurants([restaurant], *loc)
            data["delivery"] = delivery_payload(info[restaurant.id])
            data["weather"] = ps.surge_payload(weather, surge)
        return Response(data)


class DishSearchView(APIView):
    """GET /api/search/?q=pizza&lat=&lng= — search dishes across all restaurants.

    On MySQL a FULLTEXT index (name, description) is used; other databases fall
    back to LIKE matching.
    """

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) < 2:
            return Response({"results": [], "query": q})
        base = Dish.objects.filter(is_available=True, restaurant__is_active=True).select_related("restaurant")
        words = [w for w in "".join(ch if ch.isalnum() else " " for ch in q).split() if len(w) >= 2]
        dishes: list[Dish] = []
        if connection.vendor == "mysql" and words:
            # Boolean mode: every word as a prefix ("chick*" finds "chicken"), ranked by relevance.
            terms = " ".join(f"{w}*" for w in words)
            match = "MATCH(restaurants_dish.name, restaurants_dish.description) AGAINST (%s IN BOOLEAN MODE)"
            dishes = list(
                base.extra(select={"relevance": match}, select_params=[terms], where=[match], params=[terms])
                .order_by("-relevance")[:60]
            )
        else:
            text_q = Q()
            for w in words or [q]:
                text_q |= Q(name__icontains=w) | Q(description__icontains=w)
            dishes = list(base.filter(text_q)[:60])
        # Also match by menu category or cuisine ("pizza" → everything in a "Pizza" category).
        seen = {d.id for d in dishes}
        extra_q = Q(category__name__icontains=q) | Q(restaurant__cuisine__icontains=q)
        dishes += [d for d in base.filter(extra_q)[:60] if d.id not in seen]

        loc = parse_location(request.query_params)
        cfg = PricingSettings.load()
        results = []
        for d in dishes:
            r = d.restaurant
            distance = None
            if loc:
                distance = ps.haversine_km(loc[0], loc[1], r.lat, r.lng)
                if distance > ps.max_distance_for(r, cfg):
                    continue
            results.append({
                "id": d.id, "name": d.name, "description": d.description, "price": str(d.price),
                "is_vegetarian": d.is_vegetarian, "is_spicy": d.is_spicy, "image_url": d.image_url,
                "restaurant": {"id": r.id, "slug": r.slug, "name": r.name, "emoji": r.emoji, "is_open": r.is_open},
                "approx_distance_km": round(distance, 1) if distance is not None else None,
            })
        return Response({"results": results, "query": q})


class FavoriteListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        ids = Favorite.objects.filter(user=request.user).values_list("restaurant_id", flat=True)
        qs = rated(Restaurant.objects.filter(id__in=list(ids), is_active=True))
        data = []
        for r in qs:
            item = RestaurantCardSerializer(r).data
            item["is_favorite"] = True
            data.append(item)
        return Response({"results": data})

    def post(self, request):
        restaurant = get_object_or_404(Restaurant, pk=request.data.get("restaurant_id"), is_active=True)
        Favorite.objects.get_or_create(user=request.user, restaurant=restaurant)
        return Response({"restaurant_id": restaurant.id, "is_favorite": True}, status=status.HTTP_201_CREATED)


class FavoriteDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, restaurant_id):
        Favorite.objects.filter(user=request.user, restaurant_id=restaurant_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SitemapDataView(APIView):
    """Slugs and update times for the frontend's sitemap.xml."""

    def get(self, request):
        rows = Restaurant.objects.filter(is_active=True).values("slug", "updated_at")
        return Response({"restaurants": [{"slug": r["slug"], "updated_at": r["updated_at"]} for r in rows]})
