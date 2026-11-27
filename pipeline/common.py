"""Shared projection + hex-grid maths for the pipeline.

Map space: kilometres in an Albers equal-area projection centred on Pakistan,
x to the east, y to the SOUTH (screen-style), origin at the grid's top-left hex centre.
Hexes are pointy-top, 10 km flat-to-flat, stored in odd-r offset coordinates.
"""
import math, base64
import numpy as np
from pyproj import Transformer

PROJ = "+proj=aea +lat_1=25 +lat_2=35.5 +lat_0=30 +lon_0=70 +datum=WGS84 +units=m"
_fwd = Transformer.from_crs("EPSG:4326", PROJ, always_xy=True)
_inv = Transformer.from_crs(PROJ, "EPSG:4326", always_xy=True)

HEX_W = 10.0                       # km, flat-to-flat (column spacing)
HEX_S = HEX_W / math.sqrt(3)       # km, centre-to-corner
ROW_H = 1.5 * HEX_S                # km, row spacing

# projected extent (km) of the grid: official outline bbox + margin
X_MIN, X_MAX = -1010.0, 1010.0     # east-west
Y_NORTH, Y_SOUTH = 900.0, -1130.0  # projected northing of top and bottom rows
COLS = int((X_MAX - X_MIN) / HEX_W) + 1
ROWS = int((Y_NORTH - Y_SOUTH) / ROW_H) + 1


def to_map(lon, lat):
    """lon/lat (deg) -> map km (x east, y south) relative to the grid origin."""
    x, y = _fwd.transform(lon, lat)
    return np.asarray(x) / 1000.0 - X_MIN, Y_NORTH - np.asarray(y) / 1000.0


def to_lonlat(mx, my):
    return _inv.transform((np.asarray(mx) + X_MIN) * 1000.0, (Y_NORTH - np.asarray(my)) * 1000.0)


def hex_center(col, row):
    col = np.asarray(col); row = np.asarray(row)
    return HEX_W * (col + 0.5 * (row & 1)), ROW_H * row


def map_to_hex(mx, my):
    """map km -> (col,row) of the containing hex (vectorised); may fall outside the grid."""
    mx = np.asarray(mx, dtype=np.float64); my = np.asarray(my, dtype=np.float64)
    q = (math.sqrt(3) / 3 * mx - my / 3) / HEX_S
    r = (2.0 / 3 * my) / HEX_S
    x, z = q, r
    y = -x - z
    rx, ry, rz = np.round(x), np.round(y), np.round(z)
    dx, dy, dz = np.abs(rx - x), np.abs(ry - y), np.abs(rz - z)
    fx = (dx > dy) & (dx > dz)
    fy = ~fx & (dy > dz)
    fz = ~fx & ~fy
    rx = np.where(fx, -ry - rz, rx)
    rz = np.where(fz, -rx - ry, rz)
    q = rx.astype(np.int64); r = rz.astype(np.int64)
    col = q + (r - (r & 1)) // 2
    return col, r


def hex_index(lon, lat):
    """lon/lat -> flat hex index, -1 when outside the grid."""
    mx, my = to_map(lon, lat)
    col, row = map_to_hex(mx, my)
    ok = (col >= 0) & (col < COLS) & (row >= 0) & (row < ROWS)
    return np.where(ok, row * COLS + col, -1)


def b64(arr):
    return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode("ascii")
