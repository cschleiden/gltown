"""The ground of one tile. The points reach one step over its edge, so that slopes go on into the next tile."""
import numpy as np
from .base import STEP, X0, X1, Z0, Z1, dump
from .relief import near

skirted = near(X0 - STEP, X1 + STEP, Z0 - STEP, Z1 + STEP, STEP); H = skirted[1:-1, 1:-1]
print("terrain", H.shape, H.min().round(1), H.max().round(1), "m above sea level")
dump("terrain.json", dict(x0=X0 - STEP, z0=Z0 - STEP, step=STEP, cols=skirted.shape[1], rows=skirted.shape[0], cm=np.diff(np.round(skirted * 100).astype(int), axis=1, prepend=0).ravel().tolist()))  # each row: first height, then steps
