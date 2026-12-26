"""Trees, from the canopy height map: where they stand, how tall and wide they are, and a species that fits the place."""
import numpy as np
import random
import rasterio
import shapely
import shapely.affinity
from pyproj import Transformer
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter
from scipy.ndimage import maximum_filter
from scipy.spatial import cKDTree
from .base import E0, N0, SRC, X0, X1, Z0, Z1, inside, layer, name_of
from .props import cars
from .ground import mask, use
from .outline import verge
from .buildings import solids
from .sites import own, plants, shrubs

rnd = random.Random(23)
free = np.asarray(mask) == 0
with rasterio.open(SRC / "canopy.tif") as f:  # tree tops: the highest points of the canopy, taller trees further apart
    to = Transformer.from_crs(25832, 3857, always_xy=True); w, s = to.transform(X0 - 60 + E0, N0 - Z1 - 60); e, n = to.transform(X1 + 60 + E0, N0 - Z0 + 60)
    window = from_bounds(w, s, e, n, f.transform).round_offsets().round_lengths(); shift = f.window_transform(window)
    top = f.read(1, window=window, boundless=True, fill_value=0).astype(np.float32); top[top > 45] = 0; soft_top = gaussian_filter(top, 1); peak = (maximum_filter(soft_top, 5) == soft_top) & (soft_top > 2.5)
    row, col = np.nonzero(peak); mx, my = rasterio.transform.xy(shift, row, col); e, n = Transformer.from_crs(3857, 25832, always_xy=True).transform(mx, my); cell = f.res[0] * .63  # metres on the ground at 51 degrees north
tx, tz, th = np.asarray(e) - E0, N0 - np.asarray(n), top[row, col]; order = np.argsort(-th, kind="stable"); found = cKDTree(np.c_[tx, tz]); gone = np.zeros(len(tx), bool); trees, crowns = [], []

def reach(r, c, h):  # crown radius: how far the canopy goes on before it drops to half the height or rises towards the next tree
    out = []
    for a in np.arange(12) * np.pi / 6:
        low = h; k = 1
        while k < 16:
            i, j = round(r + np.sin(a) * k), round(c + np.cos(a) * k)
            if not (0 <= i < top.shape[0] and 0 <= j < top.shape[1]): break
            v = soft_top[i, j]
            if v < h * .5 or v > low + .6: break
            low = min(low, v); k += 1
        out.append(k * cell)
    return float(np.median(out))

for q in order:
    if gone[q]: continue
    for o in found.query_ball_point((tx[q], tz[q]), 2.2 + .16 * th[q]): gone[o] = True
    x, z = tx[q], tz[q]
    if not inside(x, z): crowns.append((x, z, th[q], .25 * th[q])); continue  # a neighbour, only for its shade
    if free[int(z - Z0), int(x - X0)]: trees.append((float(x), float(z), float(th[q]), reach(row[q], col[q], soft_top[row[q], col[q]])))
rnd.shuffle(trees)
taken = shapely.STRtree([shapely.Point(x, z) for x, z, *_ in cars])
trees = [t for t in trees if not len(taken.query(shapely.Point(t[:2]).buffer(2.6)))]
low = []  # the small islands between parking places have a tree each, or shrubs where the height map shows none
for g in shapely.get_parts(verge):
    p = g.representative_point() if not g.contains(g.centroid) else g.centroid
    if not 4 < g.area < 60 or g.buffer(-.8).is_empty or not inside(p.x, p.y) or not free[int(p.y - Z0), int(p.x - X0)] or any((t[0] - p.x) ** 2 + (t[1] - p.y) ** 2 < 16 for t in trees): continue
    e, n = Transformer.from_crs(25832, 3857, always_xy=True).transform(p.x + E0, N0 - p.y); i, j = rasterio.transform.rowcol(shift, e, n); h = float(top[max(0, i - 3):i + 4, max(0, j - 3):j + 4].max(initial=0)); r = random.Random(f"{p.x:.0f} {p.y:.0f}")
    if h > 2: h = min(max(h, 5.2), 9) * r.uniform(.9, 1.1); trees.append((p.x, p.y, h, h * .3))
    else: low += [(p.x + r.uniform(-.5, .5), p.y + r.uniform(-.5, .5), r.uniform(.9, 1.5), .9)]
print("islands beside the carriageway with shrubs", len(low))

# Species: the map's where it names one, otherwise by chance from what usually grows in such a place. The numbers are the squares of tools/pack_leaves.py.
LINDEN, MAPLE, OAK, BEECH, BIRCH, ASH, CHESTNUT, WILLOW, SPRUCE, PINE, FRUIT, SHRUB = range(12)
PLACES = dict(
    broadleaved={BEECH: 42, OAK: 20, MAPLE: 14, ASH: 9, BIRCH: 8, LINDEN: 4, SPRUCE: 3}, mixed={BEECH: 28, OAK: 16, SPRUCE: 24, PINE: 10, BIRCH: 10, MAPLE: 8, ASH: 4}, needleleaved={SPRUCE: 66, PINE: 24, BIRCH: 6, BEECH: 4},
    water={WILLOW: 34, ASH: 28, MAPLE: 14, BIRCH: 10, OAK: 8, LINDEN: 6}, street={LINDEN: 40, MAPLE: 34, ASH: 8, CHESTNUT: 8, OAK: 5, BIRCH: 5},
    park={LINDEN: 20, BEECH: 18, MAPLE: 18, CHESTNUT: 12, OAK: 12, BIRCH: 9, ASH: 5, PINE: 4, SPRUCE: 2}, garden={BIRCH: 18, MAPLE: 16, FRUIT: 16, SPRUCE: 12, LINDEN: 10, PINE: 8, BEECH: 8, ASH: 6, OAK: 6})
NAMES = dict(tilia=LINDEN, linde=LINDEN, acer=MAPLE, ahorn=MAPLE, platanus=MAPLE, quercus=OAK, eiche=OAK, fagus=BEECH, buche=BEECH, carpinus=BEECH, betula=BIRCH, birke=BIRCH, fraxinus=ASH, esche=ASH, robinia=ASH, sorbus=ASH, juglans=ASH, aesculus=CHESTNUT, kastanie=CHESTNUT,
             salix=WILLOW, weide=WILLOW, picea=SPRUCE, abies=SPRUCE, tanne=SPRUCE, calocedrus=SPRUCE, pinus=PINE, larix=PINE, malus=FRUIT, prunus=FRUIT, pyrus=FRUIT, kirsche=FRUIT, quitte=FRUIT, corylus=SHRUB, haselnuss=SHRUB)
class Near:  # the nearest of some shapes
    def __init__(self, items): self.items = [i for i in items if not i[0].is_empty]; self.tree = shapely.STRtree([i[0] for i in self.items])
    def __call__(self, p, reach):
        k = self.tree.query_nearest(p, max_distance=reach) if self.items else []; return self.items[k[0]][1] if len(k) else None
known, woods = [], []
for r in layer("land"):
    tags = dict(r["source_tags"] or [])
    if r["class"] == "tree":
        word = " ".join(tags.get(k, "") for k in ("genus", "species", "genus:de", "species:de")).lower(); hit = [v for k, v in NAMES.items() if k in word]
        if hit or tags.get("leaf_type") == "needleleaved": known.append((r["g"], hit[0] if hit else SPRUCE))
    elif r["class"] in ("forest", "wood"): woods.append((r["g"], tags.get("leaf_type", "broadleaved") if tags.get("leaf_type") in PLACES else "broadleaved"))
known, woods = Near(known), Near(woods); water = Near([(r["g"], 1) for r in layer("water") if r["class"] != "sea"])
parks = Near([(r["g"], 1) for r in use if r["class"] in ("park", "cemetery", "grave_yard", "grass", "school", "recreation_ground", "pedestrian", "plaza")])
streets = Near([(r["g"], name_of(r)) for r in layer("segments") if name_of(r) and r["class"] not in ("footway", "path", "track", "steps", "cycleway")])
walls = shapely.STRtree(solids)
draw = lambda table, r=rnd: r.choices(list(table), list(table.values()))[0]
def species(x, z, h):
    p = shapely.Point(x, z); kind = known(p, 6)
    if kind is not None: return kind
    if h < 5: return draw({SHRUB: 70, FRUIT: 18, BIRCH: 5, SPRUCE: 7})
    wood = woods(p, 1)
    if wood: kind = draw(PLACES[wood])
    elif (street := streets(p, 9)) and rnd.random() < .8: kind = draw(PLACES["street"], random.Random(street))  # one kind along a street
    elif water(p, 9): kind = draw(PLACES["water"])
    else: kind = draw(PLACES["park" if parks(p, 1) else "garden"])
    if kind == FRUIT and h > 9: kind = draw(PLACES["park"])
    return kind
out = []
for x, z, h, r in trees:
    p = shapely.Point(x, z); near = walls.query_nearest(p, max_distance=12, return_distance=True)[1]
    if len(near): r = min(r, max(.13 * h, near[0] + .4))  # crowns are cut back at houses
    kind = species(x, z, h)
    if not own.contains(p): out += [round(x * 10), round(z * 10), round(h * 10), kind, round(r * 10)]
out += [round(v) for x, z, h, r in [*shrubs, *low] for v in (x * 10, z * 10, h * 10, SHRUB, r * 10)]
out += [round(v) for x, z, h, r, kind in plants for v in (x * 10, z * 10, h * 10, kind, r * 10)]
print("trees", len(out) // 5, "by species", np.bincount(out[3::5]).tolist(), "radius to height", round(float(np.median(np.array(out[4::5]) / np.array(out[2::5]))), 2))
crowns += [(out[i] / 10, out[i + 1] / 10, out[i + 2] / 10, out[i + 4] / 10) for i in range(0, len(out), 5)]
planted = out  # goes to the city file: x, z, height, species, radius; lengths in decimetres
