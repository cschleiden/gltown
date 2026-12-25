"""Counts where fences, hedges and walls stand on something they must not cross: python tests/fences.py DATA web/data [OUT.jpg X Z SIZE]
Tracks, streets, paths and water come straight from the map, not from the steps of build_world.py; tunnels, bridges, streams in pipes and tracks that are gone do not count. Fails if a track or a street is crossed."""
import base64, collections, gzip, json, sys
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
import shapely
from pyproj import Transformer

DATA, WEB = Path(sys.argv[1]), Path(sys.argv[2]); utm = Transformer.from_crs(4326, 25832, always_xy=True); NAMES = "hedge", "bars", "lattice", "pickets", "screen", "wall"
def local(c): e, n = utm.transform(c[:, 0], c[:, 1]); return np.c_[np.asarray(e) - 368785, 5650566 - np.asarray(n)]
def read(name): r = pq.read_table(DATA / "overture" / f"{name}.parquet").to_pylist(); g = shapely.make_valid(shapely.transform(shapely.from_wkb([x["geometry"] for x in r]), local)); return list(zip(r, g))
unpack = lambda p: json.loads(gzip.decompress(base64.b64decode(json.loads(p.read_text()))))
edges = []
for p in sorted((WEB / "tiles").glob("*.json")):
    for what, look, high, d in unpack(p)["gardens"]["edges"]:
        c = np.cumsum(np.array(d).reshape(-1, 2), 0) / 100
        if len(c) > 1: edges.append((what, high, shapely.LineString(c)))
tree = shapely.STRtree([e[2] for e in edges]); DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"}
plain = lambda r, g: "Line" in g.geom_type and not any(f["values"] and {"is_bridge", "is_tunnel", "is_abandoned"} & set(f["values"]) for f in (r.get("road_flags") or []) + (r.get("rail_flags") or []))
segments = read("segments"); sorts = {"tracks": [g for r, g in segments if r["subtype"] == "rail" and plain(r, g)], "streets": [g for r, g in segments if r["class"] in DRIVE and plain(r, g)], "paths": [g for r, g in segments if r["class"] in ("footway", "path", "cycleway", "track", "steps", "pedestrian") and plain(r, g)], "water": [g for r, g in read("water") if not r["is_intermittent"] and (r.get("level") or 0) >= 0 and r["class"] != "swimming_pool"]}
print("metres:", {NAMES[k]: round(sum(e[2].length for e in edges if e[0] == k)) for k in range(6)}); bad = 0
for name, shapes in sorts.items():
    a, b = tree.query(shapes, predicate="intersects"); n = collections.Counter(NAMES[edges[i][0]] for i in set(b)); print(name, "crossed", len(b), dict(n), [tuple(round(v) for v in edges[i][2].centroid.coords[0]) for i in list(dict.fromkeys(b))[:6]]); bad += len(b) if name in ("tracks", "streets") else 0
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    x0, z0, s = map(float, sys.argv[4:7]); k = 1000 / s; im = Image.new("RGB", (1000, 1000), "#f4f1ea"); g = ImageDraw.Draw(im); at = lambda l: [((x - x0) * k, (z - z0) * k) for x, z in shapely.get_coordinates(l)]
    for name, colour, wide in (("streets", "#c9c9c9", 6), ("paths", "#dcd3b8", 2), ("tracks", "#222222", 2)):
        for l in sorts[name]:
            for q in shapely.get_parts(l): g.line(at(q), fill=colour, width=max(1, round(wide * k)) if name != "tracks" else 3)
    for w, h, l in edges: g.line(at(l), fill=("#1f9d3a", "#d63aa8", "#c26a00", "#c26a00", "#7a3ad6", "#d62b1f")[w], width=3)
    im.save(sys.argv[3], quality=90)
sys.exit(bad > 0)
