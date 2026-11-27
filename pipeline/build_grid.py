"""Build the hex grid: zones, districts, terrain, land cover, population, climate.

Usage: python build_grid.py <raw_dir> <out_dir>
Writes <out_dir>/grid.json (typed arrays base64-encoded) and <out_dir>/_grid.npz for later steps.
"""
import sys, os, glob, json, math
import numpy as np
import shapefile, rasterio
from PIL import Image
from shapely.geometry import shape
from shapely.ops import unary_union
from shapely import contains_xy, STRtree, points
from common import *

RAW, OUT = sys.argv[1], sys.argv[2]
N = COLS * ROWS
print(f"grid {COLS} x {ROWS} = {N} hexes")

rows, cols = np.divmod(np.arange(N), COLS)
cx, cy = hex_center(cols, rows)
lon, lat = to_lonlat(cx, cy)


def read_shp(path):
    r = shapefile.Reader(path)
    f = [x[0] for x in r.fields[1:]]
    return [(dict(zip(f, sr.record)), shape(sr.shape.__geo_interface__)) for sr in r.iterShapeRecords()]


def inside(geom):
    b = geom.bounds
    m = (lon >= b[0]) & (lon <= b[2]) & (lat >= b[1]) & (lat <= b[3])
    out = np.zeros(N, bool)
    out[m] = contains_xy(geom, lon[m], lat[m])
    return out


# ---------------------------------------------------------------- zones
ne = RAW + "/ne/"
pov = [g for d, g in read_shp(ne + "ne_10m_admin_0_countries_pak/ne_10m_admin_0_countries_pak.shp") if d["ADM0_A3"] == "PAK"][0]
countries = read_shp(ne + "ne_10m_admin_0_countries/ne_10m_admin_0_countries.shp")
CODES = ["", "PAK", "IND", "CHN", "AFG", "IRN", "TJK", "UZB", "TKM", "OMN", "NPL", "KAS", "KGZ", "ARE"]
country = np.zeros(N, np.uint8)
for d, g in countries:
    if d["ADM0_A3"] in CODES:
        country[inside(g)] = CODES.index(d["ADM0_A3"])
in_pov = inside(pov)

districts = read_shp(RAW + "/hdx/shp/pak_admin2.shp")
districts.sort(key=lambda t: (t[0]["adm1_name"], t[0]["adm2_name"]))
PROV = sorted({d["adm1_name"] for d, _ in districts})
dist = np.full(N, 255, np.uint8)
for i, (d, g) in enumerate(districts):
    dist[inside(g)] = i
# hexes Natural Earth calls Pakistan-administered but the district file misses (border wobble): nearest district
gap = np.where((dist == 255) & (country == 1))[0]
if len(gap):
    tree = STRtree([g for _, g in districts])
    near = tree.nearest(points(lon[gap], lat[gap]))
    dist[gap] = near
print("gap-filled hexes:", len(gap))

zone = np.zeros(N, np.uint8)          # 0 context, 1 administered, 2 official map but not administered
zone[dist != 255] = 1
zone[(zone == 0) & in_pov] = 2
prov = np.full(N, 255, np.uint8)
dprov = np.array([PROV.index(d["adm1_name"]) for d, _ in districts], np.uint8)
prov[dist != 255] = dprov[dist[dist != 255]]
print("zone counts:", np.bincount(zone), "area km2 admin:", (zone == 1).sum() * HEX_W * ROW_H)

# ---------------------------------------------------------------- elevation (terrarium tiles, z7)
Z = 7
esum = np.zeros(N); esq = np.zeros(N); ecnt = np.zeros(N); emax = np.full(N, -1e9); emin = np.full(N, 1e9)
for f in sorted(glob.glob(RAW + "/dem/7_*.png")):
    _, tx, ty = os.path.basename(f)[:-4].split("_"); tx, ty = int(tx), int(ty)
    a = np.asarray(Image.open(f).convert("RGB"), dtype=np.float64)
    e = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    px = (tx + (np.arange(256) + 0.5) / 256) / 2 ** Z
    py = (ty + (np.arange(256) + 0.5) / 256) / 2 ** Z
    plon = px * 360 - 180
    plat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * py))))
    LON, LAT = np.meshgrid(plon, plat)
    hi = hex_index(LON.ravel(), LAT.ravel()); ok = hi >= 0
    hi = hi[ok]; ev = e.ravel()[ok]
    esum += np.bincount(hi, ev, N); esq += np.bincount(hi, ev * ev, N); ecnt += np.bincount(hi, minlength=N)
    np.maximum.at(emax, hi, ev); np.minimum.at(emin, hi, ev)
ecnt[ecnt == 0] = 1
elev = esum / ecnt
relief = np.sqrt(np.maximum(esq / ecnt - elev ** 2, 0))
emax[emax < -1e8] = 0
print("elev range", elev.min(), elev.max(), "relief pct", np.percentile(relief[zone > 0], [50, 75, 90, 97]))

# ---------------------------------------------------------------- land cover (WorldCover 2021, ~1 km)
CLS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]
lc = np.zeros((len(CLS), N))
for f in sorted(glob.glob(RAW + "/worldcover/N*.npy")):
    b = os.path.basename(f); la0, lo0 = int(b[1:3]), int(b[4:7])
    a = np.load(f); n = a.shape[0]
    plat = la0 + 3 - (np.arange(n) + 0.5) * 3 / n
    plon = lo0 + (np.arange(n) + 0.5) * 3 / n
    LON, LAT = np.meshgrid(plon, plat)
    hi = hex_index(LON.ravel(), LAT.ravel()); ok = hi >= 0
    hi = hi[ok]; v = a.ravel()[ok]
    for k, c in enumerate(CLS):
        m = v == c
        if m.any(): lc[k] += np.bincount(hi[m], minlength=N)
tot = lc.sum(0)
nolc = tot == 0
frac = lc / np.maximum(tot, 1)
F = {c: frac[k] for k, c in enumerate(CLS)}
water = F[80].copy(); water[nolc] = 1.0     # missing tiles are open ocean

# ---------------------------------------------------------------- population (WorldPop 2020, 1 km, UN-adjusted)
pop = np.zeros(N)
with rasterio.open(RAW + "/worldpop/pak_ppp_2020_1km.tif") as ds:
    a = ds.read(1); t = ds.transform
    r_, c_ = np.where(a > 0)
    plon = t.c + (c_ + 0.5) * t.a; plat = t.f + (r_ + 0.5) * t.e
    hi = hex_index(plon, plat); ok = hi >= 0
    pop = np.bincount(hi[ok], a[r_, c_][ok].astype(np.float64), N)
    print("worldpop total", a[a > 0].sum(), "bounds", ds.bounds)
for p in PROV:
    k = PROV.index(p); print("  worldpop", p, int(pop[prov == k].sum()))


# ---------------------------------------------------------------- climate (WorldClim 2.1, 10 arc-min)
def sample(path):
    with rasterio.open(path) as ds:
        vals = np.array([v[0] for v in ds.sample(zip(lon, lat))], dtype=np.float64)
        nd = ds.nodata
    vals[(vals == nd) | (vals < -1e30)] = np.nan
    return vals
import zipfile
wc = RAW + "/worldclim/bio"
if not os.path.exists(wc + "/wc2.1_10m_bio_1.tif"):
    zipfile.ZipFile(RAW + "/worldclim/bio.zip").extractall(wc)
temp = sample(wc + "/wc2.1_10m_bio_1.tif")        # annual mean temperature, deg C
rain = sample(wc + "/wc2.1_10m_bio_12.tif")       # annual precipitation, mm
tmax = sample(wc + "/wc2.1_10m_bio_5.tif")        # max temp of warmest month
print("temp", np.nanmin(temp[zone == 1]), np.nanmax(temp[zone == 1]), "rain", np.nanmin(rain[zone == 1]), np.nanmax(rain[zone == 1]))

# ---------------------------------------------------------------- derived terrain
sea = (water > 0.5) & (elev < 3) & (country == 0) & (zone == 0)
sea |= nolc
biome = np.zeros(N, np.uint8)
# 0 sea 1 water 2 snow 3 forest 4 shrub 5 grass 6 crop 7 built 8 sand 9 rock 10 wetland/mangrove
stack = np.vstack([F[10], F[20], F[30], F[40], F[60], F[70], F[80], F[90] + F[95], F[100]])
dom = stack.argmax(0)
biome[:] = np.array([3, 4, 5, 6, 8, 2, 1, 10, 5], np.uint8)[dom]
biome[(biome == 8) & (relief > 60)] = 9             # bare + rugged = rock
biome[(F[70] > 0.3)] = 2
biome[(F[50] > 0.22)] = 7
biome[sea] = 0
rl = np.zeros(N, np.uint8)                          # 0 flat 1 hills 2 mountains 3 high peaks
rl[relief > 45] = 1
rl[relief > 140] = 2
rl[(relief > 300) & (elev > 2500)] = 3
rl[sea] = 0
print("biome counts (admin):", np.bincount(biome[zone == 1], minlength=11))
print("relief levels (admin):", np.bincount(rl[zone == 1], minlength=4))


def u8(a, lo, hi):
    return np.clip((np.nan_to_num(a, nan=lo) - lo) / (hi - lo) * 255, 0, 255).astype(np.uint8)


grid = dict(
    cols=COLS, rows=ROWS, hexW=HEX_W, hexS=HEX_S, rowH=ROW_H, proj=PROJ, xMin=X_MIN, yNorth=Y_NORTH,
    provinces=PROV, countries=CODES,
    layers=dict(
        zone=b64(zone), dist=b64(dist), prov=b64(prov), country=b64(country), biome=b64(biome), relief=b64(rl),
        elev=b64(np.clip(elev, -32000, 32000).astype(np.int16)),
        emax=b64(np.clip(emax, -32000, 32000).astype(np.int16)),
        tree=b64(u8(F[10], 0, 1)), crop=b64(u8(F[40], 0, 1)), built=b64(u8(F[50], 0, 1)),
        bare=b64(u8(F[60], 0, 1)), snow=b64(u8(F[70], 0, 1)), water=b64(u8(water, 0, 1)),
        temp=b64(np.nan_to_num(temp * 10, nan=-9999).astype(np.int16)),
        rain=b64(np.nan_to_num(rain, nan=65535).clip(0, 65535).astype(np.uint16)),
        tmax=b64(np.nan_to_num(tmax * 10, nan=-9999).astype(np.int16)),
    ),
)
os.makedirs(OUT, exist_ok=True)
np.savez(OUT + "/_grid.npz", zone=zone, dist=dist, prov=prov, country=country, biome=biome, relief=rl, elev=elev,
         pop=pop, lon=lon, lat=lat, sea=sea, crop=F[40], built=F[50], tree=F[10], temp=temp, rain=rain)
json.dump([dict(name=d["adm2_name"], prov=d["adm1_name"], pcode=d["adm2_pcode"], area=round(d["area_sqkm"], 1),
                lon=round(d["center_lon"], 4), lat=round(d["center_lat"], 4)) for d, _ in districts],
          open(OUT + "/_districts.json", "w"), indent=0)
json.dump(grid, open(OUT + "/_grid_base.json", "w"))
print("wrote", OUT, os.path.getsize(OUT + "/_grid_base.json") // 1024, "KB")
