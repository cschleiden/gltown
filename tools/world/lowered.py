"""Narrow parts of buildings whose roof the survey got wrong.

The survey (LoD2) fits a roof to the heights measured over each part. Beside a taller house those are partly the neighbour's, so a garage, a balcony or a covered way 2 m wide
came with a steep roof up to its neighbour's eaves. Where the state's height map shows something level and clearly lower there, the part gets a flat roof at that height."""
import numpy as np
import shapely
from . import plots
from .passages import bare, flat, normal, rings

NARROW, LEVEL, OFF, SEEN, MOST = 4., 1.2, 1.5, 1.8, 24.  # metres: wider parts are fitted well; how level the height map must be there; how far too high the roof is; lower is nothing or a car; the map ends at 25.5

LOWERED = set()  # ids of the parts laid flat that are less than 2.5 m wide: garages, balconies and covered ways, not homes


def roof_at(faces, p):
    """How high the roof is over points, above sea level."""
    y = np.full(len(p), np.nan)
    for f in faces:
        q = rings(f)[0]; n = normal(q)
        if f[0] == 1 and abs(n[2]) > .05 * np.hypot(*n[:2]) and abs(n[2]) > 1e-6: m = shapely.contains_xy(shapely.make_valid(shapely.Polygon(q[:, :2])), *p.T); y[m] = q[:, 2].mean() + (p[m] - q[:, :2].mean(0)) @ n[:2] / n[2]  # normal() points outwards, but down where it is positive
    return y


def lower(buildings):
    """The buildings, those parts put right."""
    out, done = [], 0
    for b in buildings:
        out.append(b); floors = [f for f in b[5] if f[0] == 2 and len(f[1]) >= 12]
        if not floors: continue
        foot = shapely.union_all([shapely.make_valid(shapely.Polygon(rings(f)[0][:, :2])) for f in floors])
        if foot.area < 8 or foot.area > NARROW * foot.length / 2: continue
        x0, z0, x1, z1 = foot.bounds; p = np.stack(np.meshgrid(np.arange(x0 + .25, x1, .5), np.arange(z0 + .25, z1, .5)), -1).reshape(-1, 2); p = p[shapely.contains_xy(foot.buffer(-.4), *p.T)]
        if len(p) < 12: continue
        h = plots.high(p); a, c = np.percentile(h, (15, 85))
        if not (c - a < LEVEL and SEEN < a and c < MOST): continue
        top = float(np.median(bare(p) + h))
        if not np.nanmedian(roof_at(b[5], p)) - top > OFF: continue  # never raised: what is higher there can be a tree or a roof above
        low = min(min(f[1][2::3]) for f in floors) / 100
        if top < low + SEEN: continue
        if foot.area < 2.5 * foot.length / 2: LOWERED.add(b[0])
        faces = [f for f in b[5] if f[0] == 2]; done += 1
        for q in shapely.get_parts(foot):
            if q.geom_type != "Polygon" or q.area < .3: continue
            faces.append([1, *[flat(np.c_[c, np.full(len(c), top)]) for c in map(shapely.get_coordinates, (shapely.orient_polygons(q, exterior_cw=UP_CW).exterior, *shapely.orient_polygons(q, exterior_cw=UP_CW).interiors))]])
            for ring in (q.exterior, *q.interiors):
                for a, c in zip(ring.coords[:-1], ring.coords[1:]):
                    a, c = np.array(a), np.array(c)
                    if np.hypot(*(c - a)) < .02: continue
                    w = np.array([[*a, low], [*c, low], [*c, top], [*a, top], [*a, low]]); n = normal(w)[:2]
                    faces.append([0, flat(w[::-1] if q.contains(shapely.Point((a + c) / 2 + n / np.hypot(*n) * .02)) else w)])
        out[-1] = [*b[:3], round(top - low, 2), b[4], faces]
    print("narrow parts with a roof the height map does not have, laid flat", done); return out


UP_CW = normal(np.array([[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0.]]))[2] < 0  # which way round, seen with z to the south, a face looks up
