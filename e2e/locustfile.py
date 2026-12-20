"""Load test for the non-functional requirements.

100 simulated customers browse at the same time: open the home page (SSR),
load restaurants for their address, open a restaurant page and its menu,
search dishes and request a price quote.

  locust -f locustfile.py --headless -u 100 -r 20 -t 2m --host http://localhost:3000 --csv results
"""
import random

from locust import HttpUser, between, task

SLUGS = [
    "old-town-pizzeria", "daugava-sushi-bar", "burger-brothers-agenskalns", "latvian-kitchen", "green-bowl",
    "spice-route", "pho-saigon", "purvciems-kebab-house", "mezaparks-grill", "sweet-corner-bakery",
]
QUERIES = ["pizza", "chicken", "soup", "vegan", "roll", "burger"]


class Customer(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        # Different addresses around central Riga
        self.lat = 56.95 + random.uniform(-0.02, 0.02)
        self.lng = 24.11 + random.uniform(-0.03, 0.03)

    @task(3)
    def home_page(self):
        self.client.get("/", name="page: home (SSR)")

    @task(4)
    def restaurant_list(self):
        self.client.get(f"/api/restaurants/?lat={self.lat:.5f}&lng={self.lng:.5f}", name="api: restaurant list for address")

    @task(4)
    def restaurant_page(self):
        self.client.get(f"/restaurants/{random.choice(SLUGS)}", name="page: restaurant + menu (SSR)")

    @task(3)
    def menu_api(self):
        self.client.get(f"/api/restaurants/{random.choice(SLUGS)}/?lat={self.lat:.5f}&lng={self.lng:.5f}", name="api: restaurant menu")

    @task(2)
    def search(self):
        self.client.get(f"/api/search/?q={random.choice(QUERIES)}", name="api: dish search")

    @task(1)
    def quote(self):
        # Restaurant 1 (Old Town Pizzeria) owns dishes 1-8 in the demo data.
        items = [{"dish_id": d, "quantity": random.randint(1, 3)} for d in random.sample(range(1, 9), 2)]
        self.client.post("/api/orders/quote/", json={"restaurant_id": 1, "items": items, "lat": self.lat, "lng": self.lng}, name="api: price quote")
