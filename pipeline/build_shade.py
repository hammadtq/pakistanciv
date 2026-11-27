"""Hillshade raster for the terrain view, from the same elevation tiles as the hex grid.

Usage: python build_shade.py <raw_dir> <web_data_dir>   -> <web_data_dir>/shade.jpg
One pixel per km in the web app's world space (map space shifted by half a hex, see app.js). 128 = flat ground.
"""
import sys, os, glob, math
import numpy as np
from PIL import Image
from common import *

RAW, WEB = sys.argv[1], sys.argv[2]
Z = 7
tiles = {}
for f in glob.glob(RAW + "/dem/7_*.png"):
    _, tx, ty = os.path.basename(f)[:-4].split("_"); tiles[(int(tx), int(ty))] = f
x0 = min(t[0] for t in tiles); x1 = max(t[0] for t in tiles); y0 = min(t[1] for t in tiles); y1 = max(t[1] for t in tiles)
mos = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
for (tx, ty), f in tiles.items():
    a = np.asarray(Image.open(f).convert("RGB"), dtype=np.float32)
    mos[(ty - y0) * 256:(ty - y0 + 1) * 256, (tx - x0) * 256:(tx - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
mos = np.maximum(mos, 0)

S = 1.0                                              # pixels per km
W = int(math.ceil((COLS * HEX_W + HEX_W / 2) * S)); H = int(math.ceil(((ROWS - 1) * ROW_H + 2 * HEX_S) * S))
wx, wy = np.meshgrid((np.arange(W) + 0.5) / S, (np.arange(H) + 0.5) / S)
lon, lat = to_lonlat(wx - HEX_W / 2, wy - HEX_S)
px = (lon + 180) / 360 * 2 ** Z * 256 - x0 * 256 - 0.5
py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * 2 ** Z * 256 - y0 * 256 - 0.5
outside = (px < 1) | (py < 1) | (px > mos.shape[1] - 2) | (py > mos.shape[0] - 2)
px = np.clip(px, 0, mos.shape[1] - 1.001); py = np.clip(py, 0, mos.shape[0] - 1.001)
ix = px.astype(int); iy = py.astype(int); fx = px - ix; fy = py - iy
e = (mos[iy, ix] * (1 - fx) * (1 - fy) + mos[iy, ix + 1] * fx * (1 - fy) + mos[iy + 1, ix] * (1 - fx) * fy + mos[iy + 1, ix + 1] * fx * fy)

gy, gx = np.gradient(e, 1000.0 / S)                  # rise over run; y grows to the south
sl = np.hypot(gx, gy)
k = np.arctan(sl * 4.0) / np.maximum(sl, 1e-9)       # exaggerate gentle slopes, compress steep ones
nx, ny = -gx * k, -gy * k
lx, ly, lz = -0.55, -0.62, 0.56                      # light from the north-west
norm = np.sqrt(nx * nx + ny * ny + 1)
hs = (nx * lx + ny * ly + lz) / norm
v = 128 + (hs - lz) * 210
v[e <= 0.5] = 128
v[outside] = 128
img = Image.fromarray(np.clip(v, 0, 255).astype(np.uint8), "L")
img.save(WEB + "/shade.jpg", quality=80, optimize=True)
print("shade", img.size, os.path.getsize(WEB + "/shade.jpg") // 1024, "KB", "range", float(v.min()), float(v.max()), "std", float(v.std()))
