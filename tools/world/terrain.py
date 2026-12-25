"""The ground of one tile. The points reach one step over its edge, so that slopes go on into the next tile."""
import math
import numpy as np
from .base import STEP, X0, X1, Z0, Z1, dump
from .levels import EDITS
from .relief import near

def grid(x0, x1, z0, z1):
    """The points of the ground, with those that bridges and tunnels change."""
    h = near(x0, x1, z0, z1, STEP)
    for (i, j), (y, share) in EDITS.items():
        i, j = i - x0 // STEP, j - z0 // STEP
        if 0 <= i < h.shape[1] and 0 <= j < h.shape[0]: h[j, i] += (y - h[j, i]) * share
    return h

def ground_around(shape):
    """For the neighbourhood of a shape, also beyond the tile: a function that gives the ground at some points as the game draws it, in triangles."""
    x0, z0, x1, z1 = (math.floor(v / STEP) * STEP + d for v, d in zip(shape.buffer(20).bounds, (0, 0, STEP, STEP))); h = np.round(grid(x0, x1, z0, z1), 2)
    def lie(p):
        p = np.asarray(p, float).reshape(-1, 2); u, v = np.clip((p[:, 0] - x0) / STEP, 0, h.shape[1] - 1.001), np.clip((p[:, 1] - z0) / STEP, 0, h.shape[0] - 1.001); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
        return np.where(a + b <= 1, h[j, i] * (1 - a - b) + a * h[j, i + 1] + b * h[j + 1, i], h[j + 1, i + 1] * (a + b - 1) + (1 - a) * h[j + 1, i] + (1 - b) * h[j, i + 1])
    lie.points = dict(x0=x0, z0=z0, step=STEP, cols=h.shape[1], rows=h.shape[0], cm=np.diff(np.round(h * 100).astype(int), axis=1, prepend=0).ravel().tolist()); return lie

skirted = grid(X0 - STEP, X1 + STEP, Z0 - STEP, Z1 + STEP); H = skirted[1:-1, 1:-1]
print("terrain", H.shape, H.min().round(1), H.max().round(1), "m above sea level")
dump("terrain.json", dict(x0=X0 - STEP, z0=Z0 - STEP, step=STEP, cols=skirted.shape[1], rows=skirted.shape[0], cm=np.diff(np.round(skirted * 100).astype(int), axis=1, prepend=0).ravel().tolist()))  # each row: first height, then steps
