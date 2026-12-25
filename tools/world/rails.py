"""What of the S-Bahn lies in this tile: tracks, masts and wires, platforms with their stairs. railway.py has worked it out for the whole city. In the game: web/src/rails.js.

Everything is written in centimetres. A track is cut into runs of points (x, z, height of the rail, direction in thousandths), so that both sides of a tile's edge agree."""
import math
import numpy as np
import shapely
from .base import dump, inside, layer
from .buildings import posts as columns
from .railway import EDGE, HIGH, LINES, TRACKS

cm = lambda *v: [round(float(a) * 100) for a in v]
runs, wires, posts, platforms, stairs, buffers = [], [], [], [], [], []
crossings = [c for l in LINES for c in l["crossings"]]
for t, own in TRACKS:
    k = np.unique(np.r_[np.arange(0, len(t.s), 2), len(t.s) - 1]); here = [inside(*((t.p[a] + t.p[b]) / 2)) for a, b in zip(k, k[1:])]; i = 0
    if not any(here): continue
    flush = [(t.line.project(shapely.Point(c["at"])), c["wide"] / 2 + .6) for c in crossings if t.line.distance(shapely.Point(c["at"])) < .8]
    while i < len(here):
        if not here[i]: i += 1; continue
        j = i
        while j < len(here) and here[j]: j += 1
        q = k[i:j + 1]; runs.append(dict(own=int(own), s=round(float(t.s[q[0]]), 2), flush=[round(float(v), 2) for s, w in flush for v in (s - w, s + w)], p=[v for m in q for v in (*cm(*t.p[m], t.y[m]), round(math.atan2(*t.d[m]) * 1000))])); i = j
    for e, turn in ((0, math.pi), (-1, 0)):  # a track that ends has a buffer stop
        if t.stop[0 if e == 0 else 1] and inside(*t.p[e]): buffers.append([*cm(*t.p[e], t.y[e]), round((math.atan2(*t.d[e]) + turn) * 1000)])
for l in LINES:
    t = l["main"]; ways = [r for r in layer("segments") if r["class"] in ("steps", "footway", "path") and r["g"].geom_type == "LineString"]
    for n, (s, side, high) in enumerate(l["masts"]):  # the wire swings from side to side, so that it wears the pantograph evenly
        x, z, y, h = t.at(s); at = t.at(s, .25 * (-1) ** n)
        if side and inside(x, z): posts.append([*cm(x, z, y), round(h * 1000), round(side * 100), round(high * 100), round(25 * (-1) ** n)])
        if n and inside(*(np.array(t.at(p[0])[:2]) + [x, z]) / 2): a = t.at(p[0], -.25 * (-1) ** n); wires.append([*cm(a[0], a[1], a[2] + p[2]), *cm(at[0], at[1], at[2] + high), *cm(1.3 if p[1] else .3, 1.3 if side else .3)])
        p = (s, side, high)
    for f in l["stops"]:
        rows = []
        for s, w in f["rows"]: a, b = t.at(s, f["side"] * EDGE), t.at(s, f["side"] * w); rows.append([*cm(a[0], a[1], b[0], b[1], a[2] + HIGH), float(l["ground"]([b[0]], [b[1]])[0])])
        here = [inside((a[0] + b[2]) / 200, (a[1] + b[3]) / 200) for a, b in zip(rows, rows[1:])]
        if any(here): i, j = here.index(True), len(here) - here[::-1].index(True); platforms.append(dict(name=f["name"], side=f["side"], first=int(i == 0), last=int(j == len(here)), s=round(f["rows"][i][0], 1), h=round(t.at((f["a"] + f["b"]) / 2)[3] * 1000), rows=[v for r in rows[i:j + 1] for v in r[:5]]))
        solid = shapely.Polygon([(r[0] / 100, r[1] / 100) for r in rows] + [(r[2] / 100, r[3] / 100) for r in rows[::-1]]).buffer(.05); level = lambda p: float(np.interp(t.line.project(p), t.s, t.y)) + HIGH
        for r in ways:  # stairs and paths that lead up to the platform and are not on it
            g = r["g"]; ends = [shapely.Point(g.coords[0]), shapely.Point(g.coords[-1])]; d = [solid.distance(e) for e in ends]
            if min(d) > 1.5 or max(d) < .3 and solid.buffer(.8).contains(g) or g.length < 3: continue
            if d[1] < d[0]: g = g.reverse()
            foot = shapely.Point(g.coords[-1]); top, low = level(shapely.Point(g.coords[0])), float(l["ground"]([foot.x], [foot.y])[0]) + .1
            if top - low < .9 or not inside(*g.interpolate(.5, normalized=True).coords[0]) or (top - low) / g.length > (.8 if r["class"] == "steps" else .3): continue
            stairs.append(dict(p=[v for q in g.simplify(.1).coords for v in cm(*q)], top=round(top * 100), low=round(low * 100), steps=int(r["class"] == "steps")))
print("railway: runs", len(runs), "masts", len(posts), "platforms", [(p["name"], len(p["rows"]) // 5) for p in platforms], "stairs", stairs)
dump("rail.json", dict(runs=runs, posts=posts, wires=wires, platforms=platforms, stairs=stairs, buffers=buffers, columns=[v for c in columns if inside(*c[:2]) for v in cm(*c)]))
