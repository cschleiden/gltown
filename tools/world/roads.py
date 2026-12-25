"""Roads, paths and rails on the ground, and those on bridges and in tunnels. Whole streets are laid out, also where they leave the tile, so that both sides of its edge agree; the game gets what lies in the tile."""
import shapely
import shapely.affinity
from .base import area, dump, inside, wide
from .buildings import solids
from .decks import deck
from .levels import DRIVE, GROUND, LEVELS, SURVEYED, flat
from .railway import OWN
from .surfaces import union
from .terrain import ground_around

roads, rails, road_shapes, ways, tracks, streets = [], [], [], [], [], []  # ways: (line, width, kind, has sidewalks); streets: (line, width, class, one way, link, name)
flatten = lambda l: [[round(v * 10) for c in q.coords for v in c] for q in shapely.get_parts(l.intersection(area)) if q.geom_type == "LineString" and q.length > .3]
for w in GROUND:
    if w.line.length < 1 or not wide.intersects(w.line): continue
    l = w.line.simplify(.15); walk = int(w.side)
    if w.kind == "rail": rails += flatten(l) if w.more[0] not in OWN else []; tracks.append(l); continue  # the S-Bahn and its yard are in rails.py
    roads += [[p, w.w, w.kind, w.name, walk] for p in flatten(l)]; ways.append((l, w.w, w.kind, walk)); road_shapes.append((l, w.w + 3 * walk, w.cls))
    if walk: streets.append((l, w.w, w.cls, *w.more, w.name))
# Bridges and tunnels. Each is worked out by every tile it is near, since the ground opens where it begins, and handed over by the one that holds its middle.
levels, decks, joints = [], [], []; around = shapely.STRtree([w.line for w in GROUND])
def running(w): return lambda g: [GROUND[i] for i in around.query(g, predicate="dwithin", distance=w) if GROUND[i].line.dwithin(g, GROUND[i].w / 2)]
for v in LEVELS:
    box = union([l.way.line for l in v.lines]).buffer(12)
    if not box.intersects(wide): continue
    made = deck(v, SURVEYED, ground_around(box), lambda g: bool(running(6)(g)), lambda g: union([flat(w.line, w.w / 2) for w in running(6)(g) if w.side])); levels.append(v); joints += made["caps"]
    if inside(*box.centroid.coords[0]): decks.append(made)
    roads += [[p, l.way.w, l.way.kind, l.way.name, int(l.way.side), 1 if v.sort == "bridge" else 2] for l in v.lines if l.way.kind != "rail" for p in flatten(l.way.line)]  # the last: 1 on a bridge, 2 in a tunnel
clear_of = union([v.shape.buffer(1) if v.sort == "bridge" else v.hole.buffer(1) for v in levels])  # no trees, lamps or cars here
dump("levels.json", decks); dump("joints.json", joints)
print("roads", len(roads), "rails", len(rails), "named streets", len({r[3] for r in roads if r[3]}), "bridges and tunnels", len(levels))
solid_tree = shapely.STRtree(solids)
def through(l): k = solid_tree.query(l, predicate="intersects"); return l.intersection(shapely.union_all([solids[i] for i in k])).length if len(k) else 0
hit = [(round(d), c) for l, w, c in road_shapes if c in DRIVE - {"service", "track"} and (d := through(l)) > 3]
print("public roads running through buildings:", len(hit), hit)
