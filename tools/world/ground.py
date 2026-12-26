"""The painted ground picture and the flat areas: grass, paving, parking, water."""
import base64
import io
import math
import numpy as np
import random
import shapely
import shapely.affinity
from PIL import Image
from PIL import ImageDraw
from PIL import ImageFilter
from .base import MARGIN, X0, X1, Z0, Z1, dump, layer, wide
from .markings import markings
from .outline import kerb, road, verge, walk
from .roads import clear_of, levels, road_shapes, streets, tracks, ways
from .buildings import solids
from .garages import drives
from . import plots
from .greens import grass_tone, lush, stone_tone
from . import yards
from .repairs import mend, seam, worn
from .sites import asphalt, basins, lawn as mown, sand, setts, slabs
from .surfaces import cut
from .water import PARTS

PX, RIM = 1.5, 10  # pixels per metre, and metres around the tile that the picture shows as well
BX, BZ = X0 - MARGIN - RIM, Z0 - MARGIN - RIM  # drawn with some more around it, since shade reaches across the edge and light.py wants the neighbours
size = (round((X1 - X0 + 2 * (MARGIN + RIM)) * PX), round((Z1 - Z0 + 2 * (MARGIN + RIM)) * PX))
img = Image.new("RGB", size, "#8f9c63"); d = ImageDraw.Draw(img)
mask = Image.new("L", (X1 - X0, Z1 - Z0), 0); md = ImageDraw.Draw(mask)
def fill(dr, g, color, s, back=None, x0=BX, z0=BZ):
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.is_empty: continue
        to = lambda c: [((x - x0) * s, (z - z0) * s) for x, z in c]
        dr.polygon(to(p.exterior.coords), fill=color)
        for i in p.interiors:
            if back is not None: dr.polygon(to(i.coords), fill=back)
COLOR = dict(residential="#8d9a62", commercial="#a5a094", retail="#aba598", industrial="#a19b8d", works="#a19b8d", brownfield="#a08f6c",
             construction="#a8946e", railway="#8f877a", grass="#86a04e", meadow="#8ea250", pitch="#7ba04a", park="#83a04d", cemetery="#7f9a50",
             garden="#83a04d", playground="#b5a274", orchard="#7f9a4a", allotments="#8a9c5a", recreation_ground="#83a04d", pedestrian="#b0a595",
             plaza="#b0a595", grave_yard="#7f9a50", farmyard="#a39a78", school="#a9a28c", kindergarten="#a0a078", hospital="#aaa598",
             college="#a9a28c", track="#b06a4c", greenfield="#93a060", water_park="#83a04d")
ORDER = ["residential", "commercial", "retail", "industrial", "works"]
use = [r for r in layer("land_use") if r["class"] in COLOR and r["g"].intersects(wide)]
use.sort(key=lambda r: (0 if r["class"] in ORDER else 1, -r["g"].area))
for r in use: fill(d, r["g"], COLOR[r["class"]], PX)
for r in layer("land"):
    if r["class"] in ("forest", "wood", "scrub"):
        fill(d, r["g"], "#5f7a3a" if r["class"] != "scrub" else "#748c48", PX)
for r in layer("infra"):
    if r["class"] == "parking" and r["g"].geom_type == "Polygon": fill(d, r["g"], "#8e8e8c", PX)
for r in layer("water"):
    if r["class"] in ("sea", "basin", "ditch") or r["is_intermittent"]: continue  # what falls dry is land
    if "Line" in r["g"].geom_type:
        for l in getattr(r["g"], "geoms", [r["g"]]):
            c = [((x - BX) * PX, (z - BZ) * PX) for x, z in l.coords]
            d.line(c, fill="#6f9aa8", width=4)  # on the map; the game draws its water itself
    else: fill(d, r["g"], "#6f9aa8", PX); fill(md, r["g"], 255, 1, None, X0, Z0)
for g in solids: fill(d, g, "#b9b3a6", PX); fill(md, g.buffer(1.5), 255, 1, None, X0, Z0)
for (l, w, _), (*_, side) in zip(road_shapes, ways):
    if not side: md.line([(x - X0, z - Z0) for x, z in l.coords], fill=255, width=math.ceil(w + 2))
fill(md, road.buffer(2.3, quad_segs=2).difference(verge.buffer(-.3)), 255, 1, None, X0, Z0)
fill(md, shapely.union_all([drives, slabs, asphalt, sand, setts, basins.buffer(1)]), 255, 1, None, X0, Z0); fill(md, clear_of, 255, 1, None, X0, Z0)  # no trees on driveways, around pools and on bridges
for l in tracks: md.line([(x - X0, z - Z0) for x, z in l.coords], fill=255, width=6)
GREEN = {"grass", "meadow", "park", "pitch", "cemetery", "garden", "orchard", "grave_yard", "recreation_ground", "allotments", "water_park"}
lots = [r["g"] for r in layer("infra") if r["class"] in ("parking", "parking_space") and "Polygon" in r["g"].geom_type]
squares = [r["g"] for r in use if r["class"] in ("pedestrian", "plaza")]
wet = [g for g in PARTS if g.intersects(wide)]  # ponds and streams with their banks (water.py)
fill(md, shapely.union_all(wet), 255, 1, None, X0, Z0)
houses = shapely.union_all(solids)
town = shapely.unary_union([r["g"] for r in layer("segments") if r["class"] == "pedestrian"]).buffer(30).intersection(wide)  # paved from wall to wall, courtyards too
town = shapely.union_all([town, *[g.buffer(3) for g in squares if g.intersects(town)]]).buffer(4).buffer(-4)
green = [r["g"].difference(basins) for r in use if r["class"] in GREEN]; walls = houses.buffer(-.5)  # paving reaches a little under the walls
infra = [(r["g"], r["class"], dict(r["source_tags"] or [])) for r in layer("infra") if r["class"] in ("crossing", "traffic_signals", "parking", "parking_space") and r["g"].intersects(wide)]
bays = [(g, t) for g, c, t in infra if c == "parking" and t.get("parking") == "street_side" and g.geom_type == "Polygon"]
quiet = shapely.union_all([r["g"].buffer(1) for r in layer("segments") if any((s["max_speed"] or {}).get("value") == 30 for s in r["speed_limits"] or []) and r["g"].intersects(wide)]); shapely.prepare(quiet)
paint, across, rules = markings(streets, [i for i in infra if i[0].geom_type == "Point"], bays, [(g, t) for g, c, t in infra if c == "parking_space"], lambda x, z: shapely.contains_xy(quiet, x, z), kerb)
thirties = shapely.union_all([shapely.Point(r["x"] - r["dx"] * 11, r["z"] - r["dz"] * 11) for r in rules if r.get("calm")])  # nobody parks on a painted 30
stones = shapely.union_all([l.buffer(w / 2 + 5.2, cap_style="flat") for l, w, _, _, _, name in streets if name and random.Random(name).random() < .42])  # streets whose sidewalks have small stones instead of slabs
guide = []  # at crossings with signals, white slabs with ribs lead to the kerb
for r in rules:
    if r["kind"] != "lights": continue
    for s in (-1, 1): u = s * (r["w"] / 2 + .52); x, z = r["x"] - r["dz"] * u, r["z"] + r["dx"] * u; guide += [shapely.LineString([(x - r["dx"] * 1.9, z - r["dz"] * 1.9), (x + r["dx"] * 1.9, z + r["dz"] * 1.9)]).buffer(.36, cap_style="flat"), shapely.LineString([(x, z), (x - r["dz"] * s * 3, z + r["dx"] * s * 3)]).buffer(.36, cap_style="flat")]
flats = cut([(w[0].difference(setts.buffer(2.5)), *w[1:]) if w[2] in (0, 1) and w[0].intersects(setts) else w for w in ways if w[2] != 3 or not w[0].intersects(slabs)], road.difference(setts.buffer(2.5)), dict(**yards.layers, walk=walk.difference(houses), verge=verge, slabs=shapely.union_all([slabs.difference(basins), setts]), sand=sand, bays=shapely.union_all([g for g, _ in bays]).difference(houses), paint=paint, mend=mend, worn=worn, seam=seam, stones=shapely.union_all([stones, setts]), guide=shapely.union_all(guide), across=across, town=town.difference(shapely.union_all([walls, *green])), grass=shapely.union_all([*green, verge]).difference(houses).simplify(.25), parking=shapely.union_all([*lots, asphalt]).difference(houses), square=shapely.union_all(squares).difference(houses), water=shapely.union_all(wet)), walls, houses, tracks, drives, shapely.union_all([v.stub for v in levels]), shapely.union_all([*[v.hole for v in levels], *wet]))
dump("areas.json", flats)
# The painted picture takes its lawns and private paving from the aerial photos. In the game, green in it becomes grass, brown earth and grey paving.
forest = Image.new("L", size, 0); fd = ImageDraw.Draw(forest); kept = Image.new("L", size, 0); kd = ImageDraw.Draw(kept)
for r in layer("land"):
    if r["class"] in ("forest", "wood"): fill(fd, r["g"], 255, PX)
for r in use:
    if r["class"] in GREEN: fill(kd, r["g"], 255, PX)  # a park is lawn also where the photo shows shade
    elif r["class"] in ("track", "playground"): fill(kd, r["g"], 128, PX)
fill(kd, verge, 255, PX); fill(kd, mown, 255, PX)  # where a site says so, whatever stood on the grass in the aerial photo
for g in wet: fill(kd, g, 128, PX)
banks = Image.new("L", size, 0); bd = ImageDraw.Draw(banks)
for g in wet: fill(bd, g.buffer(1), 255, PX)  # islands too
large = lambda a: np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize(size, Image.BICUBIC)) for k in range(a.shape[-1])], -1)
picture = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055) * 255
soften = lambda i: np.asarray(i.filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32)[..., None] / 255
kept = np.asarray(kept); grown = np.clip((large(lush[..., None]) - .5) * 3 + .5, 0, 1); front = Image.new("L", size, 128); hd = ImageDraw.Draw(front); [fill(hd, g, v, PX) for g, v in ((yards.paved, 0), (yards.beds, 0), (yards.lawn, 255))]; front = np.asarray(front)[..., None]; grown = np.where(front == 255, 1, np.where(front == 0, 0, grown)); grown = np.where(kept[..., None] == 255, 1, grown); lawn, paved = picture(large(grass_tone)), picture(large(stone_tone))
# Every plot is paved in its own way, as neighbours never bought the same stones: the photo's light and dark on the usual colour of one of six kinds (streets.js draws their pattern by hue).
KINDS = [("#a19f9b", 30), ("#77777a", 17), ("#8a786f", 15), ("#aca597", 13), ("#6b6a68", 13), ("#b5b1a8", 12)]  # grey pavers, asphalt, red bricks, sandy slabs, dark pavers, pale concrete; the numbers are chances
own = Image.new("RGB", size, "#000000"); od = ImageDraw.Draw(own); rim = Image.new("L", size, 0); rd = ImageDraw.Draw(rim)
for _, _, g in plots.plots(wide):
    c = g.representative_point()
    if g.area > 9000: continue  # not streets and works
    fill(od, g, random.Random(f"{c.x:.0f} {c.y:.0f}").choices([k for k, _ in KINDS], [n for _, n in KINDS])[0], PX)
    for q in getattr(g, "geoms", [g]):
        if q.geom_type == "Polygon": rd.line([((x - BX) * PX, (z - BZ) * PX) for x, z in q.exterior.coords], fill=255, width=1)
own, rim = np.asarray(own).astype(np.float32), np.asarray(rim).astype(np.float32)[..., None] / 255; bright = paved.mean(-1, keepdims=True); paved = np.where(own.sum(-1, keepdims=True) > 0, own * np.clip(bright / np.median(bright), .8, 1.2) * (1 - .22 * rim), paved)
new = lawn * grown + paved * (1 - grown); floor = np.array([98, 84, 60], np.float32); f = soften(forest); new = new * (1 - f) + floor * f; new = np.where(kept[..., None] == 128, np.asarray(img), new); img = Image.fromarray(new.clip(0, 255).astype(np.uint8)); dry = Image.fromarray(np.where(np.asarray(banks)[..., None] > 0, lawn, new).clip(0, 255).astype(np.uint8))  # dry: without the water, for the banks
shade = Image.new("L", size, 0); sd = ImageDraw.Draw(shade)
for g in solids: fill(sd, g, 255, PX, 0)
soft = np.asarray(shade.filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32)[..., None] / 255  # daylight missing close to walls
img, dry = (Image.fromarray((np.asarray(i) * (1 - .3 * soft)).astype(np.uint8)) for i in (img, dry))
crop = lambda m, i: i.crop((round(m * PX), round(m * PX), size[0] - round(m * PX), size[1] - round(m * PX))); picture = crop(MARGIN + RIM, img)
webp = io.BytesIO(); crop(MARGIN, dry).save(webp, "WEBP", quality=82, method=4); print("ground picture", webp.tell() // 1024, "KB")
dump("ground.json", dict(rim=RIM, webp=base64.b64encode(webp.getvalue()).decode()))
