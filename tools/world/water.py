"""Ponds and streams: how high the water stands, the bank that leads down to it and the bed below.

The map says where the water is; the ground survey, which shows the surface of the water, how high it stands. A pond has one height, a stream only ever goes down.
`prepare` settles that for the whole city before the tiles go their own ways and lifts low shores a little (EDITS), so that no water stands above the land beside it.
The ground is cut open over ZONE, the water with its banks, and `mesh` fills the hole: points along the outline, in rings toward the middle, each with the height of
the bed and how deep the water is there. Where a street or path crosses, the water goes through under it, as in a pipe. What falls dry (is_intermittent, basins) stays land."""
import math
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter1d, minimum_filter1d
from scipy.spatial import Delaunay
from sklearn.isotonic import IsotonicRegression
from . import base
from .levels import EDITS, GROUND, LEVELS

BANK, RIM = .9, .32  # metres from the edge of the ground down to the water, and how far the ground stands above it at least
HALF = 1.3  # half the width of a stream that the map has as a line
DEPTH = dict(pond=(1.0, .55), stream=(.38, 1.7), tank=(1.6, 4))  # how deep, and how quickly it gets there
polys = lambda g, least=0: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
PONDS, FLOWS, PARTS = [], [], []  # (shape, height, kind); (points, heights); connected zones


def natural(p):
    """The ground as the game's 5 m grid gives it, before anything is changed."""
    from .relief import near
    s = base.STEP; i0, j0 = np.floor(p.min(0) / s).astype(int) - 2; i1, j1 = np.ceil(p.max(0) / s).astype(int) + 2; h = near(i0 * s, i1 * s, j0 * s, j1 * s, s)
    return i0, j0, h


def between(i0, j0, h, p):
    u, v = p[:, 0] / base.STEP - i0, p[:, 1] / base.STEP - j0; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j
    return np.where(a + b <= 1, h[j, i] * (1 - a - b) + a * h[j, i + 1] + b * h[j + 1, i], h[j + 1, i + 1] * (a + b - 1) + (1 - a) * h[j + 1, i] + (1 - b) * h[j, i + 1])


def lift(shape, level):
    """Points of the ground beside the water: none lower than the bank."""
    s = base.STEP; x0, z0, x1, z1 = shape.bounds; i, j = (v.ravel() for v in np.meshgrid(np.arange(math.floor(x0 / s), math.ceil(x1 / s) + 1), np.arange(math.floor(z0 / s), math.ceil(z1 / s) + 1)))
    k = shapely.contains_xy(shape, i * s, j * s); i, j = i[k], j[k]
    if not len(i): return
    a, b, h = natural(np.c_[i, j] * float(s)); least = level(np.c_[i, j] * float(s)) + RIM
    for p, q, y in zip(i, j, least):
        if (int(p), int(q)) not in EDITS: EDITS[int(p), int(q)] = (float(max(y, h[q - b, p - a])), 1.)
        elif EDITS[int(p), int(q)][1] == 1 and EDITS[int(p), int(q)][0] < y: EDITS[int(p), int(q)] = (float(y), 1.)


def prepare():
    from .relief import bare
    rows = base.LAYERS["water"][0]; land = shapely.union_all([shapely.box(i * base.TILE, j * base.TILE + base.OFF, (i + 1) * base.TILE, (j + 1) * base.TILE + base.OFF) for i, j in base.tiles_of()]).buffer(150)
    wet = [r for r in rows if not r["is_intermittent"] and r["class"] not in ("sea", "swimming_pool", "basin", "ditch") and land.intersects(r["g"])]
    rivers = [p for r in wet if r["class"] in ("river", "stream") and (r.get("level") or 0) >= 0 for p in polys(r["g"], 4)]
    lines = [r["g"].intersection(land) for r in wet if r["class"] == "stream" and "Line" in r["g"].geom_type and (r.get("level") or 0) >= 0]
    for r in wet:
        if r["class"] in ("river", "stream") or not land.contains(r["g"]): continue
        for p in polys(r["g"], 8):
            x0, z0, x1, z1 = p.bounds; step = max(.75, math.sqrt(p.area) / 60); x, z = (v.ravel() for v in np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step))); k = shapely.contains_xy(p, x, z)
            if k.sum() < 4: continue
            tank = r["class"] == "wastewater"; smooth = p if tank else max(polys(p.buffer(1.2).buffer(-2.4).buffer(1.2)) or [p], key=lambda q: q.area)
            PONDS.append((smooth, float(np.percentile(bare(np.c_[x[k], z[k]]), 30)) - (0 if tank else .06), "tank" if tank else "pond"))
    for l in shapely.get_parts(shapely.line_merge(shapely.union_all(lines))):
        if l.geom_type != "LineString" or l.length < 6: continue
        s = np.linspace(0, l.length, max(4, round(l.length / 1.5))); p = shapely.get_coordinates(shapely.line_interpolate_point(l, s)); d = np.gradient(p, axis=0); d /= np.hypot(*d.T)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]
        y = np.min([bare(p + n * o) for o in (-.8, 0, .8)], 0); y = np.minimum(gaussian_filter1d(minimum_filter1d(y, 3), 2.5), between(*natural(p), p) - RIM); w = np.ones(len(s))
        for shape, level, kind in PONDS:
            if shape.intersects(l): k = shapely.contains_xy(shape, *p.T); y[k] = level; w[k] = 60
        if y[:len(y) // 4 + 1].mean() < y[-(len(y) // 4) - 1:].mean(): p, y, w, d, s = p[::-1], y[::-1], w[::-1], -d[::-1], s
        FLOWS.append((p, gaussian_filter1d(IsotonicRegression(increasing=False).fit_transform(s, y, sample_weight=w), 1.5), d))
    for a in range(len(FLOWS)):  # where streams meet they stand equally high
        for b in range(len(FLOWS)):
            if a == b: continue
            p, y, _ = FLOWS[a]; q, v, _ = FLOWS[b]; o = np.hypot(*(q - p[-1]).T)
            if o.min() < 1.5 and y[-1] > v[o.argmin()]: r = np.hypot(*(p - p[-1]).T); y -= (y[-1] - v[o.argmin()]) * np.clip(1 - r / 12, 0, 1)
    buildings, at, _ = base.SURVEY; footprints = lambda near: shapely.union_all([g for i in np.flatnonzero(shapely.contains_xy(near.buffer(60), *at.T)) if not (buildings[i][1] or "").startswith("53001") for f in buildings[i][5] if f[0] == 2 and len(f[1]) >= 12 and (g := shapely.Polygon(np.array(f[1]).reshape(-1, 3)[:, :2] / 100).buffer(.25)).intersects(near)])
    streams = shapely.union_all([*[shapely.LineString(p).buffer(HALF, cap_style="flat") for p, _, _ in FLOWS], *rivers]); ponds = shapely.union_all([p for p, _, k in PONDS if k == "pond"]); tanks = shapely.union_all([p for p, _, k in PONDS if k == "tank"])
    zone = shapely.union_all([streams, ponds]).buffer(BANK, quad_segs=4).union(tanks.buffer(.35)); near = zone.buffer(12); shapely.prepare(near)
    ways = [w for w in GROUND if near.intersects(w.line)]; block = [w.line.buffer(w.w / 2 + (2.4 if w.side else 1.6 if w.kind == "rail" else .45), cap_style="flat") for w in ways] + [l.way.line.buffer(l.way.half + 1) for v in LEVELS if v.sort == "tunnel" for l in v.lines]
    zone = zone.difference(shapely.union_all([*block, footprints(near)])).buffer(-.35).buffer(.35).simplify(.04)  # no slits
    PARTS[:] = polys(zone, 4)
    for shape, level, kind in PONDS: lift(shape.buffer(6), lambda p, level=level: np.full(len(p), level))
    for p, y, _ in FLOWS:
        t = shapely.STRtree(shapely.points(p)); lift(shapely.LineString(p).buffer(6.5), lambda q, t=t, y=y: y[t.nearest(shapely.points(q))])
    print("water:", len(PONDS), "ponds and tanks,", len(FLOWS), "streams of", round(sum(np.hypot(*np.diff(p, axis=0).T).sum() for p, _, _ in FLOWS)), "m,", len(PARTS), "stretches")


def mesh(zone, lie, area):
    """The bed of one stretch as (x, z, y, depth of the water, where it flows, and whether it is a tank of concrete), and its triangles that lie in the tile. Both tiles at an edge come to the same points."""
    inner = lambda d: polys(zone.buffer(-d, quad_segs=2)); pts = []
    for d, gap in ((-.15, .8), (0, .8), (.35, .8), (.65, .8), (.9, .8), (1.2, .9), (1.6, 1.1), (2.2, 1.5), (3.2, 2.2), (5, 3.5), (8, 5), (12, 8), (18, 10), (26, 12)):
        for p in inner(d) if d >= 0 else polys(zone.buffer(-d, quad_segs=2)):
            for ring in (p.exterior, *p.interiors): pts.append(shapely.get_coordinates(ring.segmentize(gap))[:-1])
    flows = [(p, y, d) for p, y, d in FLOWS if shapely.LineString(p).dwithin(zone, 2)]; pts += [p[shapely.contains_xy(zone.buffer(-.5), *p.T)] for p, _, _ in flows]
    pts = np.concatenate([p for p in pts if len(p)]); pts = np.unique(np.round(pts, 2), axis=0); edge = shapely.union_all([zone.exterior, *zone.interiors]); g = shapely.points(pts)
    d = shapely.distance(edge, g) * np.where(shapely.contains_xy(zone, *pts.T), 1, -1); foot = shapely.get_coordinates(shapely.line_interpolate_point(edge, shapely.line_locate_point(edge, g))) if edge.geom_type == "LineString" else shapely.get_coordinates(shapely.shortest_line(edge, g))[::2]
    land = lie(foot); level = np.full(len(pts), np.nan); flow = np.zeros((len(pts), 2)); kind = np.full(len(pts), "stream"); best = np.full(len(pts), np.inf)
    for p, y, u in flows:
        r, k = (shapely.STRtree(shapely.points(p)).query_nearest(g, all_matches=False, return_distance=True)); m = np.full(len(pts), np.inf); at = np.zeros(len(pts), int); m[r[0]] = k; at[r[0]] = r[1]; t = m < best; best[t] = m[t]; level[t] = y[at[t]]
        fall = np.clip(np.sqrt(np.maximum(0, -np.gradient(y) / 1.5)) * 3.2, .22, 1.1); flow[t] = (u * fall[:, None])[at[t]]
    for shape, y, k in PONDS:
        if not shape.dwithin(zone, 2): continue
        t = shapely.distance(shape, g) < np.minimum(best, BANK + .3) + .01 if flows else shapely.distance(shape, g) < 30; level[t], kind[t], flow[t] = y, k, 0
    deep, quick = (np.array([DEPTH[k][i] for k in kind]) for i in (0, 1)); shore = np.where(kind == "tank", .35, BANK); e = np.clip(d / shore, 0, 1); e = e * e * (3 - 2 * e) * .5 + e * .5
    bed = np.where(d <= shore, land + (level - land) * e, level - deep * (1 - np.exp(-(d - shore) * quick))); bed = np.where(d < -.05, land - .05, np.where(d < .02, land + .012, np.minimum(bed, np.where(d < shore, 1e9, level))))  # it laps over the edge of the ground, so that no gap shows
    tri = Delaunay(pts).simplices; mid = pts[tri].mean(1); ok = shapely.contains_xy(zone.buffer(.13), *mid.T) & shapely.contains_xy(area, *mid.T); tri = tri[ok]
    a, b, c = (pts[tri[:, i]] for i in range(3)); turn = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); tri = tri[abs(turn) > 1e-4]; turn = turn[abs(turn) > 1e-4]; tri[turn > 0] = tri[turn > 0][:, [0, 2, 1]]  # all face up
    used, tri = np.unique(tri, return_inverse=True); tri = tri.reshape(-1, 3); return pts[used], bed[used], level[used] - bed[used], flow[used], kind[used], d[used], tri


def build():
    """What the game gets for one tile."""
    import random
    from .terrain import ground_around
    from .sites import own  # basins there are drawn by hand: no reeds in a fountain
    v, tris, reeds, stones, n = [], [], [], [], 0
    for zone in PARTS:
        if not zone.intersects(base.area.buffer(1)): continue
        p, y, deep, flow, kind, d, tri = mesh(zone, ground_around(zone), base.area)
        if not len(tri): continue
        v.append(np.c_[np.round(p * 100), np.round(y * 100), np.round(deep * 100), np.round(flow * 100), kind == "tank"].astype(int)); tris.append(tri + n); n += len(p); r = random.Random(round(zone.area))
        here = [i for i in range(len(p)) if base.inside(*p[i]) and d[i] > .2 and kind[i] != "tank" and not own.contains(shapely.Point(p[i]))]; swell = np.sin(p[:, 0] / 4.1 + np.sin(p[:, 1] / 9)) + np.sin(p[:, 1] / 5.3)  # they stand in groups
        for i in here:
            if kind[i] == "pond" and -.06 < deep[i] < .3 and swell[i] > .35 and r.random() < .5: reeds += [p[i][0], p[i][1], y[i], r.uniform(.8, 1.5)]
            elif kind[i] == "stream" and -.12 < deep[i] < .06 and swell[i] > .9 and r.random() < .16: reeds += [p[i][0], p[i][1], y[i], r.uniform(.35, .7)]
            if -.1 < deep[i] < .22 and r.random() < (.22 if kind[i] == "stream" else .05): stones += [p[i][0], p[i][1], y[i], r.uniform(.09, .3)]
    pack = lambda l: [round(q * 100) for q in l]
    base.dump("water.json", dict(v=np.diff(np.concatenate(v), axis=0, prepend=0).T.tolist(), t=np.diff(np.concatenate(tris).ravel(), prepend=0).tolist(), reeds=pack(reeds), stones=pack(stones)) if v else None)
    print("water", n, "points", sum(map(len, tris)), "triangles", len(reeds) // 4, "reeds", len(stones) // 4, "stones")
