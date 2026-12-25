"""Roads, paths and rails. Whole streets are laid out, also where they leave the tile, so that both sides of its edge agree; the game gets what lies in the tile."""
import shapely
import shapely.affinity
from shapely.ops import substring
from .base import area, layer, name_of, wide
from .buildings import solids
from .railway import OWN

WIDTH = dict(motorway=11, trunk=9, primary=8.5, secondary=7.5, tertiary=7, residential=5.5, unclassified=5.5, living_street=5,
             service=3.6, pedestrian=5, track=2.6, cycleway=2, footway=1.8, path=1.4, steps=2, bridleway=1.6, unknown=3)
DRIVE = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "pedestrian", "track"}
roads, rails, road_shapes, ways, tracks, streets = [], [], [], [], [], []  # ways: (line, width, kind, has sidewalks); streets: (line, width, class, one way, link, name)
def oneway(r): return any(a["access_type"] == "denied" and not a["between"] and (w := a["when"] or {}).get("heading") == "backward" and not w.get("mode") for a in r["access_restrictions"] or [])
def above(r):  # without the stretches that run in a tunnel
    g, deep = r["g"], sorted(f["between"] for f in (r["road_flags"] or []) + (r["rail_flags"] or []) if "is_tunnel" in (f["values"] or []) and f["between"]); ends = [0, *(v for b in deep for v in b), 1]
    return g if not deep or g.geom_type != "LineString" else shapely.MultiLineString([substring(g, a * g.length, b * g.length) for a, b in zip(ends[::2], ends[1::2]) if (b - a) * g.length > .5])
for r in layer("segments"):
    whole = lambda flags, what: any(what in (f["values"] or []) and not f["between"] for f in flags or [])
    if r["subtype"] == "road":
        if whole(r["road_flags"], "is_tunnel") or r["class"] not in WIDTH: continue
        w = WIDTH[r["class"]]
        if r["subclass"] == "driveway": w = 3
        kind = 0 if r["class"] in DRIVE else 1
    elif r["subtype"] == "rail":
        if whole(r["rail_flags"], "is_abandoned") or whole(r["rail_flags"], "is_tunnel"): continue
        w, kind = 3, 2
    else: continue
    for l in shapely.get_parts(above(r)):
        if l.geom_type != "LineString" or l.length < 1 or not wide.intersects(l): continue
        l = l.simplify(.15); inner = [[round(v * 10) for c in q.coords for v in c] for q in shapely.get_parts(l.intersection(area)) if q.geom_type == "LineString" and q.length > .3]
        if kind == 2: rails += inner if r["id"] not in OWN else []; tracks.append(l); continue  # the S-Bahn and its yard are in rails.py
        walk = 1 if r["class"] in ("primary", "secondary", "tertiary", "residential", "unclassified") else 0
        look = 2 if r["class"] in ("pedestrian", "living_street") else 3 if r["class"] == "steps" else kind
        roads += [[p, w, look, name_of(r) or "", walk] for p in inner]; ways.append((l, w, look, walk))
        if walk: streets.append((l, w, r["class"], oneway(r), whole(r["road_flags"], "is_link"), name_of(r) or ""))
        road_shapes.append((l, w + 3 * walk, r["class"]))
print("roads", len(roads), "rails", len(rails), "named streets", len({r[3] for r in roads if r[3]}))
solid_tree = shapely.STRtree(solids)
def through(l): k = solid_tree.query(l, predicate="intersects"); return l.intersection(shapely.union_all([solids[i] for i in k])).length if len(k) else 0
hit = [(round(d), c) for l, w, c in road_shapes if c in DRIVE - {"service", "track"} and (d := through(l)) > 3]
print("public roads running through buildings:", len(hit), hit)
