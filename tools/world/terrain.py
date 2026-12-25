"""Heights of the ground, near and far."""
import math
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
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

def heights(z, folder, xs, zs, blur):
    m, tx, ty, side = mosaic(z, folder)
    m = gaussian_filter(m, blur)
    gx, gz = np.meshgrid(xs, zs)
    lon, lat = geo.transform(gx + E0, N0 - gz)
    n = 2 ** z * side
    px = (lon + 180) / 360 * n - tx * side - .5
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - ty * side - .5
    assert px.min() >= 0 and py.min() >= 0 and px.max() < m.shape[1] and py.max() < m.shape[0]
    return map_coordinates(m, [py, px], order=1)

xs, zs = np.arange(X0, X1 + 1, STEP), np.arange(Z0, Z1 + 1, STEP)
H = heights(16, "terrain-nrw", xs, zs, 3)  # a pixel is .75 m
print("terrain", H.shape, H.min().round(1), H.max().round(1), "m above sea level")
dump("terrain.json", dict(x0=X0, z0=Z0, step=STEP, cols=len(xs), rows=len(zs), cm=np.diff(np.round(H * 100).astype(int), axis=1, prepend=0).ravel().tolist()))  # each row: first height, then steps
fx, fz = np.arange(-7500, 7501, 150), np.arange(-7000, 7001, 150)
F = heights(12, "terrain-tiles", fx, fz, 1)
dump("horizon.json", dict(x0=int(fx[0]), z0=int(fz[0]), step=150, cols=len(fx), rows=len(fz), m=np.round(F).astype(int).ravel().tolist()))
