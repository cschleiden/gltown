"""Roads, paths and rails."""
import shapely
import shapely.affinity
from .base import area, dump, layer, name_of
from .buildings import solids

WIDTH = dict(motorway=11, trunk=9, primary=8.5, secondary=7.5, tertiary=7, residential=5.5, unclassified=5.5, living_street=5,
             service=3.6, pedestrian=5, track=2.6, cycleway=2, footway=1.8, path=1.4, steps=2, bridleway=1.6, unknown=3)
DRIVE = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "pedestrian", "track"}
roads, rails, road_shapes, ways, tracks = [], [], [], [], []  # ways: (line, width, kind, has sidewalks)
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
    g = r["g"].intersection(area)
    for l in getattr(g, "geoms", [g]):
        if l.geom_type != "LineString" or l.length < 1: continue
        l = l.simplify(.15)
        p = [round(v * 10) for c in l.coords for v in c]
        if kind == 2: rails.append(p); tracks.append(l); continue
        walk = 1 if r["class"] in ("primary", "secondary", "tertiary", "residential", "unclassified") else 0
        look = 2 if r["class"] in ("pedestrian", "living_street") else 3 if r["class"] == "steps" else kind
        roads.append([p, w, look, name_of(r) or "", walk]); ways.append((l, w, look, walk))
        road_shapes.append((l, w + 3 * walk, r["class"]))
print("roads", len(roads), "rails", len(rails), "named streets", len({r[3] for r in roads if r[3]}))
solid_tree = shapely.STRtree(solids)
def through(l): k = solid_tree.query(l, predicate="intersects"); return l.intersection(shapely.union_all([solids[i] for i in k])).length if len(k) else 0
hit = [(round(d), c) for l, w, c in road_shapes if c in DRIVE - {"service", "track"} and (d := through(l)) > 3]
print("public roads running through buildings:", len(hit), hit)
dump("roads.json", dict(roads=roads, rails=rails))
