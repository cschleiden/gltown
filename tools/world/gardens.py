"""Gardens: what stands on the lines between plots, and what grows inside.

The plots are those of the property cadastre (plots.py). What stands on their edges comes, in this order, from what the surveyors and the map have recorded; from the state's
height map, where a hedge shows as a ridge; and only where trees or roofs hide the edge, or where it lies open and so has a low wire fence at most, by chance, one draw per
edge, from the places of the houses, so it comes out the same whatever is built around it. Nothing stands on streets, paths, tracks or in water; openings are left for driveways and front doors."""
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
from . import plots, sites
from .relief import near as survey
from .outline import road, walk
from .roads import clear_of, tracks, ways
from .surfaces import SIDEWALK

HEDGE, BARS, LATTICE, PICKETS, SCREEN, WALL = range(6)  # what stands on the line, as in web/src/gardens.js
KINDS = [30, 24, 18, 14, 14]  # how common hornbeam, privet, cherry laurel, thuja and beech hedges are
FAR = 24  # where a house has no plot in the cadastre, its garden reaches no further
HOME = ("Wohnbaufläche", "Gebäude- und Freifläche Mischnutzung", "Gebäude- und Freifläche Land", "Garten", "Fläche gemischter Nutzung")  # plots with gardens
OPEN = ("Forst", "Straßen", "Begleitfläche", "Weg", "Platz", "Bahn", "Acker", "Grünland", "Bach", "Fluss", "Graben", "Teich", "Gewässer", "Fußgänger", "Parkplatz", "Gehölz", "Brachland", "Unland")  # plots whose edges nobody closes
LONE = 5  # metres of fence that may stand alone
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
street = shapely.union_all([road.buffer(SIDEWALK, quad_segs=3), walk])
lane = shapely.union_all([l.buffer(w / 2 + .35) for l, w, kind, side in ways if not side])
woods = shapely.union_all([r["g"] for r in layer("land") if r["class"] in ("forest", "wood", "scrub") and "Polygon" in r["g"].geom_type])
rail = shapely.union_all([l.buffer(2.6) for l in tracks]); used = plots.ground(wide)  # used: what the land is used for
common = shapely.union_all([g for u, g in used if u.startswith(("Straßenverkehr", "Weg", "Platz"))])  # streets, paths and squares as they are cut in the cadastre
public = shapely.union_all([clear_of, street, lane, town, *wet, rail])
brooks = [r["g"].buffer(.8) for r in layer("water") if r["class"] == "stream" and not r["is_intermittent"] and (r.get("level") or 0) >= 0]  # also those too short to be drawn
kept_free = shapely.union_all([clear_of, sites.own, *wet, *brooks, rail, drives.buffer(.35), road.buffer(.35), shapely.union_all([l.buffer(w / 2 + .35) for l, w, _, side in ways if not side])])
open_ground = shapely.union_all([street.buffer(.9), common.buffer(.9)])  # a line next to this faces the public
street, lane, public, kept_free, built, drive, open_ground = map(Land, (street, lane, public, kept_free, houses, drives, open_ground))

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
    if sites.own.intersects(h.foot): continue  # the site has its own way in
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
def clear(whole): return whole.difference(public.at(whole)).buffer(-.4, join_style="mitre").buffer(.4, join_style="mitre").intersection(whole)  # without slivers
for i, h in enumerate(homes):
    whole = shapely.union_all([g.buffer(.02) for g in yards[i]]) if yards[i] else cell(i).intersection(h.foot.buffer(FAR, quad_segs=3)); h.real = bool(yards[i]); h.shares = h.real and any(len(l) > 1 and i in l for l in has.values())
    h.plot = max(polys(clear(whole), 12), key=lambda p: p.intersection(h.foot.buffer(2)).area, default=None)
    if h.plot is not None: shapely.prepare(h.plot)
real_edges = shapely.STRtree([g.exterior for _, g in lands])
def on_edge(l): return shapely.union_all([real_edges.geometries[k].buffer(.6) for k in real_edges.query(l, predicate="dwithin", distance=.6)])  # where the cadastre has a line

tile = shapely.box(X0, Z0, X1, Z1); fringe, out, stats, flowers, shrubs = [], [], {}, [], []  # out: [what, look, height in cm, points]
def cut(line): return [l for l in lines(line.intersection(tile)) if l.length > .02]  # each tile writes what lies on it, so a fence that crosses the edge is in both, half and half
done, done_at = [], None  # lines that are settled
def settled(line, reach=1.1): global done_at; done_at = done_at if done_at and len(done_at) == len(done) else shapely.STRtree(done); return shapely.union_all([done[k].buffer(reach, cap_style="flat") for k in done_at.query(line, predicate="dwithin", distance=reach)])
stood = []
def stand(line, what, look, high, source="guess"):
    for l in lines(line.difference(shapely.union_all([kept_free.at(line, .3).buffer(.3 if what == HEDGE else 0), trodden.at(line), built.at(line)])), 1.2):
        stood.append((source, what, look, round(high), l.simplify(.12)))
def finish():
    """Hands over what stands. A few metres of fence that touch nothing would look forgotten: guessed pieces go if all that hangs together is short."""
    tree = shapely.STRtree([q[-1] for q in stood]); group = list(range(len(stood)))
    def head(i):
        while group[i] != i: i = group[i]
        return i
    for i, j in zip(*tree.query(tree.geometries, predicate="dwithin", distance=.8)): a, b = sorted((head(i), head(j))); group[b] = a
    sets = {}
    for i in range(len(stood)): sets.setdefault(head(i), []).append(stood[i])
    for l in sets.values():
        if all(q[0] == "guess" for q in l) and sum(q[-1].length for q in l) < (LONE / 2 if any(built.near(q[-1], .8) for q in l) else LONE) and all(tile.contains(q[-1]) for q in l): stats["dropped", l[0][1]] = stats.get(("dropped", l[0][1]), 0) + sum(q[-1].length for q in l); continue  # beyond the tile there may be more of it
        for source, what, look, high, line in l:
            fringe.extend(map(tuple, along(line, .8)))
            for q in cut(line): out.append((what, look, high, q)); stats[source, what] = stats.get((source, what), 0) + q.length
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

def runs(k, least, gap):  # stretches of a row of marks, bridging short gaps
    k = np.flatnonzero(k); r = []
    for i in k:
        if r and i - r[-1][1] <= gap + 1: r[-1][1] = i
        else: r.append([i, i])
    return [(a, b) for a, b in r if b - a + 1 >= least]
def seen(line, green_only=False):
    """What the height map shows along a line: [(HEDGE or SCREEN, its line, height in cm)], what of the line is hidden, and what lies open."""
    found, hidden, clear_ = [], [], []
    for l in lines(line.simplify(.25), 1.2):
        p, side, top, off, look = plots.ridge(l); n = len(p); step = l.length / n; free = np.ones(n, bool)
        for a, b in runs(look == 2, 4 / step, 2):
            k = slice(a, b + 1); ok = look[k] == 2; o = ndimage.gaussian_filter1d(ndimage.median_filter(np.interp(np.arange(b - a + 1), np.flatnonzero(ok), off[k][ok]), 5, mode="nearest"), 1.2, mode="nearest"); q = p[k] + side[k] * o[:, None]
            if ok.mean() < .6: continue
            leafy = np.mean(np.max([cell_green(q[:, 0] + dx, q[:, 1] + dz) for dx in (-1, 1) for dz in (-1, 1)], 0) >= 128) > .5; high = float(np.median(top[k][ok])) * 100
            if not leafy and (green_only or not 110 < high < 240 or b - a < 5): continue  # a row of bins, parked cars
            ends = [l.interpolate(a * step), l.interpolate((b + 1) * step)]; q = np.r_[[ends[0].coords[0]] if abs(o[0]) < .3 else q[:0], q, [ends[1].coords[0]] if abs(o[-1]) < .3 else q[:0]]
            found.append((HEDGE if leafy else SCREEN, shapely.LineString(q).simplify(.15), min(high, 280) // 10 * 10)); free[k] = False
        for a, b in runs(free & (look == 1), 1, 0): hidden.append(shapely.ops.substring(l, a * step, (b + 1) * step))
        for a, b in runs(free & (look != 1), 1, 0): clear_.append(shapely.ops.substring(l, a * step, (b + 1) * step))
    return found, shapely.union_all(hidden), shapely.union_all(clear_)
def bearing(line): return zlib.crc32(f"{round(line.centroid.x + E0)} {round(N0 - line.centroid.y)}".encode())
# What the surveyors and the map have recorded. Heights are the map's, or what the height map shows, or usual ones.
def metres(t):
    try: return float(t.get("height", "").strip("~ m").replace(",", "."))
    except ValueError: return None
for kind, line, origin, tags in plots.lines(tile.buffer(20)):
    r = random.Random(bearing(line)); tone = r.randrange(100); high = metres(tags); line = line.intersection(tile.buffer(20)).difference(settled(line, .8))
    for l in lines(line, .8):
        found, _, _ = seen(l) if kind in ("fence", "hedge") else ([], None, None); _, _, top, _, look = plots.ridge(l); top = float(np.median(top[look == 2])) if (look == 2).mean() > .4 else None
        if kind == "hedge": stand(l, HEDGE, 100 * pick(r, dict(enumerate(KINDS))) + tone, min(100 * (high or top or 1.4), 280), "record")
        elif kind in ("fence", "rail"):
            green_ = [f for f in found if f[0] == HEDGE]; cover_ = shapely.union_all([f[1].buffer(1.3, cap_style="flat") for f in green_]); sort = tags.get("fence_type")
            for _, q, h in green_: stand(q, HEDGE, 100 * pick(r, dict(enumerate(KINDS))) + tone, h, "record")  # overgrown: the leaves hide the wire
            stand(l.difference(cover_), PICKETS if sort in ("wood", "picket", "split_rail") else SCREEN if sort in ("panel", "wooden") else BARS, tone, min(100 * (high or (top if top and top < 2.6 else 0) or (1 if kind == "rail" else 1.25)), 240), "record")
        elif kind == "wall": stand(l, WALL, tone, 100 * min(high or (top if top and top < 2.6 else 0) or .9, 2.4), "record")
        else:  # a retaining wall stands as far above the ground as the ground falls beside it, but the game's ground is smooth there
            c = along(l, 2.); x0, z0 = np.floor(c.min(0)).astype(int) - 4; x1, z1 = np.ceil(c.max(0)).astype(int) + 4; g = survey(x0, x1, z0, z1, 1); at = lambda dx, dz: ndimage.map_coordinates(g, [c[:, 1] + dz - z0, c[:, 0] + dx - x0], order=1)
            fall = np.max([np.abs(at(dx, dz) - at(-dx, -dz)) for dx, dz in ((1.2, 0), (0, 1.2), (.85, .85), (.85, -.85))], 0); stand(l, WALL, tone, 100 * min(max(.35, high or float(np.median(fall)) * .5), 1.2), "record")
        done.append(l)
for l, look, high in sites.hedges: fringe.extend(map(tuple, along(l, .8))); done.append(l); out += [(HEDGE, look, high, q) for q in cut(l)]  # of the places that are modelled as a whole
near = shapely.STRtree([h.plot if h.plot is not None else shapely.Point(1e7, 1e7) for h in homes])
def found_on(line, key, green_only=False):  # draws what is seen there; gives back what is hidden and what lies open
    r = random.Random(zlib.crc32(f"{key} seen".encode())); tone = r.randrange(100); look = pick(r, dict(enumerate(KINDS))); found, hidden, clear_ = seen(line.difference(settled(line)), green_only)
    for what, l, high in found: stand(l.difference(settled(l, .8)), what, look * 100 + tone if what == HEDGE else tone, high, "seen")
    done.extend(l for _, l, _ in found); return hidden, clear_
for i, h in enumerate(homes):
    if h.plot is None or not h.lives or not h.plot.dwithin(tile, 3): continue
    r = h.rnd; edge = h.plot.exterior; age = max(p[3] for p in h.parts); look = pick(r, dict(enumerate(KINDS))); tone = r.randrange(100)
    # towards the street
    inner = h.plot.buffer(-.42, quad_segs=2); road = open_ground.at(h.plot, 6); round_ = built.at(h.plot, 4); front = shapely.union_all([q.exterior.intersection(road.buffer(.1)) for q in polys(inner)]).difference(round_.buffer(.6))
    kinds = {None: 45, HEDGE: 22, WALL: 14 if age < 5 else 8, LATTICE: 7 if age in (3, 4) else 2, PICKETS: 9, BARS: 9} if h.own else {None: 60, HEDGE: 35, WALL: 5}
    what = pick(r, kinds); h.front = what; tops = {HEDGE: r.randrange(75, 115, 5), WALL: r.randrange(35, 80, 5), LATTICE: 80, PICKETS: r.choice((80, 90, 100)), BARS: r.choice((83, 103, 123))}
    extra = r.random(); hidden, clear_ = found_on(front, h.key)
    for l in [q for g in (hidden, clear_) for l in lines(g, 1.5) for q in planted(l.difference(round_.buffer(PAVED)))]:
        if what == HEDGE and extra > .5 and clear_.dwithin(l, .01): continue  # it would show
        if what is not None: stand(l, what, look * 100 + tone, tops[what] if what != HEDGE or hidden.dwithin(l, .01) else 65)
        if what == WALL and extra < .3: stand(l, BARS if extra < .12 else HEDGE, look * 100 + tone, tops[WALL] + (60 if extra < .12 else 30))
        elif what not in (HEDGE, WALL) and extra < .45 or what == WALL and extra < .8: flowers.append((l.parallel_offset(.55, "left" if h.plot.contains(l.parallel_offset(.55, "left").centroid) else "right"), r.randrange(6)))
    # towards the neighbours: the line belongs to the one that comes first
    sides = []
    for j in near.query(h.plot, predicate="dwithin", distance=.1):
        if homes[j].key <= h.key or homes[j].plot is None or not homes[j].lives: continue
        s = edge.intersection(homes[j].plot.buffer(.1)); apart = h.foot.distance(homes[j].foot)
        if s.length > 1.5: sides.append((s, apart, homes[j]))
    sides.sort(key=lambda s: s[2].key)
    rest = edge.difference(shapely.union_all([homes[j].plot.buffer(.4) for j in near.query(h.plot, predicate="dwithin", distance=.3) if j != i and homes[j].plot is not None and homes[j].lives])); sides.append((rest, 9, None))
    for s, apart, other in sides:
        r = random.Random(zlib.crc32(f"{h.key} {other.key if other else ''}".encode())); s = s.difference(shapely.union_all([road, round_.buffer(.3)])); s = shapely.union_all(lines(s, 1.))
        if s.is_empty: continue
        line = s.intersection(on_edge(s)); drawn = s.difference(on_edge(s)) if other else shapely.LineString(); hidden, clear_ = found_on(line, f"{h.key} {other.key if other else ''}")  # drawn: between houses that share a plot
        if not h.own and (other is None or not other.own) and r.random() < .7: continue
        mix = {None: 22, HEDGE: 38, BARS: 24, PICKETS: 6, SCREEN: 10} if apart > .5 else {None: 25, HEDGE: 25, BARS: 15, SCREEN: 35}; bare = {None: 45, BARS: 43, PICKETS: 12}  # where the photos would show a hedge
        look2 = pick(r, dict(enumerate(KINDS))); tone2 = r.randrange(100); choice = pick(r, mix), pick(r, bare); by_house = shapely.union_all([h.foot, *([other.foot] if other else [])]).buffer(.45); low = road.buffer(5.5)
        if other is None: choice = choice[0] if choice[0] != SCREEN else BARS, choice[1]
        for what, part in ((choice[0], shapely.union_all([hidden, drawn])), (choice[1], clear_)):
            if what is None: continue
            for l in lines(part.difference(by_house), 1.5):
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
for k in sorted(set(rest_of) | {k for k, l in has.items() if not any(homes[i].lives for i in l)}):  # plots where nobody lives, such as schools, works and allotments: only what is seen
    u, g = lands[k]
    if u.startswith(OPEN) or not g.dwithin(tile, 3): continue
    for p in polys(clear(g), 40): found_on(p.exterior.difference(built.at(p, 1).buffer(.6)), bearing(p), True)
finish()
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
hard = raster([*street.parts, *lane.parts, town, drives, walked, *squares, *lots, sites.slabs, sites.asphalt, sites.sand, sites.setts, sites.beds, sites.basins.buffer(.3), *[g.buffer(.1) for g in wet], *[l.buffer(.45, cap_style="flat") for l, _ in beds], houses.buffer(.15)], True); cover[hard] = 0
cover[ndimage.distance_transform_edt(~raster(street.parts)) + ndimage.distance_transform_edt(~raster([houses])) < PAVED * FINE] = 0  # the paved strip between sidewalk and house
cover = np.where(hard, 0, ndimage.median_filter(cover, 3))  # no single specks
packed = np.zeros((size[0], -(-size[1] // 4)), np.uint8)
for k in range(4): c = cover[:, k::4]; packed[:, :c.shape[1]] |= c << (2 * k)

def flat(l):  # numbers of centimetres, each point as the step from the one before
    c = np.round(np.asarray(l.coords) * 100).astype(int); return np.diff(c, axis=0, prepend=0).ravel().tolist()
print("homes", len(homes), "with a garden", sum(h.plot is not None and h.lives and h.here for h in homes), "metres of", {f"{w} {('hedge', 'bars', 'lattice', 'pickets', 'screen', 'wall')[k]}": round(v) for (w, k), v in sorted(stats.items())}, "shrubs", len(shrubs), "beds", len(beds), "paths", len(paths), "ground", np.bincount(cover.ravel(), minlength=4).tolist())
dump("gardens.json", dict(edges=[[w, k, h, flat(l)] for w, k, h, l in out], shrubs=[round(v * s) for q in shrubs for v, s in zip(q, (10, 10, 10, 1, 1))], beds=[[k, flat(l)] for l, k in beds], paths=[flat(p) for q in paths for p in cut(q)],
     cover=dict(x0=X0, z0=Z0, fine=FINE, cols=size[1], rows=size[0], bits=base64.b64encode(gzip.compress(packed.tobytes(), 9, mtime=0)).decode())))
