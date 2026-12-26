"""Make the map that the game shows (M, and the small one in the corner): web/data/map.json and the squares in map/, sharp at every zoom because they hold outlines instead of a picture.
usage: build_map.py DATA_DIR WEB_DATA_DIR      after build_world.py, whose landmarks and shops it takes over, so that the map names what stands in the street. Under a minute.
Everything the map layers hold around the areas is in it, also a strip beyond the edge of the built city, which the game shows paler.
All lengths are in decimetres in the game's frame. A line or ring is [x, z, dx, dz, dx, dz, ...]: its first point, then the way to each next one."""
import base64
import gzip
import json
import math
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
import shapely
import shapely.geometry
import shapely.ops
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import box
from world import base
from world.base import LAYERS, OUT, name_of
from world.squares import split_map

unpack = lambda p: json.loads(gzip.decompress(base64.b64decode(json.loads(p.read_text()))))
base.load(); layer = lambda n: LAYERS[n][0]
city = unpack(OUT / "city.json"); x0, z0, x1, z1 = city["bounds"]; EDGE = 400; frame = box(x0 - EDGE, z0 - EDGE, x1 + EDGE, z1 + EDGE)
polys = lambda g, least=0: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
lines = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "LineString" and p.length > .5]

def steps(coords):
    q = np.round(np.asarray(coords)[:, :2] * 10).astype(int); d = np.diff(q, axis=0); d = d[(d != 0).any(1)]; return [*map(int, q[0]), *map(int, d.ravel())]
def rings(p): p = shapely.geometry.polygon.orient(p); return [steps(r.coords[:-1]) for r in (p.exterior, *p.interiors)]  # holes run the other way round

# Areas, in the order they are painted.
GROUND = dict(built="residential retail commercial", works="industrial works railway", civic="school college kindergarten schoolyard hospital clinic religious", field="farmland farmyard meadow grass golf_course fairway greenfield",
              soil="construction brownfield quarry", park="park garden village_green orchard allotments recreation_ground water_park cemetery grave_yard green tee flowerbed camp_site", pitch="pitch track playground", square="pedestrian plaza")
kind_of = {c: k for k, l in GROUND.items() for c in l.split()}; shapes = defaultdict(list)
for r in layer("land_use"):
    if r["class"] in kind_of: shapes[kind_of[r["class"]]] += polys(r["g"])
for r in layer("land"):
    if r["class"] in ("forest", "wood", "scrub", "shrubbery"): shapes["wood"] += polys(r["g"])
    elif r["class"] in ("grass", "grassland", "wetland"): shapes["field"] += polys(r["g"])
for r in layer("infra"):
    if r["class"] == "parking": shapes["parking"] += polys(r["g"])
for r in layer("water"):
    if r["class"] not in ("sea", "basin", "ditch") and not r["is_intermittent"]: shapes["water"] += polys(r["g"])
areas = {k: [rings(p) for p in polys(shapely.union_all(shapes[k]).intersection(frame).simplify(.6), 20)] for k in ("built", "works", "civic", "field", "soil", "park", "wood", "pitch", "square", "parking", "water")}
streams = [steps(l.coords) for l in lines(shapely.line_merge(shapely.union_all([r["g"] for r in layer("water") if r["class"] == "stream" and "Line" in r["g"].geom_type and not r["is_intermittent"] and (r.get("level") or 0) >= 0]).intersection(frame)).simplify(.5))]

# Streets: whole ones where they go on under the same name, so that the name can run along them. [class, name, level, line]
CLASS = dict(primary=0, secondary=0, tertiary=1, unclassified=2, residential=2, living_street=2, pedestrian=3, service=4, unknown=4, track=5, path=5, footway=5, cycleway=5, bridleway=5, steps=6)
found = defaultdict(list)
def levels(r):  # stretches of a segment on a bridge (1) or in a tunnel (-1)
    at = [(f.get("between") or [0, 1], 1 if "is_bridge" in f["values"] else -1) for f in r["road_flags"] or [] if {"is_bridge", "is_tunnel"} & set(f["values"])]
    cuts = sorted({0, 1, *(v for b, _ in at for v in b)})
    for a, b in zip(cuts, cuts[1:]): yield a, b, next((s for (p, q), s in at if p <= a and b <= q), 0)
for r in layer("segments"):
    if r["subtype"] != "road" or r["class"] not in CLASS: continue
    for a, b, level in levels(r): found[CLASS[r["class"]], name_of(r) or "", level].append(shapely.ops.substring(r["g"], a, b, normalized=True) if (a, b) != (0, 1) else r["g"])
roads = [[k, n, level, steps(l.coords)] for (k, n, level), ls in sorted(found.items(), key=lambda i: -i[0][0]) for l in lines(shapely.line_merge(shapely.union_all(ls).intersection(frame)).simplify(.3))]

# The way there (web/src/route.js): stretches between two junctions, [from, to, class, who, name, line]. who: 1 on foot, 2 by car along the line, 4 by car against it.
# Only what lies in the built city, and only what can be reached from everywhere else, so that there always is a way. Bans on turning are not in it.
built = shapely.union_all([box(i * base.TILE, j * base.TILE + base.OFF, (i + 1) * base.TILE, (j + 1) * base.TILE + base.OFF) for i, j in base.tiles_of()]); shapely.prepare(built)
def allowed(r, a, b):
    k = CLASS[r["class"]]; who = 1 | (6 if k in (0, 1, 2, 4) else 0)
    for x in r["access_restrictions"] or []:
        p, q = x.get("between") or (0, 1); w = x["when"] or {}; mode = set(w.get("mode") or [])
        if x["access_type"] != "denied" or not p <= (a + b) / 2 <= q or w.get("during"): continue
        cars, feet = not mode or bool(mode & {"motor_vehicle", "car", "vehicle"}), not mode or "foot" in mode
        if w.get("heading"): who &= ~((2 if w["heading"] == "forward" else 4) if cars else 0)
        else: who &= ~(6 * cars | feet)
    return who
nodes, ways = {}, []
for r in layer("segments"):
    if r["subtype"] != "road" or r["class"] not in CLASS: continue
    for u, v in zip(c := sorted(r["connectors"], key=lambda c: c["at"]), c[1:]):
        l = shapely.ops.substring(r["g"], u["at"], v["at"], normalized=True)
        if l.length < .1 or not built.contains(l): continue
        ways.append([*(nodes.setdefault(k["connector_id"], len(nodes)) for k in (u, v)), CLASS[r["class"]], allowed(r, u["at"], v["at"]), name_of(r) or "", l.simplify(.3)])
def largest(edges):  # the largest part in which every junction can be reached from every other
    a, b = np.array(edges).T; n = connected_components(csr_matrix((np.ones(len(a)), (a, b)), shape=(len(nodes),) * 2), connection="strong")[1]; return n == np.bincount(n).argmax()
feet = largest([e for a, b, _, who, *_ in ways if who & 1 for e in ((a, b), (b, a))]); cars = largest([e for a, b, _, who, *_ in ways for e in ([(a, b)] if who & 2 else []) + ([(b, a)] if who & 4 else [])])
for w in ways: w[3] &= (1 if feet[w[0]] and feet[w[1]] else 0) | (6 if cars[w[0]] and cars[w[1]] else 0)
ways = [[*w[:5], steps(w[5].coords)] for w in ways if w[3]]
rails = [steps(l.coords) for l in lines(shapely.line_merge(shapely.union_all([r["g"] for r in layer("segments") if r["subtype"] == "rail"]).intersection(frame)).simplify(.3))]

# Houses: the surveyed outlines, the parts of a house as one. 0 a house, 1 public, 2 trade, 3 a garage or shed, 4 a landmark
b, _, function = base.SURVEY; parts, use = defaultdict(list), {}
for h in b:
    key = h[4] or h[0]; code = function.get(key) or h[1] or "0_0"; sort, n = map(int, code.split("_"))
    if sort in (53001, 51002) or n in (1610, 1611): continue
    use[key] = 1 if n >= 3000 and sort == 31001 else 3 if n in (2460, 2461, 2463, 2465, 1310) else 2 if 2000 <= n < 3000 else 0
    parts[key] += [shapely.make_valid(shapely.Polygon(np.array(f[1]).reshape(-1, 3)[:, :2] / 100)) for f in h[5] if f[0] == 2 and len(f[1]) > 9]
whole = [(use[k], p) for k, v in parts.items() for p in polys(shapely.union_all(v).buffer(.05).simplify(.25), 6) if frame.intersects(p)]
have = shapely.STRtree([p for _, p in whole])
for r in layer("buildings"):  # newer than the survey
    if r["g"].area > 30 and not r["is_underground"] and frame.contains(r["g"]) and any((s["dataset"] or "") == "OpenStreetMap" for s in r["sources"] or []) and not len(have.query(r["g"], predicate="intersects")): whole += [(0, p) for p in polys(r["g"].simplify(.25))]
tree = shapely.STRtree([p for _, p in whole]); marks = {int(tree.nearest(shapely.Point(p["x"], p["z"]))) for p in city["places"]}
houses = [[4 if i in marks else u, *rings(p)] for i, (u, p) in enumerate(whole)]

# What has a name: [kind, x, z, name]. Shops are the ones the game draws, landmarks have their signs.
spots, taken = [], Counter()
def put(kind, x, z, name, apart=0):
    if not frame.contains(shapely.Point(x, z)) or any(s[3] == name and s[0] == kind and math.dist(s[1:3], (x, z)) < apart for s in spots): return
    spots.append([kind, round(x), round(z), name]); taken[kind] += 1
CHURCH = ("St. ", "kirche", "Kirche")
for p in city["places"]: put("church" if any(c in p["name"] for c in CHURCH) else "pool" if "bad" in p["name"] else "landmark", p["x"], p["z"], p["name"])
for l in city["rail"]:
    w = np.array(l["way"]).reshape(-1, 3)[:, :2] / 100; s = np.r_[0, np.cumsum(np.hypot(*np.diff(w, axis=0).T))]
    for stop in l["stops"]: m = (stop["a"] + stop["b"]) / 2; put("train", np.interp(m, s, w[:, 0]), np.interp(m, s, w[:, 1]), stop.get("name") or l["name"])
SHOP = dict(food="food", bakery="bakery", cafe="cafe", restaurant="restaurant", pharmacy="pharmacy", bank="bank")
for f in sorted((OUT / "tiles").glob("*.json")):
    d = unpack(f)["shops"]
    for s in d["shops"]: put(SHOP.get(d["kinds"][s[5]], "shop"), s[0] / 10 - s[2] / 1000 * 3, s[1] / 10 - s[3] / 1000 * 3, s[6], 30)
for r in layer("land_use"):
    if (n := name_of(r)) and (k := dict(school="school", college="school", hospital="hospital", park="park", cemetery="cemetery").get(r["class"])): c = r["g"].representative_point(); put(k, c.x, c.y, n, 400)
for r in layer("infra"):
    if r["class"] == "bus_stop" and name_of(r): c = r["g"].centroid; put("bus", c.x, c.y, name_of(r), 120)
    elif r["class"] == "parking" and name_of(r): c = r["g"].representative_point(); put("parking", c.x, c.y, name_of(r), 100)
districts = [[r["subtype"] == "macrohood" and 1 or 0, round(r["g"].x), round(r["g"].y), name_of(r)] for r in layer("divisions") if r["subtype"] in ("macrohood", "neighborhood") and frame.contains(r["g"])]
districts.append([1, 60, 20, "Stadtmitte"])  # the map has no point for it

out = dict(frame=[round(v) for v in frame.bounds], areas=areas, streams=streams, roads=roads, ways=ways, rails=rails, houses=houses, spots=spots, districts=districts)
split_map(out, base.TILE, base.OFF, OUT, lambda v: json.dumps(base64.b64encode(gzip.compress(json.dumps(v, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)).decode()))
print(len(houses), "houses,", len(roads), "streets and paths,", len(ways), "stretches between junctions,", sum(w[3] > 1 for w in ways), "for cars,", {k: len(v) for k, v in areas.items()}, dict(taken), [d[3] for d in districts])
if (base.SRC / "buses.json").exists(): subprocess.run([sys.executable, Path(__file__).with_name("bus_ways.py"), base.SRC, OUT], check=True)  # the bus lines name the stretches of street by their place in the map, so they go with it
