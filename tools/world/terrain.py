"""The ground of one tile. The points reach one step over its edge, so that slopes go on into the next tile."""
import math
import numpy as np
from .base import STEP, X0, X1, Z0, Z1, dump
from .roadbed import FINE, N, grid

def packed(x0, z0, h):
    """What the game loads: heights in centimetres, each row as its first height and then steps, and the squares that are cut finer, by number."""
    i0, j0, c = x0 // STEP, z0 // STEP, h.shape[1]; own = sorted(((j - j0) * c + i - i0, k) for i in range(i0, i0 + c - 1) for j in range(j0, j0 + h.shape[0] - 1) if (k := (i, j)) in FINE)
    return dict(x0=x0, z0=z0, step=STEP, cols=c, rows=h.shape[0], cm=np.diff(np.round(h * 100).astype(int), axis=1, prepend=0).ravel().tolist(), at=np.diff([n for n, _ in own], prepend=0).astype(int).tolist(), fine=np.diff(np.round(np.array([FINE[k] for _, k in own]) * 100).astype(int).reshape(len(own), -1), axis=1, prepend=0).ravel().tolist() if own else [])

def ground_around(shape):
    """For the neighbourhood of a shape, also beyond the tile: a function that gives the ground at some points as the game draws it, in triangles."""
    x0, z0, x1, z1 = (math.floor(v / STEP) * STEP + d for v, d in zip(shape.buffer(20).bounds, (0, 0, STEP, STEP))); h = np.round(grid(x0, x1, z0, z1), 2)
    i0, j0 = x0 // STEP, z0 // STEP; fine = np.full(h.shape, -1); own = []
    for j in range(h.shape[0] - 1):
        for i in range(h.shape[1] - 1):
            if (q := FINE.get((i + i0, j + j0))) is not None: fine[j, i] = len(own); own.append(q)
    own = np.array(own) if own else np.zeros((1, N + 1, N + 1))
    def lie(p):
        p = np.asarray(p, float).reshape(-1, 2); u, v = np.clip((p[:, 0] - x0) / STEP, 0, h.shape[1] - 1.001), np.clip((p[:, 1] - z0) / STEP, 0, h.shape[0] - 1.001); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
        flat = lambda a, b, p, q, r, s: np.where(a + b <= 1, p * (1 - a - b) + a * q + b * r, s * (a + b - 1) + (1 - a) * r + (1 - b) * q)
        f = fine[j, i]; k, l = np.minimum((a * N).astype(int), N - 1), np.minimum((b * N).astype(int), N - 1); return np.where(f < 0, flat(a, b, h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]), flat(a * N - k, b * N - l, own[f, l, k], own[f, l, k + 1], own[f, l + 1, k], own[f, l + 1, k + 1]))
    lie.points = packed(x0, z0, h); return lie

skirted = grid(X0 - STEP, X1 + STEP, Z0 - STEP, Z1 + STEP); H = skirted[1:-1, 1:-1]
print("terrain", H.shape, H.min().round(1), H.max().round(1), "m above sea level")
dump("terrain.json", packed(X0 - STEP, Z0 - STEP, skirted))
