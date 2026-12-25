"""What the aerial photos say about the ground, 1 m per pixel, with the gaps under trees and roofs filled in: where plants grow, and what colour the ground has."""
import numpy as np
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from scipy import ndimage
from . import base
from .base import MARGIN, SRC, layer
from .garages import GREEN_AT

EDGE = MARGIN + 10; X0, X1, Z0, Z1 = base.X0 - EDGE, base.X1 + EDGE, base.Z0 - EDGE, base.Z1 + EDGE; size = (Z1 - Z0, X1 - X0)
def cut(name, mode, empty):  # a picture of the whole city, and what of it lies in and around this tile
    out = np.full((*size, len(mode)) if len(mode) > 1 else size, empty, np.uint8); p = SRC / "aerial" / name
    if not p.exists(): return out, out
    whole = np.asarray(Image.open(p).convert(mode)); dx, dz = X0 - GREEN_AT[0], Z0 - GREEN_AT[1]; x0, z0, x1, z1 = max(0, dx), max(0, dz), min(whole.shape[1], dx + size[1]), min(whole.shape[0], dz + size[0])
    if x1 > x0 and z1 > z0: out[z0 - dz:z1 - dz, x0 - dx:x1 - dx] = whole[z0:z1, x0:x1]
    return out, whole[::9, ::9]
green, green_all = cut("green.png", "L", 128)
def painted(shapes): l = [(g, 1) for g in shapes if not g.is_empty]; return rasterize(l, size, transform=Affine(1, 0, X0, 0, 1, Z0), dtype=np.uint8).astype(bool) if l else np.zeros(size, bool)

hard = painted([r["g"] for r in layer("land_use") if r["class"] in ("commercial", "retail", "industrial", "works", "railway", "pedestrian", "plaza") and "Polygon" in r["g"].geom_type])
seen = (green < 60) | (green > 190); soft = lambda a, s: ndimage.gaussian_filter(a.astype(np.float32), s)
near = soft(seen, 2.5); guess = (soft(seen * (green > 190), 2.5) + .06 * np.where(hard, .2, .8)) / (near + .06)  # hidden places are like what lies around them, and where nothing is seen, planted
lush = np.where(seen, green > 190, guess).astype(np.float32); lush = soft(lush, .6)

def cell_green(x, z):  # 0 to 255 at points in metres
    return ndimage.map_coordinates(lush, [np.asarray(z, float) - Z0 - .5, np.asarray(x, float) - X0 - .5], order=1, mode="nearest") * 255

tone, tone_all = cut("ground.webp", "RGB", 128); lit = lambda c: np.where((v := c.astype(np.float32) / 255) <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); light = lit(tone)
def relative(kind, spread):  # each place's colour against the usual one of its kind in the whole city, softened; 1 where nothing was seen
    if not kind(green_all).any(): return np.ones_like(light)
    m = kind(green); usual = np.median(lit(tone_all)[kind(green_all)], 0); w = soft(m, spread); return (np.stack([soft(light[..., k] * m, spread) for k in range(3)], -1) / usual + .08) / (w[..., None] + .08)
LAWN, STONE = np.array([.112, .178, .066]), np.array([.36, .34, .305])  # usual colours of lawn and paving, as light, made for this game's exposure; the photos say how each place differs
grass_tone, stone_tone = (np.clip(relative(m, 1.2), .55, 1.7) ** .85 * c for m, c in ((lambda g: g > 190, LAWN), (lambda g: g < 60, STONE)))
grass_tone[..., 0] = np.minimum(grass_tone[..., 0], grass_tone[..., 1] / 1.42); stone_tone[..., 1] = np.minimum(stone_tone[..., 1], stone_tone[..., 0]); stone_tone[..., 2] = np.maximum(stone_tone[..., 2], stone_tone[..., 0] / 1.45)  # the game tells them apart by their hue
