"""Gardens: where one plot ends and the next begins, what stands on that line, and what grows inside.

The map has no plot boundaries here. Every home gets the ground that is nearer to it than to any other, up to the sidewalk, which is how most plots of these streets
are cut. The aerial photos say where that ground is planted, and the canopy map where something taller stands along its edge. Which kind of hedge, fence or wall it is
is drawn by chance, one draw per plot, from the place of the house, so it comes out the same whatever is built around it. Openings are left for driveways, paths and front doors."""
import base64
import gzip
import math
import numpy as np
import random
import rasterio
import shapely
import shapely.ops
import zlib
from affine import Affine
from pyproj import Transformer
from rasterio.features import rasterize
from scipy import ndimage
from .base import E0, N0, SRC, X0, X1, Z0, Z1, dump, inside, layer, wide
from .buildings import parts_of_houses
from .garages import drives
from .greens import cell_green
from .ground import GREEN, houses, lots, squares, town, use, wet
from . import sites
from .roads import clear_of, ways
from .surfaces import SIDEWALK

HEDGE, BARS, LATTICE, PICKETS, SCREEN, WALL = range(6)  # what stands on the line, as in web/src/gardens.js
KINDS = [30, 24, 18, 14, 14]  # how common hornbeam, privet, cherry laurel, thuja and beech hedges are
FAR = 24  # a garden reaches no further from the house
BAY = 2.7  # metres of wall per window, as in houses.js
PAVED = 3.  # a strip narrower than this between sidewalk and house is paved (REACH in surfaces.py)
polys = lambda g, least=0: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
lines = lambda g, least=0: [l for l in shapely.get_parts(shapely.line_merge(g) if g.geom_type == "MultiLineString" else g) if l.geom_type == "LineString" and l.length > least]
def pick(r, table): return r.choices(list(table), list(table.values()))[0]

with rasterio.open(SRC / "canopy.tif") as f: canopy, where = f.read(1).astype(np.float32), ~f.transform
to_canopy = Transformer.from_crs(25832, 3857, always_xy=True)
def tall(x, z):  # height of what grows there, in metres
    c, r = where * to_canopy.transform(np.asarray(x) + E0, N0 - np.asarray(z)); r, c = np.asarray(r).astype(int), np.asarray(c).astype(int); ok = (r >= 0) & (c >= 0) & (r < canopy.shape[0]) & (c < canopy.shape[1])
    return np.where(ok, canopy[np.clip(r, 0, canopy.shape[0] - 1), np.clip(c, 0, canopy.shape[1] - 1)], 0)
def along(line, step=1.): return np.array([line.interpolate(t).coords[0] for t in np.arange(min(.5, line.length / 2), line.length, step)])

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
street = shapely.union_all([l.buffer(w / 2 + SIDEWALK) for l, w, kind, side in ways if side])
lane = shapely.union_all([l.buffer(w / 2 + .35) for l, w, kind, side in ways if not side])
woods = shapely.union_all([r["g"] for r in layer("land") if r["class"] in ("forest", "wood", "scrub") and "Polygon" in r["g"].geom_type])
open_land = shapely.union_all([r["g"] for r in use if r["class"] in GREEN - {"garden"}] + squares + lots + wet)
public = shapely.union_all([clear_of, street, lane, town, open_land.buffer(.3), woods]); kept_free = shapely.union_all([clear_of, *wet, drives.buffer(.35), shapely.union_all([l.buffer(w / 2 + .35) for l, w, *_ in ways])])
street, lane, public, kept_free, built, drive = map(Land, (street, lane, public, kept_free, houses, drives))

# Homes: the parts of a house that carry the same number and touch
feet = parts_of_houses; tree = shapely.STRtree([f[0] for f in feet]); root = list(range(len(feet)))
def first(i):
    while root[i] != i: i = root[i]
    return i
a, b = tree.query([f[0] for f in feet], predicate="dwithin", distance=.3)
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

# Front doors, by the rule of houses.js: in the middle of the upright wall nearest to a street
streets = shapely.STRtree([l for l, *_ in ways]); half = np.array([w / 2 for _, w, *_ in ways])
def nearest(p, reach):
    k = streets.query(p, predicate="dwithin", distance=reach + 6); d = shapely.distance(np.array([ways[i][0] for i in k], dtype=object), p) - half[k] if len(k) else []; return min(d) if len(d) and min(d) < reach else None
def door(part):
    _, key, use_, _, faces = part
    if use_ != 0: return None
    rings = [np.array(f[1]).reshape(-1, 3) / 100 for f in faces]; low = min(q[:, 2].min() for q in rings); best = None; tone = zlib.crc32(key.encode()) % 997; chance = lambda k: math.sin(tone * 127.1 + k * 311.7) * 43758.5453 % 1
    if max(q[:, 2].max() for q in rings) - low < 3.5: return None
    for f, q in zip(faces, rings):
        if f[0] != 0: continue
        if (q[0] == q[-1]).all(): q = q[:-1]
        e = np.roll(q, -1, 0); nx, nz = ((q[:, 2] - e[:, 2]) * (q[:, 1] + e[:, 1])).sum(), ((q[:, 0] - e[:, 0]) * (q[:, 2] + e[:, 2])).sum(); l = math.hypot(nx, nz)
        if l < .1 or len(q) > 5: continue
        n = np.array([nx, nz]) / l; s = q[:, 0] * n[1] - q[:, 1] * n[0]; w = np.ptp(s)
        if w <= 3 or q[:, 2].min() > low + 1.5 or np.ptp(q[:, 2]) < 1.3: continue
        bays = max(1, round(w / BAY)); m = q[0, :2] + np.array([n[1], -n[0]]) * (s.min() + (int((bays - 1) / 2 + chance(6) * .99) + .5) * w / bays - s[0]); d = nearest(shapely.Point(m + n * 2), 40)
        if d is not None and (best is None or d < best[0]): best = (d, m, n)
    return best
def way_to(m, n):  # the path from a front door to the sidewalk, or to a lane or driveway
    for out in (12, 20):
        ray = shapely.LineString([m + n * .1, m + n * out]); hit = [g for land in (street, lane, drive) if not (g := ray.intersection(land.at(ray))).is_empty]
        if hit: d = min(shapely.distance(g, shapely.Point(m)) for g in hit); return shapely.LineString([m, m + n * (d + .15)]) if d > .8 else None
    return None
paths = []
for h in homes:
    h.doors = sorted((best for p in h.parts if (best := door(p))), key=lambda d: d[0])[:1 if h.own else 6]; h.paths = []
    for _, m, n in h.doors:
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
inland = wide
for i, h in enumerate(homes):
    whole = shapely.union_all(mine.get(i, [])).intersection(h.foot.buffer(FAR, quad_segs=3)).intersection(inland); h.plot = max(polys(whole.difference(public.at(whole)).buffer(-.6).buffer(.6), 12), key=lambda p: p.intersection(h.foot.buffer(2)).area, default=None)
    if h.plot is not None: shapely.prepare(h.plot)

tile = shapely.box(X0, Z0, X1, Z1); fringe, out, stats, flowers, shrubs = [], [], {}, [], []  # out: [what, look, height in cm, points]
def cut(line): return [l for l in lines(line.intersection(tile)) if l.length > .02]  # each tile writes what lies on it, so a fence that crosses the edge is in both, half and half
def stand(line, what, look, high):
    for l in lines(line.difference(shapely.union_all([kept_free.at(line), trodden.at(line), built.at(line)])), 1.2):
        l = l.simplify(.12); fringe.extend(map(tuple, along(l, .8)))
        for l in cut(l): out.append((what, look, high, l)); stats[what] = stats.get(what, 0) + l.length
def planted(line, inward=None):  # the stretches of a line that are not paved
    keep = []
    for l in lines(line, 1.2):
        n = max(1, round(l.length / 1.)); at = np.linspace(0, l.length, n + 1); c = np.array([l.interpolate((s + e) / 2).coords[0] for s, e in zip(at, at[1:])]); g = np.max([cell_green(c[:, 0] + dx, c[:, 1] + dz) for dx in (-.9, .9) for dz in (-.9, .9)], 0) >= 128
        s = 0
        while s < n:
            e = s
            while e < n and g[e] == g[s]: e += 1
            if g[s] and at[e] - at[s] > 1.5: keep.append(shapely.ops.substring(l, at[s], at[e]))
            s = e
    return keep

for l in sites.hedges: fringe.extend(map(tuple, along(l, .8))); out += [(HEDGE, 50, 125, q) for q in cut(l)]  # of the places that are modelled as a whole
near = shapely.STRtree([h.plot if h.plot is not None else shapely.Point(1e7, 1e7) for h in homes])
for i, h in enumerate(homes):
    if h.plot is None or not h.lives or not (h.here or h.foot.dwithin(tile, FAR * 2 + 5)): continue
    r = h.rnd; edge = h.plot.exterior; age = max(p[3] for p in h.parts); look = pick(r, dict(enumerate(KINDS))); tone = r.randrange(100)
    # towards the street
    inner = h.plot.buffer(-.42, quad_segs=2); road = street.at(h.plot, 8); round_ = built.at(h.plot, 4); front = [l for q in polys(inner) for l in lines(q.exterior.intersection(road.buffer(.6)), 1.5)]; front = [q for l in front for q in planted(l.difference(round_.buffer(PAVED)))]
    grown = np.concatenate([tall(*along(l).T) for l in front]) if front else np.zeros(1); high = float((grown > .8).mean())
    kinds = {None: 30, HEDGE: 30 + 60 * high, WALL: 18 if age < 5 else 10, LATTICE: 7 if age in (3, 4) else 2, PICKETS: 9, BARS: 9} if h.own else {None: 50, HEDGE: 45 + 40 * high, WALL: 5}
    what = pick(r, kinds); h.front = what; tops = {HEDGE: r.randrange(85, 145, 5), WALL: r.randrange(35, 80, 5), LATTICE: 80, PICKETS: r.choice((80, 90, 100)), BARS: r.choice((83, 103, 123))}
    extra = r.random()
    for l in front:
        if what is not None: stand(l, what, look * 100 + tone, tops[what])
        if what == WALL and extra < .4: stand(l, BARS if extra < .12 else HEDGE, look * 100 + tone, tops[WALL] + (60 if extra < .12 else 50))
        elif what not in (HEDGE, WALL) and extra < .45 or what == WALL and extra < .8: flowers.append((l.parallel_offset(.55, "left" if h.plot.contains(l.parallel_offset(.55, "left").centroid) else "right"), r.randrange(6)))
    # towards the neighbours: the line belongs to the one that comes first
    sides = []
    for j in near.query(h.plot, predicate="dwithin", distance=.05):
        if homes[j].key <= h.key or homes[j].plot is None or not homes[j].lives: continue
        s = edge.intersection(homes[j].plot.buffer(.05)); apart = h.foot.distance(homes[j].foot)
        if s.length > 1.5: sides.append((s, apart, homes[j]))
    sides.sort(key=lambda s: s[2].key)
    rest = edge.difference(shapely.union_all([road.buffer(1.), round_.buffer(.3), *[homes[j].plot.buffer(.4) for j in near.query(h.plot, predicate="dwithin", distance=.3) if j != i and homes[j].plot is not None]])); sides.append((rest, 9, None))
    for s, apart, other in sides:
        r = random.Random(zlib.crc32(f"{h.key} {other.key if other else ''}".encode()))
        if not h.own and (other is None or not other.own) and r.random() < .7: continue
        s = shapely.union_all([l.simplify(.9 if other else 2) for l in lines(s)]); mix = {None: 22, HEDGE: 38, BARS: 24, PICKETS: 6, SCREEN: 10} if apart > .5 else {None: 25, HEDGE: 25, BARS: 15, SCREEN: 35}
        what = pick(r, mix); look2 = pick(r, dict(enumerate(KINDS))); tone2 = r.randrange(100)
        if what is None: continue
        by_house = shapely.union_all([h.foot, *([other.foot] if other else [])]).buffer(.45); low = road.buffer(5.5)
        for l in lines(s.difference(by_house), 1.5):
            for q in planted(l):
                for piece, at_front in [(p, True) for p in lines(q.intersection(low), 1.2)] + [(p, False) for p in lines(q.difference(low), 1.2)]:
                    if at_front: stand(piece, what if what in (HEDGE, PICKETS, BARS) else PICKETS, look2 * 100 + tone2, 90 if what != HEDGE else 95)
                    elif what == SCREEN:
                        for p in lines(piece.intersection(by_house.buffer(4.5)), 1): stand(p, SCREEN, tone2, 180)
                        for p in lines(piece.difference(by_house.buffer(4.5)), 1): stand(p, BARS, tone2, 103)
                    else: stand(piece, what, look2 * 100 + tone2, {HEDGE: 130 + tone2 % 7 * 10, BARS: 123, PICKETS: 100}[what])
    r = random.Random(zlib.crc32(f"{h.key} plants".encode()))
    # what grows inside: shrubs by the house and along the edges, beds by the wall
    inside = h.plot.difference(h.foot.buffer(.3)); shapely.prepare(inside)
    def bush(p, size):
        x, z = p.x, p.y
        if inside.contains(p) and not kept_free.near(p, size * .5) and not trodden.near(p, size * .5) and not built.near(p, size * .55) and cell_green(np.array([x]), np.array([z]))[0] >= 128 and all(math.dist((x, z), q[:2]) > .8 * (size + q[2]) / 2 for q in shrubs[-40:]): shrubs.append((x, z, size, r.choices(range(8), (18, 16, 10, 8, 14, 12, 12, 10))[0], r.randrange(100)))
    for p in polys(h.foot.buffer(1.05, quad_segs=2)):
        e = p.exterior; t = r.uniform(0, 2)
        while t < e.length: bush(e.interpolate(t), r.uniform(.7, 1.3)); t += r.choice((1.3, 1.6, 4, 7, 11))
    for q in polys(h.plot.buffer(-1.3)):
        e = q.exterior; t = r.uniform(0, 4)
        while t < e.length: bush(e.interpolate(t), r.uniform(.9, 2.1)); t += r.choice((1.5, 2.5, 6, 12, 18))
    if r.random() < .5:
        for q in polys(h.foot.simplify(.4).buffer(.65, join_style="mitre")):
            c = q.exterior.coords; flowers += [(shapely.LineString(e), r.randrange(6)) for e in zip(c, c[1:]) if math.dist(*e) > 2 and r.random() < .3]
shrubs = [q for q in shrubs if X0 <= q[0] < X1 and Z0 <= q[1] < Z1]; beds = []
for l, k in flowers:
    if l.is_empty: continue
    for g in lines(l.difference(shapely.union_all([kept_free.at(l, .5), trodden.at(l, .5)]).buffer(.3)), 1.2):
        beds += [(p, k) for q in planted(g) for p in cut(q.simplify(.1))]

# What covers the ground, 2 pixels per metre: 0 nothing that grows, 1 lawn, 2 tall grass, 3 the floor of a wood
FINE = 2; size = ((Z1 - Z0) * FINE, (X1 - X0) * FINE)
def raster(shapes, touched=False):
    l = [(g, 1) for g in shapes if g is not None and not g.is_empty]; return rasterize(l, size, transform=Affine(1 / FINE, 0, X0, 0, 1 / FINE, Z0), all_touched=touched, dtype=np.uint8).astype(bool) if l else np.zeros(size, bool)
gz, gx = np.mgrid[0:size[0], 0:size[1]]; lush = cell_green(X0 + (gx + .5) / FINE, Z0 + (gz + .5) / FINE) >= 128
cover = np.where(lush, 1, 0).astype(np.uint8); cover[raster([r["g"] for r in use if r["class"] in GREEN - {"garden", "pitch"}])] = 1; cover[raster([r["g"] for r in use if r["class"] in ("meadow", "orchard")])] = 2; cover[raster([woods])] = 3
hard = raster([*street.parts, *lane.parts, town, drives, walked, *squares, *lots, sites.slabs, sites.asphalt, sites.sand, sites.beds, sites.basins.buffer(.3), *[g.buffer(.1) for g in wet], *[l.buffer(.45, cap_style="flat") for l, _ in beds], houses.buffer(.15)], True); cover[hard] = 0
cover[ndimage.distance_transform_edt(~raster(street.parts)) + ndimage.distance_transform_edt(~raster([houses])) < PAVED * FINE] = 0  # the paved strip between sidewalk and house
cover = np.where(hard, 0, ndimage.median_filter(cover, 3))  # no single specks
packed = np.zeros((size[0], -(-size[1] // 4)), np.uint8)
for k in range(4): c = cover[:, k::4]; packed[:, :c.shape[1]] |= c << (2 * k)

def flat(l):  # numbers of centimetres, each point as the step from the one before
    c = np.round(np.asarray(l.coords) * 100).astype(int); return np.diff(c, axis=0, prepend=0).ravel().tolist()
print("homes", len(homes), "with a garden", sum(h.plot is not None and h.lives and h.here for h in homes), "metres of", {("hedge", "bars", "lattice", "pickets", "screen", "wall")[k]: round(v) for k, v in sorted(stats.items())}, "shrubs", len(shrubs), "beds", len(beds), "paths", len(paths), "ground", np.bincount(cover.ravel(), minlength=4).tolist())
dump("gardens.json", dict(edges=[[w, k, h, flat(l)] for w, k, h, l in out], shrubs=[round(v * s) for q in shrubs for v, s in zip(q, (10, 10, 10, 1, 1))], beds=[[k, flat(l)] for l, k in beds], paths=[flat(p) for q in paths for p in cut(q)],
     cover=dict(x0=X0, z0=Z0, fine=FINE, cols=size[1], rows=size[0], bits=base64.b64encode(gzip.compress(packed.tobytes(), 9, mtime=0)).decode())))
