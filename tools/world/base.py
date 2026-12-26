"""What every step shares: the place, the map layers, and handing over what goes into the game.
The city is built in tiles of 500 m, each in a process of its own (build_world.py). A step works on one tile: `area` is the tile, whose things are written out,
`wide` has 100 m of neighbours around it, so that streets, sidewalks and shade go on across the edge. X0, X1, Z0, Z1 are the bounds of the tile."""
import gzip
import json
import math
import numpy as np
import pyarrow.parquet as pq
import random
import shapely
import sys
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import box

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
STEP = 5  # metres between the points of the ground
TILE, OFF, MARGIN = 500, -150, 100  # tile (i, j) reaches from x = 500 i and z = 500 j - 150
utm = Transformer.from_crs(4326, 25832, always_xy=True)
geo = Transformer.from_crs(25832, 4326, always_xy=True)
E0, N0 = 368785, 5650566  # Konrad-Adenauer-Platz, the origin of the whole city
AREAS = json.loads((Path(__file__).parent / "areas.json").read_text())  # name: [x0, x1, z0, z1]
name_of = lambda r: (r["names"] or {}).get("primary") if r["names"] else None

def tiles_of(names=None):
    return sorted({(i, j) for n, (x0, x1, z0, z1) in AREAS.items() if not names or n in names for i in range(x0 // TILE, x1 // TILE) for j in range((z0 - OFF) // TILE, (z1 - OFF) // TILE)})

def local(shapes):
    def f(c):
        e, n = utm.transform(c[:, 0], c[:, 1]); return np.c_[np.asarray(e) - E0, N0 - np.asarray(n)]
    return shapely.make_valid(shapely.transform(shapes, f))

# Read once, before the tiles go their own ways.
LAYERS, SURVEY = {}, None
def shifted(line, knots):
    """A line moved sideways, by as much as the knots [metres from its beginning, metres to the left] say there; the last knot is at its end."""
    c = shapely.get_coordinates(shapely.segmentize(line, 2)); s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    d = np.gradient(c, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]; k = np.array(knots, float)
    return shapely.LineString(c + np.c_[-d[:, 1], d[:, 0]] * np.interp(s / s[-1] * k[-1, 0], k[:, 0], k[:, 1])[:, None]).simplify(.05)

def load():
    global SURVEY
    moved = json.loads(p.read_text()) if (p := SRC / "road-shifts.json").exists() else {}  # to the middle of the carriageway in the cadastre (tools/measure_roads.py)
    for p in (SRC / "overture").glob("*.parquet"):
        rows = pq.read_table(p).to_pylist(); shapes = local(shapely.from_wkb([r.pop("geometry") for r in rows]))
        if p.stem == "segments":
            old = list(shapes); shapes = np.array([shifted(g, moved[r["id"]]) if r["id"] in moved and g.geom_type == "LineString" else g for r, g in zip(rows, shapes)], dtype=object); joint = {}
            for i, g in enumerate(old):
                if g is not shapes[i]: c = shapely.get_coordinates(g); [joint.setdefault(tuple(np.round(c[e], 3)), []).append((i, e)) for e in (0, -1)]
            for ends in joint.values():  # where two moved segments go on into each other, both end in the same point
                if len(ends) > 1:
                    m = np.mean([shapely.get_coordinates(shapes[i])[e] for i, e in ends], axis=0)
                    for i, e in ends: c = shapely.get_coordinates(shapes[i]).copy(); c[e] = m; shapes[i] = shapely.LineString(c)
        for r, g in zip(rows, shapes): r["g"] = g
        LAYERS[p.stem] = rows, shapely.STRtree(shapes)
    d = json.load(gzip.open(SRC / "lod2.json.gz")); assert d["origin"] == [E0, N0]
    once = {}; [once.setdefault(b[0], b) for b in d["buildings"]]; d["buildings"] = list(once.values())  # the file of 2026-12-26 has houses made of parts twice where a tile was fetched again
    at = np.array([np.array(b[5][0][1][:2]) / 100 for b in d["buildings"]])
    SURVEY = d["buildings"], at, {b[0]: b[1] for b in d["buildings"]}

def layer(name, reach=400):
    """The things of a layer of the map in and around the tile."""
    rows, tree = LAYERS[name]
    for i in np.sort(tree.query(box(X0 - reach, Z0 - reach, X1 + reach, Z1 + reach), predicate="intersects")): yield dict(rows[i])

def survey(reach=200):
    """The surveyed buildings in and around the tile, and the use of every building of the city."""
    b, at, function = SURVEY; k = (at[:, 0] > X0 - reach) & (at[:, 0] < X1 + reach) & (at[:, 1] > Z0 - reach) & (at[:, 1] < Z1 + reach)
    return [b[i] for i in np.flatnonzero(k)], function

def use_tile(i, j):
    global X0, X1, Z0, Z1, area, wide
    X0, Z0 = i * TILE, j * TILE + OFF; X1, Z1 = X0 + TILE, Z0 + TILE
    area, wide = box(X0, Z0, X1, Z1), box(X0 - MARGIN, Z0 - MARGIN, X1 + MARGIN, Z1 + MARGIN); shapely.prepare(area); shapely.prepare(wide)
    random.seed(7)

inside = lambda x, z: X0 <= x < X1 and Z0 <= z < Z1  # each thing belongs to exactly one tile
near, far = {}, {}  # what the game loads when the player comes close, and what it knows of the whole city
def dump(name, value): near[name.removesuffix(".json")] = value
