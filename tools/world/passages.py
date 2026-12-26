"""Streets and paths that run under a house. The map marks them as covered; the survey has the house standing on the street, so its walls and its footprint are cut open there.
What is over the passage keeps its walls, the passage gets walls of its own and a ceiling. Its height is assumed: no source gives it."""
import numpy as np
import shapely
from shapely.ops import substring
from .base import layer
from .levels import GROUND
from .relief import bare

LEAST, MOST = 3, 40  # metres that a street runs through a house: less is a corner of the map, more a building that was made for it, such as a car park
WALL, CEILING = 5, 4  # kinds of face besides those of pack_lod2.py: a wall without windows, the underside of what lies over the passage
clear = lambda r: 2.7 if r["class"] in ("footway", "path", "pedestrian", "cycleway", "steps") else 3.6 if r["class"] == "service" else 4.5
vertical = lambda q: np.ptp(q[:, :2] @ (n := normal(q)[:2] / max(1e-9, np.hypot(*normal(q)[:2])))) < .06 and abs(normal(q)[2]) < .1 * np.hypot(*normal(q)[:2])
def normal(q): c = np.roll(q, -1, 0); return np.array([((q[:, 2] - c[:, 2]) * (q[:, 1] + c[:, 1])).sum(), ((q[:, 0] - c[:, 0]) * (q[:, 2] + c[:, 2])).sum(), ((q[:, 0] * c[:, 1] - c[:, 0] * q[:, 1])).sum()])
flat = lambda q: [round(v * 100) for p in q for v in p]
rings = lambda f: [np.array(r).reshape(-1, 3) / 100 for r in f[1:]]

def passages():
    """The way of each: its shape from above and how high it is, in metres above sea level."""
    out = []
    for r in layer("segments"):
        if r["subtype"] != "road" or r["g"].geom_type != "LineString": continue
        for f in r["road_flags"] or []:
            if "is_covered" not in (f["values"] or []): continue
            l = substring(r["g"], *(f["between"] or (0, 1)), normalized=True)
            if not LEAST < l.length < MOST: continue
            half = max((w.half for w in GROUND if w.kind != 1 and w.line.distance(l.centroid) < .5), default=1.6) if clear(r) > 3 else 1.6
            ends = shapely.get_coordinates(l); a, b = ends[0] - ends[1], ends[-1] - ends[-2]; longer = shapely.LineString([ends[0] + a / np.hypot(*a) * 3, *ends, ends[-1] + b / np.hypot(*b) * 3])  # the map's ends are not quite the walls
            out.append((longer.buffer(half + .2, cap_style="flat", join_style="mitre"), l, bare(shapely.get_coordinates(shapely.segmentize(l, 2))).max() + clear(r), longer))
    return out

def cut_wall(q, holes, shape, top):
    """What is left of a wall, and nothing of it changes where the passage does not reach."""
    n = normal(q)[:2]; n /= np.hypot(*n); t = np.array([n[1], -n[0]]); o = q[0, :2]; s = (q[:, :2] - o) @ t; hit = shapely.LineString([o + t * s.min(), o + t * s.max()]).intersection(shape)
    spans = [np.sort((shapely.get_coordinates(p) - o) @ t)[[0, -1]] for p in shapely.get_parts(hit) if p.length > .05]
    if not spans: return None
    up = lambda p: np.c_[(p[:, :2] - o) @ t, p[:, 2]]; face = shapely.make_valid(shapely.Polygon(up(q), [up(h) for h in holes])); turn = shapely.LinearRing(up(q)).is_ccw
    left = face.difference(shapely.union_all([shapely.box(a, -99, b, top) for a, b in spans])); back = lambda c: np.c_[o + np.outer(c[:, 0], t), c[:, 1]]
    return [[0, flat(back(shapely.get_coordinates(p.exterior)))] + [flat(back(shapely.get_coordinates(i))) for i in p.interiors] for p in shapely.get_parts(left) if p.geom_type == "Polygon" and p.area > .05 for p in [shapely.orient_polygons(p, exterior_cw=not turn)]]

def open_up(buildings):
    """The buildings, those over a passage cut open."""
    ways = passages()
    if not ways: return buildings
    def footed(b): l = [f for f in b[5] if f[0] == 2 and len(f[1]) >= 12]; return l, shapely.union_all([shapely.make_valid(shapely.Polygon(rings(f)[0][:, :2])) for f in l]) if l else shapely.Polygon()
    feet = [footed(b) for b in buildings]; over = [shapely.union_all([g for _, g in feet if g.intersection(w[1]).length > LEAST]) for w in ways]  # the houses that are over each passage
    out, cut = [], 0
    for b, (floors, foot) in zip(buildings, feet):
        high = max(max(f[1][2::3]) for f in b[5]) / 100; mine = [w for w, g in zip(ways, over) if high > w[2] + .4 and foot.intersection(w[3]).length > .3 and g.distance(foot) < .3]  # also the narrow parts of it that the map's line only just reaches
        if not mine: out.append(b); continue
        top = max(w[2] for w in mine); shape = shapely.union_all([w[0] for w in ways if w[0].intersects(foot)]); low = min(min(f[1][2::3]) for f in floors) / 100; faces = []; cut += 1
        for f in b[5]:
            q, *holes = rings(f)
            if f[0] in (0, 3) and len(q) > 3 and vertical(q): new = cut_wall(q, holes, shape, top); faces += [f] if new is None else [[f[0], *n[1:]] for n in new]
            elif f[0] == 2: faces += [[2, flat(np.c_[c, np.full(len(c), low)])] for p in shapely.get_parts(shapely.make_valid(shapely.Polygon(q[:, :2])).difference(shape)) if p.geom_type == "Polygon" and p.area > .3 for c in [shapely.get_coordinates(p.exterior)]]
            else: faces.append(f)
        under = shapely.intersection(foot, shape)
        for p in shapely.get_parts(under):
            if p.geom_type != "Polygon" or p.area < 1: continue
            faces.append([CEILING, flat(np.c_[c := shapely.get_coordinates(p.exterior), np.full(len(c), top)])])
            for l in shapely.get_parts(shapely.line_merge(p.boundary.difference(foot.boundary.buffer(.08)))):  # the sides of the passage
                for a, c in zip(e := shapely.get_coordinates(l), e[1:]):
                    if np.hypot(*(c - a)) < .1: continue
                    q = np.array([[*a, low - 1], [*c, low - 1], [*c, top], [*a, top]]); n = normal(q)[:2]; m = (a + c) / 2 + n / np.hypot(*n) * .2
                    faces.append([WALL, flat(q if p.contains(shapely.Point(m)) else q[::-1])])
        out.append([*b[:5], faces])
    print("houses over a street or path", cut); return out
