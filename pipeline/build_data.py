"""Join everything and write the files the web app loads.

Usage: python build_data.py <raw_dir> <build_dir> <web_data_dir>
"""
import sys, os, re, json, math, collections, datetime
import numpy as np
from common import *

RAW, B, WEB = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(WEB, exist_ok=True)
G = np.load(B + "/_grid.npz")
base = json.load(open(B + "/_grid_base.json"))
bd = json.load(open(B + "/_districts.json"))          # 160 boundary districts (OCHA/HDX)
cen = json.load(open(B + "/_census.json"))
vec = json.load(open(B + "/_vectors.json"))
N = COLS * ROWS
HEX_AREA = HEX_W * ROW_H


def norm(s):
    return re.sub(r"[^a-z]", "", s.lower())


# census name -> boundary name, where spelling or structure differs (see README, "District matching")
ALIAS = {"layyah": "leiah", "karachicentral": "centralkarachi", "karachieast": "eastkarachi", "karachisouth": "southkarachi",
         "karachiwest": "westkarachi", "keamari": "westkarachi", "korangi": "korangikarachi", "malir": "malirkarachi",
         "deraismailkhan": "dikhan", "lowerchitral": "chitrallower", "upperchitral": "chitralupper",
         "lowerkohistan": "kohistanlower", "upperkohistan": "kohistanupper", "surab": "shaheedsikandarabad"}
# boundary districts that Census 2023 reports inside another district
FOLD = {("Balochistan", "lehri"): "sibi"}
NOTES = {"westkarachi": "Includes Keamari district (created 2020), which the boundary file still shows inside West Karachi.",
         "sibi": "Census 2023 reports Lehri within Sibi; both are shown with the combined figures.",
         "lehri": "Census 2023 reports Lehri within Sibi; both are shown with the combined figures.",
         "southwaziristan": "Census 2023 reports no urban population here."}

bidx = {(d["prov"], norm(d["name"])): i for i, d in enumerate(bd)}
group = list(range(len(bd)))                    # boundary district -> reporting group (itself, or the district it folds into)
for (p, n), into in FOLD.items():
    group[bidx[(p, n)]] = bidx[(p, into)]

SUMK = set()
raw = collections.defaultdict(lambda: collections.defaultdict(float))
single = collections.Counter()
for d in cen["districts"]:
    key = (d["prov"], ALIAS.get(norm(d["name"]), norm(d["name"])))
    if key not in bidx:
        raise SystemExit(f"unmatched census district {d['prov']} / {d['name']}")
    g = bidx[key]; single[g] += 1
    d = dict(d); d["urbanPop"] = d["pop"] * d["urbanPct"] / 100; d["hhW"] = d["hhSize"] * d["pop"]; d["growthOne"] = d["growth"]
    for k, v in d.items():
        if isinstance(v, (int, float)):
            raw[g][k] += v


def pct(a, b):
    return None if not b else round(100 * a / b, 1)


def indicators(r, merged=False):
    if not r:
        return None
    growth = r["growthOne"] if not merged else 100 * ((r["pop"] / r["pop2017"]) ** (1 / 5.97) - 1)
    return dict(
        pop=int(r["pop"]), pop2017=int(r["pop2017"]), area=int(r["area"]), density=round(r["pop"] / r["area"], 1),
        urban=pct(r["urbanPop"], r["pop"]), growth=round(growth, 2), hhSize=round(r["hhW"] / r["pop"], 1),
        lit=pct(r["literate"], r["pop10"]), litF=pct(r["literateF"], r["pop10F"]), litM=pct(r["literateM"], r["pop10M"]),
        litGap=round(100 * r["literateM"] / r["pop10M"] - 100 * r["literateF"] / r["pop10F"], 1),
        never=pct(r["never"], r["pop5"]), oosc=int(r["oosc"]),
        emp=pct(r["emp"], r["pop10e"]), empWomen=pct(r["empF"], r["emp"]), agri=pct(r["agriOwn"] + r["agriFam"], r["emp"]),
        mig=pct(r["mig"], r["popMig"]),
        pakka=pct(r["pakka"], r["hh"]), elec=pct(r["elec"], r["hh22"]), solar=pct(r["solar"], r["hh22"]),
        gas=pct(r["gas"] + r["lpg"], r["hh22"]), wood=pct(r["wood"], r["hh22"]),
        waterIn=pct(r["waterInside"], r["hh23"]), tap=pct(r["tap"], r["hh23"]),
        flush=pct(r["flush"], r["hh24"]), noToilet=pct(r["noToilet"], r["hh24"]),
        rented=pct(r["rented"], r["hh25"]), oneRoom=pct(r["room1"], r["hh25"]), households=int(r["hh"]),
        # age groups (table 5) and workforce by employment status (table 14)
        u15=pct(r["ageU15"], r["ageAll"]), working=pct(r["age1564"], r["ageAll"]), old=pct(r["age65"], r["ageAll"]),
        employed=int(r["emp"]), wPaid=pct(r["empPaid"], r["emp"]), wSelf=pct(r["ownNonAg"], r["emp"]), wBoss=pct(r["employer"], r["emp"]),
        wFarmOwn=pct(r["agriOwn"], r["emp"]), wFarmFam=pct(r["agriFam"], r["emp"]), wHelp=pct(r["famNonAg"], r["emp"]),
        unemp=pct(r["unemp"], r["emp"] + r["unemp"]),
        # urban areas of the district only (tables 5, 12, 14 print an urban column)
        litUrban=pct(r["literateUrban"], r["pop10Urban"]), empUrban=pct(r["empUrban"], r["pop10eUrban"]),
        u15Urban=pct(r["ageU15Urban"], r["ageAllUrban"]), ooscUrban=int(r["ooscUrban"]),
    )


rows, cols = np.divmod(np.arange(N), COLS)
cx, cy = hex_center(cols, rows)
# ---------------------------------------------------------------- hex population (modelled)
dist = G["dist"].astype(int); zone = G["zone"]; wp = G["pop"].copy()
grp_of_hex = np.where(dist < 255, np.array(group + [0] * 96)[np.minimum(dist, len(group) - 1)], -1)
pop = wp.copy()
scale_report = []
for g in set(group):
    m = (grp_of_hex == g) & (zone == 1)
    if g in raw and wp[m].sum() > 0:
        f = raw[g]["pop"] / wp[m].sum()
        pop[m] = wp[m] * f
        scale_report.append(f)
pop[zone != 1] = 0
# Azad J&K and Gilgit-Baltistan: official district figures transcribed from government booklets (see the JSON file)
OFF = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ajk_gb_official.json")))
assert sum(v[2] for v in OFF["ajk"]["districts"].values()) == OFF["ajk"]["total2023"], "AJK districts do not sum to the printed total"
assert all(v[0] + v[1] == v[2] for v in OFF["ajk"]["districts"].values()), "AJK rural + urban != total"
assert sum(v[1] for v in OFF["gb"]["districts"].values()) == OFF["gb"]["total2017"], "GB districts do not sum to the printed total"
PART = {}
for i, d in enumerate(bd):
    if d["prov"] == "Azad Kashmir":
        v = OFF["ajk"]["districts"][d["name"]]
        PART[i] = dict(src="ajk23", pop=v[2], urban=round(100 * v[1] / v[2], 1), growth=v[6], pop2017=int(round(v[5] * 1e6)), male=v[3], female=v[4])
        m = (dist == i) & (zone == 1)
        if wp[m].sum() > 0:
            pop[m] = wp[m] * v[2] / wp[m].sum()
    elif d["prov"] == "Gilgit Baltistan":
        parent = OFF["gb"]["boundary_to_2017_district"].get(d["name"], d["name"]); v = OFF["gb"]["districts"][parent]
        PART[i] = dict(src="gb17", pop2017=v[1], area=v[0], density2017=round(v[1] / v[0], 1), parent=parent if parent != d["name"] and parent != "Diamer" or d["name"] in ("Darel", "Tangir") else None)
print("official AJK/GB figures attached to", len(PART), "districts; AJK hex population scaled to", OFF["ajk"]["total2023"])
NOHEX = {}
for g in set(group):
    if g in raw and not ((grp_of_hex == g) & (zone == 1)).any():
        hi = int(hex_index(bd[g]["lon"], bd[g]["lat"]))
        if hi >= 0 and zone[hi] == 1:
            pop[hi] += raw[g]["pop"]; NOHEX[g] = hi
            print("district smaller than a hex:", bd[g]["name"], "-> its", int(raw[g]["pop"]), "people added to the hex under its centre (district", bd[dist[hi]]["name"] + ")")
print("hex population: scaled districts", len(scale_report), "factor median %.2f range %.2f-%.2f" % (np.median(scale_report), min(scale_report), max(scale_report)))
print("total modelled population on map: %.1fM" % (pop.sum() / 1e6))

# ---------------------------------------------------------------- districts out
prov_tot = collections.defaultdict(lambda: collections.defaultdict(float)); nat = collections.defaultdict(float)
for g, r in raw.items():
    for k, v in r.items():
        prov_tot[bd[g]["prov"]][k] += v; nat[k] += v
districts = []
for i, d in enumerate(bd):
    m = dist == i
    g = group[i]
    ind = indicators(raw.get(g), merged=single[g] > 1)
    districts.append(dict(name=d["name"].replace("Leiah", "Layyah").replace("D. I. Khan", "Dera Ismail Khan"), prov=d["prov"], hexes=int(m.sum()),
                          x=round(float(cx[m].mean()), 1) if m.any() else round(float(to_map(d["lon"], d["lat"])[0]), 1),
                          y=round(float(cy[m].mean()), 1) if m.any() else round(float(to_map(d["lon"], d["lat"])[1]), 1),
                          group=g, note=NOTES.get(norm(d["name"])) or ("This district is smaller than one hex, so it has no hex of its own. Its people are counted in the hex under its centre, which is drawn as " + bd[dist[NOHEX[i]]]["name"] + "." if i in NOHEX else None), d=ind,
                          p=PART.get(i), popModel=int(pop[m].sum()), popWorldPop2020=int(wp[m].sum())))
nodata = [d["name"] for d in districts if d["d"] is None]
print("districts without census tables:", len(nodata), collections.Counter(d["prov"] for d in districts if d["d"] is None))
summary = dict(national=indicators(nat, True), provinces={p: indicators(r, True) for p, r in prov_tot.items()})
print("national check: pop", summary["national"]["pop"], "lit", summary["national"]["lit"], "urban", summary["national"]["urban"])

# ---------------------------------------------------------------- cities (Census 2023 table 2 urban localities)
SUFFIX = re.compile(r"\b(DISTRICT MUNICIPAL CORPORATION|METROPOLITAN CORPORATION|MUNICIPAL CORPORATION|MUNICIPAL COMMITTEE|TOWN COMMITTEE|"
                    r"CANTONMENT|CANTT|M\.?C\.?|T\.?C\.?)\b.*$|\b(METROPOLITAN|MUNICIPAL|DISTRICT|CORPORATION).*$")
METRO = {"KARACHI CENTRAL": "KARACHI", "KARACHI EAST": "KARACHI", "KARACHI SOUTH": "KARACHI", "KARACHI WEST": "KARACHI",
         "KEAMARI": "KARACHI", "KORANGI": "KARACHI", "MALIR": "KARACHI", "LAHORE": "LAHORE"}
EXTRA = {"WALTON": "LAHORE", "CHAKLALA": "RAWALPINDI", "QASIMABAD": "HYDERABAD", "LATIFABAD": "HYDERABAD"}
agg = {}
for L in cen["localities"]:
    if L["district"] in METRO:
        city = METRO[L["district"]]
    else:
        city = SUFFIX.sub("", re.sub(r"\(.*$", "", L["locality"])).strip() or L["district"]
        city = EXTRA.get(city, city)
    k = (L["prov"], city)
    a = agg.setdefault(k, dict(prov=L["prov"], name=city, district=L["district"], pop=0, pop2017=0, parts=0, locs=[]))
    a["pop"] += L["pop"]; a["pop2017"] += L["pop2017"]; a["parts"] += 1
    part = re.sub(r"(?i)^part of\s*", "", L.get("part") or "").strip()
    label = (L["district"].title() + " district") if city == "KARACHI" else L["locality"].title() + (" · " + part.title() if part else "")
    for q in a["locs"]:
        if q[0] == label:
            q[1] += int(L["pop"]); break
    else:
        a["locs"].append([label, int(L["pop"])])
cities = sorted(agg.values(), key=lambda c: -c["pop"])
print("cities:", len(cities), [(c["name"], int(c["pop"])) for c in cities[:12]])

# coordinates from GeoNames
gn = collections.defaultdict(list)
for line in open(RAW + "/geonames/PK.txt", encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    if f[6] != "P":
        continue
    rec = (float(f[4]), float(f[5]), int(f[14] or 0), f[1])
    for nm in {f[1], f[2], *f[3].split(",")}:
        if nm:
            gn[norm(nm)].append(rec)
GN_ALIAS = {"SAMMUNDARI": "Samundri", "NANKANA": "Nankana Sahib", "FEROZEWALA": "Ferozwala", "HAROONABAD": "Harunabad", "KAHROR PACCA": "Kahror Pakka",
            "TAKHT BHAI": "Takht-i-Bahi", "FAROOQ ABAD": "Farooqabad", "GHAKKHAR": "Ghakhar", "DERA ALLAH YAR": "Dera Allahyar",
            "USTA MUHAMMAD": "Usta Muhammad", "BARRI KOT": "Barikot", "HUJRA SHAH MUQEEM": "Hujra Shah Muqim", "CHOWK AZAM": "Chowk Azam","MINGORA": "Mingora", "KAMBAR": "Qambar", "SHAHEED BENAZIRABAD": "Nawabshah", "NAWABSHAH": "Nawabshah", "DERA GHAZI KHAN": "Dera Ghazi Khan"}


def locate(c):
    key = (c["prov"], ALIAS.get(norm(c["district"]), norm(c["district"])))
    di = bidx.get(key)
    cands = gn.get(norm(GN_ALIAS.get(c["name"], c["name"])), [])
    best = None
    if di is None:
        return None
    m = (grp_of_hex == group[di]) & (zone == 1)
    if c["district"] in METRO:                    # a metro spans several districts: accept a point in any of them
        ds = {bidx.get((c["prov"], ALIAS.get(norm(k), norm(k)))) for k, v in METRO.items() if v == METRO[c["district"]]}
        m = np.isin(grp_of_hex, [group[d] for d in ds if d is not None]) & (zone == 1)
    for la, lo, p, nm in cands:
        if m.any():
            x, y = to_map(lo, la)
            km = float(np.hypot(cx[m] - x, cy[m] - y).min())
            if km > 16:
                continue
        else:
            km = 111 * math.hypot(la - bd[di]["lat"], (lo - bd[di]["lon"]) * math.cos(math.radians(la)))
            if km > 25:
                continue
        if best is None or p > best[2]:
            best = (la, lo, p, nm)
    return best


out_cities, lost = [], []
for c in cities:
    if c["pop"] < 60000 and len(out_cities) >= 170:
        break
    b = locate(c)
    if not b:
        lost.append((c["name"], int(c["pop"]))); continue
    x, y = to_map(b[1], b[0])
    out_cities.append(dict(n=c["name"].title(), prov=c["prov"], district=c["district"].title(), pop=int(c["pop"]), pop2017=int(c["pop2017"]),
                           parts=c["parts"], nlocs=len(c["locs"]), locs=sorted(c["locs"], key=lambda q: -q[1])[:8], lon=round(b[1], 4), lat=round(b[0], 4), xy=[round(float(x), 1), round(float(y), 1)], src="census"))
print("cities placed:", len(out_cities), "not placed (no gazetteer match):", lost[:25])
# AJK / GB: no 2023 census city table published -> gazetteer figures, flagged
for nm, prov in [("Muzaffarabad", "Azad Kashmir"), ("Mirpur", "Azad Kashmir"), ("Kotli", "Azad Kashmir"), ("Rawalakot", "Azad Kashmir"),
                 ("Bhimber", "Azad Kashmir"), ("Gilgit", "Gilgit Baltistan"), ("Skardu", "Gilgit Baltistan"), ("Chilas", "Gilgit Baltistan"),
                 ("Khaplu", "Gilgit Baltistan"), ("Karimabad", "Gilgit Baltistan")]:
    cands = []
    for la, lo, p, _ in gn.get(norm(nm), []):
        hi = int(hex_index(lo, la))
        if hi >= 0 and dist[hi] < 255 and bd[dist[hi]]["prov"] == prov:
            cands.append((p, la, lo))
    if cands:
        p, la, lo = max(cands)
        x, y = to_map(lo, la)
        out_cities.append(dict(n=nm, prov=prov, district="", pop=None, pop2017=None, parts=1, lon=round(lo, 4), lat=round(la, 4),
                               xy=[round(float(x), 1), round(float(y), 1)], src="geonames"))
    else:
        print("  no gazetteer match in", prov, "for", nm)
capitals = {"Islamabad": "national", "Lahore": "provincial", "Karachi": "provincial", "Peshawar": "provincial", "Quetta": "provincial",
            "Muzaffarabad": "territory", "Gilgit": "territory"}
for c in out_cities:
    c["cap"] = capitals.get(c["n"])
    hi = int(hex_index(c["lon"], c["lat"]))
    if c["src"] == "census" and c["n"] != "Karachi":      # snap to the nearest hex of the district the census lists
        di = bidx.get((c["prov"], ALIAS.get(norm(c["district"]), norm(c["district"]))))
        m = (grp_of_hex == group[di]) & (zone == 1) if di is not None else None
        if m is not None and m.any() and not (hi >= 0 and m[hi]):
            x, y = to_map(c["lon"], c["lat"]); idx = np.flatnonzero(m)
            hi = int(idx[np.argmin(np.hypot(cx[idx] - x, cy[idx] - y))])
    c["hex"] = hi
    c["dist"] = int(dist[hi]) if hi >= 0 and dist[hi] < 255 else None

# ---------------------------------------------------------------- write
base["layers"]["pop"] = b64(np.round(pop).astype(np.uint32))
base["hexArea"] = HEX_AREA
json.dump(base, open(WEB + "/grid.json", "w"), separators=(",", ":"))
vec["cities"] = out_cities
plants = []
for q in vec.get("plants", []):
    hi = int(hex_index(q["lon"], q["lat"]))
    if hi >= 0 and zone[hi] != 1:                 # coastal plants can fall on a sea hex: use the nearest administered hex within 12 km
        x, y = to_map(q["lon"], q["lat"]); idx = np.flatnonzero(zone == 1); dk = np.hypot(cx[idx] - x, cy[idx] - y)
        hi = int(idx[np.argmin(dk)]) if dk.min() <= 12 else -1
    if hi >= 0 and zone[hi] == 1:
        q["dist"] = int(dist[hi]); plants.append(q)
    else:
        print("  plant outside the administered area, dropped:", q["n"], q["mw"])
print("power plants in administered area:", len(plants), "of", len(vec.get("plants", [])))
vec["plants"] = plants
json.dump(vec, open(WEB + "/vectors.json", "w"), separators=(",", ":"))
json.dump(dict(districts=districts, summary=summary, built=datetime.date.today().isoformat(),
               counts=dict(hexAdmin=int((zone == 1).sum()), hexDisputed=int((zone == 2).sum()), districts=len(bd),
                           districtsWithCensus=len(bd) - len(nodata), cities=len(out_cities), landmarks=len(vec["landmarks"]),
                           airports=len(vec["airports"]))),
          open(WEB + "/districts.json", "w"), separators=(",", ":"))
for f in ("grid.json", "vectors.json", "districts.json"):
    print(f, os.path.getsize(WEB + "/" + f) // 1024, "KB")
