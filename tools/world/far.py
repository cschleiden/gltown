"""What the game knows of the whole city from the start: streets and names, trees, the lie of the land, and a block for every house, for the view beyond the tiles that are loaded."""
import base64
import io
import json
import math
import numpy as np
from PIL import Image
from . import base, railway
from .relief import heights, near

COARSE = 25  # metres between the points of the far ground
MAP = 250  # pixels of the map per tile

def tile():
    from .buildings import blocks, places, pylons
    from .ground import picture
    from .roads import rails, roads
    from .trees import planted
    from .walks import walks
    b = io.BytesIO(); picture.resize((MAP, MAP), Image.LANCZOS).save(b, "PNG")
    base.far.update(roads=roads, rails=rails, places=places, trees=planted, walks=walks, blocks=blocks, pylons=pylons, map=base64.b64encode(b.getvalue()).decode(),
                    dm=np.round(near(base.X0, base.X1, base.Z0, base.Z1, COARSE) * 10).astype(int).ravel().tolist())

def power(found):
    """Pylons in the order the cable hangs. The survey has some twice, and says nothing about the cable: it goes to the nearest one that is left."""
    left = []; lines = []
    for p in sorted(found, key=lambda p: -p[3]):
        if all(math.dist(p[:2], q[:2]) > 8 for q in left): left.append(p)
    while left:
        line = [left.pop(left.index(min(left)))]
        while left and math.dist((q := min(left, key=lambda q: math.dist(q[:2], line[-1][:2])))[:2], line[-1][:2]) < 320: line.append(left.pop(left.index(q)))
        lines.append(line)
    return lines

def city(folder, pack):
    parts = {p.stem: json.loads(p.read_text()) for p in sorted(folder.glob("*.json"))}; at = {k: tuple(map(int, k.split("_"))) for k in parts}
    x0, z0 = min(i for i, _ in at.values()), min(j for _, j in at.values()); x1, z1 = max(i for i, _ in at.values()) + 1, max(j for _, j in at.values()) + 1
    sheet = Image.new("RGB", ((x1 - x0) * MAP, (z1 - z0) * MAP), "#c6cda9")
    for k, p in parts.items(): sheet.paste(Image.open(io.BytesIO(base64.b64decode(p.pop("map")))), ((at[k][0] - x0) * MAP, (at[k][1] - z0) * MAP))
    sheet.save(base.OUT / "city.webp", quality=80, method=4)
    best = {}
    for p in sorted((q for part in parts.values() for q in part.pop("places")), key=lambda p: p["size"]): best[p["name"]] = p  # parts of one landmark: the largest carries the sign
    fx, fz = np.arange(x0 * base.TILE - 6000, x1 * base.TILE + 6001, 150), np.arange(z0 * base.TILE + base.OFF - 6000, z1 * base.TILE + base.OFF + 6001, 150)
    lines = power([q for part in parts.values() for q in part.pop("pylons")])
    horizon = dict(x0=int(fx[0]), z0=int(fz[0]), step=150, cols=len(fx), rows=len(fz), m=np.round(heights(12, "terrain-tiles", fx, fz, 1)).astype(int).ravel().tolist())
    whole = dict(tile=base.TILE, off=base.OFF, coarse=COARSE, bounds=[x0 * base.TILE, z0 * base.TILE + base.OFF, x1 * base.TILE, z1 * base.TILE + base.OFF], origin=[base.E0, base.N0],
                 places=[{k: v for k, v in p.items() if k != "size"} for p in best.values()], horizon=horizon, lines=lines, rail=railway.city(), tiles=parts)
    (base.OUT / "city.json").write_text(pack(whole)); names = {r[3] for p in parts.values() for r in p["roads"] if r[3]}
    print("city.json", (base.OUT / "city.json").stat().st_size // 1024, "KB:", len(names), "named streets,", sum(len(p["trees"]) for p in parts.values()) // 5, "trees,", sum(len(p["blocks"]) for p in parts.values()) // 9, "houses,", "landmarks", ", ".join(best))
