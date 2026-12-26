"""Homes: which parts of houses belong together, where their front doors are, the path from there to the street, and which ground is theirs."""
import math
import numpy as np
import random
import shapely
import zlib
from .base import E0, N0, dump, inside, wide
from .buildings import houses, parts_of_houses, solids
from .garages import drives
from . import plots, sites
from .outline import road, walk
from .roads import ways
from .surfaces import SIDEWALK

FAR = 24  # where a house has no plot in the cadastre, its garden reaches no further
HOME = ("Wohnbaufläche", "Gebäude- und Freifläche Mischnutzung", "Gebäude- und Freifläche Land", "Garten", "Fläche gemischter Nutzung")  # plots with gardens
BAY = 2.7  # metres of wall per window, as in houses.js
polys = lambda g, least=0: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
lines = lambda g, least=0: [l for l in shapely.get_parts(shapely.line_merge(g) if g.geom_type == "MultiLineString" else g) if l.geom_type == "LineString" and l.length > least]
def pick(r, table): return r.choices(list(table), list(table.values()))[0]

class Land:
    """A large shape cut into squares, so that asking about one garden only looks at what is near it."""
    def __init__(self, shape):
        def split(g, x0, z0, x1, z1):
            if g.is_empty: return []
            if max(x1 - x0, z1 - z0) < 45: return polys(g)
            x, z = ((x0 + x1) / 2, z1) if x1 - x0 > z1 - z0 else (x1, (z0 + z1) / 2); return [*split(g.intersection(shapely.box(x0, z0, x, z)), x0, z0, x, z), *split(g.intersection(shapely.box(*((x, z0) if x < x1 else (x0, z)), x1, z1)), *((x, z0) if x < x1 else (x0, z)), x1, z1)]
        self.parts = np.array(split(shape, *shape.bounds) if not shape.is_empty else [], dtype=object); self.tree = shapely.STRtree(self.parts)
    def at(self, g, reach=0.): return shapely.union_all(self.parts[self.tree.query(g, predicate="dwithin", distance=reach + 1e-6)])
    def near(self, g, reach=0.): return len(self.tree.query(g, predicate="dwithin", distance=reach + 1e-6)) > 0

# What belongs to everybody
STREET = shapely.union_all([road.buffer(SIDEWALK, quad_segs=3), walk])
LANE = shapely.union_all([l.buffer(w / 2 + .35) for l, w, kind, side in ways if not side])
street, lane, built, drive = map(Land, (STREET, LANE, shapely.union_all(solids), drives))

# Homes: the parts of a house that carry the same number and touch
feet = parts_of_houses; tree = shapely.STRtree([f[0] for f in feet]); root = list(range(len(feet)))
def first(i):
    while root[i] != i: i = root[i]
    return i
a, b = tree.query(np.array([f[0] for f in feet], dtype=object), predicate="dwithin", distance=.3)
for i, j in zip(a, b):
    if i < j and feet[i][1] == feet[j][1]: root[max(first(i), first(j))] = min(first(i), first(j))
groups = {}
for i in range(len(feet)): groups.setdefault(first(i), []).append(i)
class Home: pass
homes = []
for l in groups.values():
    h = Home(); h.uses = [feet[i][2] for i in l]; h.foot = shapely.union_all([feet[i][0] for i in l]); h.parts = [feet[i] for i in l]
    if 2 in h.uses and not any(u in (0, 3) for u in h.uses) or h.foot.area < 35: continue
    c = h.foot.centroid; h.key = f"{round(c.x + E0)} {round(N0 - c.y)}"; h.rnd = random.Random(zlib.crc32(h.key.encode())); h.here = inside(c.x, c.y); h.own = 0 in h.uses and h.foot.area < 420; h.lives = 0 in h.uses; homes.append(h)

def hidden(place):  # the walls of a house that a neighbour covers: the middle of the foot, which way it faces, both as in houses.json
    out = []; _, ox, oz, _, spots, walls = houses[place][:6]
    for f, cover in zip(walls, houses[place][12]):
        q = np.array([spots[3 * i:3 * i + 3] for i in (f[0] if isinstance(f[0], list) else f)], float) / 10
        if cover / 10 >= q[:, 2].min() + 2: out.append(q[:, :2].mean(0) + [ox / 10, oz / 10])
    return out
# Front doors: in the middle of the upright wall nearest to a street that no neighbour covers. houses.js gets them from here (doors.json), so that path, yard and door agree
streets = shapely.STRtree([l for l, *_ in ways]); half = np.array([w / 2 for _, w, *_ in ways])
def nearest(p, reach):
    k = streets.query(p, predicate="dwithin", distance=reach + 6); d = shapely.distance(np.array([ways[i][0] for i in k], dtype=object), p) - half[k] if len(k) else []; return min(d) if len(d) and min(d) < reach else None
def door(part):
    _, key, use_, _, faces, place = part
    if use_ != 0: return None
    rings = [np.array(f[1]).reshape(-1, 3) / 100 for f in faces]; low = min(q[:, 2].min() for q in rings); best = None; tone = zlib.crc32(key.encode()) % 997; chance = lambda k: math.sin(tone * 127.1 + k * 311.7) * 43758.5453 % 1
    if max(q[:, 2].max() for q in rings) - low < 3.5: return None
    covered = hidden(place) if place is not None else []
    for f, q in zip(faces, rings):
        if f[0] != 0: continue
        if (q[0] == q[-1]).all(): q = q[:-1]
        e = np.roll(q, -1, 0); nx, nz = ((q[:, 2] - e[:, 2]) * (q[:, 1] + e[:, 1])).sum(), ((q[:, 0] - e[:, 0]) * (q[:, 2] + e[:, 2])).sum(); l = math.hypot(nx, nz)
        if l < .1 or len(q) > 5: continue
        n = np.array([nx, nz]) / l; s = q[:, 0] * n[1] - q[:, 1] * n[0]; w = np.ptp(s)
        if w <= 3 or q[:, 2].min() > low + 1.5 or q[:, 2].max() < low + 2.9 or any(math.dist(q[:, :2].mean(0), c) < .3 for c in covered): continue
        bays = max(1, round(w / BAY)); m = q[0, :2] + np.array([n[1], -n[0]]) * (s.min() + (int((bays - 1) / 2 + chance(6) * .99) + .5) * w / bays - s[0]); d = nearest(shapely.Point(m + n * 2), 40)
        if d is None or best is not None and d >= best[0]: continue
        if sum(any(built.near(shapely.Point(q[0, :2] + np.array([n[1], -n[0]]) * (s.min() + w * e - s[0]) + n * o)) for o in (.4, 2)) for e in (.25, .5, .75)) > 1: continue  # a neighbour stands against it
        best = (d, m, n, place)
    return best
def way_to(m, n):  # the path from a front door to the sidewalk, or to a lane or driveway
    for out in (12, 20):
        ray = shapely.LineString([m + n * .1, m + n * out]); hit = [g for land in (street, lane, drive) if not (g := ray.intersection(land.at(ray))).is_empty]
        if hit: d = min(shapely.distance(g, shapely.Point(m)) for g in hit); return shapely.LineString([m, m + n * (d + .15)]) if d > .8 else None
    return None
paths = []
for h in homes:
    h.doors = sorted((best for p in h.parts if (best := door(p))), key=lambda d: d[0])[:1 if h.own else 6]; h.paths = []
    if sites.own.intersects(h.foot): continue  # the site has its own way in
    for _, m, n, _ in h.doors:
        p = way_to(m, n)
        if p is not None and p.length < 20 and (q := shapely.LineString([m + n * .3, p.coords[-1]])).intersection(built.at(q)).length < .2: h.paths.append(p)
    paths += h.paths
trodden = shapely.union_all([p.buffer(.75, cap_style="flat") for p in paths]) if paths else shapely.Polygon(); walked = trodden; trodden = Land(trodden)

# The ground that is nearer to a home than to any other
marks, owner = [], []
for i, h in enumerate(homes):
    for p in polys(h.foot):
        e = p.buffer(-.15).exterior if p.buffer(-.15).geom_type == "Polygon" and not p.buffer(-.15).is_empty else p.exterior
        for t in np.arange(0, e.length, 1.2): marks.append(e.interpolate(t)); owner.append(i)
marks = np.array(marks, dtype=object); cells = shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint(list(marks)), extend_to=wide.buffer(50))); of = shapely.STRtree(cells).query(marks, predicate="within")
mine = {}
for m, c in zip(*of): mine.setdefault(owner[m], []).append(cells[c])
cell = lambda i: shapely.union_all(mine.get(i, []))
around = wide.buffer(60); lands = [(u, g) for u, _, p in plots.plots(around) for g in polys(p, 1)]; land_tree = shapely.STRtree([g for _, g in lands]); has = {}  # has: which homes stand on a plot
for i, h in enumerate(homes):
    for k in land_tree.query(h.foot, predicate="intersects"):
        if (a := lands[k][1].intersection(h.foot).area) > .25 * h.foot.area or a > 30: has.setdefault(k, []).append(i)
yards = {i: [lands[k][1] if len(l) == 1 else lands[k][1].intersection(cell(i)) for k, l in has.items() if i in l] for i in range(len(homes))}  # houses that share a plot get the part that is nearer to them
rest_of = {k for k, (u, g) in enumerate(lands) if k not in has}
for k in sorted(rest_of):  # a strip of garden without a house belongs to the home it touches most, if that is clear
    u, g = lands[k]
    if not u.startswith(HOME) or g.area > 900: continue
    touch = sorted(((g.boundary.intersection(lands[m][1].buffer(.03)).length, l[0]) for m in land_tree.query(g, predicate="dwithin", distance=.02) if (l := has.get(m)) and len(l) == 1), reverse=True)
    if touch and touch[0][0] > 4 and touch[0][0] > 2 * sum(t[0] for t in touch[1:]): yards[touch[0][1]].append(g); rest_of.discard(k)
# For houses.js: by the place in houses.json where a door is (cm) and which way it faces (1/100), or 0 where another part of the same home has it
doors = {p[5]: 0 for h in homes if h.own and h.doors for p in h.parts if p[5] is not None} | {d[3]: [round(float(v) * 100) for v in (*d[1], *d[2])] for h in homes for d in h.doors if d[3] is not None}
print("front doors", sum(v != 0 for v in doors.values()), "parts without", sum(v == 0 for v in doors.values())); dump("doors.json", doors)
