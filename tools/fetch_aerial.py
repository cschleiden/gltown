"""Roof and ground colours from the NRW aerial photos.
usage: fetch_aerial.py PACK.bin[,PACK.bin...] DATA X0 X1 Z0 Z1     PACK.bin comes from tools/fetch_state.js and unpack_state.py; the box is the area of the ground pictures, laid into those that are there
(metres from the origin in lod2.json.gz, x east, z south) and must lie inside the photos. Reads lod2.json.gz, canopy.tif and overture/segments.parquet from DATA.
Writes DATA/aerial/roofs.json {survey id of a building or a part of it: [colour of its slopes, of its flat roofs]}, "#rrggbb" or 0
       DATA/aerial/soil.webp  ground colour, 1 px per m, the box: no houses, cars, shade or tree crowns, the gaps filled in
       DATA/aerial/at.json      [x, z] of the north-west corner of both pictures; what no area covers yet is black in soil.webp and 128 in plants.png
       DATA/aerial/plants.png    255 where low plants grow, 0 where it is paved or bare, 128 where a roof or a tree hides the ground
Photos: Geobasis NRW, dl-de/zero-2-0."""
import gzip, io, json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import shapely

PACKS, DATA = map(Path, sys.argv[1].split(",")), Path(sys.argv[2]); X0, X1, Z0, Z1 = map(int, sys.argv[3:7])
(DATA / 'aerial').mkdir(exist_ok=True)
R = .2  # m per pixel of the photo
tiles = {}
for pack in PACKS:
    raw = pack.read_bytes(); end = raw.index(b"\n"); at = end + 1
    for name, size in json.loads(raw[:end]): layer, e, n = name[:-4].split("_"); tiles[layer, int(e), int(n)] = raw[at:at + size]; at += size
tiles = {k: v for k, v in tiles.items() if X0 - 600 < k[1] - 368785 < X1 + 100 and Z0 - 600 < 5650566 - k[2] - 500 < Z1 + 100}  # only those that show the box or touch it
W = min(k[1] for k in tiles); S = min(k[2] for k in tiles); E = max(k[1] for k in tiles) + 500; N = max(k[2] for k in tiles) + 500
w, h = round((E - W) / R), round((N - S) / R)
photo = Image.new("RGB", (w, h)); heat = Image.new("L", (w, h))
for (layer, e, n), b in tiles.items():
    im = Image.open(io.BytesIO(b)); im = im.convert("RGB" if layer == "rgb" else "L").resize((2500, 2500), Image.BILINEAR)
    (photo if layer == "rgb" else heat).paste(im, (round((e - W) / R), round((N - n - 500) / R)))
photo, heat = np.asarray(photo), np.asarray(heat)
line = np.where((v := np.arange(256) / 255) <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)  # sRGB to light
to_srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
hexed = lambda c: "#%02x%02x%02x" % tuple(np.round(np.clip(to_srgb(np.asarray(c)), 0, 1) * 255).astype(int))
lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
near, red = heat.astype(np.float32), photo[..., 0].astype(np.float32); ndvi = (near - red) / np.maximum(1, near + red)  # high where plants are
bright = lum(line[photo])

LOD2 = json.load(gzip.open(DATA / "lod2.json.gz")); E0, N0 = LOD2["origin"]
px = lambda x, z: ((x + E0 - W) / R, (z + N - N0) / R)

# Every roof face: its pixels without the outer 60 cm, its slope, its colour in the photo.
hidden = Image.new("L", (w, h)); hd = ImageDraw.Draw(hidden); faces = []
for b in LOD2["buildings"]:
    for f in b[5]:
        if f[0] != 1 or len(f[1]) < 9: continue
        p = np.array(f[1]).reshape(-1, 3) / 100; q = np.stack(px(p[:, 0], p[:, 1]), 1)
        if q.min() < 2 or q[:, 0].max() > w - 2 or q[:, 1].max() > h - 2: continue
        n = np.cross(p, np.roll(p, -1, 0)).sum(0); l = np.linalg.norm(n)
        if l < .02: continue
        n = n / l * (1 if n[2] >= 0 else -1); hd.polygon([tuple(c) for c in q], fill=255)
        g = shapely.make_valid(shapely.Polygon(q, [np.stack(px(*(np.array(r).reshape(-1, 3)[:, :2].T / 100)), 1) for r in f[2:] if len(r) >= 9]))
        inner = next((s for k in (3, 2, 1, 0) if (s := g.buffer(-k)).area > 40), g)
        x0, y0, x1, y1 = (int(v) for v in (*np.floor(inner.bounds[:2]), *np.ceil(inner.bounds[2:]))) if not inner.is_empty else (0, 0, 0, 0)
        if x1 <= x0 or y1 <= y0: continue
        m = Image.new("L", (x1 - x0, y1 - y0)); md = ImageDraw.Draw(m)
        for part in shapely.get_parts(inner):
            if part.geom_type != "Polygon": continue
            md.polygon([(x - x0, y - y0) for x, y in part.exterior.coords], fill=1)
            for i in part.interiors: md.polygon([(x - x0, y - y0) for x, y in i.coords], fill=0)
        m = np.asarray(m, bool); m = m & (ndvi[y0:y1, x0:x1] < .22)  # not where a tree hangs over the roof
        if m.sum() < 12: continue
        c = line[photo[y0:y1, x0:x1][m]]; y = lum(c); mid = np.median(y); keep = (y > mid * .75) & (y < mid * 1.33); c = c[keep] if keep.sum() > 5 else c  # without roof windows, chimneys and their shade
        faces.append(dict(id=b[0], parent=b[4] or b[0], n=n, area=g.area * R * R, seen=len(c), c=np.median(c, 0), y=mid))
print("roof faces", len(faces))

# Where the sun stood: the sides of one roof have one colour, so the sun is where they differ least once its slant is taken out.
groups = defaultdict(list)
for i, f in enumerate(faces): groups[f["id"]].append(i)
norm = np.array([f["n"] for f in faces]); logy = np.log([f["y"] + 1e-4 for f in faces]); size = np.sqrt([f["area"] for f in faces]); own = np.unique([f["id"] for f in faces], return_inverse=True)[1]
many = np.bincount(own)[own] > 1
def light(az, el, sky): # x east, y south, z up
    s = np.array([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)]); return sky * (.5 + norm[:, 2] / 2) + np.maximum(0, norm @ s)
def spread(v):
    r = logy - np.log(light(*v)); k = own[many]; r = r[many]; g = size[many]; m = np.bincount(k, r * g, len(own)) / np.maximum(1e-9, np.bincount(k, g, len(own))); return (np.abs(r - m[k]) * g).sum() / g.sum()
best = lambda A, E, K: min(((spread(v), v) for v in ((np.radians(a), np.radians(e), k) for a in A for e in E for k in K)), key=lambda t: t[0])
fit = best(range(90, 275, 15), range(25, 66, 10), (.15, .3, .6)); a, e = np.degrees(fit[1][:2]); fit = best(np.arange(a - 9, a + 10, 3), np.arange(e - 8, e + 9, 4), (.1, .14, .18, .22, .27, .35))
print("sun: azimuth %.0f, height %.0f, sky %.2f" % (*np.degrees(fit[1][:2]), fit[1][2]), "difference between the sides of a roof: %.3f, uncorrected %.3f" % (fit[0], spread((0, np.pi / 2, 1e6))))
az, el, _ = fit[1]; s = np.array([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)]); turned = norm @ s
# The sky is bluer than the sun, so it is measured for red, green and blue apart.
def spread_of(channel):
    r0 = np.log([f["c"][channel] + 1e-4 for f in faces])
    def at(k): r = (r0 - np.log(k * (.5 + norm[:, 2] / 2) + np.maximum(0, turned)))[many]; g = size[many]; o = own[many]; m = np.bincount(o, r * g, len(own)) / np.maximum(1e-9, np.bincount(o, g, len(own))); return (np.abs(r - m[o]) * g).sum()
    return min(np.arange(.06, .5, .02), key=at)
sky = np.array([spread_of(k) for k in range(3)], np.float32); level = sky + np.sin(el); print("sky light, red green blue", sky.round(2))
shade_gain = level / sky  # from a shaded level surface to a sunny one

# Bright and dark in the photo against real reflectance: sunny asphalt on the main roads is the measure.
import pyarrow.parquet as pq
from pyproj import Transformer
from shapely.ops import transform
utm = Transformer.from_crs(4326, 25832, always_xy=True).transform
at_px = lambda x, y, z=None: ((np.asarray((p := utm(x, y))[0]) - W) / R, (N - np.asarray(p[1])) / R)
road = Image.new("L", (w, h)); rd = ImageDraw.Draw(road)
for r in pq.read_table(DATA / "overture/segments.parquet", columns=["geometry", "class", "subtype"]).to_pylist():
    if r["class"] in ("primary", "secondary", "tertiary", "residential"):
        for l in shapely.get_parts(transform(at_px, shapely.from_wkb(r["geometry"]))): rd.line([tuple(c[:2]) for c in l.coords], fill=1, width=15)
road = np.asarray(road, bool)[::2, ::2]; c = line[photo[::2, ::2][road & (ndvi[::2, ::2] < .1)]]; y = lum(c); sunny = c[y > np.percentile(y, 40)]
ASPHALT = .115; usual = np.median(lum(sunny)); gain = ASPHALT / usual; cast = np.median(sunny, 0); print("sunny asphalt in the photo", cast.round(3), "gain %.2f" % gain)

# One colour for the slopes and one for the flat parts of every part of a building, best from the sides in the sun.
sums = defaultdict(list)
for f, t in zip(faces, turned):
    flat = int(f["n"][2] > .985); sun = max(0, t); shaded = f["y"] < .33 * usual * (sky.mean() + sun) / level.mean() or sun < .05  # in the shade of a neighbour, or turned away
    c = f["c"] * level / (sky * (.5 + f["n"][2] / 2) + (0 if shaded else sun)) * gain
    for key in dict.fromkeys((f["id"], f["parent"])): sums[key, flat].append((np.append(c, lum(c)), f["area"] * (.02 if shaded else .1 + sun)))
def middle(v):
    c = np.array([a for a, _ in v]); g = np.array([b for _, b in v]); o = np.argsort(c[:, 3]); g = np.cumsum(g[o]); near = np.abs(np.searchsorted(g / g[-1], [.35, .65])); k = o[near[0]:near[1] + 1]; return c[k, :3].mean(0)
roofs = defaultdict(lambda: [0, 0])
for (key, flat), v in sums.items(): roofs[key][flat] = hexed(np.clip(middle(v), .02, .75))
if (p := DATA / "aerial/roofs.json").exists(): roofs = json.loads(p.read_text()) | roofs  # areas are added one after the other
(DATA / "aerial/roofs.json").write_text(json.dumps(roofs, separators=(",", ":"))); print("roof colours", len(roofs))

# The ground, metre by metre: the middle of what is not green for paving, of all for the rest, without roofs, tree crowns and shade.
K = round(1 / R); a, b = (round(v) for v in px(X0, Z0)); cut = np.s_[b:b + (Z1 - Z0) * K, a:a + (X1 - X0) * K]
import rasterio
from rasterio.warp import reproject
tall = np.zeros((Z1 - Z0, X1 - X0), np.float32)
with rasterio.open(DATA / "canopy.tif") as t: reproject(rasterio.band(t, 1), tall, dst_transform=rasterio.transform.from_origin(X0 + E0, N0 - Z0, 1, 1), dst_crs="EPSG:25832")
tree = nd.binary_dilation(tall > 2.5, iterations=2)
roofed = nd.binary_dilation(np.asarray(hidden) > 0, iterations=4)[cut]
part_of = lambda v: v.reshape(Z1 - Z0, K, X1 - X0, K).transpose(0, 2, 1, 3).reshape(Z1 - Z0, X1 - X0, K * K)
median = lambda v: np.partition(part_of(v), K * K // 2, 2)[..., K * K // 2]
colour = line[np.stack([nd.median_filter(median(photo[cut][..., k]), 3) for k in range(3)], -1)]; plants = median(ndvi[cut])
gone = part_of(roofed).mean(2) > .3; dim = lum(colour) < usual * .3
colour = np.where(dim[..., None], colour * shade_gain, colour) * gain; dim = nd.binary_dilation(dim)
near = np.stack([nd.median_filter(colour[..., k], 9) for k in range(3)], -1); odd = np.abs(np.log((colour + .01) / (near + .01))).max(-1) > .4  # cars and other small things on paving
colour = np.where((odd & (plants < .1))[..., None], near, colour)
trust = np.where(gone | tree, 0, np.where(dim, .03, 1)).astype(np.float32)
out = np.zeros_like(colour); left = np.ones_like(trust)
for r in (0, 1.5, 4, 10, 30): # look further away only where there is nothing near
    g = nd.gaussian_filter(trust, r) if r else trust; c = np.stack([nd.gaussian_filter(colour[..., k] * trust, r) if r else colour[..., k] * trust for k in range(3)], -1); part = left * np.clip(g * 4, 0, 1) if r else left * (trust > .9)
    out += part[..., None] * c / np.maximum(g, 1e-6)[..., None]; left = left - part
out += left[..., None] * np.median(colour[trust > .9], 0)
def lay(name, new, empty, **how):  # into the picture of the areas that are there, made larger where needed
    ox, oz = json.loads(p.read_text()) if (p := DATA / "aerial/at.json").exists() else (X0, Z0); old = np.asarray(Image.open(p)) if (p := DATA / "aerial" / name).exists() else np.zeros((0, 0, *new.shape[2:]), np.uint8)
    x, z = min(X0, ox), min(Z0, oz); whole = np.full((max(Z1, oz + old.shape[0]) - z, max(X1, ox + old.shape[1]) - x, *new.shape[2:]), empty, np.uint8)
    whole[oz - z:oz - z + old.shape[0], ox - x:ox - x + old.shape[1]] = old; whole[Z0 - z:Z1 - z, X0 - x:X1 - x] = new; Image.fromarray(whole).save(DATA / "aerial" / name, **how); return x, z
lay("soil.webp", (np.clip(to_srgb(out), 0, 1) * 255).round().astype(np.uint8), 0, quality=90)
green = np.where(gone | tree, 128, np.clip((plants - .02) / .16, 0, 1) * 255); corner = lay("plants.png", np.round(green).astype(np.uint8), 128); (DATA / "aerial/at.json").write_text(json.dumps(corner))
print("open ground %.0f%%, green %.0f%% of it" % (100 * (~(gone | tree)).mean(), 100 * (green[~(gone | tree)] > 127).mean()))
