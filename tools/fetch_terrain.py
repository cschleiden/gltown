"""Fetch the ground model: Geobasis NRW DGM1 (1 m laser survey, dl-de/zero-2-0) as repackaged by Mapterhorn.
usage: fetch_terrain.py OUT_DIR    needs: pip install pmtiles"""
import math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from pmtiles.reader import Reader

BASE = "https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/mapterhorn/mapterhorn/"
WEST, SOUTH, EAST, NORTH = 7.105, 50.979, 7.155, 51.004
Z = 16
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

def reader(name):
    def get(offset, length):
        r = urllib.request.Request(BASE + name, headers={"Range": f"bytes={offset}-{offset + length - 1}"})
        return urllib.request.urlopen(r, timeout=60).read()
    return Reader(get)

def tile(lon, lat):
    n = 2 ** Z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)

(x0, y0), (x1, y1) = tile(WEST, NORTH), tile(EAST, SOUTH)
source = reader(f"6-{x0 >> (Z - 6)}-{y0 >> (Z - 6)}.pmtiles")
def save(t):
    data = source.get(Z, *t)
    assert data, f"no tile {t}"
    (out / f"{Z}-{t[0]}-{t[1]}.webp").write_bytes(data)
tiles = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
with ThreadPoolExecutor(8) as pool: list(pool.map(save, tiles))
print(len(tiles), "tiles")
