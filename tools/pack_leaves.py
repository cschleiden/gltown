"""Leafy twigs for the trees: single scanned leaves from Poly Haven plants (CC0), laid out on twigs, one square per species.
usage: pack_leaves.py OUT_FILE.webp [CACHE_DIR]    needs: pip install pillow numpy scipy
The order of TWIGS is the order of the squares, four to a row; web/src/trees.js counts on it."""
import io, math, random, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, label

SIDE, FINE, ROW = 512, 1024, 4  # a square in the file, the size it is painted at, squares in a row
SHEETS = {"heart": ("shrub_03", ""), "saw": ("shrub_01", ""), "oval": ("searsia_lucida", ""), "long": ("shrub_02", ""), "fir": ("fir_tree_01", "twig_"), "pine": ("pine_tree_01", "twig_")}
# Where each leaf lies on its sheet of 2048 x 2048: a box, and how far to turn it so that the stalk points down.
LEAVES = {"heart": [(64, 637, 640, 1330, 0), (979, 1236, 1535, 1905, 0), (651, 247, 1055, 730, 0), (862, 778, 1200, 1210, 0)],
          "saw": [(900, 0, 1410, 830, 0), (412, 839, 965, 1650, 0), (1386, 807, 1900, 1575, 0), (1521, 264, 1810, 720, 0)],
          "oval": [(65, 425, 310, 795, 28), (372, 477, 665, 810, 35), (745, 470, 1025, 780, -40), (112, 157, 390, 430, 45)],
          "long": [(1067, 650, 1385, 1720, 0), (1373, 840, 1625, 1680, 12), (1685, 741, 1935, 1670, 12)],
          "fir": [(625, 819, 1315, 1590, 0), (1298, 926, 1960, 1700, 0), (1336, 82, 1920, 755, 0)],
          "pine": [(72, 90, 450, 910, 0), (1334, 700, 1920, 1060, -68)]}

def fetch(url, cache):
    f = cache and cache / url.rsplit("/", 1)[1]
    if f and f.exists(): return Image.open(f)
    raw = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "city-walk/1.0"}), timeout=60).read()
    if f: f.write_bytes(raw)
    return Image.open(io.BytesIO(raw))

def leaves_of(kind, cache):
    name, part = SHEETS[kind]
    c, a = (fetch(f"https://dl.polyhaven.org/file/ph-assets/Models/jpg/2k/{name}/{name}_{part}{k}_2k.jpg", cache) for k in ("diff", "alpha"))
    c, a = c.convert("RGB"), a.convert("L"); out = []
    for x0, y0, x1, y1, turn in LEAVES[kind]:
        m = np.asarray(a.crop((x0, y0, x1, y1))).copy(); parts, n = label(m > 90)
        if n: m[parts != 1 + np.argmax(np.bincount(parts.ravel())[1:])] = 0  # neighbours that reach into the box
        if kind not in ("fir", "pine"): m = np.where(np.asarray(Image.fromarray(m).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(11))) > 90, m, 0).astype("uint8")  # loose lines of the scan
        leaf = c.crop((x0, y0, x1, y1)); leaf.putalpha(Image.fromarray(m)); leaf = leaf.rotate(turn, Image.BICUBIC, expand=True)
        out.append(leaf.crop(leaf.getchannel("A").point(lambda v: 255 * (v > 90)).getbbox()))
    return out

def lobed(skin, outline, veins):  # a leaf of another outline, cut from the skin of a scanned one
    w = 420; box = skin.getbbox(); k = skin.crop((int(box[2] * .28), int(box[3] * .3), int(box[2] * .72), int(box[3] * .8))).convert("RGB").resize((w, w), Image.BICUBIC)
    m = Image.new("L", (w * 2, w * 2)); d = ImageDraw.Draw(m); to = lambda p: ((.5 + p[0]) * w * 2, (1 - p[1]) * w * 2)
    d.polygon([to(p) for p in outline], fill=255); d.line([to((0, .12)), to((0, 0))], fill=255, width=14); m = m.resize((w, w), Image.LANCZOS)
    v = Image.new("L", (w, w)); dv = ImageDraw.Draw(v)
    for a, b in veins: dv.line([tuple(c / 2 for c in to(a)), tuple(c / 2 for c in to(b))], fill=70, width=5)
    k = Image.composite(Image.new("RGB", (w, w), "#c9d58a"), k, v.filter(ImageFilter.GaussianBlur(1))); k.putalpha(m); return k

def maple():
    tips = [(-.36, .22, .1), (-.47, .56, .16), (0, .98, .2), (.47, .56, .16), (.36, .22, .1)]; base = (0, .2); pts = [(-.05, .13)]
    for i, (x, y, s) in enumerate(tips):
        dx, dy = x - base[0], y - base[1]; l = math.hypot(dx, dy); u, n = (dx / l, dy / l), (dy / l, -dx / l)
        side = lambda t, w, s=1: (base[0] + dx * t - n[0] * w * s * l, base[1] + dy * t - n[1] * w * s * l)
        pts += [side(.5, .17), side(.66, .25), side(.72, .14), side(.86, .12), (x, y), side(.86, .12, -1), side(.72, .14, -1), side(.66, .25, -1), side(.5, .17, -1)]
    return pts + [(.05, .13)], [(base, t[:2]) for t in tips]

def oak():
    r = []; n = 3
    for i in range(n * 16 + 1):
        t = i / (n * 16); r.append(((.06 + .24 * math.sin(math.pi * min(1, t * .9 + .05)) * (.5 + .8 * t) + .085 * math.sin(t * n * 2 * math.pi - 1.2) * min(1, .4 + t)) * math.sqrt(min(1, 5 * (1 - t))), .1 + .88 * t))
    return [(-x, y) for x, y in r] + r[::-1], [((0, .1), (0, .95))] + [((0, .2 + .2 * i), (s * (.2 + .03 * i), .36 + .2 * i)) for i in range(3) for s in (-1, 1)]

def tinted(leaf, want, rnd, keep=.35):  # the scan's light and dark in the colour of the species
    a = np.asarray(leaf).astype(np.float32); on = a[..., 3] > 120; mean = a[on][:, :3].mean(0); lum = a[..., :3] @ np.array([.2126, .7152, .0722], np.float32) / (mean @ [.2126, .7152, .0722])
    want = np.array(want) * (rnd.uniform(.8, 1.16) * np.array([rnd.uniform(.94, 1.12), 1, rnd.uniform(.85, 1.05)]))
    a[..., :3] = np.clip((lum[..., None] ** .8 * (1 - keep) + a[..., :3] / mean * keep) * want, 0, 255); return Image.fromarray(a.astype("uint8"))

class Twig:
    def __init__(self, seed): self.rnd = random.Random(seed); self.im = Image.new("RGBA", (FINE, FINE)); self.leaves = []
    def stick(self, pts, w0, w1, color="#5b4a37"):
        d = ImageDraw.Draw(self.im); n = len(pts) - 1
        for i in range(n): d.line([tuple(pts[i]), tuple(pts[i + 1])], fill=color, width=max(2, round(w0 + (w1 - w0) * i / n)))
    def put(self, leaf, x, y, way, size, squeeze=1.):  # stalk at x, y; way: where the tip points, 0 is up, clockwise; size: length in pixels
        s = size / leaf.height; l = leaf.resize((max(2, round(leaf.width * s * squeeze)), max(2, round(size))), Image.LANCZOS)
        pad = Image.new("RGBA", (l.width + 4, l.height * 2 + 4)); pad.paste(l, (2, 2)); pad = pad.rotate(-math.degrees(way), Image.BICUBIC, expand=True)
        at = (round(x - pad.width / 2), round(y - pad.height / 2)); full = Image.new("L", self.im.size); full.paste(pad.getchannel("A"), at)
        dark = ImageChops.offset(full.filter(ImageFilter.GaussianBlur(7)), 5, 9).point(lambda v: v * .42)  # each leaf shades the ones beneath
        rgb = Image.composite(Image.new("RGB", self.im.size, "#101a08"), self.im.convert("RGB"), dark); rgb.putalpha(self.im.getchannel("A"))
        layer = Image.new("RGBA", self.im.size); layer.paste(pad, at); self.im = Image.alpha_composite(rgb, layer)

def bend(x, y, way, length, curl, n=10):
    p = [(x, y)]
    for _ in range(n): x += math.sin(way) * length / n; y -= math.cos(way) * length / n; way += curl / n; p.append((x, y))
    return p, way

def spray(seed, kinds, want, size, per=8, sides=6, spread=.85, droop=0., wide=1., whorl=0, reach=.52, squeeze=1.):  # a twig with side twigs, leaves in turn left and right
    t = Twig(seed); r = t.rnd; spots = []; main, end = bend(FINE / 2, FINE - 4, r.uniform(-.06, .06), FINE * .72, r.uniform(-.2, .2), 24); twigs = [(main, 9, 3, 5)]
    for i in range(sides):
        s = 1 if i % 2 else -1; f = .1 + .84 * i / sides; x, y = main[int(f * 24)]
        twigs.append((bend(x, y, s * spread * r.uniform(.8, 1.15) * (1.15 - .4 * f), FINE * reach * wide * (1 - .5 * f) * r.uniform(.85, 1.1), s * droop + r.uniform(-.2, .2), 16)[0], 5, 2, 0))
    for p, a, b, _ in twigs: t.stick(p, a, b)
    for p, _, _, skip in twigs:
        n = len(p) - 1
        for j in range(per + 1):
            f = 1 if j == per else (skip / 24 + (1 - skip / 24) * (j + .5) / per); i = min(n - 1, int(f * n)); (x, y), (x2, y2) = p[i], p[i + 1]; way = math.atan2(x2 - x, y - y2)
            s = 0 if j == per else 1 if j % 2 else -1; spots.append((p[n] if j == per else (x, y), way + s * r.uniform(.6, 1.25) + r.uniform(-.15, .15), r.uniform(.72, 1.12)))
    r.shuffle(spots)
    for (x, y), way, k in spots:
        way += droop * .4 * math.sin(way); l = r.choice(kinds); L = FINE * size * k
        ex, ey = x + math.sin(way) * L, y - math.cos(way) * L
        if not (6 < ex < FINE - 6 and 6 < ey < FINE - 6): L *= .55
        if whorl == 1:  # leaflets like the fingers of a hand
            for q in (-2, 2, -1, 1, 0): t.put(tinted(l, want, r).transpose(Image.FLIP_TOP_BOTTOM), x, y, way + q * .62, L * (1 - .13 * abs(q)), 1.5 * squeeze)
        elif whorl == 2:  # leaflets in pairs along a stalk
            m, _ = bend(x, y, way, L, r.uniform(-.3, .3), 5); t.stick(m, 3, 2, "#6d7a3a")
            for q in range(1, 6):
                for s in (-1, 1): t.put(tinted(l, want, r), *m[q], way + s * (.95 if q < 5 else .7), L * .36, squeeze)
            t.put(tinted(l, want, r), *m[5], way, L * .4, squeeze)
        else: t.put(tinted(l, want, r), x, y, way, L, squeeze)
    return t.im

def needles(seed, kinds, want, rows, size, keep):  # scanned twigs of a conifer along a branch
    t = Twig(seed); r = t.rnd; main, _ = bend(FINE / 2, FINE - 4, 0, FINE * .8, r.uniform(-.1, .1), 24); t.stick(main, 12, 4, "#4c3b2c")
    for i in range(rows):
        f = i / (rows - 1); x, y = main[int(f * 23)]
        for s in ((-1, 1) if i < rows - 1 else (0,)): L = FINE * size * (1.12 - .5 * f) * r.uniform(.9, 1.1); t.put(tinted(r.choice(kinds), want, r, keep), x, y, s * (1.12 - .3 * f) + r.uniform(-.12, .12), L)
    return t.im

def finished(im):  # smaller, and with colour carried on under the see-through part so that edges stay green
    a = np.asarray(im).astype(np.float32); p = a[..., 3:] / 255; k = FINE // SIDE; f = lambda v: v.reshape(SIDE, k, SIDE, k, -1).mean((1, 3)); q = f(p); c = f(a[..., :3] * p) / np.maximum(q, 1e-3)
    i = distance_transform_edt(q[..., 0] < .3, return_distances=False, return_indices=True); q[:2] = q[:, :2] = q[:, -2:] = 0
    return Image.fromarray(np.concatenate([c[tuple(i)], q * 255], 2).clip(0, 255).astype("uint8"))

if __name__ == "__main__":
    out, cache = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
    with ThreadPoolExecutor(6) as pool: L = dict(zip(SHEETS, pool.map(lambda k: leaves_of(k, cache), SHEETS)))
    m, o = lobed(L["heart"][0], *maple()), lobed(L["heart"][0], *oak())
    TWIGS = [
        lambda: spray(1, L["heart"], (96, 122, 48), .135, per=7, sides=7),                       # linden
        lambda: spray(2, [m], (92, 124, 50), .17, per=5, sides=6),                               # maple
        lambda: spray(3, [o], (88, 108, 46), .165, per=8, sides=8, squeeze=.64),                               # oak
        lambda: spray(4, L["saw"], (84, 114, 46), .095, per=12, sides=10, squeeze=.85),                         # beech, hornbeam
        lambda: spray(5, L["saw"], (112, 136, 58), .085, per=11, sides=9, droop=.5, wide=.8),    # birch
        lambda: spray(6, L["long"], (92, 118, 52), .22, per=5, sides=6, whorl=2, squeeze=1.25),   # ash
        lambda: spray(7, L["long"], (82, 108, 42), .19, per=3, sides=5, whorl=1),                # horse chestnut
        lambda: spray(8, L["long"], (126, 142, 88), .15, per=9, sides=7, spread=.6, droop=.5, wide=.7),  # willow
        lambda: needles(9, L["fir"], (62, 82, 46), 9, .42, .5),                                  # spruce
        lambda: needles(10, L["pine"], (80, 100, 62), 9, .38, .5),                                # pine
        lambda: spray(11, L["oval"], (98, 122, 56), .085, per=9, sides=9, squeeze=.85),          # fruit trees
        lambda: spray(12, L["heart"][2:] + L["saw"][3:], (104, 128, 52), .12, per=8, sides=8),   # hazel and other shrubs
    ]
    with ThreadPoolExecutor(4) as pool: squares = list(pool.map(lambda f: finished(f()), TWIGS))
    sheet = Image.new("RGBA", (SIDE * ROW, SIDE * math.ceil(len(TWIGS) / ROW)))
    for i, s in enumerate(squares): sheet.paste(s, (i % ROW * SIDE, i // ROW * SIDE)); print(i, "covered", round(np.asarray(s)[..., 3].mean() / 255, 2))
    sheet.save(out, quality=80, method=5, exact=True, alpha_quality=80); print(out, out.stat().st_size // 1024, "KB")
