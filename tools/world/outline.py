"""The carriageways as they were surveyed: wider here, narrower there, with parking pockets, islands with trees, places to turn and corners rounded as they are built.

The cadastre draws the carriageway from kerb to kerb ("Straßenverkehr"), the sidewalks ("Weg") and the green beside and between them ("Begleitfläche"). The width of a
street (roads.py) is one number for its whole length, taken from there. Wherever the drawn shape lies around the street's middle line and leaves room for that width, the
shape itself is laid; elsewhere, on bridges and beside tunnels the street stays as wide as its number says.
road: all carriageways with sidewalks. verge: green beside them. walk: sidewalks wider than usual. beside(n): how far the kerbs of the n-th of `ways` are from its middle, and its parking pockets. kerb(): the same for any point."""
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import grey_opening, minimum_filter1d
from . import plots
from .base import wide
from .buildings import solids
from .roads import clear_of, road_shapes, ways
from .surfaces import carriageway, parts, union

STEP, SPARE, ASIDE, REACH, TURN, SLIT = 2., 1.2, (.9, 1.6), 6.5, 20., .45  # metres: between two looks at a street, how much narrower than its number it may be, and that on one side, with lane lines and without, how far beside it its shape counts, how far around a dead end, half of a gap that is closed
DEEP, ACROSS, ROOM = 1.7, 11., 45  # metres: a pocket is at least this deep; a street has to be this wide before cars stand across in it; pockets are shorter than this

used = plots.ground(wide); of = lambda *names: union([g for u, g in used if u in names])
whole = shapely.make_valid(of("Straßenverkehr").buffer(SLIT, join_style="mitre").buffer(-SLIT, join_style="mitre")); shapely.prepare(whole)
green = of("Straßenverkehr: Begleitfläche Straßenverkehr")
ends = shapely.STRtree([l for l, *_ in ways]); near, kept = [], []  # around the stretches that follow the survey, and the other stretches with their width


def across(l, t):
    """Points on a line and the way to the right there."""
    p, a, b = (shapely.get_coordinates(l.interpolate(np.clip(t + d, 0, l.length))) for d in (0, -.5, .5)); d = b - a; d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    return p, np.c_[-d[:, 1], d[:, 0]]


for (l, w, kind, side), (_, _, c) in zip(ways, road_shapes):
    if not side: continue
    n = max(1, round(l.length / STEP)); t = np.linspace(0, l.length, n + 1); p, out = across(l, t); least = w / 2 - ASIDE[c in ("residential", "unclassified")]
    fits = shapely.contains_xy(whole, *p.T) & np.all([shapely.contains_xy(whole, *(p + out * s * least).T) for s in (-1, 1)], 0) & np.any([np.all([shapely.contains_xy(whole, *(p + out * (s * (w - SPARE) / 2 + o)).T) for s in (-1, 1)], 0) for o in np.arange(-1.2, 1.3, .3)], 0); fits = fits[:-1] & fits[1:]; cut = [0, *(np.flatnonzero(np.diff(fits)) + 1), n]
    for i, j in zip(cut[:-1], cut[1:]):
        q = shapely.ops.substring(l, t[i], t[j])
        if fits[i] and t[j] - t[i] > 5: near += [q.buffer(w / 2 + REACH), *[c.buffer(TURN) for c, k in ((shapely.Point(l.coords[0]), i == 0), (shapely.Point(l.coords[-1]), j == n)) if k and len(ends.query(c, predicate="dwithin", distance=.3)) == 1]]
        else: kept.append((q, w, kind, side))
usual = carriageway(ways); away = union([clear_of.buffer(12), *[g.buffer(1) for g in solids]])
road = union([whole.intersection(union(near).difference(away)).buffer(-.7).buffer(.7), carriageway(kept), usual.intersection(clear_of.buffer(12.5))])
road = shapely.make_valid(union([shapely.Polygon(p.exterior, [i for i in p.interiors if shapely.Polygon(i).area > 3]) for p in parts(road.buffer(.3, quad_segs=2).buffer(-.3, quad_segs=2), 20) if p.intersects(usual)]).simplify(.05))
verge = union(parts(green.intersection(road.buffer(REACH)).difference(road.buffer(.05)).buffer(-.3).buffer(.3))); walk = union(parts(of("Weg").intersection(road.buffer(5)).buffer(-.5).buffer(.5))); shapely.prepare(road)


_edge = shapely.get_parts(road.boundary); _edge = shapely.STRtree([shapely.LineString(c) for q in _edge for c in np.lib.stride_tricks.sliding_window_view(shapely.get_coordinates(q), (2, 2))[:, 0]])
def kerb(p, out, far):
    """How far it is from points on a carriageway to its edge, going the way `out`; far where there is none."""
    q, d = shapely.points(p), np.full(len(p), float(far)); rays = shapely.linestrings(np.stack([p, p + out * far], 1)); i, j = _edge.query(rays, predicate="intersects")
    if len(i): np.minimum.at(d, i, shapely.distance(q[i], shapely.intersection(rays[i], _edge.geometries[j])))
    return np.where(shapely.contains(road, q), d, far)


def beside(n):
    """For the n-th street: points along it, how far the kerb is to the left and to the right, and which stretches of either side are pockets: 0 none, 1 cars stand along the street, 2 across."""
    l, w, kind, side = ways[n]; t = np.arange(0, l.length, .5); p, out = across(l, t); far = w / 2 + REACH + .5; kerbs = [kerb(p, out * s, far) for s in (-1, 1)]; full = kerbs[0] + kerbs[1]; mouth, kinds = np.zeros(len(t), bool), []
    for i in ends.query(l, predicate="dwithin", distance=12):  # where another street joins
        o, ow, _, s = ways[i]
        if i != n and s and not straight(l, o): mouth |= shapely.dwithin(shapely.points(p), o, ow / 2 + 2)
    for d in kerbs:
        extra = d - grey_opening(d, 2 * ROOM, mode="nearest"); flat = minimum_filter1d(extra, 5, mode="nearest"); kinds.append(np.where(mouth | (d > far - .2) | (flat < DEEP), 0, np.where((full >= ACROSS) & (flat > 2), 2, 1)))
    both = (kinds[0] == 2) & (kinds[1] == 2)
    if both.any(): k = int(np.median(kerbs[1][both]) > np.median(kerbs[0][both])); kinds[1 - k] = np.where(kinds[1 - k] == 2, 1, kinds[1 - k])  # across on one side only, or no car gets out
    return t, kerbs, kinds


def straight(a, b):
    """Is b the same street going on at an end of a?"""
    for i in (0, -1):
        for j in (0, -1):
            if np.hypot(*np.subtract(a.coords[i], b.coords[j])) < .5:
                u, v = np.subtract(a.coords[1 if i == 0 else -2], a.coords[i]), np.subtract(b.coords[1 if j == 0 else -2], b.coords[j])
                if u @ v < -.8 * np.hypot(*u) * np.hypot(*v): return True
    return False


print("carriageway:", round(road.area), "m² laid,", round(usual.area), "m² by width alone,", sum(l.length for l, *_ in kept) // 1, "m of", sum(l.length for l, _, _, s in ways if s) // 1, "m without a survey, green beside it", round(verge.area), "m²")
