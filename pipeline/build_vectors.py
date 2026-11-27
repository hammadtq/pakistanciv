"""Vector layers in map space: rivers, lakes, roads, railways, airports, ports, landmarks, context labels.

Usage: python build_vectors.py <raw_dir> <out_dir>     -> <out_dir>/_vectors.json
Coordinates are integers in units of 0.1 km (map space, see common.py).
"""
import sys, os, json, csv, urllib.request, urllib.parse
import numpy as np
import shapefile
from shapely.geometry import shape, box, LineString, MultiLineString, Polygon, MultiPolygon
from shapely.ops import transform
from common import *

RAW, OUT = sys.argv[1], sys.argv[2]
NE = RAW + "/ne/"
BBOX = box(56, 18, 85, 41)
W, H = COLS * HEX_W, ROWS * ROW_H
FRAME = box(-20, -20, W + 20, H + 20)


def read(n):
    r = shapefile.Reader(NE + n + "/" + n + ".shp")
    f = [x[0] for x in r.fields[1:]]
    for sr in r.iterShapeRecords():
        if sr.shape.shapeType == 0:
            continue
        b = sr.shape.bbox if hasattr(sr.shape, "bbox") else None
        if b and (b[2] < 56 or b[0] > 85 or b[3] < 18 or b[1] > 41):
            continue
        yield dict(zip(f, sr.record)), shape(sr.shape.__geo_interface__)


def proj(g):
    g = g.intersection(BBOX)
    if g.is_empty:
        return g
    g = transform(lambda x, y, z=None: to_map(np.asarray(x), np.asarray(y)), g)
    return g.intersection(FRAME)


def lines(g, tol):
    g = g.simplify(tol)
    parts = [g] if isinstance(g, LineString) else list(getattr(g, "geoms", []))
    out = []
    for p in parts:
        if isinstance(p, LineString) and len(p.coords) >= 2:
            out.append([int(round(v * 10)) for xy in p.coords for v in xy[:2]])
    return out


def rings(g, tol):
    g = g.simplify(tol)
    parts = [g] if isinstance(g, Polygon) else list(getattr(g, "geoms", []))
    return [[int(round(v * 10)) for xy in p.exterior.coords for v in xy[:2]] for p in parts if isinstance(p, Polygon) and p.area > 2]


V = {}
V["rivers"] = [dict(n=d.get("name") or "", r=int(d.get("scalerank") or 9), p=p)
               for d, g in read("ne_10m_rivers_lake_centerlines") for p in lines(proj(g), 0.6)]
V["lakes"] = [dict(n=d.get("name") or "", p=p) for d, g in read("ne_10m_lakes") for p in rings(proj(g), 0.5)]
V["roads"] = [dict(t=0 if "Major" in str(d.get("type")) else 1 if "Secondary" in str(d.get("type")) else 2, p=p)
              for d, g in read("ne_10m_roads") if str(d.get("type")) not in ("Ferry Route", "Unknown") for p in lines(proj(g), 0.8)]
V["rails"] = [dict(p=p) for d, g in read("ne_10m_railroads") for p in lines(proj(g), 0.8)]

def pt(lon, lat):
    x, y = to_map(lon, lat)
    return [int(round(float(x) * 10)), int(round(float(y) * 10))]


# ---- OpenStreetMap roads and railways inside Pakistan (fetch_extra.py), replacing the coarse Natural Earth ones there
from shapely.ops import linemerge, unary_union


def osm(name, tol):
    path = RAW + "/osm/" + name + ".json"
    if not os.path.exists(path):
        return None
    ls = []
    for e in json.load(open(path))["elements"]:
        g = e.get("geometry") or []
        if len(g) >= 2:
            x, y = to_map(np.array([q["lon"] for q in g]), np.array([q["lat"] for q in g]))
            ls.append(LineString(list(zip(x.tolist(), y.tolist()))))
    m = linemerge(unary_union(MultiLineString(ls).simplify(tol / 3))).intersection(FRAME)
    out = lines(m, tol)
    print("  osm", name, len(ls), "ways ->", len(out), "lines", sum(len(o) for o in out) // 2, "points")
    return out


osm_roads = [(t, osm(n, tol)) for t, n, tol in ((0, "motorway", 0.25), (1, "trunk", 0.3), (2, "primary", 0.35))]
if all(r is not None for _, r in osm_roads):
    V["roads"] = [dict(t=t, p=p) for t, r in osm_roads for p in r]
    V["roadSrc"] = "osm"
r = osm("rail", 0.3)
if r is not None:
    V["rails"] = [dict(p=p) for p in r]
    V["railSrc"] = "osm"

# ---- power plants: WRI Global Power Plant Database v1.3 (2021)
pp = RAW + "/wri/global_power_plant_database.csv"
V["plants"] = []
# Corrections to the source, each stated in the app's sources sheet. Kot Addu is a gas and oil fired thermal plant; the database lists it as hydro.
PLANT_FUEL_FIX = {"Kot Addu Power Company ltd.": "Gas"}
if os.path.exists(pp):
    for row in csv.DictReader(open(pp, encoding="utf-8")):
        if row["country"] != "PAK":
            continue
        mw = float(row["capacity_mw"] or 0)
        if mw < 20:          # the smallest entries have the least reliable positions
            continue
        lo, la = float(row["longitude"]), float(row["latitude"])
        yr = row.get("commissioning_year") or ""
        name = row["name"].strip().replace("QeA}", "Quaid-e-Azam Solar Park:")
        fuel = PLANT_FUEL_FIX.get(name, row["primary_fuel"])
        V["plants"].append(dict(n=name, mw=round(mw, 1), f=fuel, fixed=name in PLANT_FUEL_FIX, y=int(float(yr)) if yr else None,
                                xy=pt(lo, la), lon=round(lo, 4), lat=round(la, 4)))
    V["plants"].sort(key=lambda q: -q["mw"])
    print("power plants:", len(V["plants"]), "total MW", round(sum(q["mw"] for q in V["plants"])), [(q["n"], q["mw"], q["f"]) for q in V["plants"][:8]])
print({k: len(v) for k, v in V.items() if isinstance(v, list)})


# ---- airports (OurAirports): civil airports with scheduled service only
air = []
for r in csv.DictReader(open(RAW + "/ourairports/airports.csv", encoding="utf-8")):
    if r["iso_country"] == "PK" and r["type"] in ("large_airport", "medium_airport") and r["scheduled_service"] == "yes" and r["iata_code"]:
        air.append(dict(n=r["name"], c=r["municipality"], iata=r["iata_code"], big=r["type"] == "large_airport",
                        xy=pt(float(r["longitude_deg"]), float(r["latitude_deg"]))))
V["airports"] = air
print("airports", len(air), [a["iata"] for a in air])

V["ports"] = [dict(n=n, xy=pt(lo, la)) for n, lo, la in
              [("Port of Karachi", 66.98, 24.84), ("Port Qasim", 67.34, 24.78), ("Gwadar Port", 62.34, 25.11)]]

# ---- landmarks: curated list, coordinates looked up from Wikipedia (not typed by hand)
LM = [  # (Wikipedia title, display name, kind, one line)
    ("K2", "K2", "peak", "8,611 m. Second-highest mountain on Earth."),
    ("Nanga Parbat", "Nanga Parbat", "peak", "8,126 m. Ninth-highest mountain on Earth."),
    ("Tirich Mir", "Tirich Mir", "peak", "7,708 m. Highest peak of the Hindu Kush."),
    ("Rakaposhi", "Rakaposhi", "peak", "7,788 m. Rises almost 6 km above the Hunza river."),
    ("Baltoro Glacier", "Baltoro Glacier", "nature", "One of the longest glaciers outside the polar regions."),
    ("Deosai National Park", "Deosai Plains", "nature", "High-altitude plateau above 4,000 m."),
    ("Attabad Lake", "Attabad Lake", "nature", "Formed by a landslide in 2010."),
    ("Lake Saiful Muluk", "Saiful Muluk", "nature", "Alpine lake at about 3,200 m in the Kaghan valley."),
    ("Hingol National Park", "Hingol National Park", "nature", "Largest national park in Pakistan."),
    ("Khewra Salt Mine", "Khewra Salt Mine", "nature", "One of the largest salt mines in the world."),
    ("Manchar Lake", "Manchar Lake", "nature", "Largest natural freshwater lake in Pakistan."),
    ("Keenjhar Lake", "Keenjhar Lake", "nature", "Freshwater lake supplying Karachi and Thatta."),
    ("Ziarat", "Ziarat juniper forest", "nature", "Among the oldest juniper forests in the world."),
    ("Khunjerab Pass", "Khunjerab Pass", "pass", "4,693 m. Highest paved international border crossing."),
    ("Khyber Pass", "Khyber Pass", "pass", "Historic route between Central and South Asia."),
    ("Bolan Pass", "Bolan Pass", "pass", "Gateway through the Toba Kakar range to Quetta."),
    ("Mohenjo-daro", "Mohenjo-daro", "heritage", "Indus Valley city, about 2500 BCE. UNESCO World Heritage."),
    ("Harappa", "Harappa", "heritage", "Type site of the Indus Valley Civilisation."),
    ("Taxila", "Taxila", "heritage", "Ancient Gandharan city. UNESCO World Heritage."),
    ("Takht-i-Bahi", "Takht-i-Bahi", "heritage", "Buddhist monastery, 1st century CE. UNESCO World Heritage."),
    ("Mehrgarh", "Mehrgarh", "heritage", "Neolithic settlement, about 7000 BCE."),
    ("Lahore Fort", "Lahore Fort", "heritage", "Mughal citadel. UNESCO World Heritage."),
    ("Badshahi Mosque", "Badshahi Mosque", "heritage", "Completed 1673."),
    ("Rohtas Fort", "Rohtas Fort", "heritage", "16th-century fortress. UNESCO World Heritage."),
    ("Makli Necropolis", "Makli Necropolis", "heritage", "One of the largest funerary sites in the world. UNESCO."),
    ("Derawar Fort", "Derawar Fort", "heritage", "Forty bastions in the Cholistan desert."),
    ("Ranikot Fort", "Ranikot Fort", "heritage", "Walls about 32 km around."),
    ("Baltit Fort", "Baltit Fort", "heritage", "Hunza fort, some 700 years old."),
    ("Noor Mahal", "Noor Mahal", "heritage", "19th-century palace in Bahawalpur."),
    ("Tomb of Shah Rukn-e-Alam", "Shah Rukn-e-Alam", "heritage", "14th-century mausoleum in Multan."),
    ("Minar-e-Pakistan", "Minar-e-Pakistan", "monument", "Marks the 1940 Lahore Resolution."),
    ("Mazar-e-Quaid", "Mazar-e-Quaid", "monument", "Mausoleum of Muhammad Ali Jinnah."),
    ("Faisal Mosque", "Faisal Mosque", "monument", "National mosque, completed 1986."),
    ("Pakistan Monument", "Pakistan Monument", "monument", "National monument in Islamabad."),
    ("Quaid-e-Azam Residency", "Ziarat Residency", "monument", "Where Jinnah spent his last months."),
    ("Tarbela Dam", "Tarbela Dam", "works", "Largest earth-filled dam in the world by structure volume."),
    ("Mangla Dam", "Mangla Dam", "works", "On the Jhelum, completed 1967."),
    ("Sukkur Barrage", "Sukkur Barrage", "works", "Opened 1932; feeds one of the largest canal systems anywhere."),
    ("Guddu Barrage", "Guddu Barrage", "works", "Indus barrage, completed 1962."),
    ("Kotri Barrage", "Kotri Barrage", "works", "Last barrage on the Indus before the sea."),
    ("Khojak Tunnel", "Khojak Tunnel", "works", "3.9 km railway tunnel, opened 1891."),
    ("Lowari Tunnel", "Lowari Tunnel", "works", "Road tunnel linking Chitral year-round."),
    ("Attock Bridge", "Attock Bridge", "works", "Indus crossing, opened 1883."),
]
cache = RAW + "/wiki/landmark_coords.json"
if os.path.exists(cache):
    coords = json.load(open(cache))
else:
    coords = {}
    titles = [t for t, *_ in LM]
    for i in range(0, len(titles), 40):
        q = urllib.parse.urlencode(dict(action="query", prop="coordinates", titles="|".join(titles[i:i + 40]), redirects=1,
                                        colimit=500, coprimary="primary", format="json", formatversion=2))
        req = urllib.request.Request("https://en.wikipedia.org/w/api.php?" + q, headers={"User-Agent": "hexmap-research/0.1 (static data viz)"})
        d = json.load(urllib.request.urlopen(req, timeout=40))["query"]
        back = {}
        for k in ("normalized", "redirects"):
            for m in d.get(k, []):
                back[m["to"]] = back.get(m["from"], m["from"])
        for p in d["pages"]:
            if p.get("coordinates"):
                coords[back.get(p["title"], p["title"])] = [p["coordinates"][0]["lon"], p["coordinates"][0]["lat"]]
    json.dump(coords, open(cache, "w"))
lm = []
for t, name, kind, line in LM:
    if t not in coords:
        print("  NO COORDS:", t); continue
    lo, la = coords[t]
    lm.append(dict(n=name, k=kind, d=line, xy=pt(lo, la), lon=round(lo, 4), lat=round(la, 4), wiki=t))
V["landmarks"] = lm
print("landmarks", len(lm), "of", len(LM))

V["labels"] = [dict(n=n, k=k, xy=pt(lo, la)) for n, k, lo, la in [
    ("AFGHANISTAN", "country", 65.5, 33.0), ("IRAN", "country", 59.8, 29.5), ("INDIA", "country", 76.5, 26.5),
    ("CHINA", "country", 79.0, 37.6), ("TAJIKISTAN", "country", 72.0, 38.3), ("ARABIAN SEA", "sea", 64.5, 23.0),
    ("Thar Desert", "region", 70.4, 26.6), ("Cholistan", "region", 71.6, 28.6), ("Kharan Desert", "region", 64.3, 28.2),
    ("Sulaiman Range", "region", 69.9, 30.9), ("Kirthar Range", "region", 67.2, 26.7), ("Makran Coast", "region", 63.8, 25.55),
    ("Karakoram", "region", 76.0, 36.0), ("Hindu Kush", "region", 72.2, 36.3), ("Himalaya", "region", 74.9, 34.9),
    ("Potohar Plateau", "region", 72.7, 33.1), ("Indus Plain", "region", 71.4, 30.3), ("Thal Desert", "region", 71.5, 31.5),
    ("Indus Delta", "region", 67.7, 24.2), ("Salt Range", "region", 72.6, 32.65),
]]
json.dump(V, open(OUT + "/_vectors.json", "w"), separators=(",", ":"))
print("wrote", os.path.getsize(OUT + "/_vectors.json") // 1024, "KB")
