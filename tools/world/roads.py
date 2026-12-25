"""Roads, paths and rails."""
import shapely
import shapely.affinity
from .base import area, dump, layer, name_of, pack
from .buildings import SPANS, solids
from .decks import deck
from .levels import Survey, Way, find, flat
from .surfaces import union
from .terrain import bare, even, hand_over, lie

WIDTH = dict(motorway=11, trunk=9, primary=8.5, secondary=7.5, tertiary=7, residential=5.5, unclassified=5.5, living_street=5,
             service=3.6, pedestrian=5, track=2.6, cycleway=2, footway=1.8, path=1.4, steps=2, bridleway=1.6, unknown=3)
DRIVE = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "pedestrian", "track"}
roads, rails, road_shapes, ways, tracks, streets = [], [], [], [], [], []  # ways: (line, width, kind, has sidewalks); streets: (line, width, class, one way, link, name)
def oneway(r): return any(a["access_type"] == "denied" and not a["between"] and (w := a["when"] or {}).get("heading") == "backward" and not w.get("mode") for a in r["access_restrictions"] or [])
segments, crossed = [], []
for r in layer("segments"):
    whole = lambda flags, what: any(what in (f["values"] or []) and not f["between"] for f in flags or [])
    if r["g"].geom_type != "LineString" or r["g"].length < .3: continue
    if r["subtype"] == "road":
        if r["class"] not in WIDTH: continue
        look = 2 if r["class"] in ("pedestrian", "living_street") else 3 if r["class"] == "steps" else 0 if r["class"] in DRIVE else 1; walk = r["class"] in ("primary", "secondary", "tertiary", "residential", "unclassified")
        segments.append((Way(r["g"], 3 if r["subclass"] == "driveway" else WIDTH[r["class"]], look, walk, name_of(r) or "", r["class"], (oneway(r), whole(r["road_flags"], "is_link"))), r["road_flags"]))
    elif r["subtype"] == "rail" and not whole(r["rail_flags"], "is_abandoned"): segments.append((Way(r["g"], 3, "rail", False, "", "rail"), r["rail_flags"]))
solid_tree = shapely.STRtree(solids)
def through(l): k = solid_tree.query(l, predicate="intersects"); return l.intersection(shapely.union_all([solids[i] for i in k])).length if len(k) else 0
survey = Survey(SPANS); levels, ground_ways = find(segments, survey, bare, lambda l: through(l) > .5 * l.length, area)
on_ground = [w for w in ground_ways if w.kind in (0, 2) and w.w >= 3.5]; ground_at = shapely.STRtree([w.line for w in on_ground])
for v in levels:  # streets below a bridge and in front of a tunnel
    own = union([flat(l.way.line, l.way.half) for l in v.lines if l.role == "span"]); ramps = union([flat(l.way.line, l.way.half + 2) for l in v.lines if l.role == "ramp"]) if v.sort == "bridge" else own; m = [w.line.intersection(own) for w in (on_ground[i] for i in ground_at.query(own, predicate="intersects"))]
    where = [c for c in m if not c.is_empty and v.top(*c.centroid.coords[0])[0] - bare(c.centroid.coords)[0] > 3] if v.sort == "bridge" else [shapely.Point((a + c) / 2, (b + d) / 2) for a, b, c, d, _, _ in v.caps]
    if where: where = union(where); even([(on_ground[i].line.intersection(where.buffer(50)), on_ground[i].half) for i in ground_at.query(where, predicate="dwithin", distance=50) if on_ground[i].line.intersection(where.buffer(50)).geom_type == "LineString"], where, lambda p: shapely.contains_xy(ramps, *p.T))
hand_over()
for w in ground_ways:
    for l in shapely.get_parts(w.line.intersection(area)):
        if l.geom_type != "LineString" or l.length < 1: continue
        l = l.simplify(.15); p = [round(v * 10) for c in l.coords for v in c]
        if w.kind == "rail": rails.append(p); tracks.append(l); continue
        roads.append([p, w.w, w.kind, w.name, int(w.side)]); ways.append((l, w.w, w.kind, int(w.side))); road_shapes.append((l, w.w + 3 * w.side, w.cls))
        if w.side: streets.append((l, w.w, w.cls, *w.more, w.name))
carriages = shapely.STRtree([flat(l, w / 2) for l, w, _, side in ways if side])
below = shapely.STRtree([l.buffer(w / 2) for l, w, _ in road_shapes] + [l.buffer(1.8) for l in tracks])
decks = [deck(v, survey.solids, lie, lambda g: len(below.query(g, predicate="intersects")) > 0, lambda g: union([carriages.geometries[i] for i in carriages.query(g, predicate="intersects")])) for v in levels]
roads += [[[round(v * 10) for c in l.way.line.coords for v in c], l.way.w, l.way.kind, l.way.name, int(l.way.side), 1 if v.sort == "bridge" else 2] for v in levels for l in v.lines if l.way.kind != "rail"]  # the last: 1 on a bridge, 2 in a tunnel
clear_of = union([v.shape.buffer(1) if v.sort == "bridge" else v.hole.buffer(1) for v in levels])  # no trees, lamps or cars here
print("levels:", [(v.sort, sorted({l.way.name or l.way.cls for l in v.lines}), "survey" if v.surveyed else "ground", round(v.clearance, 1)) for v in levels])
print("roads", len(roads), "rails", len(rails), "named streets", len({r[3] for r in roads if r[3]}))
hit = [(round(d), c) for l, w, c in road_shapes if c in DRIVE - {"service", "track"} and (d := through(l)) > 3]
print("public roads running through buildings:", len(hit), hit)
dump("roads.json", dict(roads=roads, rails=rails)); dump("levels.json", pack(decks))
