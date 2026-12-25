"""Heights of the ground, near and far."""
import math
import numpy as np
import shapely
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.ndimage import gaussian_filter1d
from scipy.ndimage import map_coordinates
from .base import E0, N0, SRC, STEP, X0, X1, Z0, Z1, dump, geo

def mosaic(z, folder):
    tiles = [tuple(map(int, p.stem.split("-"))) for p in (SRC / folder).glob(f"{z}-*")]
    x0, y0 = min(t[1] for t in tiles), min(t[2] for t in tiles)
    w, h = max(t[1] for t in tiles) - x0 + 1, max(t[2] for t in tiles) - y0 + 1
    pics = {(x, y): np.asarray(Image.open(next((SRC / folder).glob(f"{z}-{x}-{y}.*"))).convert("RGB")).astype(np.float32) for _, x, y in tiles}
    side = next(iter(pics.values())).shape[0]
    m = np.full((h * side, w * side), np.nan)
    for (x, y), a in pics.items():
        m[(y - y0) * side:(y - y0 + 1) * side, (x - x0) * side:(x - x0 + 1) * side] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    assert not np.isnan(m).any()
    return m, x0, y0, side

def heights(z, folder, xs, zs, blur): return sampler(z, folder, blur)(*np.meshgrid(xs, zs))

def sampler(z, folder, blur):
    m, tx, ty, side = mosaic(z, folder)
    return lambda gx, gz: read(gaussian_filter(m, blur) if blur else m, tx, ty, side, z, gx, gz)

def read(m, tx, ty, side, z, gx, gz):
    lon, lat = geo.transform(gx + E0, N0 - gz)
    n = 2 ** z * side
    px = (lon + 180) / 360 * n - tx * side - .5
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - ty * side - .5
    assert px.min() >= 0 and py.min() >= 0 and px.max() < m.shape[1] and py.max() < m.shape[0]
    return map_coordinates(m, [py, px], order=1)

xs, zs = np.arange(X0, X1 + 1, STEP), np.arange(Z0, Z1 + 1, STEP)
H = heights(16, "terrain-nrw", xs, zs, 3)  # a pixel is .75 m
fine = sampler(16, "terrain-nrw", 0)
def bare(p): p = np.asarray(p, float).reshape(-1, 2); return fine(np.clip(p[:, 0], X0, X1), np.clip(p[:, 1], Z0, Z1))  # the survey at some points, not smoothed
def lie(p):  # the ground at some points as the game draws it, in triangles
    p = np.asarray(p, float).reshape(-1, 2); u, v = np.clip((p[:, 0] - X0) / STEP, 0, H.shape[1] - 1.001), np.clip((p[:, 1] - Z0) / STEP, 0, H.shape[0] - 1.001); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
    return np.where(a + b <= 1, H[j, i] * (1 - a - b) + a * H[j, i + 1] + b * H[j + 1, i], H[j + 1, i + 1] * (a + b - 1) + (1 - a) * H[j + 1, i] + (1 - b) * H[j, i + 1])
print("terrain", H.shape, H.min().round(1), H.max().round(1), "m above sea level")
def hand_over(): dump("terrain.json", dict(x0=X0, z0=Z0, step=STEP, cols=len(xs), rows=len(zs), cm=np.diff(np.round(H * 100).astype(int), axis=1, prepend=0).ravel().tolist()))  # each row: first height, then steps
def even(streets, centre, spared, reach=40):
    """Streets in a cutting: around `centre` the points of the ground on and beside a street take the height of its middle, as they are 5 m apart and would otherwise make a ditch of it.
    streets: (line, half its width). spared(points): which points stay."""
    x0, z0, x1, z1 = centre.buffer(reach).bounds; i, j = (v.ravel() for v in np.meshgrid(np.arange(max(0, math.ceil((x0 - X0) / STEP)), min(H.shape[1] - 1, math.floor((x1 - X0) / STEP)) + 1), np.arange(max(0, math.ceil((z0 - Z0) / STEP)), min(H.shape[0] - 1, math.floor((z1 - Z0) / STEP)) + 1)))
    p = np.c_[X0 + i * STEP, Z0 + j * STEP]; best, height = np.full(len(p), 1.), np.zeros(len(p))
    for line, half in streets:
        if line.length < 2: continue
        s = np.arange(0, line.length + .5, 1.); c = np.array([line.interpolate(t).coords[0] for t in s]); u = np.gradient(c, axis=0); u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]
        y = gaussian_filter1d(np.median([bare(c + np.c_[-u[:, 1], u[:, 0]] * o * half) for o in (-.3, 0, .3)], axis=0), 2.5, mode="nearest"); d = np.hypot(p[:, None, 0] - c[:, 0], p[:, None, 1] - c[:, 1]); k = d.argmin(1); d = d.min(1) / (half + 1); nearer = d < best
        best[nearer] = d[nearer]; height[nearer] = y[k][nearer]
    use = (best < 1) & ~spared(p); t = np.clip((reach - shapely.distance(centre, shapely.points(p))) / 12, 0, 1); H[j[use], i[use]] += ((height - H[j, i]) * t)[use]

fx, fz = np.arange(-7500, 7501, 150), np.arange(-7000, 7001, 150)
F = heights(12, "terrain-tiles", fx, fz, 1)
dump("horizon.json", dict(x0=int(fx[0]), z0=int(fz[0]), step=150, cols=len(fx), rows=len(fz), m=np.round(F).astype(int).ravel().tolist()))
