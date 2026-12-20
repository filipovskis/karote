"""End-to-end API tests for the main business rules.

External services are mocked, so the tests are deterministic and run offline.
"""
import io
import re
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from orders.models import Order
from pricing import services as ps
from pricing.models import PricingSettings
from restaurants.models import Restaurant
from sms.models import SmsMessage

CENTER = {"lat": 56.9555, "lng": 24.118}


class FakeResponse:
    def __init__(self, payload, status=200):
        self.payload, self.status_code = payload, status

    def json(self):
        return self.payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise ps.requests.HTTPError(str(self.status_code))


def fake_get_factory(weather_code=3, temp=2.0, wind=10.0):
    """Answers like Open-Meteo / OSRM; Nominatim returns one result."""

    def fake_get(url, params=None, **kwargs):
        if "open-meteo" in url:
            return FakeResponse({"current": {"weather_code": weather_code, "temperature_2m": temp,
                                             "wind_speed_10m": wind, "precipitation": 0.4}})
        if "/table/v1/" in url:
            coords = url.split("/driving/")[1].split(";")
            o_lng, o_lat = map(float, coords[0].split(","))
            rows = []
            for c in coords:
                lng, lat = map(float, c.split(","))
                km = ps.haversine_km(o_lat, o_lng, lat, lng) * 1.25
                rows.append([km * 1000])
            return FakeResponse({"code": "Ok", "distances": rows, "durations": [[r[0] / 6] for r in rows]})
        if "nominatim" in url:
            return FakeResponse([{"display_name": "Brīvības iela 40, Rīga", "lat": "56.9555", "lon": "24.118"}])
        return FakeResponse({}, 404)

    return fake_get


@override_settings(SMS_PROVIDER="simulator")
class KaroteApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", stdout=io.StringIO())

    def setUp(self):
        cache.clear()
        self.client = APIClient(enforce_csrf_checks=False)
        self.patcher = mock.patch("pricing.services.requests.get", side_effect=fake_get_factory())
        self.patcher.start()
        self.pizzeria = Restaurant.objects.get(name="Old Town Pizzeria")
        self.pizzeria.open_time = self.pizzeria.close_time  # always open during tests
        self.pizzeria.save()

    def tearDown(self):
        self.patcher.stop()

    # --- helpers -----------------------------------------------------------
    def register(self, email="new@example.com", password="Sup3rSecret!"):
        return self.client.post("/api/auth/register/", {"email": email, "name": "Test", "password": password}, format="json")

    def verify_phone(self, phone="+37121234567"):
        self.client.post("/api/auth/phone/send/", {"phone": phone}, format="json")
        sms = SmsMessage.objects.filter(phone=phone, kind="otp").latest("created_at")
        code = re.search(r"\b(\d{6})\b", sms.body).group(1)
        return self.client.post("/api/auth/phone/verify/", {"code": code}, format="json")

    def place(self, payload=None):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post("/api/orders/", payload or self.order_payload(), format="json")

    def order_payload(self, cash="50.00", tip="0"):
        dishes = list(self.pizzeria.dishes.all()[:2])
        return {
            "restaurant_id": self.pizzeria.id,
            "items": [{"dish_id": dishes[0].id, "quantity": 2}, {"dish_id": dishes[1].id, "quantity": 1}],
            "address": "Brīvības iela 40, Rīga", "address_note": "Flat 5", "cash_given": cash, "tip": tip, **CENTER,
        }

    # --- non-functional: passwords ------------------------------------------
    def test_password_minimum_length_and_hashing(self):
        r = self.register(password="Ab1!x")
        self.assertEqual(r.status_code, 400)
        r = self.register(password="Sup3rSecret!")
        self.assertEqual(r.status_code, 201)
        user = User.objects.get(email="new@example.com")
        self.assertTrue(user.password.startswith("argon2"))
        self.assertNotIn("Sup3rSecret!", user.password)

    def test_session_login_logout(self):
        self.register()
        self.assertIn("fh_session", self.client.cookies)
        self.assertEqual(self.client.get("/api/auth/me/").json()["user"]["email"], "new@example.com")
        self.client.post("/api/auth/logout/")
        self.assertIsNone(self.client.get("/api/auth/me/").json()["user"])
        r = self.client.post("/api/auth/login/", {"email": "NEW@example.com", "password": "wrong-pass"}, format="json")
        self.assertEqual(r.status_code, 400)

    # --- functional: phone verification is required -----------------------
    def test_order_requires_verified_phone(self):
        self.register()
        r = self.client.post("/api/orders/", self.order_payload(), format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.verify_phone().status_code, 200)
        r = self.client.post("/api/orders/", self.order_payload(), format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_wrong_otp_code_rejected(self):
        self.register()
        self.client.post("/api/auth/phone/send/", {"phone": "21234567"}, format="json")
        r = self.client.post("/api/auth/phone/verify/", {"code": "000000"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertFalse(User.objects.get(email="new@example.com").phone_verified)

    # --- restaurant SMS confirmation ---------------------------------------
    def test_restaurant_sms_reply_accepts_order(self):
        self.register()
        self.verify_phone()
        order = self.place().json()
        self.assertEqual(order["status"], "pending")
        sms = SmsMessage.objects.get(order_id=order["id"], kind="order_request")
        self.assertEqual(sms.phone, self.pizzeria.phone)
        self.assertIn(order["sms_code"], sms.body)

        # A different phone cannot answer for the restaurant.
        self.client.post("/api/sms/simulator/reply/", {"phone": "+37122222222", "text": f"{order['sms_code']} YES"}, format="json")
        self.assertEqual(Order.objects.get(pk=order["id"]).status, "pending")

        # The official number can.
        self.client.post("/api/sms/simulator/reply/", {"phone": self.pizzeria.phone, "text": f"{order['sms_code']} yes"}, format="json")
        self.assertEqual(Order.objects.get(pk=order["id"]).status, "accepted")

    def test_restaurant_sms_reject_with_reason_via_webhook(self):
        self.register()
        self.verify_phone()
        order = self.client.post("/api/orders/", self.order_payload(), format="json").json()
        anon = APIClient()
        r = anon.post("/api/sms/inbound/", {"from": "20000001", "text": f"{order['sms_code']} NO out of dough"}, format="json")
        self.assertEqual(r.status_code, 403)  # missing secret
        r = anon.post("/api/sms/inbound/", {"from": "20000001", "text": f"{order['sms_code']} NO out of dough"},
                      format="json", HTTP_X_WEBHOOK_SECRET="dev-webhook-secret")
        self.assertEqual(r.status_code, 200)
        o = Order.objects.get(pk=order["id"])
        self.assertEqual((o.status, o.reject_reason), ("rejected", "out of dough"))

    def test_unanswered_order_expires(self):
        self.register()
        self.verify_phone()
        order = self.client.post("/api/orders/", self.order_payload(), format="json").json()
        Order.objects.filter(pk=order["id"]).update(created_at=timezone.now() - timedelta(minutes=11))
        self.assertEqual(self.client.get(f"/api/orders/{order['id']}/").json()["status"], "expired")

    # --- pricing -------------------------------------------------------------
    def test_cash_change_and_tip(self):
        self.register()
        self.verify_phone()
        quote = self.client.post("/api/orders/quote/", {k: v for k, v in self.order_payload().items()
                                                         if k in ("restaurant_id", "items", "lat", "lng")}, format="json").json()
        total = Decimal(quote["total"])
        r = self.client.post("/api/orders/", self.order_payload(cash=str(total - Decimal("0.01"))), format="json")
        self.assertEqual(r.status_code, 400)
        rounded = (total + Decimal("0.50")).quantize(Decimal("1"))  # e.g. round up
        tip = rounded - total
        r = self.client.post("/api/orders/", self.order_payload(cash="50.00", tip=str(tip)), format="json").json()
        self.assertEqual(Decimal(r["total"]), rounded)
        self.assertEqual(Decimal(r["change_due"]), Decimal("50.00") - rounded)
        self.assertEqual(Decimal(r["subtotal"]) + Decimal(r["delivery_fee"]) + Decimal(r["service_fee"]) + Decimal(r["tip"]),
                         Decimal(r["total"]))

    def test_bad_weather_raises_delivery_fee(self):
        payload = {k: v for k, v in self.order_payload().items() if k in ("restaurant_id", "items", "lat", "lng")}
        normal = self.client.post("/api/orders/quote/", payload, format="json").json()
        cache.clear()
        with mock.patch("pricing.services.requests.get", side_effect=fake_get_factory(weather_code=63)):
            rainy = self.client.post("/api/orders/quote/", payload, format="json").json()
        self.assertEqual(normal["surge_multiplier"], "1.00")
        self.assertEqual(rainy["surge_multiplier"], "1.25")
        self.assertEqual(rainy["surge_reasons"], ["Rain"])
        self.assertGreater(Decimal(rainy["delivery_fee"]), Decimal(normal["delivery_fee"]))

    def test_surge_is_capped(self):
        cfg = PricingSettings.load()
        w = ps.Weather(available=True, code=95, temperature_c=-15, wind_kmh=70)
        surge = ps.weather_surge(w, cfg)
        self.assertEqual(surge.multiplier, cfg.surge_cap)
        self.assertEqual(set(surge.reasons), {"Thunderstorm", "Strong wind", "Severe frost"})

    def test_far_restaurants_hidden_and_fee_grows_with_distance(self):
        data = self.client.get("/api/restaurants/", CENTER).json()
        names = [r["name"] for r in data["results"]]
        self.assertNotIn("Jūrmala Seafood", names)
        self.assertGreaterEqual(data["hidden_too_far"], 1)
        self.assertEqual(data["results"][0]["distance_source"], "osrm")
        fees = sorted((r["distance_km"], Decimal(r["delivery_fee"])) for r in data["results"])
        self.assertLessEqual(fees[0][1], fees[-1][1])

    def test_external_api_failure_falls_back(self):
        cache.clear()
        with mock.patch("pricing.services.requests.get", side_effect=ps.requests.ConnectionError("down")):
            data = self.client.get("/api/restaurants/", CENTER).json()
        self.assertTrue(data["results"])
        self.assertEqual(data["results"][0]["distance_source"], "estimate")
        self.assertFalse(data["weather"]["available"])

    # --- moderation & roles ------------------------------------------------
    def test_blocked_user_is_logged_out_immediately(self):
        self.register()
        user = User.objects.get(email="new@example.com")
        admin = APIClient()
        admin.force_login(User.objects.get(email="admin@karote.lv"))
        r = admin.post(f"/api/admin/users/{user.id}/block/", {"reason": "Abusive messages"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.client.get("/api/orders/")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.json()["code"], "blocked")
        self.assertIsNone(self.client.get("/api/auth/me/").json()["user"])
        r = self.client.post("/api/auth/login/", {"email": "new@example.com", "password": "Sup3rSecret!"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_admin_endpoints_forbidden_for_customers(self):
        self.register()
        for url in ["/api/admin/users/", "/api/admin/restaurants/", "/api/admin/orders/", "/api/admin/pricing/"]:
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_rating_only_after_delivery_and_once(self):
        self.register()
        self.verify_phone()
        order = self.client.post("/api/orders/", self.order_payload(), format="json").json()
        r = self.client.post(f"/api/orders/{order['id']}/rating/", {"stars": 5}, format="json")
        self.assertEqual(r.status_code, 400)
        Order.objects.filter(pk=order["id"]).update(status="delivered")
        self.assertEqual(self.client.post(f"/api/orders/{order['id']}/rating/", {"stars": 5, "comment": "Yum"}, format="json").status_code, 201)
        self.assertEqual(self.client.post(f"/api/orders/{order['id']}/rating/", {"stars": 1}, format="json").status_code, 400)

    def test_support_chat_and_other_users_cannot_read_order(self):
        self.register()
        self.verify_phone()
        order = self.client.post("/api/orders/", self.order_payload(), format="json").json()
        self.client.post(f"/api/orders/{order['id']}/support/", {"text": "Where is my food?"}, format="json")
        self.assertEqual(Order.objects.get(pk=order["id"]).support_status, "open")
        other = APIClient()
        other.post("/api/auth/register/", {"email": "other@example.com", "name": "O", "password": "An0therPass!"}, format="json")
        self.assertEqual(other.get(f"/api/orders/{order['id']}/").status_code, 403)

    def test_dish_search_and_favorites(self):
        res = self.client.get("/api/search/", {"q": "pizza"}).json()["results"]
        self.assertTrue(any(d["name"] == "Margherita" for d in res))
        self.register()
        self.client.post("/api/favorites/", {"restaurant_id": self.pizzeria.id}, format="json")
        favs = self.client.get("/api/favorites/").json()["results"]
        self.assertEqual([f["id"] for f in favs], [self.pizzeria.id])
