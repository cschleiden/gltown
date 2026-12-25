"""Parked cars, hedges, lamps, benches, signals and stops."""
import json
import math
from pathlib import Path
import numpy as np
import random
import shapely
import shapely.affinity
from .base import area, dump, layer
from .garages import drives
from .ground import houses, town
from .roads import clear_of, road_shapes

rnd = random.Random(3); hedges = []; cars, lamps, benches, signals, stops = [], [], [], [], []; bays = []  # how long each parking place is
houses = shapely.union_all([houses, clear_of]); shapely.prepare(houses)
for r in layer("infra"):
    g, c = r["g"], r["class"]
    if not area.contains(g): continue
    if c == "parking_space" and g.geom_type == "Polygon" and rnd.random() < .55:
        q = list(g.minimum_rotated_rectangle.exterior.coords); a, b = sorted(((q[i], q[i + 1]) for i in (0, 1)), key=lambda e: -math.dist(*e))
        if 1.9 < math.dist(*b) < 4 and math.dist(*a) < 8: cars.append((g.centroid.x, g.centroid.y, math.atan2(a[1][0] - a[0][0], a[1][1] - a[0][1]) + (math.pi if rnd.random() < .5 else 0))); bays.append(math.dist(*a) + .3)
    elif c == "bench": benches.append((g.x, g.y))
    elif c == "traffic_signals": signals.append((g.x, g.y))
    elif c == "bus_stop": stops.append((g.x, g.y))
    elif c == "street_lamp": lamps.append((g.x, g.y, 0))
joined = shapely.STRtree([shapely.Point(p) for l, _, _ in road_shapes for p in (l.coords[0], l.coords[-1])])
lanes = shapely.STRtree([l for l, _, _ in road_shapes])
for n, (l, w, c) in enumerate(road_shapes):
    if c not in ("primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"): continue
    w -= 3 if c not in ("living_street", "pedestrian") else 0
    def beside(t, off):
        p, q = l.interpolate(t), l.interpolate(min(l.length, t + .5)); o = l.interpolate(max(0, t - .5)); dx, dz = q.x - o.x, q.y - o.y; k = math.hypot(dx, dz) or 1
        return p.x - dz / k * off, p.y + dx / k * off, math.atan2(dx, dz)
    def clear(x, z, r, own): return not houses.dwithin(shapely.Point(x, z), r) and area.contains(shapely.Point(x, z)) and all(i == n and own or road_shapes[i][0].distance(shapely.Point(x, z)) > road_shapes[i][1] / 2 + .3 for i in lanes.query(shapely.Point(x, z).buffer(9)))
    def way_in(x, z, a, long, wide): s, k = math.sin(a), math.cos(a); return drives.intersects(shapely.Polygon([(x + s * f * long / 2 + k * e * wide / 2, z + k * f * long / 2 - s * e * wide / 2) for f, e in ((1, 1), (1, -1), (-1, -1), (-1, 1))]))  # a driveway stays free
    side = 1
    for t in np.arange(14, l.length - 6, 29):
        x, z, a = beside(t, side * (w / 2 + .9)); side = -side
        if clear(x, z, .5, True) and not way_in(x, z, a, .5, .5): lamps.append((x, z, a + (math.pi / 2 if side < 0 else -math.pi / 2)))
    if c in ("residential", "unclassified", "tertiary"):
        for s in (-1, 1):
            for t in np.arange(9, l.length - 9, 5):
                x, z, a = beside(t, s * (w / 2 + 2.5))
                if rnd.random() < .5 and clear(x, z, 2.9, True) and not way_in(x, z, a, 5.1, .8): hedges.append((x, z, a))
    if c in ("residential", "living_street"):
        for t in np.arange(12, l.length - 12, 6.4):
            if rnd.random() < .24:
                x, z, a = beside(t, w / 2 - 1.05)
                if clear(x, z, 1.3, True) and not way_in(x, z, a, 4.6, 3.4): cars.append((x, z, a)); bays.append(9)
# Which car stands where: as often as its make is on the road, and no van where it would stick out or touch the next car.
MODELS = json.loads((Path(__file__).parents[2] / "web/cars/cars.json").read_text())["models"]; pick = random.Random(11)
room = [min([bay] + [2 * math.dist(c[:2], o[:2]) - 5.2 for j, o in enumerate(cars) if j != i and abs(math.cos(c[2] - math.atan2(o[0] - c[0], o[1] - c[1]))) > .8 and math.dist(c[:2], o[:2]) < 12]) for i, (c, bay) in enumerate(zip(cars, bays))]
def standing(c, free):
    fit = [k for k, m in enumerate(MODELS) if m["size"][2] <= max(free, 4.5)]; k = pick.choices(fit, [MODELS[i]["share"] for i in fit])[0]; w, h, l = MODELS[k]["size"]
    return (*c, k, l, w, h)
parked = [standing(c, r) for c, r in zip(cars, room)]
hedges = [h for h in hedges if not town.contains(shapely.Point(h[:2]))]; globes = [l[:2] for l in lamps if town.contains(shapely.Point(l[:2]))]; lamps = [l for l in lamps if not town.contains(shapely.Point(l[:2]))]
print("cars by model", {m["id"]: sum(c[3] == i for c in parked) for i, m in enumerate(MODELS)})
print("hedges", len(hedges), "cars", len(cars), "lamps", len(lamps), "benches", len(benches), "signals", len(signals), "bus stops", len(stops))
dump("props.json", {k: [round(v * 100) for p in l for v in p] for k, l in dict(hedges=hedges, cars=parked, lamps=lamps, benches=benches, signals=signals, stops=stops, globes=globes).items()})
