"""Heights the map lacks are learned from the buildings of the whole city that have one: size, shape, kind and the neighbours' heights."""
import math
import numpy as np
import shapely
from scipy.spatial import cKDTree
from sklearn.ensemble import HistGradientBoostingRegressor
from . import base

GUESSED = {}  # id of a building in the map -> metres
def known_height(r): return r["height"] or (r["num_floors"] * 3 + (0 if r["roof_shape"] == "flat" else 1.5) if r["num_floors"] else 0)

def learn():
    rows = base.LAYERS["buildings"][0]; shapes = np.array([r["g"] for r in rows], dtype=object)
    size = shapely.area(shapes); known = np.array([known_height(r) for r in rows], float); where = shapely.get_coordinates(shapely.centroid(shapes))
    kinds = {c: i for i, c in enumerate(sorted({r["class"] or "" for r in rows}))}; span = shapely.length(shapely.minimum_rotated_rectangle(shapes)) / 2
    crowd = cKDTree(where).query_ball_point(where, 60, return_length=True); sure = np.where(known > 0)[0]; dist, near = cKDTree(where[sure]).query(where, k=9)
    def features(q):
        w = [(sure[b], d) for b, d in zip(near[q], dist[q]) if sure[b] != q][:8]; alike = [(known[b], d) for b, d in w if abs(math.log(size[b] / size[q])) < .5]
        return [size[q], span[q], kinds[rows[q]["class"] or ""], crowd[q], np.mean([known[b] for b, _ in w]), w[0][1], np.mean([h for h, _ in alike]) if alike else np.nan, alike[0][1] if alike else np.nan]
    table = np.array([features(q) for q in range(len(rows))])
    fitted = HistGradientBoostingRegressor(max_iter=150, learning_rate=.06, loss="absolute_error", random_state=0).fit(table[sure], known[sure]).predict(table)
    GUESSED.update(zip((r["id"] for r in rows), map(float, fitted)))
