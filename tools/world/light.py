"""Daylight worked out in advance: for each 2.5 m of the city, at three heights, how much sky is seen and how much light
comes back from sunlit ground and walls. web/src/daylight.js uses it wherever the sun does not shine.
The picture, top to bottom: sky seen; light from below; light from walls (red, green, blue = 1, 6, 14 m above the ground); colour of the ground around."""
import math
import numpy as np
import base64
import io
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter, map_coordinates
from . import base
from .base import MARGIN, STEP, dump
from .buildings import TOPS, around
from .ground import RIM, img, PX
from .relief import near
from .trees import crowns

X0, X1, Z0, Z1 = base.X0 - MARGIN, base.X1 + MARGIN, base.Z0 - MARGIN, base.Z1 + MARGIN; H = near(X0, X1, Z0, Z1, STEP)  # worked out with the neighbours, then cut to the tile

SEA, CELL, LEVELS = 80, 1.25, (1, 6, 14)  # the sums run on 1.25 m, the picture keeps every second cell
SUN = np.array([-155, 73.4, 56.4]) / np.linalg.norm([-155, 73.4, 56.4])  # SUN_AT in web/src/pieces.js
LIGHT, FILL, WALL = 7.6 / math.pi, .35, .5  # sunlight on a surface, what shade gets from the sky, how bright walls are

cols, rows = round((X1 - X0) / CELL), round((Z1 - Z0) / CELL)
gz, gx = np.mgrid[0:rows, 0:cols].astype(np.float32); at = [(gz + .5) * CELL / STEP, (gx + .5) * CELL / STEP]
floor = map_coordinates(H.astype(np.float32), at, order=1, mode="nearest") - SEA
pic = Image.new("F", (cols, rows), -999); d = ImageDraw.Draw(pic); px = lambda p: [((x - X0) / CELL - .5, (z - Z0) / CELL - .5) for x, z in p]
shapes = [(float(t[:, 2].mean()) - SEA, t[:, :2]) for t in TOPS]
for ring, h, *_ in around:
    p = np.array(ring).reshape(-1, 2) / 10; i, j = np.clip(((p.mean(0) - [X0, Z0]) / CELL).astype(int), 0, [cols - 1, rows - 1]); shapes.append((float(floor[j, i]) + h, p))
for h, p in sorted(shapes, key=lambda s: s[0]): d.polygon(px(p), fill=h)  # higher ones last
built = np.asarray(pic); inside = built > floor + 1; top = np.maximum(floor, built)

def moved(a, dx, dz):  # the value dx, dz cells away; at the rim the last one repeats
    return a[np.clip(np.arange(a.shape[0]) + dz, 0, a.shape[0] - 1)][:, np.clip(np.arange(a.shape[1]) + dx, 0, a.shape[1] - 1)]

flat = math.hypot(SUN[0], SUN[2]); dark = np.full_like(top, -999)  # up to which height a place lies in shadow
for s in np.arange(1.25, 80, 1.25): dark = np.maximum(dark, moved(top, round(SUN[0] / flat * s / CELL), round(SUN[2] / flat * s / CELL)) - s * SUN[1] / flat)

e = round(RIM * PX); ground = img.crop((e, e, img.width - e, img.height - e)).resize((cols, rows), Image.BOX); colour = (np.asarray(ground, np.float32) / 255) ** 2.2
bright = colour.mean(2); lit = np.where(top > dark + .2, SUN[1] * LIGHT, 0) + FILL
half = lambda a: a[::2, ::2]
def far(a, dx, dz): return a[np.clip(np.arange(0, rows, 2) + dz, 0, rows - 1)][:, np.clip(np.arange(0, cols, 2) + dx, 0, cols - 1)]
TURNS, REACH = 12, [1.5 * 1.24 ** k + 1.5 * k * .5 for k in range(18)]
sky, below, walls = [], [], []
for level in LEVELS:
    y = np.maximum(half(floor) + level, half(top) + .6 * half(inside)); s = np.zeros_like(y); b = np.zeros_like(y); w = np.zeros_like(y)
    for t in range(TURNS):
        a = (t + .5) / TURNS * 2 * math.pi; cx, cz = math.cos(a), math.sin(a); facing = max(0, -(cx * SUN[0] + cz * SUN[2]))  # walls seen in this direction look back at us
        seen = np.full_like(y, -1); before = half(top); shadow = half(dark)  # seen: sine of the highest angle already covered
        for r in REACH:
            dx, dz = round(cx * r / CELL), round(cz * r / CELL); r = math.hypot(dx, dz) * CELL
            if not r: continue
            here = far(top, dx, dz); v = (here - y) / np.sqrt((here - y) ** 2 + r * r); new = np.maximum(v, seen); rise = here - before; wall = rise > 2
            sunny = np.clip((here - np.maximum(shadow, before)) / np.maximum(rise, .1), 0, 1) * facing * LIGHT + FILL
            glow = np.where(wall, WALL * sunny, far(bright, dx, dz) * far(lit, dx, dz)); low = np.minimum(new, 0) - np.minimum(seen, 0); b += glow * low; w += glow * (new - seen - low)
            seen = new; before = here; shadow = far(dark, dx, dz)
        s += 1 - np.maximum(seen, 0) ** 2
    s /= TURNS; b /= TURNS; w /= TURNS
    hidden = half(inside) & (half(top) > half(floor) + level); rim = hidden & binary_dilation(~hidden, iterations=2); k = distance_transform_edt(hidden, return_distances=False, return_indices=True)
    for q, l in ((s, sky), (b, below), (w, walls)): l.append(np.where(rim, q[tuple(k)], q))  # just behind a wall counts as in front of it, or light leaks in at its foot
cover = Image.new("L", (cols, rows), 0); d = ImageDraw.Draw(cover)
for x, z, _, r in crowns: x, z, r = (x - X0) / CELL, (z - Z0) / CELL, r / CELL; d.ellipse([x - r, z - r, x + r, z + r], fill=255)
leaves = half(gaussian_filter(np.asarray(cover, np.float32) / 255, 1.5))
for k, much in enumerate((.5, .3, 0)):
    sky[k] = sky[k] * (1 - much * leaves); below[k] = below[k] * (1 - .5 * much * leaves)
tint = np.stack([half(gaussian_filter(colour[..., k], 5)) for k in range(3)], 2); tint /= tint.max(2, keepdims=True)
cut = round(MARGIN / CELL / 2); trim = lambda a: a[cut:-cut, cut:-cut]
code = lambda l, most: np.sqrt(np.clip(np.stack(l, 2) / most, 0, 1))
out = np.concatenate([trim(v) for v in (np.clip(np.stack(sky, 2), 0, 1), code(below, 1), code(walls, 1), tint)]); webp = io.BytesIO(); Image.fromarray((out * 255 + .5).astype(np.uint8)).save(webp, "WEBP", quality=86, method=4); dump("light.json", base64.b64encode(webp.getvalue()).decode())
print("light", webp.tell() // 1024, "KB", "sky seen", [round(float(v.mean()), 2) for v in sky], "from below", [round(float(v.mean()), 3) for v in below], "from walls", [round(float(v.mean()), 3) for v in walls])
