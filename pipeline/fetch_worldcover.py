"""Fetch ESA WorldCover 2021 v200 at ~1 km by reading COG overviews straight from the public S3 bucket."""
import os, sys, numpy as np, rasterio
from rasterio.enums import Resampling
from concurrent.futures import ThreadPoolExecutor
OUT = sys.argv[1]
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2')
N = 300  # 3 deg / 300 = 0.01 deg
def get(t):
    lat, lon = t
    name = f"N{lat:02d}E{lon:03d}"
    dst = os.path.join(OUT, name + '.npy')
    if os.path.exists(dst): return name, 'cached'
    url = f"/vsicurl/https://esa-worldcover.s3.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{name}_Map.tif"
    try:
        with rasterio.open(url) as ds:
            a = ds.read(1, out_shape=(N, N), resampling=Resampling.mode)
        np.save(dst, a); return name, 'ok'
    except Exception as e:
        return name, 'ERR ' + str(e)[:80]
tiles = [(la, lo) for la in range(18, 39, 3) for lo in range(57, 84, 3)]
with ThreadPoolExecutor(8) as ex:
    for n, s in ex.map(get, tiles): print(n, s, flush=True)
