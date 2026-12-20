"""Local stand-in for Open-Meteo, OSRM and Nominatim (same URL paths and JSON shapes).

Used for offline testing and for demonstrating the bad-weather surcharge on
demand. Start:  python mock_services.py [port] [weather_code]
then run Django with
  OPEN_METEO_URL=http://127.0.0.1:8099/v1/forecast OSRM_URL=http://127.0.0.1:8099 NOMINATIM_URL=http://127.0.0.1:8099
"""
import json
import math
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
WEATHER_CODE = int(sys.argv[2]) if len(sys.argv) > 2 else 63  # 63 = moderate rain


def haversine(lat1, lng1, lat2, lng2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(a))


class Handler(BaseHTTPRequestHandler):
    def _json(self, payload, status=200):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass

    def do_GET(self):
        url = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        if url.path == "/v1/forecast":
            return self._json({
                "latitude": float(q["latitude"]), "longitude": float(q["longitude"]),
                "current_units": {"temperature_2m": "°C", "wind_speed_10m": "km/h", "precipitation": "mm"},
                "current": {"time": "2026-12-19T22:00", "temperature_2m": 3.4, "precipitation": 1.6,
                            "weather_code": WEATHER_CODE, "wind_speed_10m": 24.0},
            })
        if url.path.startswith("/table/v1/driving/"):
            coords = [tuple(map(float, c.split(","))) for c in url.path.rsplit("/", 1)[1].split(";")]
            o_lng, o_lat = coords[0]
            dist = [[round(haversine(lat, lng, o_lat, o_lng) * 1.32, 1)] for lng, lat in coords]
            dur = [[round(d[0] / 6.5, 1)] for d in dist]  # ~23 km/h city driving
            return self._json({"code": "Ok", "distances": dist, "durations": dur})
        if url.path == "/search":
            text = q.get("q", "")
            return self._json([{"display_name": f"{text}, Centrs, Rīga, LV-1010, Latvija", "lat": "56.955500", "lon": "24.118000"}])
        if url.path == "/reverse":
            return self._json({"display_name": "Brīvības iela 40, Rīga", "address": {"road": "Brīvības iela", "house_number": "40", "city": "Rīga"}})
        self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    print(f"mock services on :{PORT}, weather code {WEATHER_CODE}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
