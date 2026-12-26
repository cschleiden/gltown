"""Garages: which side their doors are on, and the driveway that leads there.

The survey says which building is a garage, but not where its doors are. A garage is about six metres deep, so its doors are on a side with that much
behind it; of those, the side a car reaches most easily from a street is taken. How easily is worked out on a grid of 1 m: over paving (seen in the aerial
photos) it is easy, over plants hard, through walls impossible. The way that is found becomes the driveway. Garages in one row face the same way."""
import json
import math
import numpy as np
import shapely
import zlib
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from . import base, sites
from .base import MARGIN, SRC, STEP, dump, inside, wide
from .buildings import LOD2, function, solids
from .levels import DRIVE
from . import plots
from .outline import road
from .roads import road_shapes, ways
from .relief import near as heights_of

X0, X1, Z0, Z1 = base.X0 - MARGIN, base.X1 + MARGIN, base.Z0 - MARGIN, base.Z1 + MARGIN  # the neighbours too: a driveway may come from the next tile
H = heights_of(X0, X1, Z0, Z1, STEP)

GARAGE, CARPORT = 2460, 1611  # kinds of building in the survey (ALKIS): for parking, and an open roof for cars
DOOR, PITCH, APRON = 2.5, 2.75, 5.  # metres: widest door, wall per door, paving in front of the doors
STRAIGHT = 14  # a street this close in front of the doors is reached straight across, the full width of them
WIDE = 2.9  # of a driveway
FAR = 60  # longest driveway
GREEN_AT = json.loads(p.read_text()) if (p := SRC / "aerial/at.json").exists() else (0, 0)  # corner of aerial/plants.png, 1 pixel per metre: 0 paved, 255 plants, 128 hidden by a roof or a tree

ground_at = lambda x, z: ndimage.map_coordinates(H, [np.atleast_1d((z - Z0) / STEP), np.atleast_1d((x - X0) / STEP)], order=1, mode="nearest")
size = (Z1 - Z0, X1 - X0)
def painted(shapes, touched=False):  # a grid of 1 m that is true where one of the shapes is
    l = [(g, 1) for g in shapes if not g.is_empty]
    return rasterize(l, size, transform=Affine(1, 0, X0, 0, 1, Z0), all_touched=touched, dtype=np.uint8).astype(bool) if l else np.zeros(size, bool)

green = np.full(size, 128, np.uint8)
if (p := SRC / "aerial/plants.png").exists():
    seen = np.asarray(Image.open(p).convert("L")); dx, dz = X0 - GREEN_AT[0], Z0 - GREEN_AT[1]
    x0, z0, x1, z1 = max(0, dx), max(0, dz), min(seen.shape[1], dx + size[1]), min(seen.shape[0], dz + size[0])
    if x1 > x0 and z1 > z0: green[z0 - dz:z1 - dz, x0 - dx:x1 - dx] = seen[z0:z1, x0:x1]

# The garages, with the lowest edge of the roof along each side
class Garage:
    def __init__(self, b, foot, code):
        self.key, self.foot, self.code, self.sides = str(b[4] or b[0]), foot, code, []
        self.roof = np.concatenate([np.array(f[1]).reshape(-1, 3) / 100 for f in b[5] if f[0] == 1] or [np.zeros((0, 3))])
garages = []
for b in LOD2:
    code = int((function.get(b[4] or b[0]) or b[1] or "0_0").split("_")[1])
    if code not in (GARAGE, CARPORT): continue  # corners below are rounded to 10 cm, as in houses.json, so that doors lie on the walls that are drawn
    l = [np.round(np.array(f[1]).reshape(-1, 3)[:, :2] / 10) / 10 for f in b[5] if f[0] == 2]; foot = shapely.union_all([shapely.make_valid(shapely.Polygon(p)) for p in l if len(p) > 3]) if l else shapely.Polygon()
    if 11 < foot.area < 400 and wide.contains(foot.centroid): garages.append(Garage(b, foot, code))

# How hard it is to drive from the streets to anywhere
streets = [*[l.buffer(w / 2) for (l, w, c), (*_, side) in zip(road_shapes, ways) if c in DRIVE - {"pedestrian", "track"} and not side], *shapely.get_parts(road.buffer(1.5, quad_segs=2))]; street = shapely.union_all(streets); shapely.prepare(street)
house_at, street_at = painted(solids, True), painted(streets); wall_near = ndimage.binary_dilation(house_at, iterations=1)
cost = np.where(green < 60, 1., np.where(green > 190, 6., 2.)); cost[wall_near] *= 3; cost[street_at] = 1
near = ndimage.binary_dilation(painted([g.foot for g in garages], True), iterations=FAR); useful = ~(house_at & ~street_at) & near; number = np.full(size, -1); number[useful] = np.arange(useful.sum())
rows, cols, costs = [], [], []
for di, dj in ((0, 1), (1, 0), (1, 1), (1, -1)):
    a, b = np.s_[:size[0] - di, max(0, -dj):size[1] - max(0, dj)], np.s_[di:, max(0, dj):size[1] - max(0, -dj)]; ok = (number[a] >= 0) & (number[b] >= 0)
    rows.append(number[a][ok]); cols.append(number[b][ok]); costs.append(((cost[a] + cost[b]) / 2 * math.hypot(di, dj))[ok])
rows, cols, costs = map(np.concatenate, (rows, cols, costs)); n = int(useful.sum())
hard, back, _ = dijkstra(coo_matrix((costs, (rows, cols)), (n, n)).tocsr(), directed=False, indices=number[street_at & useful], min_only=True, return_predecessors=True, limit=FAR * 4)
spot = np.argwhere(useful)
cell = lambda x, z: number[int(z - Z0), int(x - X0)] if X0 <= x < X1 and Z0 <= z < Z1 else -1

# Each side of a garage as a place for its doors
solid = shapely.STRtree(solids)
def others(shape, own):  # what stands in the way there
    k = [i for i in solid.query(shape, predicate="intersects") if solids[i].intersection(own).area < .5 * solids[i].area]
    return shapely.union_all([solids[i] for i in k]).intersection(shape).area if k else 0
def sides_of(g):
    ring = shapely.orient_polygons(max(shapely.get_parts(g.foot.simplify(.3)), key=lambda p: p.area)); c = np.asarray(ring.exterior.coords); whole = g.foot.minimum_rotated_rectangle
    for a, b in zip(c[:-1], c[1:]):
        l = math.dist(a, b)
        if l < 2.2: continue
        u = (b - a) / l; out = np.array([u[1], -u[0]]); mid = (a + b) / 2
        inward = shapely.LineString([mid - out * .05, mid - out * 40]).intersection(g.foot); deep = inward.length  # a garage has room for a car behind its door
        if deep < 4: continue
        strip = lambda d, a=a, b=b, u=u, out=out: shapely.Polygon([a + u * .3, b - u * .3, b - u * .3 + out * d, a + u * .3 + out * d]); front = strip(4.5)
        if not wide.contains(front): continue
        blocked = others(front.buffer(-.1), g.foot) / front.area
        if blocked > .25: continue
        at = mid + out * 3; i = cell(*at); drive = hard[i] if i >= 0 and np.isfinite(hard[i]) else 0 if street.intersects(shapely.Point(at)) else FAR * 4
        edge = np.abs((g.roof[:, :2] - mid) @ out) < .5; eave = float(g.roof[edge, 2].min()) if edge.any() else float(g.roof[:, 2].min()) if len(g.roof) else 0
        room = eave - float(ground_at(*(mid + out)).max())
        if g.code == GARAGE and room < 1.75: continue  # the ground reaches too high there
        x = [(mid + out * d + u * s * l) for d in (1, 2.5, 4) for s in (-.3, 0, .3)]; v = np.array([green[int(z - Z0), int(q - X0)] for q, z in x], float); plants = float(((v - 128) / 128).mean())  # -1 all paved, 1 all plants
        odd = max(0, 4.8 - deep) * 6 + max(0, deep - 9) * 1.5 + (6 if deep < 4.8 and l > 5 else 0)
        g.sides.append(dict(a=a, u=u, l=l, out=out, mid=mid, eave=eave, room=room, strip=strip, bad=drive * .6 + plants * 14 + odd + blocked * 30 + max(0, room - 3.4) * 3, drive=drive, turn=math.atan2(out[1], out[0])))
for g in garages: sides_of(g)
# Garages in a row: one direction for all, unless one of them cannot have its doors there
tree = shapely.STRtree([g.foot for g in garages]); row = list(range(len(garages)))
def first(i):
    while row[i] != i: i = row[i]
    return i
for i, g in enumerate(garages):
    for j in tree.query(g.foot, predicate="dwithin", distance=.4):
        if j > i and .4 < g.foot.area / garages[j].foot.area < 2.5: row[max(first(i), first(int(j)))] = min(first(i), first(int(j)))
members = {}
for i in range(len(garages)): members.setdefault(first(i), []).append(garages[i])
apart = lambda a, b: abs((a - b + math.pi) % (2 * math.pi) - math.pi)
for l in members.values():
    for g in l:
        def shared(s): return np.mean([min([t["bad"] for t in o.sides if apart(t["turn"], s["turn"]) < .3], default=60) for o in l if o is not g]) if len(l) > 1 else 0
        g.pick = min(g.sides, key=lambda s: s["bad"] + shared(s), default=None); g.row = l[0].key

def lawn(line): c = np.array([line.interpolate(t).coords[0] for t in np.arange(.5, line.length, 1)]); return sum(green[min(size[0] - 1, max(0, int(z - Z0))), min(size[1] - 1, max(0, int(x - X0)))] > 190 for x, z in c)
def pulled(p, own):  # the way along the grid, pulled straight wherever a car could go straight without more grass under it
    out, i = [p[0]], 0
    while i < len(p) - 1:
        for j in range(len(p) - 1, i, -1):
            if j == i + 1: break
            l = shapely.LineString([p[i], p[j]])
            if others(l.buffer(1.1, cap_style="flat"), own) < .2 and lawn(l) <= lawn(shapely.LineString(p[i:j + 1])) + 1: break
        i = j; out.append(p[i])
    return out

# Doors, paving in front of them, and the way to the street
doors, aprons, paths, stats = [], [], [], dict(garages=0, carports=0, no_side=0, straight=0, driveway=0, no_way=0)
for g in garages:
    if g.key in sites.REPLACED: continue  # drawn by hand, with its own door and drive
    s = g.pick
    if s is None: stats["no_side"] += 1; continue
    a, u, l, out, mid = s["a"], s["u"], s["l"], s["out"], s["mid"]; stats["garages" if g.code == GARAGE else "carports"] += 1
    if g.code == GARAGE:
        k = max(1, round(l / PITCH)); k -= k > 1 and l / k < 2.4; look = zlib.crc32(g.row.encode())
        for i in range(k):
            p = a + u * l * (i + .5) / k; wide = min(DOOR, l / k - .3); span = shapely.Polygon([p + u * e * (wide / 2 + .1) + out * f for e, f in ((-1, -.4), (1, -.4), (1, .5), (-1, .5))])
            stands = shapely.get_coordinates(shapely.union_all([g.foot, *[garages[j].foot for j in tree.query(span)]]).intersection(span)); p = p + out * max(((c - p) @ out for c in stands), default=0)  # in front of small steps in the wall
            if inside(*g.foot.centroid.coords[0]): doors.append((p[0], p[1], math.atan2(out[0], out[1]), wide, s["eave"], look % 1000))
    ray = shapely.LineString([mid, mid + out * STRAIGHT]).intersection(street); d = ray.distance(shapely.Point(mid)) if not ray.is_empty else None
    if d is not None and others(s["strip"](d), g.foot) < .3: aprons.append(s["strip"](d + 1.5)); stats["straight"] += 1; continue
    aprons.append(s["strip"](APRON).difference(shapely.union_all([solids[i] for i in solid.query(s["strip"](APRON))]))); i = cell(*(mid + out * 3))
    if i < 0 or not np.isfinite(hard[i]): stats["no_way"] += 1; continue
    way = [i]
    while back[way[-1]] >= 0 and len(way) < 200: way.append(back[way[-1]])
    if len(way) > FAR or len(way) < 2 and hard[i] > 0: stats["no_way"] += 1; continue
    stats["driveway"] += 1; p = spot[way][:, ::-1] + (X0 + .5, Z0 + .5)
    if len(p) > 1: paths.append(shapely.LineString(pulled([mid + out * 1.5, *p[1:], p[-1] + (p[-1] - p[-2])], g.foot)))
bare = shapely.union_all(solids)
# Ways in without a garage: where a house's plot is paved in the photo from the sidewalk on, a car stands or passes, so the kerb is lowered there too.
IN, LEAST = 5.6, 2.6  # metres: how deep the paving has to go, and how wide it has to be
def entry(plot, there):
    """The widest paved stretch along the street, as a strip from the kerb into the plot."""
    best = None
    for l in shapely.get_parts(shapely.line_merge(plot.boundary.intersection(road.buffer(4.5)).difference(there.buffer(2.5)))):
        if l.geom_type != "LineString" or l.length < LEAST: continue
        t = np.arange(.25, l.length, .5); p, a, b = (shapely.get_coordinates(l.interpolate(np.clip(t + d, 0, l.length))) for d in (0, -.4, .4)); d = b - a; d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]
        n[~shapely.contains_xy(plot, *(p + n * .6).T)] *= -1; q = p[:, None] + n[:, None] * np.arange(.7, IN, .7)[None, :, None]; c, r = np.floor(q[..., 0] - X0).astype(int), np.floor(q[..., 1] - Z0).astype(int); ok = (c >= 0) & (r >= 0) & (c < size[1]) & (r < size[0])
        paved = ok & (green[np.clip(r, 0, size[0] - 1), np.clip(c, 0, size[1] - 1)] < 60) & shapely.contains_xy(plot, q[..., 0], q[..., 1]) & ~shapely.contains_xy(bare, q[..., 0], q[..., 1])
        free = np.r_[0, (paved.mean(1) > .85).astype(int), 0]; ends = np.flatnonzero(np.diff(free))
        for i, j in zip(ends[::2], ends[1::2]):
            if (long := (j - i) / 2) < LEAST or best and best[0] >= long: continue
            m = (i + j - 1) // 2; near = shapely.LineString([p[m], p[m] - n[m] * 6]).intersection(road)
            if not near.is_empty and .8 < (gap := near.distance(shapely.Point(p[m]))) < 4.5: w = min(long, 3.2) / 2; best = long, shapely.Polygon([p[m] + d[m] * e * w + n[m] * f for e, f in ((-1, -gap - .3), (1, -gap - .3), (1, IN - .4), (-1, IN - .4))])
    return best and best[1]
have = shapely.union_all([*aprons, *[p.buffer(WIDE / 2) for p in paths]]); shapely.prepare(have); ins = []
for _, _, plot in plots.plots(shapely.box(X0, Z0, X1, Z1)):
    if not 90 < plot.area < 4000 or not plot.dwithin(road, 4) or plot.buffer(-.5).intersects(road) or not bare.intersects(plot) or have.intersection(plot).area > 6 and have.intersects(plot.boundary.intersection(road.buffer(4.5))): continue
    if (g := entry(plot, have)) is not None: ins.append(g)
stats["paved ways in"] = len(ins)
drives = shapely.union_all([*aprons, *ins, *[p.buffer(WIDE / 2, quad_segs=3) for p in paths]]).difference(sites.own).union(sites.drive)
drives = drives.buffer(.8, quad_segs=2).buffer(-.8, quad_segs=2).difference(bare.buffer(.05)).simplify(.12)  # soft corners
drives = shapely.union_all([p for p in shapely.get_parts(drives) if p.geom_type == "Polygon" and p.area > 3]); shapely.prepare(drives)
print("garages", stats, "doors", len(doors), "driveways m²", round(drives.difference(street).area))
dump("garages.json", [round(v * k) for d in doors for v, k in zip(d, (100, 100, 1000, 100, 100, 1))])  # x, z in cm, direction in 1/1000, width in cm, lowest edge of the roof in cm above sea level, number for the look
