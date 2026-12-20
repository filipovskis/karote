from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path

from accounts import views as acc
from orders import views as ord
from pricing import views as pr
from restaurants import admin_views as radm
from restaurants import views as rest
from sms import views as sms


def health(request):
    return JsonResponse({"status": "ok"})


api = [
    path("health/", health),
    # Auth & profile
    path("auth/csrf/", acc.CsrfView.as_view()),
    path("auth/register/", acc.RegisterView.as_view()),
    path("auth/login/", acc.LoginView.as_view()),
    path("auth/logout/", acc.LogoutView.as_view()),
    path("auth/me/", acc.MeView.as_view()),
    path("auth/phone/send/", acc.PhoneSendCodeView.as_view()),
    path("auth/phone/verify/", acc.PhoneVerifyView.as_view()),
    # Catalogue
    path("restaurants/", rest.RestaurantListView.as_view()),
    path("restaurants/<slug:slug>/", rest.RestaurantDetailView.as_view()),
    path("search/", rest.DishSearchView.as_view()),
    path("sitemap-data/", rest.SitemapDataView.as_view()),
    path("favorites/", rest.FavoriteListView.as_view()),
    path("favorites/<int:restaurant_id>/", rest.FavoriteDetailView.as_view()),
    # External APIs (proxied)
    path("geo/search/", pr.GeoSearchView.as_view()),
    path("geo/reverse/", pr.GeoReverseView.as_view()),
    path("weather/", pr.WeatherView.as_view()),
    path("pricing/", pr.PublicPricingView.as_view()),
    # Orders
    path("orders/quote/", ord.QuoteView.as_view()),
    path("orders/", ord.OrderListCreateView.as_view()),
    path("orders/recent-restaurants/", ord.RecentRestaurantsView.as_view()),
    path("orders/<int:pk>/", ord.OrderDetailView.as_view()),
    path("orders/<int:pk>/cancel/", ord.OrderCancelView.as_view()),
    path("orders/<int:pk>/rating/", ord.OrderRatingView.as_view()),
    path("orders/<int:pk>/support/", ord.OrderSupportView.as_view()),
    # SMS
    path("sms/inbound/", sms.InboundWebhookView.as_view()),
    path("sms/simulator/phones/", sms.SimulatorPhonesView.as_view()),
    path("sms/simulator/messages/", sms.SimulatorMessagesView.as_view()),
    path("sms/simulator/reply/", sms.SimulatorReplyView.as_view()),
    # Administration
    path("admin/stats/", radm.AdminStatsView.as_view()),
    path("admin/users/", acc.AdminUserListView.as_view()),
    path("admin/users/<int:pk>/<str:action>/", acc.AdminUserBlockView.as_view()),
    path("admin/restaurants/", radm.AdminRestaurantListView.as_view()),
    path("admin/restaurants/<int:pk>/", radm.AdminRestaurantDetailView.as_view()),
    path("admin/restaurants/<int:pk>/categories/", radm.AdminCategoryCreateView.as_view()),
    path("admin/categories/<int:pk>/", radm.AdminCategoryDetailView.as_view()),
    path("admin/dishes/", radm.AdminDishCreateView.as_view()),
    path("admin/dishes/<int:pk>/", radm.AdminDishDetailView.as_view()),
    path("admin/orders/", ord.AdminOrderListView.as_view()),
    path("admin/orders/<int:pk>/status/", ord.AdminOrderStatusView.as_view()),
    path("admin/orders/<int:pk>/support/resolve/", ord.AdminSupportResolveView.as_view()),
    path("admin/pricing/", pr.AdminPricingView.as_view()),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/", include(api)),
]
