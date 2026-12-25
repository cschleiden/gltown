"""Trees, from the canopy height map."""
import numpy as np
import random
import rasterio
import shapely
import shapely.affinity
from pyproj import Transformer
from scipy.ndimage import gaussian_filter
from scipy.ndimage import maximum_filter
from scipy.spatial import cKDTree
from .base import E0, N0, SRC, X0, X1, Z0, Z1, dump
from .props import cars
from .ground import mask

free = np.asarray(mask) == 0
with rasterio.open(SRC / "canopy.tif") as f:  # tree tops: the highest points of the canopy, taller trees further apart
    top = f.read(1).astype(np.float32); top[top > 45] = 0; soft_top = gaussian_filter(top, 1); peak = (maximum_filter(soft_top, 5) == soft_top) & (soft_top > 2.5)
    row, col = np.nonzero(peak); mx, my = f.xy(row, col); e, n = Transformer.from_crs(3857, 25832, always_xy=True).transform(mx, my)
tx, tz, th = np.asarray(e) - E0, N0 - np.asarray(n), top[row, col]; order = np.argsort(-th, kind="stable"); found = cKDTree(np.c_[tx, tz]); gone = np.zeros(len(tx), bool); trees = []
for q in order:
    if gone[q]: continue
    for o in found.query_ball_point((tx[q], tz[q]), 2.2 + .16 * th[q]): gone[o] = True
    x, z = tx[q], tz[q]
    if X0 + 2 < x < X1 - 2 and Z0 + 2 < z < Z1 - 2 and free[int(z - Z0), int(x - X0)]: trees.append((x, z, th[q]))
random.shuffle(trees)
print("trees", len(trees))
taken = shapely.STRtree([shapely.Point(x, z) for x, z, *_ in cars])
trees = [t for t in trees if not len(taken.query(shapely.Point(t[:2]).buffer(2.6)))]
dump("trees.json", [round(v * 10) for t in trees for v in t])
