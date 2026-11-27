"""Fetch the extra sources for the city view: Census 2023 table 5 (age groups), OpenStreetMap roads and
railways inside Pakistan (Overpass API), and the WRI Global Power Plant Database.
Usage: python fetch_extra.py <raw_dir>"""
import sys, os, time, json, requests
RAW = sys.argv[1]
UA = {"User-Agent": "hexmap-builder/1.0"}

def get(url, path, tries=6, **kw):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        print("have", path); return True
    for t in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=300, **kw)
            if r.status_code == 200 and len(r.content) > 1000:
                open(path, "wb").write(r.content); print("ok", path, len(r.content)); return True
            print("status", r.status_code, url)
        except Exception as e:
            print("err", type(e).__name__, url)
        time.sleep(8 + 8 * t)
    return False

os.makedirs(RAW + "/wri", exist_ok=True); os.makedirs(RAW + "/osm", exist_ok=True)
get("https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv", RAW + "/wri/global_power_plant_database.csv")

AR = "https://web.archive.org/web/2024id_/https://www.pbs.gov.pk/sites/default/files/population/2023/tables/"
for p in ("punjab", "sindh", "kp", "balochistan"):
    get(AR + f"table_5_{p}_districts.pdf", f"{RAW}/pbs/dist/table_5_{p}_districts.pdf")
    get(AR + f"table_5_{p}_province.pdf", f"{RAW}/pbs/prov/table_5_{p}_province.pdf")
get(AR + "table_5_islamabad.pdf", f"{RAW}/pbs/prov/table_5_islamabad.pdf")

Q = {"motorway": 'way["highway"="motorway"](area.pk);', "trunk": 'way["highway"="trunk"](area.pk);',
     "primary": 'way["highway"="primary"](area.pk);', "rail": 'way["railway"="rail"]["service"!~"."](area.pk);'}
for name, q in Q.items():
    path = f"{RAW}/osm/{name}.json"
    if os.path.exists(path) and os.path.getsize(path) > 1000: print("have", path); continue
    body = f'[out:json][timeout:600];area["ISO3166-1"="PK"][admin_level=2]->.pk;({q});out tags geom;'
    for t in range(5):
        try:
            r = requests.post("https://overpass-api.de/api/interpreter", data={"data": body}, headers=UA, timeout=900)
            if r.status_code == 200 and r.content[:1] == b"{":
                open(path, "wb").write(r.content); print("ok", path, len(r.content)); break
            print("status", r.status_code, name, r.text[:200])
        except Exception as e:
            print("err", type(e).__name__, name)
        time.sleep(30 + 30 * t)
