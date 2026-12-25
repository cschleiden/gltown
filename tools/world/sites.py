"""Places that are modelled by hand as a whole, such as the Kombibad: sites/*.json holds what was measured there, in metres in a frame of its own
(at: where its corner is, x and z, and how far it is turned). The flat shapes go into the ground; the rest is drawn by the module in web/src that `look` names."""
import json
import math
from pathlib import Path
import shapely
import shapely.affinity
from .base import dump, inside, layer, wide

union = lambda l: shapely.union_all(l) if len(l) else shapely.Polygon()
SITES = [s for f in sorted((Path(__file__).parents[2] / "sites").glob("*.json")) if wide.dwithin(shapely.Point((s := json.loads(f.read_text()))["at"][:2]), 200)]
REPLACED = {i for s in SITES for i in s["replaces"]}  # surveyed buildings that are drawn by hand

def place(s, p):
    x, z, a = s["at"]; return x + p[0] * math.cos(a) + p[1] * math.sin(a), z - p[0] * math.sin(a) + p[1] * math.cos(a)
def shapes(name): return union([shapely.make_valid(shapely.Polygon([place(s, p) for p in ring])) for s in SITES for ring in s.get(name, [])])
beds = shapes("beds"); slabs, asphalt, sand = (shapes(n).difference(beds) for n in ("slabs", "asphalt", "sand"))

# Swimming pools, everywhere in the city: their outline, and for those with lanes the frame in which these run.
pools, basins = [], []
for r in layer("water"):
    if r["class"] != "swimming_pool" or "Polygon" not in r["g"].geom_type: continue
    what = dict(r["source_tags"] or {}).get("description"); lanes = any(what in s.get("lanes", []) for s in SITES)
    for g in shapely.get_parts(r["g"]):
        basins.append(g)
        if not inside(*g.centroid.coords[0]): continue
        q = list(g.minimum_rotated_rectangle.exterior.coords); a, b = max(((q[i], q[i + 1]) for i in range(2)), key=lambda e: math.dist(*e)); turn = math.atan2(a[1] - b[1], b[0] - a[0]); turn -= math.pi * round(turn / math.pi)
        pools.append(dict(ring=[round(v, 2) for p in list(g.exterior.coords)[:-1] for v in p], turn=round(turn, 4), lanes=int(lanes), depth=1.9 if lanes else .5 if g.area < 100 and SITES else 1.2))
basins = union(basins)

hedges = [shapely.LineString([place(s, p) for p in line]) for s in SITES for line in s.get("hedges", [])]  # gardens.py plants them
shrubs = []  # like trees.py has them: x, z, height, radius
for s in SITES:
    for ring in s.get("beds", []):
        x0, z0, x1, z1 = shapely.Polygon(ring).bounds; nx, nz = max(1, round((x1 - x0) / 2.1)), max(1, round((z1 - z0) / 2.1))
        for i in range(nx):
            for j in range(nz):
                k = (i * 7 + j * 5 + round(x0 * 3)) % 5
                if k != 4: shrubs.append((*place(s, (x0 + (i + .5 + .2 * (k - 1.5) / 2) * (x1 - x0) / nx, z0 + (j + .5) * (z1 - z0) / nz)), 1 + .35 * k, .75 + .12 * k))
shrubs = [h for h in shrubs if inside(*h[:2])]
dump("sites.json", dict(pools=pools, sites=[{k: v for k, v in s.items() if k not in ("source", "replaces", "slabs", "beds", "asphalt", "sand", "hedges", "lanes")} for s in SITES if inside(*s["at"][:2])]))
print("sites", [s["name"] for s in SITES], "pools", len(pools))
