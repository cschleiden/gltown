"""Surveyed buildings, their use and period, written-out fronts, and buildings only the map has."""
import json
import math
import numpy as np
import shapely
import shapely.affinity
import zlib
from pathlib import Path
from . import lowered, passages
from .base import E0, N0, SRC, area, dump, inside, layer, name_of, survey as surveyed_near, wide
from .railway import HIGH, LINES
from .heights import GUESSED, known_height
from .sites import REPLACED, SITES, place

LANDMARKS = {  # name in the map -> (label, height in metres where the map has none; estimates)
    "Rathaus Bergisch Gladbach": ("Altes Rathaus", 20), "Bergischer Löwe": ("Bergischer Löwe", 14),
    "Kunstmuseum Villa Zanders": ("Villa Zanders", 17), "St. Laurentius": ("St. Laurentius", 32),
    "Gnadenkirche": ("Gnadenkirche", 22), "RheinBerg Galerie": ("RheinBerg Galerie", None),
    "Zanders Kraftwerk": ("Zanders Kraftwerk", 22), "Gohrsmühle Halle": ("Gohrsmühle", 12),
    "Museum Maschinenhaus": ("Maschinenhaus", 11), "Alter Wasserturm": ("Alter Wasserturm", 17),
    "Kulturhaus Zanders": ("Kulturhaus Zanders", None),
    "St. Clemens": ("St. Clemens", None), "St. Konrad Kirche": ("St. Konrad", None), "Helig-Geist-Kirche": ("Heilig-Geist-Kirche", None),  # spelled like this in the map
    "Paffrather Mühle": ("Paffrather Mühle", None), "Haus Blegge": ("Haus Blegge", None), "Schulmuseum": ("Schulmuseum", None),
    "Schloss Bensberg": ("Schloss Bensberg", None), "Rathaus Bensberg": ("Rathaus Bensberg", None), "St. Nikolaus": ("St. Nikolaus", None), "Evangelische Kirche Bensberg": ("Evangelische Kirche Bensberg", None),
    "Kardinal-Schulte-Haus": ("Kardinal-Schulte-Haus", None), "St. Josef": ("St. Josef", None), "St. Maria Königin": ("St. Maria Königin", 12), "Mediterana": ("Mediterana", None), "Eissporthalle Bergisch Gladbach": ("Eissporthalle", None),
    "Herz Jesu Kirche": ("Herz Jesu", None), "Andreaskirche": ("Andreaskirche", None)}
GUESS = dict(church=12, roof=4)
BY_HAND = {"Altes Rathaus", "Bergischer Löwe", "Villa Zanders", "St. Laurentius", "Gnadenkirche", "Alter Wasserturm"}  # drawn by landmarks.js
walks = shapely.union_all([r["g"] for r in layer("segments") if r["class"] == "pedestrian"]).buffer(11)
works = shapely.union_all([r["g"] for r in layer("land_use") if r["class"] in ("industrial", "works", "commercial", "railway")])
shapely.prepare(walks); shapely.prepare(works)
def use_of(kind, g, h):
    if kind == "roof": return 1
    if kind in ("garage", "garages", "shed") or g.area < 38: return 2
    if kind == "church": return 5
    if kind in ("industrial", "transportation", "warehouse") or (works.contains(g.centroid) and g.area > 350): return 4
    if kind in ("retail", "commercial") or walks.intersects(g): return 3
    return 0
# The surveyed buildings: every wall and roof as it is. File: tools/pack_lod2.py
LOD2, function = surveyed_near(); LOD2 = passages.open_up(lowered.lower([b for b in LOD2 if not (b[1] or "").startswith("53001")]))  # without the bridges, which levels.py looks after
NUMBERS = {f"{r['street']} {r['number']}": r["g"] for r in layer("addresses")}
FACADES = {k: v for f in sorted((Path(__file__).parents[2] / "facades").glob("*.json")) for k, v in json.loads(f.read_text()).items()}
PICTURED = [n for n in FACADES if n in NUMBERS and "tower" not in FACADES[n]]  # houses here with a written-out front, by address
TOWERS = [(n, shapely.Point(f["at"][:2])) for n, f in FACADES.items() if "tower" in f]; heads = {}  # highrises, all parts of them: the part that holds the middle draws the details
PICTURED_AT = shapely.STRtree([NUMBERS[n] for n in PICTURED]); NUMBERS_AT = shapely.STRtree(list(NUMBERS.values()))
WHOLE = {}  # building id -> address, for the lesser parts of a pictured house: they share its colours unless they have an address of their own
hands = [(LANDMARKS[name_of(r)][0], r["g"]) for r in layer("buildings") if name_of(r) in LANDMARKS and LANDMARKS[name_of(r)][0] in BY_HAND and r["g"].area > 50]
ROOFS = json.loads(p.read_text()) if (p := SRC / "aerial/roofs.json").exists() else {}  # roof colours seen from the air, [slopes, flat roofs], by the survey's id of the part or the building (tools/fetch_aerial.py)
houses, survey, rises, fronts, roofs = [], [], [], [], {}  # fronts: walls a shop can stand in
churches = [r["g"] for r in layer("buildings") if r["class"] == "church"]
def use_lod2(b, g, h):
    sort, code = map(int, (function.get(b[4] or b[0]) or b[1] or "0_0").split("_"))
    if sort == 51002 and code in (1250, 1251): return None  # a pylon, drawn by pylons.js
    if 51000 < sort < 51009 or (sort, code) == (51009, 9999): return 2  # silos, chimneys, tanks
    if code in (1610, 1611): return 1
    if code == 3041 or any(c.contains(g.centroid) for c in churches): return 5
    if code in (2460, 2461, 2463, 2465, 1310) or b[0] in lowered.LOWERED or g.area < 30 and h < 5: return 2
    if 2100 <= code < 2150 or not 1000 <= code < 2000 and works.contains(g.centroid) and g.area > 250: return 4
    if code in (1100, 1120, 1123, 1130, 1131, 2010, 2020, 2050, 2051, 2052, 2053, 2054, 2055, 2071, 2310) and h > 4 or (walks.intersects(g) and h > 4): return 3
    return 0
# Building age: the census counts the homes of each period in 100 m squares. A house gets a period drawn from its square, weighted by how well its shape fits.
CENSUS = json.load(open(SRC / "census-age.json")); cells = [c for c in CENSUS["cells"] if sum(c[2:])]
squares_at = shapely.STRtree([shapely.Point(c[0] - E0, N0 - c[1]) for c in cells])
PERIODS = [(0,), (1,), (2, 3), (4, 5), (6, 7, 8, 9)]  # before 1919, to 1949, to 1969, to 1989, later
def period(key, g, h, flat):
    c = cells[squares_at.nearest(g.centroid)][2:]; storeys = h / 3.1; tall = storeys > 5.5
    fit = [(.05 if tall else .1 if flat else 1), (.05 if tall else .15 if flat else 1), (2 if tall else 1), (4 if tall else 2 if flat else .8), (1.2 if tall else 2 if flat else .8)]
    share = [sum(c[i] for i in p) * f + 1e-3 for p, f in zip(PERIODS, fit)]; at = zlib.crc32(key.encode()) / 2 ** 32 * sum(share)
    for i, s in enumerate(share):
        if at < s: return i + 1
        at -= s
    return 5
# The survey leaves the side between two parts of a house open. Where the other part is lower, or not there, that side needs a wall.
TOPS = [np.array(f[1]).reshape(-1, 3) / 100 for b in LOD2 for f in b[5] if f[0] == 1 and len(f[1]) >= 9]
tops = shapely.STRtree([shapely.Polygon(t[:, :2]) for t in TOPS])
PLANES = [np.linalg.lstsq(np.c_[t[:, :2] - t[0, :2], np.ones(len(t))], t[:, 2], rcond=None)[0] for t in TOPS]
def exposed(ring, foot):
    q = np.array(ring).reshape(-1, 3) / 100; a = q[0, :2]; b = q[np.argmax(np.hypot(*(q[:, :2] - a).T)), :2]; l = math.dist(a, b); low, high = q[:, 2].min(), q[:, 2].max()
    if l < .3 or high - low < .3: return False
    n = np.array([b[1] - a[1], a[0] - b[0]]) / l * .25; n *= -1 if foot.contains(shapely.Point((a + b) / 2 + n)) else 1
    side = shapely.LineString([a, b]); s = [a + (b - a) * k + n for k in (.15, .5, .85)]; bare = 0
    for p in s:
        roof = max((PLANES[i] @ [*(p - TOPS[i][0, :2]), 1] for i in tops.query(shapely.Point(p), predicate="within")), default=-99)
        face = shapely.Polygon([(side.project(shapely.Point(v[:2])), v[2]) for v in q]).buffer(0); d = side.project(shapely.Point(p)); cut = face.intersection(shapely.LineString([(d, low - 1), (d, high + 1)]))
        bare += not cut.is_empty and cut.bounds[3] - max(roof, cut.bounds[1]) > .4
    return bare > 0
def footprint(b):
    ground = [np.array(f[1]).reshape(-1, 3) / 100 for f in b[5] if f[0] == 2]
    return ground, shapely.union_all([shapely.make_valid(shapely.Polygon(p[:, :2])) for p in ground if len(p) > 3]) if ground else shapely.Polygon()
def pictured(foot):
    k = PICTURED_AT.query(foot.buffer(.5), predicate="contains") if foot.area > 40 else []; return PICTURED[min(k)] if len(k) else None
for b in LOD2:
    if b[4] and (n := pictured(footprint(b)[1])): WHOLE.setdefault(b[4], n)
ages, closed, rims, pylons, blocks, parts_of_houses = {}, 0, [], [], [], []  # rims: every edge of every roof: which house, which roof, which edge, its two ends; blocks: every house as a box with a ridge, for the view from afar
# Rows and pairs: houses that share a wall and have the same size were built together. They get one period and one style.
def rows():
    whole = {}
    for b in LOD2:
        ground, foot = footprint(b)
        if not foot.is_empty and foot.area > 5: w = whole.setdefault(str(b[4] or b[0]), [[], 1e9, -1e9]); w[0].append(foot); w[1] = min(w[1], ground[0][:, 2].min()); w[2] = max(w[2], max(max(f[1][2::3]) for f in b[5]) / 100)
    keys = [k for k, w in whole.items() if w[2] - w[1] > 4.5]; shapes = [shapely.union_all(whole[k][0]) for k in keys]; high = [whole[k][2] - whole[k][1] for k in keys]
    keep = [i for i, s in enumerate(shapes) if 35 < s.area < 400]; tree = shapely.STRtree([shapes[i] for i in keep]); head = {i: i for i in keep}
    def top(i):
        while head[i] != i: i = head[i]
        return i
    for a, i in enumerate(keep):
        for j in (keep[c] for c in tree.query(shapes[i].buffer(.2), predicate="intersects") if c > a):
            if abs(high[i] - high[j]) < .9 and .6 < shapes[i].area / shapes[j].area < 1.67 and shapes[i].buffer(.2).intersection(shapes[j]).area > .2 * 3.5: a_, b_ = sorted((top(i), top(j)), key=lambda c: keys[c]); head[b_] = a_
    sizes = {}
    for i in keep: sizes.setdefault(top(i), []).append(i)
    return {keys[i]: (keys[h], shapes[h], high[h]) for h, m in sizes.items() if len(m) > 1 for i in m}
ROWS = rows(); rowed, covers, within_passage = 0, {}, []; footed = []  # footed: (outline, id of the house, place in houses.json)
for b in LOD2:
    ground, foot = footprint(b)
    if foot.is_empty or foot.area < (.05 if b[4] else 5) or not wide.contains(foot.centroid): continue  # a small part of a house stays, or the house has a hole
    low = ground[0][:, 2].min(); high = max(max(f[1][2::3]) for f in b[5]) / 100; use = use_lod2(b, foot, high - low)
    if use is None:
        if inside(*foot.centroid.coords[0]): pylons.append([round(foot.centroid.x, 1), round(foot.centroid.y, 1), round(float(low), 1), round(float(high - low), 1)])
        continue
    here = inside(*foot.centroid.coords[0]); pitched = any(np.ptp(np.array(f[1][2::3])) > 100 for f in b[5] if f[0] == 1); key = str(b[4] or b[0])
    if use != 1: survey.append(foot); rises.append(high - low)
    if high - low > 3.8 and foot.area > 30 and use in (0, 3, 4): fronts.append((foot,))
    mark = next((n for n, m in hands if m.intersection(foot).area > .5 * foot.area or (foot.area < 25 and m.distance(foot) < 1)), None) or pictured(foot) or (WHOLE[b[4]] + "~" if b[4] in WHOLE and not len(NUMBERS_AT.query(foot.buffer(.5), predicate="contains")) else None)
    if (mark or {b[0], key} & REPLACED) and fronts and fronts[-1][0] is foot: fronts.pop()  # drawn by hand, with its own signs
    if not mark:
        part = next((n for n, m in TOWERS if m.distance(foot) < 30 and high - low > 30), None)
        if part and use == 1: continue  # its balconies, which the survey has as closed boxes
        if part: mark = part + "*" if heads.setdefault(part, b[0]) != b[0] else part
        if part and fronts and fronts[-1][0] is foot: fronts.pop()
    row = ROWS.get(key); age = ages.setdefault(row[0] if row else key, period(row[0], row[1], row[2], not pitched) if row else period(key, foot, high - low, not pitched))
    if use != 1: parts_of_houses.append((foot, key, use, age, b[5], len(houses) if here and b[0] not in REPLACED else None))  # the last: its place in houses.json; for the gardens, neighbours too
    if not here: continue  # a neighbour in the next tile
    own, whole = (ROOFS.get(str(k)) or [0, 0] for k in (b[0], key)); colour = [a or c for a, c in zip(own, whole)]
    if any(colour): roofs[len(houses)] = colour
    if foot.area > 30 and high - low > 2.5 and use != 1:
        q = list(foot.minimum_rotated_rectangle.exterior.coords); (p0, p1), (r0, r1) = sorted(((q[i], q[i + 1]) for i in (0, 1)), key=lambda e: -math.dist(*e)); fill = min(1, foot.area / (math.dist(p0, p1) * math.dist(r0, r1))) ** .5
        eave = min(min(f[1][2::3]) for f in b[5] if f[0] == 1) / 100 if pitched else high; m = foot.centroid
        blocks += [round(m.x * 10), round(m.y * 10), round(math.dist(p0, p1) * fill * 10), round(math.dist(r0, r1) * fill * 10), round(math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 100), round(low * 10), round((max(eave, low + 1) - low) * 10), round((high - low) * 10), int((colour[0 if pitched else 1] or colour[0] or "#0")[1:], 16)]
    if {b[0], key} & REPLACED: continue  # the building, or the one it is a part of
    if use in (0, 3): footed.append((foot, key, len(houses)))
    spots, seen, faces, inner = [], {}, ([], [], []), []
    ox, oz, oy = round(ground[0][0, 0] * 10), round(ground[0][0, 1] * 10), round(low * 10)
    for kind, *rings in b[5]:
        if kind == 3:
            if use == 1 or len(rings[0]) < 9 or not exposed(rings[0], foot): continue
            kind = 0; closed += 1
        if kind == passages.WALL: inner.append((len(houses), len(faces[0]))); kind = 0  # no windows towards a passage
        if kind == passages.CEILING: kind = 2  # the game knows it by its height
        o = []
        for ring in rings:
            q = []
            for x, z, y in zip(ring[::3], ring[1::3], ring[2::3]):
                p = round(x / 10) - ox, round(z / 10) - oz, round(y / 10) - oy
                if p not in seen: seen[p] = len(seen); spots += p
                if not q or q[-1] != seen[p]: q.append(seen[p])
            if len(q) > 1 and q[0] == q[-1]: q.pop()
            if len(q) > 2: o.append(q)
        if o: faces[kind].append(o[0] if len(o) == 1 else o)
    for k, f in enumerate(faces[1]):
        ring = f[0] if isinstance(f[0], list) else f; at = [((ox + spots[3 * i]) / 10, (oz + spots[3 * i + 1]) / 10, (oy + spots[3 * i + 2]) / 10) for i in ring]
        rims += [(len(houses), k, i, len(ring), *a, *at[(i + 1) % len(at)]) for i, a in enumerate(at)]
    within_passage += inner; rowed += row is not None; covers[len(houses)] = zlib.crc32(row[0].encode()) % 996 + 1 if row else 0
    houses.append([use, ox, oz, oy, spots, *faces, zlib.crc32(key.encode()) % 997 + 1000 * age, mark or 0])
# A roof stands out over the wall only where nothing joins it: just outside such an edge there is no roof at its height.
def open_edges():
    if not rims: return {}
    r = np.array(rims); ids = r[:, :4].astype(int); a, b = r[:, 4:7], r[:, 7:10]; d = b - a; l = np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6); n = np.c_[d[:, 1], -d[:, 0]] / l[:, None]
    group = np.r_[0, np.cumsum((np.diff(ids[:, 0]) != 0) | (np.diff(ids[:, 1]) != 0))]; turn = np.bincount(group, a[:, 0] * b[:, 1] - b[:, 0] * a[:, 1]); n *= np.where(turn[group] > 0, 1, -1)[:, None]  # outward
    A = np.array([p[:2] for p in PLANES]); C = np.array([p[2] for p in PLANES]); O = np.array([t[0, :2] for t in TOPS]); bare = np.zeros(len(r), int)
    for k in (.2, .5, .8):
        high = np.full(len(r), -99.)
        for out in (.12, .4):
            p = a[:, :2] + d[:, :2] * k + n * out; q, t = tops.query(shapely.points(p), predicate="within"); np.maximum.at(high, q, ((p[q] - O[t]) * A[t]).sum(1) + C[t])
        bare += high < a[:, 2] + d[:, 2] * k - .55
    masks = {}
    for (h, k, i, _), on in zip(ids.tolist(), (bare >= 2) & (l > .25)): masks[h, k] = masks.get((h, k), 0) | int(on) << i
    return masks
for (h, k), m in open_edges().items():
    if len(houses[h]) < 11: houses[h].append([0] * len(houses[h][6]))
    houses[h][10][k] = m if m < 2 ** 31 else 0
# How high a neighbour covers a wall, in tenths of a metre above the foot of the house: its roof 40 cm and 2 m outside the wall. No window can be there.
def covered():
    asks, whose = [], []
    for h, house in enumerate(houses):
        house += [[0] * len(house[6])] * (len(house) < 11) + [covers[h], [0] * len(house[5])]; ox, oz, oy, s = *house[1:4], house[4]
        for k, f in enumerate(house[5]):
            q = np.array([s[3 * i:3 * i + 3] for i in (f[0] if isinstance(f[0], list) else f)], float); c = np.roll(q, -1, 0)
            n = np.array([((q[:, 2] - c[:, 2]) * (q[:, 1] + c[:, 1])).sum(), ((q[:, 0] - c[:, 0]) * (q[:, 2] + c[:, 2])).sum()]); l = np.hypot(*n)
            if l < 10: continue
            n /= l; t = np.array([n[1], -n[0]]); d = q[:, :2] @ t; o = q[0, :2] + [ox, oz]
            for u in (.25, .5, .75):
                for out in (4, 20): asks.append((o + t * (d.min() + np.ptp(d) * u - d[0]) + n * out) / 10); whose.append((h, k, u, oy, q[:, 2].min()))
    if not asks: return
    A = np.array([p[:2] for p in PLANES]); C = np.array([p[2] for p in PLANES]); O = np.array([t[0, :2] for t in TOPS]); p = np.array(asks); high = np.full(len(p), -99.)
    q, t = tops.query(shapely.points(p), predicate="within"); np.maximum.at(high, q, ((p[q] - O[t]) * A[t]).sum(1) + C[t]); high = high.reshape(-1, 2).max(1).reshape(-1, 3)
    for (h, k, _, oy, foot), v in zip(whose[::6], np.median(high, 1)): houses[h][12][k] = max(0, round(v * 10 - oy)) if v * 10 - oy > foot + 5 else 0
covered()
for h, k in within_passage: houses[h][12][k] = 999
print("in rows", rowed, "walls behind a neighbour", sum(v > 0 for h in houses for v in h[12]), "of", sum(len(h[5]) for h in houses))
print("roof edges", len(rims), "open to the air", sum(bin(m).count("1") for h in houses for m in h[10]))
print("periods", {k: sum(h[8] // 1000 == k and h[0] == 0 for h in houses) for k in range(1, 6)})
print("open sides closed with a wall", closed)
print("surveyed buildings", len(houses), {u: sum(h[0] == u for h in houses) for u in range(7)})
dump("facades.json", {n: {k: v for k, v in FACADES[n].items() if k != "source"} for n in PICTURED + [n for n in heads if any(n in h[9:] or n + "*" in h[9:] for h in houses)]})
dump("houses.json", houses)
dump("roofs.json", roofs)  # by place in houses.json; without an entry the game makes one up
# House numbers: every address stands on its house or, where the survey splits a house into parts, on one of them; the part with the door needs it, and nobody knows which that is.
def house_numbers():
    whole = {}
    for f, k, n in footed:
        for i in np.sort(NUMBERS_AT.query(f.buffer(.6), predicate="contains")): whole.setdefault(k, []).append((f.distance(at_[i]), said[i]))
    return {n: min(whole[k])[1] for f, k, n in footed if k in whole}
said, at_ = [n.rsplit(" ", 1)[-1] for n in NUMBERS], list(NUMBERS.values())
numbers = house_numbers(); print("house numbers", len(numbers)); dump("numbers.json", numbers)
surveyed = shapely.STRtree(survey)
def is_surveyed(g):
    k = surveyed.query(g, predicate="intersects"); return len(k) and shapely.union_all([survey[i] for i in k]).intersection(g).area > .25 * g.area
def roof_boxes(g):
    """Rectangles that together cover most of a house: each carries its own pitched roof."""
    rect = g.minimum_rotated_rectangle
    if g.area / rect.area > .8: return [list(rect.exterior.coords)[:4]] if min(math.dist(*rect.exterior.coords[i:i + 2]) for i in (0, 1)) < 17 else []
    q = list(rect.exterior.coords); a = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])
    if math.dist(q[0], q[1]) < math.dist(q[1], q[2]): a += math.pi / 2
    r = shapely.affinity.rotate(g, -a, origin=(0, 0), use_radians=True); x0, z0, x1, z1 = r.bounds; s = .5
    gx, gz = np.meshgrid(np.arange(x0 + s / 2, x1, s), np.arange(z0 + s / 2, z1, s)); open_ = shapely.contains_xy(r, gx, gz); left = open_.copy(); out = []
    for _ in range(4):
        best, high = (0, None), np.zeros(open_.shape[1], int)  # the largest free rectangle, row by row
        for j in range(open_.shape[0]):
            high = np.where(open_[j], high + 1, 0)
            for i in range(len(high)):
                if not high[i] or (i and high[i] == high[i - 1]): continue
                a0 = i
                while a0 and high[a0 - 1] >= high[i]: a0 -= 1
                b0 = i
                while b0 + 1 < len(high) and high[b0 + 1] >= high[i]: b0 += 1
                w, h = b0 - a0 + 1, high[i]
                if min(w, h) * s < 4 or min(w, h) * s > 17: continue
                gain = left[j - h + 1:j + 1, a0:b0 + 1].sum()
                if gain > best[0]: best = (gain, (a0, j - h + 1, w, h))
        if not best[1] or best[0] * s * s < 14: break
        i, j, w, h = best[1]; left[j:j + h, i:i + w] = False
        X, Z = x0 + i * s, z0 + j * s; out.append([shapely.affinity.rotate(shapely.Point(p), a, origin=(0, 0), use_radians=True).coords[0] for p in ((X, Z), (X + w * s, Z), (X + w * s, Z + h * s), (X, Z + h * s))])
    return out if left.sum() < .4 * np.count_nonzero(shapely.contains_xy(r, gx, gz)) else []
posts = []  # under the roofs of the station: x, z, foot, top
buildings, around, places, solids, stats = [], [], [], list(survey), dict(measured=0, floors=0, guessed=0, gable=0)
for r in layer("buildings"):
    here = inside(*r["g"].centroid.coords[0])
    if r["is_underground"] or not wide.contains(r["g"].centroid):
        continue
    name = name_of(r); mark = LANDMARKS.get(name)
    for g in getattr(r["g"], "geoms", [r["g"]]):
        if g.geom_type != "Polygon" or g.area < 8:
            continue
        g = shapely.orient_polygons(g.simplify(.35), exterior_cw=False)
        if g.is_empty or g.geom_type != "Polygon":
            continue
        kind = r["class"]
        if is_surveyed(g) or not any(s["record_id"] for s in r["sources"]): continue  # shapes guessed from satellite pictures are often market tents
        if r["height"]: h = r["height"]; stats["measured"] += 1
        elif r["num_floors"]: h = r["num_floors"] * 3 + (0 if r["roof_shape"] == "flat" else 1.5); stats["floors"] += 1
        else:
            h = (mark and mark[1]) or (GUESS[kind] if kind in ("church", "roof") else max(2.3, GUESSED[r["id"]]))
            stats["guessed"] += 1
        hung = False
        if kind == "roof" and (line := next((l for l in LINES if l["shelter"].intersects(g)), None)):  # a roof over a platform leaves room for people and hangs on posts
            hung = True; q = np.array(g.exterior.coords)[:-1]; low = line["ground"](*q.T); floor = float(np.interp(line["main"].line.project(g.centroid), line["main"].s, line["main"].y)) + HIGH if any(s["shape"].distance(g) < .5 for s in line["stops"]) else low.mean() + .1
            h = max(h, floor + 3.1 - (low.min() + low.max()) / 2); c = np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; e = c[1] - c[0], c[2] - c[1]; long = max(e, key=lambda v: np.hypot(*v)); n = max(2, round(np.hypot(*long) / 7)); mid = np.array(g.centroid.coords[0])
            posts += [(*(mid + long * t), floor, (low.min() + low.max()) / 2 + h - .3) for t in (np.arange(n) + .5) / n - .5]
        ring = list(g.exterior.coords)[:-1]
        rect = g.minimum_rotated_rectangle
        use = 1 if kind == "roof" and hung else 6 if mark and mark[0] in BY_HAND and g.area > 50 else use_of(kind, g, h)
        gable = roof_boxes(g) if 42 < g.area < 800 and h > 4 and r["roof_shape"] != "flat" and kind not in ("industrial", "retail", "roof", "transportation") and use not in (1, 2, 4, 6) else []
        stats["gable"] += bool(gable)
        pts = lambda c: [round(v * 10) for p in c for v in p]
        b = [pts(ring), round(h, 1), [v for q in gable for v in pts(q)] or 0, use]
        holes = [pts(list(i.coords)[:-1]) for i in g.interiors if shapely.Polygon(i).area > 20]
        if holes: b.append(holes)
        around.append(b)
        if here: buildings.append(b)
        if kind != "roof": solids.append(g)
    if mark and here:
        c = r["g"].centroid
        places.append(dict(name=mark[0], x=round(c.x), z=round(c.y), h=round(max([rises[i] for i in surveyed.query(r["g"], predicate="intersects") if survey[i].intersection(r["g"]).area > .5 * survey[i].area], default=known_height(r) or mark[1] or GUESSED[r["id"]])), size=r["g"].area))
places += [dict(name=s["name"], x=round(place(s, s["middle"])[0]), z=round(place(s, s["middle"])[1]), h=s["height"], size=3000) for s in SITES if "middle" in s and inside(*s["at"][:2])]  # a site without a middle, such as a home, gets no sign and no name on the map
print("buildings only the map has", len(buildings), stats, "landmarks", len(places))
dump("buildings.json", buildings)
