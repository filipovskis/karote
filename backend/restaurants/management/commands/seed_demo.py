"""python manage.py seed_demo — fills the database with demo data (fictional restaurants in Riga)."""
import random
from datetime import time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from orders.models import Order, OrderItem, Rating
from pricing.models import PricingSettings
from restaurants.models import Dish, MenuCategory, Restaurant

H24 = (time(0, 0), time(0, 0))

RESTAURANTS = [
    {
        "name": "Old Town Pizzeria", "cuisine": "Italian", "emoji": "🍕", "phone": "+37120000001",
        "address": "Kaļķu iela 10, Rīga", "lat": "56.949000", "lng": "24.110500", "hours": (time(10, 0), time(2, 0)),
        "description": "Wood-fired Neapolitan pizza and fresh pasta in the heart of Old Riga.",
        "menu": {
            "Pizza": [
                ("Margherita", "San Marzano tomatoes, fior di latte, basil", "9.50", "v"),
                ("Diavola", "Spicy salami, mozzarella, chilli oil", "11.90", "s"),
                ("Quattro Formaggi", "Mozzarella, gorgonzola, parmesan, fontina", "12.50", "v"),
                ("Prosciutto e Funghi", "Ham, champignons, mozzarella", "11.50", ""),
            ],
            "Pasta": [
                ("Spaghetti Carbonara", "Guanciale, egg yolk, pecorino", "10.90", ""),
                ("Penne Arrabbiata", "Tomato sauce with garlic and chilli", "8.90", "vs"),
            ],
            "Drinks": [("San Pellegrino 0.5 l", "Sparkling mineral water", "2.20", "v"), ("Lemonade", "Homemade lemon & mint", "3.00", "v")],
        },
    },
    {
        "name": "Daugava Sushi Bar", "cuisine": "Japanese", "emoji": "🍣", "phone": "+37120000002",
        "address": "Krišjāņa Valdemāra iela 21, Rīga", "lat": "56.956000", "lng": "24.112000", "hours": (time(11, 0), time(23, 30)),
        "description": "Classic and fusion rolls prepared to order.",
        "menu": {
            "Rolls": [
                ("Philadelphia Roll", "Salmon, cream cheese, cucumber (8 pcs)", "11.50", ""),
                ("California Roll", "Crab, avocado, tobiko (8 pcs)", "9.90", ""),
                ("Spicy Tuna Roll", "Tuna, spicy mayo, spring onion (8 pcs)", "12.40", "s"),
                ("Avocado Maki", "Avocado and sesame (6 pcs)", "5.90", "v"),
            ],
            "Hot dishes": [
                ("Chicken Teriyaki", "Grilled chicken, teriyaki glaze, rice", "10.50", ""),
                ("Miso Soup", "Tofu, wakame, spring onion", "3.90", "v"),
            ],
        },
    },
    {
        "name": "Burger Brothers Āgenskalns", "cuisine": "Burgers", "emoji": "🍔", "phone": "+37120000003",
        "address": "Nometņu iela 30, Rīga", "lat": "56.943500", "lng": "24.076000", "hours": H24,
        "description": "Smash burgers, crispy fries and thick milkshakes — open 24/7.",
        "menu": {
            "Burgers": [
                ("Classic Smash", "Double beef patty, cheddar, pickles, house sauce", "9.90", ""),
                ("Bacon BBQ", "Beef, bacon, onion rings, BBQ sauce", "11.40", ""),
                ("Hot Chick", "Crispy chicken, jalapeños, sriracha mayo", "10.20", "s"),
                ("Garden Burger", "Plant-based patty, lettuce, tomato, vegan mayo", "10.50", "v"),
            ],
            "Sides": [("Fries", "Skin-on, sea salt", "3.50", "v"), ("Sweet Potato Fries", "With chipotle dip", "4.50", "vs")],
            "Shakes": [("Vanilla Shake", "Madagascar vanilla", "4.90", "v"), ("Chocolate Shake", "Belgian chocolate", "4.90", "v")],
        },
    },
    {
        "name": "Latvian Kitchen", "cuisine": "Latvian", "emoji": "🥟", "phone": "+37120000004",
        "address": "Brīvības iela 75, Rīga", "lat": "56.958500", "lng": "24.126000", "hours": (time(9, 0), time(3, 0)),
        "description": "Home-style Latvian food: grey peas, potato pancakes and rye bread pudding.",
        "menu": {
            "Mains": [
                ("Grey Peas with Bacon", "Traditional pelēkie zirņi with fried bacon and onion", "7.90", ""),
                ("Potato Pancakes", "With sour cream and lingonberry jam", "6.90", "v"),
                ("Pork Chop with Sauerkraut", "Karbonāde, stewed sauerkraut, potatoes", "11.90", ""),
                ("Cold Beet Soup", "Aukstā zupa with kefir, egg and dill", "5.50", "v"),
            ],
            "Desserts": [("Rye Bread Pudding", "Rupjmaizes kārtojums with whipped cream", "4.90", "v")],
        },
    },
    {
        "name": "Green Bowl", "cuisine": "Vegan", "emoji": "🥗", "phone": "+37120000005",
        "address": "Tērbatas iela 40, Rīga", "lat": "56.957500", "lng": "24.130500", "hours": (time(8, 0), time(22, 30)),
        "description": "Colourful plant-based bowls, wraps and smoothies.",
        "menu": {
            "Bowls": [
                ("Buddha Bowl", "Quinoa, roasted chickpeas, avocado, tahini", "10.90", "v"),
                ("Teriyaki Tofu Bowl", "Rice, tofu, edamame, pickled ginger", "10.50", "v"),
                ("Falafel Wrap", "Falafel, hummus, pickled red onion", "8.40", "v"),
            ],
            "Smoothies": [("Green Detox", "Spinach, apple, banana, ginger", "4.90", "v"), ("Berry Blast", "Mixed berries, oat milk", "4.90", "v")],
        },
    },
    {
        "name": "Spice Route", "cuisine": "Indian", "emoji": "🍛", "phone": "+37120000006",
        "address": "Maskavas iela 50, Rīga", "lat": "56.942000", "lng": "24.130000", "hours": (time(11, 0), time(23, 59)),
        "description": "North Indian curries from the tandoor with freshly baked naan.",
        "menu": {
            "Curries": [
                ("Butter Chicken", "Creamy tomato sauce, basmati rice", "11.90", ""),
                ("Chicken Vindaloo", "Hot Goan curry", "11.90", "s"),
                ("Palak Paneer", "Spinach and cottage cheese", "10.40", "v"),
                ("Chana Masala", "Chickpea curry", "8.90", "vs"),
            ],
            "Breads": [("Garlic Naan", "From the tandoor", "2.90", "v"), ("Cheese Naan", "Stuffed with cheese", "3.50", "v")],
        },
    },
    {
        "name": "Pho Saigon", "cuisine": "Vietnamese", "emoji": "🍜", "phone": "+37120000007",
        "address": "Ģertrūdes iela 60, Rīga", "lat": "56.958000", "lng": "24.139000", "hours": (time(11, 0), time(22, 30)),
        "description": "Slow-simmered pho, crispy spring rolls and banh mi.",
        "menu": {
            "Soups": [("Pho Bo", "Beef noodle soup, 12-hour broth", "10.90", ""), ("Pho Ga", "Chicken noodle soup", "9.90", "")],
            "Street food": [
                ("Banh Mi", "Baguette with pork, pickled carrot, coriander", "7.50", ""),
                ("Spring Rolls", "Fried, with nuoc cham (4 pcs)", "5.90", ""),
                ("Tofu Bun", "Rice noodles, tofu, herbs, peanuts", "9.40", "v"),
            ],
        },
    },
    {
        "name": "Purvciems Kebab House", "cuisine": "Turkish", "emoji": "🥙", "phone": "+37120000008",
        "address": "Dzelzavas iela 70, Rīga", "lat": "56.962000", "lng": "24.188000", "hours": H24,
        "description": "Döner, lahmacun and grilled meats — open around the clock.",
        "menu": {
            "Kebabs": [
                ("Chicken Döner Wrap", "Garlic sauce, salad", "6.90", ""),
                ("Beef Döner Plate", "With rice, salad and fries", "9.90", ""),
                ("Falafel Döner", "Vegetarian wrap", "6.50", "v"),
                ("Lahmacun", "Turkish flatbread with spiced minced meat", "5.90", "s"),
            ],
        },
    },
    {
        "name": "Mežaparks Grill", "cuisine": "BBQ", "emoji": "🍖", "phone": "+37120000009",
        "address": "Ezermalas iela 6, Rīga", "lat": "56.995000", "lng": "24.140000", "hours": (time(12, 0), time(23, 0)),
        "description": "Smoked ribs, shashlik and grilled vegetables by the lake.",
        "menu": {
            "Grill": [
                ("Pork Ribs", "Slow-smoked, BBQ glaze (500 g)", "14.90", ""),
                ("Pork Shashlik", "Marinated pork skewers with onion", "12.50", ""),
                ("Grilled Vegetables", "Seasonal vegetables with herb oil", "7.90", "v"),
            ],
        },
    },
    {
        "name": "Sweet Corner Bakery", "cuisine": "Desserts", "emoji": "🧁", "phone": "+37120000010",
        "address": "Elizabetes iela 20, Rīga", "lat": "56.953500", "lng": "24.111500", "hours": (time(8, 0), time(20, 0)),
        "description": "Cakes, pastries and specialty coffee.",
        "menu": {
            "Cakes": [("Honey Cake", "Layered medovik", "4.50", "v"), ("Cheesecake", "New York style", "4.90", "v")],
            "Pastries": [("Cinnamon Roll", "With cream cheese glaze", "3.20", "v"), ("Croissant", "Butter croissant", "2.40", "v")],
            "Coffee": [("Cappuccino", "Double shot", "3.30", "v"), ("Flat White", "Double ristretto", "3.50", "v")],
        },
    },
    {
        "name": "Jūrmala Seafood", "cuisine": "Seafood", "emoji": "🦐", "phone": "+37120000011",
        "address": "Jomas iela 50, Jūrmala", "lat": "56.968000", "lng": "23.770000", "hours": (time(12, 0), time(23, 0)),
        "description": "Baltic fish and seafood platters on the seaside — delivers within Jūrmala.",
        "menu": {
            "Seafood": [
                ("Grilled Salmon", "With dill potatoes", "15.90", ""),
                ("Fish & Chips", "Baltic cod, tartare sauce", "12.90", ""),
                ("Shrimp Pasta", "Garlic shrimp, linguine", "13.50", ""),
            ],
        },
    },
]

REVIEWS = [
    (5, "Hot and fast, courier was very polite."),
    (4, "Tasty, but delivery took a bit longer."),
    (5, "Best in Riga!"),
    (3, "OK, portion could be bigger."),
    (4, "Good value for money."),
]


class Command(BaseCommand):
    help = "Create demo restaurants, menus, users and a few past orders."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing demo data first")

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["reset"]:
            Order.objects.all().delete()
            Restaurant.objects.all().delete()
        PricingSettings.load()

        admin, created = User.objects.get_or_create(email="admin@karote.lv", defaults={"name": "Karote Admin"})
        if created:
            admin.set_password("Admin12345!")
        admin.role, admin.is_staff, admin.is_superuser = User.Role.ADMIN, True, True
        admin.phone, admin.phone_verified = "+37129000000", True
        admin.save()

        demo, created = User.objects.get_or_create(email="demo@karote.lv", defaults={"name": "Aleksandrs Filipovskis"})
        if created:
            demo.set_password("Demo12345!")
        demo.phone, demo.phone_verified = "+37129999999", True
        demo.address, demo.lat, demo.lng = "Brīvības iela 40, Rīga", Decimal("56.955500"), Decimal("24.118000")
        demo.save()

        reviewers = []
        for i, name in enumerate(["Jānis Ozols", "Marta Kalniņa", "Pēteris Liepa"], start=1):
            u, created = User.objects.get_or_create(email=f"customer{i}@karote.lv", defaults={"name": name})
            if created:
                u.set_password("Customer12345!")
                u.phone, u.phone_verified = f"+3712911111{i}", True
                u.save()
            reviewers.append(u)

        restaurants = []
        for spec in RESTAURANTS:
            r, _ = Restaurant.objects.update_or_create(
                name=spec["name"],
                defaults={
                    "cuisine": spec["cuisine"], "emoji": spec["emoji"], "phone": spec["phone"],
                    "address": spec["address"], "lat": Decimal(spec["lat"]), "lng": Decimal(spec["lng"]),
                    "description": spec["description"], "open_time": spec["hours"][0], "close_time": spec["hours"][1],
                    "delivery_radius_km": Decimal("8") if spec["cuisine"] != "Seafood" else Decimal("6"),
                    "prep_minutes": random.Random(spec["name"]).choice([15, 20, 25]), "created_by": admin,
                },
            )
            if not r.categories.exists():
                for pos, (cat_name, dishes) in enumerate(spec["menu"].items()):
                    cat = MenuCategory.objects.create(restaurant=r, name=cat_name, position=pos)
                    for dpos, (dname, desc, price, flags) in enumerate(dishes):
                        Dish.objects.create(
                            restaurant=r, category=cat, name=dname, description=desc, price=Decimal(price),
                            is_vegetarian="v" in flags, is_spicy="s" in flags, position=dpos,
                        )
            restaurants.append(r)

        if not Order.objects.exists():
            rng = random.Random(42)
            now = timezone.now()
            history = [(demo, restaurants[0], 3), (demo, restaurants[3], 6), (demo, restaurants[2], 12)]
            for idx, r in enumerate(restaurants[:9]):
                for j, u in enumerate(reviewers):
                    if (idx + j) % 3 != 2:
                        history.append((u, r, 2 + idx + j))
            for k, (user, r, days_ago) in enumerate(history):
                dishes = list(r.dishes.all())
                picked = rng.sample(dishes, k=min(2, len(dishes)))
                subtotal = sum((d.price for d in picked), Decimal("0"))
                delivery, service = Decimal("2.99"), Decimal("0.75")
                total = subtotal + delivery + service
                created = now - timedelta(days=days_ago, hours=rng.randint(1, 8))
                order = Order.objects.create(
                    user=user, restaurant=r, status=Order.Status.DELIVERED, sms_code=f"{1000 + k}",
                    address=user.address or "Brīvības iela 40, Rīga", lat=Decimal("56.955500"), lng=Decimal("24.118000"),
                    customer_phone=user.phone, distance_km=Decimal("3.20"), eta_minutes=35, subtotal=subtotal,
                    base_delivery_fee=delivery, delivery_fee=delivery, service_fee=service, total=total,
                    cash_given=total.quantize(Decimal("1")) + 5, change_due=total.quantize(Decimal("1")) + 5 - total,
                    weather_summary="Overcast, 2°C", responded_at=created + timedelta(minutes=2),
                    delivered_at=created + timedelta(minutes=40),
                )
                Order.objects.filter(pk=order.pk).update(created_at=created)
                for d in picked:
                    OrderItem.objects.create(order=order, dish=d, name=d.name, unit_price=d.price, quantity=1, line_total=d.price)
                if user is not demo or k == 1:
                    stars, comment = REVIEWS[k % len(REVIEWS)] if user is not demo else (5, "Great as always")
                    Rating.objects.create(order=order, stars=stars, comment=comment)

        self.stdout.write(self.style.SUCCESS(
            f"Demo data ready: {Restaurant.objects.count()} restaurants, {Dish.objects.count()} dishes, "
            f"{Order.objects.count()} orders.\n  admin: admin@karote.lv / Admin12345!\n  customer: demo@karote.lv / Demo12345!"
        ))
