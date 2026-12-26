"""Parked cars."""
import json
import math
from pathlib import Path
import numpy as np
import random
import shapely
import shapely.affinity
from .base import area, dump, inside, layer
from .buildings import rises, survey
from .garages import drives
from .ground import houses, thirties
from . import outline
from .roads import clear_of, road_shapes, ways

rnd = random.Random(3); corner = set(); cars, bays, pocketed, narrow = [], [], 0, 0; PAST = 2.9  # bays: how long each parking place is; PAST: metres left for others beside a car at the kerb
houses = shapely.union_all([houses, clear_of]); shapely.prepare(houses)
for r in layer("infra"):
    g, c = r["g"], r["class"]
    if not area.contains(g): continue
    if c == "parking_space" and g.geom_type == "Polygon" and rnd.random() < .55:
        q = list(g.minimum_rotated_rectangle.exterior.coords); a, b = sorted(((q[i], q[i + 1]) for i in (0, 1)), key=lambda e: -math.dist(*e))
        if 1.9 < math.dist(*b) < 4 and math.dist(*a) < 8: cars.append((g.centroid.x, g.centroid.y, math.atan2(a[1][0] - a[0][0], a[1][1] - a[0][1]) + (math.pi if rnd.random() < .5 else 0))); bays.append(math.dist(*a) + .3)
joined = shapely.STRtree([shapely.Point(p) for l, _, _ in road_shapes for p in (l.coords[0], l.coords[-1])])
lanes = shapely.STRtree([l for l, _, _ in road_shapes])
flats = shapely.STRtree([g.centroid for g, h in zip(survey, rises) if h > 9 and g.area > 90])  # where many live in one house, the kerb is full
for n, (l, w, c) in enumerate(road_shapes):
    if c not in ("primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"): continue
    w -= 3 if c not in ("living_street", "pedestrian") else 0
    def beside(t, off):
        p, q = l.interpolate(t), l.interpolate(min(l.length, t + .5)); o = l.interpolate(max(0, t - .5)); dx, dz = q.x - o.x, q.y - o.y; k = math.hypot(dx, dz) or 1
        return p.x - dz / k * off, p.y + dx / k * off, math.atan2(dx, dz)
    def clear(x, z, r, own): return inside(x, z) and not houses.dwithin(shapely.Point(x, z), r) and all(i == n and own or road_shapes[i][0].distance(shapely.Point(x, z)) > road_shapes[i][1] / 2 + .3 for i in lanes.query(shapely.Point(x, z).buffer(9)))
    def way_in(x, z, a, long, wide): s, k = math.sin(a), math.cos(a); return drives.intersects(shapely.Polygon([(x + s * f * long / 2 + k * e * wide / 2, z + k * f * long / 2 - s * e * wide / 2) for f, e in ((1, 1), (1, -1), (-1, -1), (-1, 1))]))  # a driveway stays free
    near = lambda a, t, r: a[max(0, round((t - r) * 2)):round((t + r) * 2) + 1]; kerbs, pockets = None, (None, np.zeros(1, int))
    if ways[n][3] and l.length > 6:  # pockets beside the carriageway: across in deep ones, in a row along the street in others
        ts, kerbs, pockets = outline.beside(n)
        for s, d, kinds in zip((-1, 1), kerbs, pockets):
            for k, pitch, deep in ((1, 5.9, 1.05), (2, 2.6, 2.6)):
                ends = np.flatnonzero(np.diff(np.r_[0, (kinds == k).astype(int), 0])) / 2
                for a, b in zip(ends[::2], ends[1::2] - .5):
                    a, b = a - .5, b + .5; m = int((b - a) / pitch)
                    for t in (a + b) / 2 + (np.arange(m) - (m - 1) / 2) * pitch:
                        if rnd.random() > .74 or not 0 < t < l.length: continue
                        off = float(near(d, t, pitch / 2 - .4).min()) - deep; x, z, h = beside(t, s * off); h += 0 if k == 1 else (math.pi / 2 if (rnd.random() < .8) == (s < 0) else -math.pi / 2)
                        if off < 1.6 or not clear(x, z, 1.3 if k == 1 else 2.4, True) or way_in(x, z, h, 4.8, 2.2) or thirties.dwithin(shapely.Point(x, z), 4) or any(math.dist(o[:2], (x, z)) < (2.45 if k == 2 else 5) for o in cars[-3:]): continue
                        cars.append((x, z, h)); bays.append(5.6 if k == 1 else 5.); pocketed += 1
    if c in ("residential", "living_street"):
        for t in np.arange(12, l.length - 12, 6.4):
            if near(pockets[1], t, 3.5).any(): continue
            if (near(kerbs[0], t, 3).min() + near(kerbs[1], t, 3).min() if kerbs else w) < 2.1 + PAST: narrow += 1; continue
            x, z, a = beside(t, (min(near(kerbs[1], t, 2.4).min(), w / 2 + 1.5) if kerbs else w / 2) - 1.05)
            if rnd.random() < (.68 if len(flats.query(shapely.Point(x, z), predicate="dwithin", distance=32)) else .36):
                if not clear(x, z, 1.3, True) or way_in(x, z, a, 4.6, 3.4) or thirties.dwithin(shapely.Point(x, z), 5): continue
                if math.cos(beside(t + 6, 0)[2] - beside(t - 6, 0)[2]) < .9: corner.add((x, z, a))  # nobody parks in a sharp bend, or no car gets past
                cars.append((x, z, a)); bays.append(9)
for g in shapely.get_parts(drives):  # at home: a car on many a driveway, nose to the house or to the street
    if g.geom_type != "Polygon" or g.area < 12 or not area.contains(g) or random.Random(f"{g.centroid.x:.0f} {g.centroid.y:.0f}").random() > .42: continue
    q = list(g.minimum_rotated_rectangle.exterior.coords); a, b = sorted(((q[i], q[i + 1]) for i in (0, 1)), key=lambda e: -math.dist(*e)); long, wide = math.dist(*a), math.dist(*b); c = g.minimum_rotated_rectangle.centroid
    if long < 5.4 or wide < 2.4 or long > 16 or wide > 8: continue
    dx, dz = (a[1][0] - a[0][0]) / long, (a[1][1] - a[0][1]) / long; box = shapely.Polygon([(c.x + dx * f * 2.4 - dz * e, c.y + dz * f * 2.4 + dx * e) for f, e in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
    if not g.buffer(.3).contains(box) or houses.intersects(box) or any(road_shapes[i][0].distance(box) < road_shapes[i][1] / 2 + .2 for i in lanes.query(box.buffer(9))): continue
    cars.append((c.x, c.y, math.atan2(dx, dz) + (math.pi if rnd.random() < .4 else 0))); bays.append(5)
# Which car stands where: as often as its make is on the road, and no van where it would stick out or touch the next car.
MODELS = json.loads((Path(__file__).parents[2] / "web/cars/cars.json").read_text())["models"]; pick = random.Random(11)
room = [min([bay] + [2 * math.dist(c[:2], o[:2]) - 5.2 for j, o in enumerate(cars) if j != i and abs(math.cos(c[2] - math.atan2(o[0] - c[0], o[1] - c[1]))) > .8 and math.dist(c[:2], o[:2]) < 12]) for i, (c, bay) in enumerate(zip(cars, bays))]
def standing(c, free):
    fit = [k for k, m in enumerate(MODELS) if m["size"][2] <= max(free, 4.5)]; k = pick.choices(fit, [MODELS[i]["share"] for i in fit])[0]; w, h, l = MODELS[k]["size"]
    return (*c, k, l, w, h)
parked = [s for s, c in [(standing(c, r), c) for c, r in zip(cars, room)] if c not in corner]
print("cars by model", {m["id"]: sum(c[3] == i for c in parked) for i, m in enumerate(MODELS)})
print("cars", len(parked), "in pockets", pocketed, "left out in bends", len(corner), "places in narrow streets left free", narrow)
dump("props.json", {k: [round(v * 100) for p in l for v in p] for k, l in dict(cars=parked).items()})
