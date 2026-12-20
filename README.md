# Karote — food delivery aggregator for Riga

Coursework project for *Web Development and User Experience* (TSI). Karote is a Bolt Food–style
marketplace: customers order from many restaurants in one app, the delivery price depends on
road distance and on the current weather, restaurants confirm orders by replying to an SMS, and
payment is cash on delivery with change and tip calculation.

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, server-side rendering), React 19, TypeScript, Tailwind CSS 4, Leaflet |
| Backend | Python 3.13, Django 6.1, Django REST Framework |
| Database | MySQL 8 / MariaDB 10.6+ (driver: PyMySQL) |
| Sessions | Django server-side sessions in the database, HttpOnly cookie, CSRF tokens |
| External APIs (called by the backend) | OpenStreetMap Nominatim (addresses), OSRM (road distance), Open-Meteo (weather) |
| SMS | Provider interface + simulator (`/sms-simulator`) |

## Features

**Customers:** restaurant list for the chosen address (too-distant restaurants hidden), delivery
price and time per restaurant, weather surcharge banner, restaurant page with menu and map, dish
search across all restaurants, cart, checkout with price breakdown, cash payment with change
calculation, rounding up as a tip, phone verification by SMS code, live order status, support chat
on an order, rating after delivery, favourites, "order again" / recently ordered.

**Restaurants:** receive every order as an SMS on their official number and reply `1234 YES` or
`1234 NO [reason]`. Only the official number can answer, and unanswered orders expire after 10 minutes.

**Administrators:** create and edit restaurants (map location picker) and menus, see all orders
and move them through *on the way → delivered*, answer support chats, block and unblock users (a
blocked user is logged out on their next request), and edit all tariff parameters.

## Run locally (without Docker)

Requirements: Python 3.12+, Node.js 20+, MySQL 8 or MariaDB.

```sql
-- in the MySQL console
CREATE DATABASE karote CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'karote'@'localhost' IDENTIFIED BY 'karote';
GRANT ALL ON karote.* TO 'karote'@'localhost';
GRANT ALL ON test_karote.* TO 'karote'@'localhost';   -- for the test suite
```

```bash
# Backend — terminal 1
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # optional (macOS/Linux: cp)
python manage.py migrate
python manage.py seed_demo        # 11 demo restaurants in Riga, demo users and orders
python manage.py runserver 8000

# Frontend — terminal 2
cd frontend
npm install
npm run dev                       # or: npm run build && npm start
```

Open <http://localhost:3000>.

| Account | E-mail | Password |
|---|---|---|
| Administrator | admin@karote.lv | Admin12345! |
| Customer (phone already verified) | demo@karote.lv | Demo12345! |

## Run with Docker (optional)

```bash
docker compose up --build
```

This starts MySQL, the Django backend (migrations and demo data run automatically) and the Next.js
frontend on <http://localhost:3000>.

## Demo script

1. Open the home page and click **Set delivery address**. Pick a point on the map. The list now shows distance, delivery fee and ETA, and distant restaurants (Jūrmala) are hidden.
2. Open a restaurant, add dishes, then go to **Checkout**.
3. Register or log in, then confirm your phone. The code is shown on **/sms-simulator**.
4. Choose a tip ("Round to €…"), enter the cash amount and place the order. The status is *Waiting for restaurant*.
5. On **/sms-simulator**, select the restaurant and press **Reply "1234 YES"**. The order page switches to *Accepted* without a reload.
6. As admin (**/admin/orders**), mark the order *Courier picked up* and then *Delivered*. Then rate the order as the customer.
7. To demonstrate bad-weather pricing offline, run `python e2e/mock_services.py 8099 63` (63 = rain) and start the backend with `OPEN_METEO_URL=http://127.0.0.1:8099/v1/forecast`. Delivery fees get ×1.25 and the banner explains why.

## Tests

```bash
cd backend && python manage.py test orders          # 17 API tests (business rules, security)
python e2e/e2e_flow.py http://localhost:3000 screens # browser end-to-end journey (Playwright)
locust -f e2e/locustfile.py --headless -u 100 -r 20 -t 2m --host http://localhost:3000
```

## Project structure

```
backend/
  config/        settings, URLs (all API under /api/)
  accounts/      user model, login/registration, phone verification, blocking
  restaurants/   restaurants, menu categories, dishes, favourites, search, admin API
  orders/        orders, items, ratings, support chat, pricing of carts
  pricing/       tariff settings, Nominatim / OSRM / Open-Meteo integration
  sms/           SMS log, provider interface, inbound webhook, simulator API
frontend/
  src/app/       pages (App Router): /, /restaurants/[slug], /search, /checkout, /orders, /admin …
  src/components UI components, client state (cart, address, session)
e2e/             Playwright journey, Locust load test, local stand-ins for external APIs
```

## Notes on external services

The public Nominatim and OSRM servers are free for light use. Identify the app with
`EXTERNAL_USER_AGENT` (include an e-mail address) and do not use them for production traffic.
Open-Meteo is free for non-commercial use, and the attribution "Weather data by Open-Meteo.com"
is shown next to weather information. All three calls are cached on the server, and if a service
is unavailable the app falls back to a straight-line distance estimate and applies no surcharge.
