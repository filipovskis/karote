"""End-to-end browser test of the main user journey (also produces report screenshots).

Usage: python e2e_flow.py [base_url] [screenshot_dir]
Map tiles from tile.openstreetmap.org are blocked to keep the test offline.
"""
import json
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else "screens")
SHOTS.mkdir(parents=True, exist_ok=True)
LOCATION = {"label": "Brīvības iela 40, Rīga", "lat": 56.9555, "lng": 24.118}
EMAIL = f"e2e{int(time.time())}@example.com"
errors: list[str] = []


def shot(page, name, full=False):
    page.wait_for_timeout(400)
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=full)


def new_context(browser, mobile=False):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 860},
        device_scale_factor=2 if mobile else 1,
        is_mobile=mobile,
        has_touch=mobile,
    )
    ctx.route(re.compile(r"https://tile\.openstreetmap\.org/.*"), lambda r: r.abort())
    return ctx


def watch(page, label):
    page.on("console", lambda m: m.type == "error" and "tile.openstreetmap" not in m.text and "ERR_FAILED" not in m.text and errors.append(f"[{label}] {m.text}"))
    page.on("pageerror", lambda e: errors.append(f"[{label}] pageerror {e}"))


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # ---------------------------------------------------------------- customer
    ctx = new_context(browser)
    page = ctx.new_page()
    watch(page, "customer")
    t0 = time.time()
    page.goto(BASE + "/")
    page.wait_for_selector("text=All restaurants")
    print(f"home loaded in {time.time() - t0:.2f}s")
    shot(page, "01_home_no_address")

    # Address picker: open, click on the map (reverse geocoding falls back to coordinates offline)
    page.get_by_role("button", name="Set delivery address").click()
    page.wait_for_selector(".leaflet-container")
    shot(page, "02_address_picker")
    page.locator(".leaflet-container").click(position={"x": 300, "y": 150})
    page.wait_for_timeout(800)
    page.get_by_role("button", name="Confirm address").click()
    # Use a known point for deterministic pricing
    page.evaluate(f"localStorage.setItem('karote.location', JSON.stringify({json.dumps(LOCATION)}))")
    page.reload()
    page.wait_for_selector("text=Restaurants near you")
    page.wait_for_selector("text=too far from your address")
    shot(page, "03_home_with_address", full=True)

    # Search
    page.fill("#dish-search", "chicken")
    page.keyboard.press("Enter")
    page.wait_for_selector("text=Results for")
    shot(page, "04_search")

    # Restaurant page & cart
    t0 = time.time()
    page.goto(BASE + "/restaurants/old-town-pizzeria")
    page.wait_for_selector("h1:has-text('Old Town Pizzeria')")
    print(f"menu loaded in {time.time() - t0:.2f}s")
    page.get_by_role("button", name="Add Margherita to cart").click()
    page.get_by_role("button", name="Add Margherita to cart").click()
    page.get_by_role("button", name="Add Lemonade to cart").click()
    page.wait_for_selector("text=Go to checkout")
    shot(page, "05_restaurant_menu")

    # Register
    page.goto(BASE + "/register?next=/checkout")
    page.fill("#name", "Test Customer")
    page.fill("#email", EMAIL)
    page.fill("#password", "short")
    page.get_by_role("button", name="Create account").click()
    expect(page.locator("form [role=alert]")).to_contain_text("at least 8")
    page.fill("#password", "Riga-Spoon-2026")
    page.get_by_role("button", name="Create account").click()
    page.wait_for_url(re.compile(r"/account"))

    # Phone verification via SMS simulator API
    page.fill("#phone", "21234567")
    page.get_by_role("button", name="Send code").click()
    page.wait_for_selector("#otp")
    msgs = page.request.get(BASE + "/api/sms/simulator/messages/?phone=%2B37121234567").json()["results"]
    code = re.search(r"\b(\d{6})\b", msgs[-1]["body"]).group(1)
    page.fill("#otp", code)
    page.get_by_role("button", name="Confirm").click()
    page.wait_for_url(re.compile(r"/checkout"))

    # Checkout: round up tip, pay with a €50 note
    page.wait_for_selector("text=Summary")
    page.wait_for_selector("button:has-text('Round to')")
    page.locator("button:has-text('Round to')").first.click()
    page.fill("#cash", "50")
    page.fill("#note", "Flat 12, door code 4512")
    page.wait_for_timeout(300)
    shot(page, "06_checkout", full=True)
    page.locator("button:has-text('Place order')").click()
    page.wait_for_url(re.compile(r"/orders/\d+"))
    order_id = int(page.url.rstrip("/").split("/")[-1])
    page.wait_for_selector("text=Waiting for restaurant")
    shot(page, "07_order_pending")

    # ------------------------------------------------- restaurant replies by SMS
    sim = ctx.new_page()
    watch(sim, "sms")
    sim.goto(BASE + "/sms-simulator")
    btn = sim.get_by_role("button", name=re.compile("Old Town Pizzeria"))
    btn.wait_for()
    if btn.get_attribute("aria-current") != "true":
        btn.click()
    sim.wait_for_selector("text=Reply")
    shot(sim, "08_sms_simulator_request")
    sim.locator("button:has-text('YES')").click()
    sim.wait_for_selector("text=Order accepted")
    shot(sim, "09_sms_simulator_reply")

    page.wait_for_selector("text=Accepted by restaurant", timeout=10000)
    shot(page, "10_order_accepted")

    # Support message
    page.fill(f"#msg-{order_id}", "Could you please bring extra napkins?")
    page.get_by_role("button", name="Send", exact=True).click()
    page.wait_for_selector("text=extra napkins")

    # ----------------------------------------------------------------- admin
    actx = new_context(browser)
    admin = actx.new_page()
    watch(admin, "admin")
    admin.goto(BASE + "/login?next=/admin")
    admin.fill("#email", "admin@karote.lv")
    admin.fill("#password", "Admin12345!")
    admin.get_by_role("button", name="Log in").click()
    admin.wait_for_selector("text=Orders today")
    shot(admin, "11_admin_overview")
    admin.goto(BASE + "/admin/orders")
    admin.locator(f"button:has-text('#{order_id}')").click()
    admin.fill(f"#msg-{order_id}", "Sure, napkins are on the way!")
    admin.get_by_role("button", name="Send", exact=True).click()
    admin.wait_for_selector("text=napkins are on the way")
    shot(admin, "12_admin_orders_support")
    admin.get_by_role("button", name="Courier picked up").click()
    admin.wait_for_selector("text=Mark delivered")
    admin.get_by_role("button", name="Mark delivered").click()
    admin.wait_for_timeout(800)

    admin.goto(BASE + "/admin/restaurants/1")
    admin.wait_for_selector("text=Menu")
    shot(admin, "13_admin_restaurant_edit")
    admin.goto(BASE + "/admin/pricing")
    admin.wait_for_selector("text=Bad-weather multipliers")
    shot(admin, "14_admin_pricing")

    # Customer rates the delivered order
    page.reload()
    page.wait_for_selector("text=Rate your order")
    page.get_by_role("button", name="5 stars").click()
    page.fill("#comment", "Hot pizza, fast courier.")
    page.get_by_role("button", name="Submit rating").click()
    page.wait_for_selector("text=You rated this order")
    shot(page, "15_order_delivered_rated", full=True)

    # Favourites
    page.goto(BASE + "/restaurants/latvian-kitchen")
    page.get_by_role("button", name="Add to favourites").first.click()
    page.wait_for_timeout(500)
    page.goto(BASE + "/favorites")
    page.wait_for_selector("text=Latvian Kitchen")
    page.wait_for_selector("text=Recently ordered")
    shot(page, "16_favorites")

    # Admin blocks the customer -> next request logs them out
    admin.goto(BASE + "/admin/users")
    admin.fill("#uq", EMAIL)
    admin.wait_for_selector(f"text={EMAIL}")
    admin.once("dialog", lambda d: d.accept("Abusive messages to couriers"))
    admin.get_by_role("button", name="Block").click()
    admin.wait_for_selector("text=Blocked: Abusive")
    shot(admin, "17_admin_users_blocked")
    page.goto(BASE + "/orders")
    page.wait_for_url(re.compile(r"/login"), timeout=10000)
    print("blocked user redirected to", page.url)

    # ---------------------------------------------------------------- mobile
    mctx = new_context(browser, mobile=True)
    m = mctx.new_page()
    watch(m, "mobile")
    m.goto(BASE + "/")
    m.evaluate(f"localStorage.setItem('karote.location', JSON.stringify({json.dumps(LOCATION)}))")
    m.reload()
    m.wait_for_selector("text=Restaurants near you")
    shot(m, "18_mobile_home")
    m.goto(BASE + "/restaurants/daugava-sushi-bar")
    m.get_by_role("button", name="Add Philadelphia Roll to cart").click()
    m.wait_for_selector("text=View cart")
    shot(m, "19_mobile_restaurant")
    m.goto(BASE + "/checkout")
    m.wait_for_selector("text=Summary")
    shot(m, "20_mobile_checkout")

    browser.close()

print("ORDER", order_id)
print("CONSOLE ERRORS:", len(errors))
for e in errors[:20]:
    print("  ", e)
