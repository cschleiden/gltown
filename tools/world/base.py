"""What every step shares: the place, the map layers, and writing a file for the game."""
import base64
import gzip
import json
import numpy as np
import pyarrow.parquet as pq
import random
import shapely
import shapely.affinity
import sys
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
X0, X1, Z0, Z1 = -1500, 1500, -1050, 1250
STEP = 5
utm = Transformer.from_crs(4326, 25832, always_xy=True)
geo = Transformer.from_crs(25832, 4326, always_xy=True)
E0, N0 = (round(v) for v in utm.transform(7.1303, 50.9917))
random.seed(7)

def local(g):
    def f(x, y, z=None):
        e, n = utm.transform(x, y)
        return np.asarray(e) - E0, N0 - np.asarray(n)
    return transform(f, g)

def layer(name):
    for r in pq.read_table(SRC / "overture-city-centre" / f"{name}.parquet").to_pylist():
        r["g"] = shapely.make_valid(local(shapely.from_wkb(r["geometry"])))
        yield r

def dump(name, value):
    p = OUT / name
    p.write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False))
    print(name, p.stat().st_size // 1024, "KB")

def pack(value): return base64.b64encode(gzip.compress(json.dumps(value, separators=(",", ":")).encode(), 9, mtime=0)).decode()  # zipped, for large files

area = box(X0, Z0, X1, Z1)
name_of = lambda r: (r["names"] or {}).get("primary") if r["names"] else None
