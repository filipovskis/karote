"""Clean screenshots for the report (viewport shots, toasts hidden)."""
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "report_screens")
OUT.mkdir(parents=True, exist_ok=True)
LOC = {"label": "Brīvības iela 40, Rīga", "lat": 56.9555, "lng": 24.118}
HIDE_TOASTS = "div[aria-live=polite].fixed{display:none!important}"


def ctx_for(browser, mobile=False):
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900},
        device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile,
    )
    ctx.route(re.compile(r"https://tile\.openstreetmap\.org/.*"), lambda r: r.abort())
    ctx.add_init_script(f"localStorage.setItem('karote.location', JSON.stringify({json.dumps(LOC)}));")
    return ctx


def snap(page, name, **kw):
    page.add_style_tag(content=HIDE_TOASTS)
    page.wait_for_timeout(500)
    page.screenshot(path=str(OUT / f"{name}.png"), **kw)


def login(page, email, pw):
    page.goto(BASE + "/login")
    page.fill("#email", email)
    page.fill("#password", pw)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_url(BASE + "/")


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = ctx_for(b)
    pg = ctx.new_page()
    login(pg, "demo@karote.lv", "Demo12345!")
    pg.wait_for_selector("text=Restaurants near you")
    pg.wait_for_selector("text=Bad-weather pricing")
    snap(pg, "home_desktop")
    pg.mouse.wheel(0, 640)
    snap(pg, "home_desktop_list")

    pg.goto(BASE + "/restaurants/latvian-kitchen")
    pg.wait_for_selector("text=Bad-weather pricing")
    snap(pg, "restaurant_desktop")

    pg.goto(BASE + "/search?q=soup")
    pg.wait_for_selector("text=Results for")
    snap(pg, "search_desktop")

    # Build an order
    pg.goto(BASE + "/restaurants/latvian-kitchen")
    pg.get_by_role("button", name="Add Grey Peas with Bacon to cart").click()
    pg.get_by_role("button", name="Add Potato Pancakes to cart").click()
    pg.get_by_role("button", name="Add Rye Bread Pudding to cart").click()
    pg.goto(BASE + "/checkout")
    pg.wait_for_selector("button:has-text('Round to')")
    pg.locator("button:has-text('Round to')").first.click()
    pg.fill("#cash", "30")
    pg.fill("#note", "Flat 7, code 2231")
    pg.mouse.wheel(0, 420)
    snap(pg, "checkout_desktop")
    pg.locator("button:has-text('Place order')").click()
    pg.wait_for_url(re.compile(r"/orders/\d+"))
    oid = pg.url.rstrip("/").split("/")[-1]
    pg.wait_for_selector("text=Waiting for restaurant")
    snap(pg, "order_pending")

    sim = ctx.new_page()
    sim.goto(BASE + "/sms-simulator")
    btn = sim.get_by_role("button", name=re.compile("Latvian Kitchen"))
    btn.wait_for()
    if btn.get_attribute("aria-current") != "true":
        btn.click()
    sim.wait_for_selector("text=Reply")
    sim.locator("button:has-text('YES')").click()
    sim.wait_for_selector("text=Order accepted")
    snap(sim, "sms_simulator")
    pg.wait_for_selector("text=Accepted by restaurant", timeout=10000)
    pg.fill(f"#msg-{oid}", "Hi! Could you add extra sour cream to the pancakes?")
    pg.get_by_role("button", name="Send", exact=True).click()
    pg.wait_for_selector("text=extra sour cream")
    snap(pg, "order_accepted")

    actx = ctx_for(b)
    ad = actx.new_page()
    login(ad, "admin@karote.lv", "Admin12345!")
    ad.goto(BASE + "/admin")
    ad.wait_for_selector("text=Orders today")
    snap(ad, "admin_overview")
    ad.goto(BASE + "/admin/orders")
    ad.locator(f"button:has-text('#{oid}')").click()
    ad.fill(f"#msg-{oid}", "Of course — the restaurant has been informed.")
    ad.get_by_role("button", name="Send", exact=True).click()
    ad.wait_for_selector("text=restaurant has been informed")
    snap(ad, "admin_orders")
    ad.get_by_role("button", name="Courier picked up").click()
    ad.wait_for_selector("text=Mark delivered")
    ad.get_by_role("button", name="Mark delivered").click()
    ad.wait_for_timeout(600)
    ad.goto(BASE + "/admin/users")
    ad.wait_for_selector("text=Users")
    ad.wait_for_timeout(800)
    snap(ad, "admin_users")
    ad.goto(BASE + "/admin/pricing")
    ad.wait_for_selector("text=Bad-weather multipliers")
    snap(ad, "admin_pricing")
    ad.goto(BASE + "/admin/restaurants/4")
    ad.wait_for_selector("text=Details")
    ad.mouse.wheel(0, 700)
    snap(ad, "admin_menu")

    pg.reload()
    pg.wait_for_selector("text=Rate your order")
    pg.get_by_role("button", name="5 stars").click()
    pg.fill("#comment", "Tasted like grandma's cooking!")
    pg.get_by_role("button", name="Submit rating").click()
    pg.wait_for_selector("text=You rated this order")
    snap(pg, "order_delivered")

    pg.goto(BASE + "/restaurants/latvian-kitchen")
    pg.get_by_role("button", name="Add to favourites").first.click()
    pg.wait_for_timeout(400)
    pg.goto(BASE + "/restaurants/daugava-sushi-bar")
    pg.get_by_role("button", name="Add to favourites").first.click()
    pg.wait_for_timeout(400)
    pg.goto(BASE + "/favorites")
    pg.wait_for_selector("text=Recently ordered")
    snap(pg, "favorites")
    pg.goto(BASE + "/account")
    pg.wait_for_selector("text=Phone number")
    snap(pg, "account")
    pg.evaluate("fetch('/api/auth/logout/', {method:'POST', headers:{'X-CSRFToken': document.cookie.split('; ').find(c=>c.startsWith('fh_csrftoken=')).split('=')[1]}})")
    pg.wait_for_timeout(500)
    pg.goto(BASE + "/register")
    pg.fill("#name", "Aleksandrs Filipovskis")
    pg.fill("#email", "aleksandrs@example.com")
    pg.fill("#password", "abc123")
    pg.get_by_role("button", name="Create account").click()
    pg.wait_for_selector("form [role=alert]")
    snap(pg, "register_validation")

    m = ctx_for(b, mobile=True).new_page()
    m.goto(BASE + "/")
    m.wait_for_selector("text=Restaurants near you")
    snap(m, "mobile_home")
    m.goto(BASE + "/restaurants/old-town-pizzeria")
    m.get_by_role("button", name="Add Diavola to cart").click()
    m.mouse.wheel(0, 500)
    snap(m, "mobile_restaurant")
    m.goto(BASE + "/checkout")
    m.wait_for_selector("text=Summary")
    m.mouse.wheel(0, 1250)
    snap(m, "mobile_checkout")
    b.close()
print("done", oid)
