"""Fetch the heights of trees: Meta's canopy height map v2 (about 1.2 m, CC BY 4.0) as repackaged on Source Cooperative.
usage: fetch_canopy.py OUT_FILE.tif    needs: pip install rasterio
Behind a proxy, GDAL reads HTTPS_PROXY and CURL_CA_BUNDLE."""
import math, sys
import rasterio
from rasterio.merge import merge
from rasterio.warp import transform_bounds

BASE = "/vsicurl/https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/tge-labs/meta-chm-v2/chm/"
BOX = 7.105, 50.979, 7.155, 51.004
Z = 10

def tile(lon, lat):
    n = 2 ** Z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)

def quadkey(x, y): return "".join(str((x >> i & 1) + 2 * (y >> i & 1)) for i in reversed(range(Z)))

(x0, y0), (x1, y1) = tile(BOX[0], BOX[3]), tile(BOX[2], BOX[1])
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
    parts = [rasterio.open(f"{BASE}{quadkey(x, y)}.tif") for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    data, at = merge(parts, bounds=transform_bounds(4326, 3857, *BOX))
with rasterio.open(sys.argv[1], "w", driver="GTiff", width=data.shape[2], height=data.shape[1], count=1, dtype=data.dtype, crs=3857, transform=at, compress="deflate") as f: f.write(data)
print(data.shape, "metres up to", data.max())
