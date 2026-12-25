"""Heights of the ground of one tile. far.py uses the same functions for the rest."""
import math
from functools import lru_cache
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.ndimage import map_coordinates
from .base import E0, N0, SRC, geo

@lru_cache(8)
def mosaic(z, folder, x0, y0, x1, y1):
    tiles = [(z, x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    w, h = max(t[1] for t in tiles) - x0 + 1, max(t[2] for t in tiles) - y0 + 1
    pics = {(x, y): np.asarray(Image.open(next((SRC / folder).glob(f"{z}-{x}-{y}.*"))).convert("RGB")).astype(np.float32) for _, x, y in tiles}
    side = next(iter(pics.values())).shape[0]
    m = np.full((h * side, w * side), np.nan)
    for (x, y), a in pics.items():
        m[(y - y0) * side:(y - y0 + 1) * side, (x - x0) * side:(x - x0 + 1) * side] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    assert not np.isnan(m).any()
    return m

def heights(z, folder, xs, zs, blur): return read(z, folder, *np.meshgrid(xs, zs), blur)

def read(z, folder, gx, gz, blur):
    side = Image.open(next((SRC / folder).glob(f"{z}-*"))).width
    lon, lat = geo.transform(gx + E0, N0 - gz)
    n = 2 ** z * side
    px = (lon + 180) / 360 * n - .5
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - .5
    edge = 4 * blur + 2; tx, ty = int(px.min() - edge) // side, int(py.min() - edge) // side; px -= tx * side; py -= ty * side
    m = mosaic(z, folder, tx, ty, tx + int(px.max() + edge) // side, ty + int(py.max() + edge) // side); m = gaussian_filter(m, blur) if blur else m
    assert px.min() >= 0 and py.min() >= 0 and px.max() < m.shape[1] and py.max() < m.shape[0]
    return map_coordinates(m, [py, px], order=1)

def bare(points):
    """The survey at some points, not smoothed."""
    p = np.asarray(points, float).reshape(-1, 2); return read(16, "terrain-nrw", p[:, 0], p[:, 1], 0)

def near(x0, x1, z0, z1, step): return heights(16, "terrain-nrw", np.arange(x0, x1 + 1, step), np.arange(z0, z1 + 1, step), 3)  # a pixel is .75 m
