"""The painted ground picture and the flat areas: grass, paving, parking, water."""
import mapbox_earcut as earcut
import math
import numpy as np
import shapely
import shapely.affinity
from PIL import Image
from PIL import ImageDraw
from PIL import ImageFilter
from .base import OUT, STEP, X0, X1, Z0, Z1, area, dump, layer
from .roads import rails, road_shapes
from .buildings import solids

PX = 4096 / (X1 - X0)
size = (4096, round((Z1 - Z0) * PX))
img = Image.new("RGB", size, "#8f9c63"); d = ImageDraw.Draw(img)
mask = Image.new("L", (X1 - X0, Z1 - Z0), 0); md = ImageDraw.Draw(mask)
def fill(dr, g, color, s, back=None):
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon": continue
        to = lambda c: [((x - X0) * s, (z - Z0) * s) for x, z in c]
        dr.polygon(to(p.exterior.coords), fill=color)
        for i in p.interiors:
            if back is not None: dr.polygon(to(i.coords), fill=back)
# Flat areas cut along the ground's own triangles, so that they lie on it without gaps.
cells = [shapely.Polygon(t) for x in range(X0, X1, STEP) for z in range(Z0, Z1, STEP) for t in (((x, z), (x + STEP, z), (x, z + STEP)), ((x + STEP, z), (x + STEP, z + STEP), (x, z + STEP)))]
tree_of_cells = shapely.STRtree(cells)
def drape(shapes, less=None):
    g = shapely.union_all(shapes).intersection(area).simplify(.25)
    if less is not None: g = g.difference(less)
    out = []
    for poly in shapely.get_parts(g):
        if poly.geom_type != "Polygon" or poly.area < 4: continue
        hits = tree_of_cells.query(poly, predicate="intersects")
        for piece in shapely.get_parts(shapely.intersection(np.array(cells, dtype=object)[hits], poly)):
            if piece.geom_type != "Polygon" or piece.area < .05: continue
            rings = [np.asarray(q.coords)[:-1] for q in (piece.exterior, *piece.interiors)]
            v = np.concatenate(rings); i = earcut.triangulate_float64(v, np.cumsum([len(q) for q in rings]).astype(np.uint32))
            if len(rings) == 1 and len(v) == 3: i = [0, 1, 2]
            out += np.round(v[i] * 10).astype(int).ravel().tolist()
    return out
COLOR = dict(residential="#8d9a62", commercial="#a5a094", retail="#aba598", industrial="#a19b8d", works="#a19b8d", brownfield="#a08f6c",
             construction="#a8946e", railway="#8f877a", grass="#86a04e", meadow="#8ea250", pitch="#7ba04a", park="#83a04d", cemetery="#7f9a50",
             garden="#83a04d", playground="#b5a274", orchard="#7f9a4a", allotments="#8a9c5a", recreation_ground="#83a04d", pedestrian="#b0a595",
             plaza="#b0a595", grave_yard="#7f9a50", farmyard="#a39a78", school="#a9a28c", kindergarten="#a0a078", hospital="#aaa598",
             college="#a9a28c", track="#b06a4c", greenfield="#93a060")
ORDER = ["residential", "commercial", "retail", "industrial", "works"]
use = [r for r in layer("land_use") if r["class"] in COLOR and r["g"].intersects(area)]
use.sort(key=lambda r: (0 if r["class"] in ORDER else 1, -r["g"].area))
for r in use: fill(d, r["g"], COLOR[r["class"]], PX)
for r in layer("land"):
    if r["class"] in ("forest", "wood", "scrub"):
        fill(d, r["g"], "#5f7a3a" if r["class"] != "scrub" else "#748c48", PX)
for r in layer("infra"):
    if r["class"] == "parking" and r["g"].geom_type == "Polygon": fill(d, r["g"], "#8e8e8c", PX)
for r in layer("water"):
    if r["class"] == "sea": continue
    if "Line" in r["g"].geom_type:
        for l in getattr(r["g"], "geoms", [r["g"]]):
            c = [((x - X0) * PX, (z - Z0) * PX) for x, z in l.coords]
            d.line(c, fill="#6f9aa8", width=4)
    else: fill(d, r["g"], "#6f9aa8", PX); fill(md, r["g"], 255, 1)
for g in solids: fill(d, g, "#b9b3a6", PX); fill(md, g.buffer(1.5), 255, 1)
for l, w, _ in road_shapes: md.line([(x - X0, z - Z0) for x, z in l.coords], fill=255, width=math.ceil(w + 2))
for p in rails: md.line([(p[i] / 10 - X0, p[i + 1] / 10 - Z0) for i in range(0, len(p), 2)], fill=255, width=6)
GREEN = {"grass", "meadow", "park", "pitch", "cemetery", "garden", "orchard", "grave_yard", "recreation_ground", "allotments"}
lots = [r["g"] for r in layer("infra") if r["class"] in ("parking", "parking_space") and "Polygon" in r["g"].geom_type]
squares = [r["g"] for r in use if r["class"] in ("pedestrian", "plaza")]
wet = [r["g"] for r in layer("water") if r["class"] != "sea" and "Polygon" in r["g"].geom_type]
wet += [r["g"].buffer(1.3, cap_style="flat") for r in layer("water") if r["class"] == "stream" and "Line" in r["g"].geom_type and not r["is_intermittent"] and (r.get("level") or 0) >= 0]
houses = shapely.union_all(solids)
hard = shapely.union_all(lots + squares)
town = shapely.unary_union([r["g"] for r in layer("segments") if r["class"] == "pedestrian"]).buffer(30).intersection(area)  # paved from wall to wall, courtyards too
town = shapely.union_all([town, *[g.buffer(3) for g in squares if g.intersects(town)]]).buffer(4).buffer(-4)
flats = dict(town=drape([town], shapely.union_all([hard, houses.buffer(-.5), *wet, *[r["g"] for r in use if r["class"] in GREEN]]).buffer(-.35)), grass=drape([r["g"] for r in use if r["class"] in GREEN], shapely.union_all([hard, houses, *wet])), parking=drape(lots, houses), square=drape(squares, houses), water=drape(wet, houses))
print("flat areas, triangles:", {k: len(v) // 6 for k, v in flats.items()})
dump("areas.json", flats)
shade = Image.new("L", size, 0); sd = ImageDraw.Draw(shade)
for g in solids: fill(sd, g, 255, PX, 0)
soft = np.asarray(shade.filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32)[..., None] / 255  # daylight missing close to walls
img = Image.fromarray((np.asarray(img) * (1 - .42 * soft)).astype(np.uint8))
img.save(OUT / "ground.webp", quality=82, method=4); print("ground.webp", (OUT / "ground.webp").stat().st_size // 1024, "KB")
