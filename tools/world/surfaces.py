"""Everything flat, cut so that no two surfaces overlap: lowered carriageways, kerbs, dropped kerbs, sidewalks, paving, lawns.

Each surface is cut along the ground's own triangles, or larger squares where it is even, so that it lies on them without gaps. The carriageways of streets with
sidewalks lie lower than the ground, so the ground itself is cut open there. How high each surface lies, and the kerb stones
and gutters along the edge of the carriageway, are in web/src/streets.js."""
import mapbox_earcut as earcut
import math
import numpy as np
import shapely
from .base import STEP, X0, X1, Z0, Z1, area, inside
from .roadbed import CELL, FINE, N, banks
from .terrain import H

SIDEWALK, DROP = 2.0, 1.0  # metres: sidewalk with its kerb, how long a dropped kerb slopes
REACH = 3.2  # what is left between sidewalk and wall is paved when it is narrower than this
TILE = STEP * 20
YARD = ("curb_", "pebble", "basalt", "mulch")  # front yards (yards.py)
PAINT = ("mend", "worn", "seam", "line")  # these lie on others
HEM = .56  # metres of small stones behind the kerb
FLAT = .012  # where the ground is this close to a plane, one larger cell does instead of many triangles
REFINED = {((j - Z0 // STEP) * (H.shape[1] - 1) + i - X0 // STEP) * 2 for i, j in FINE if X0 <= i * STEP < X1 and Z0 <= j * STEP < Z1}  # by the number of their first triangle
parts = lambda g, least=0: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
union = lambda l: shapely.union_all(l) if len(l) else shapely.Polygon()
lines = lambda g: [p for p in shapely.get_parts(shapely.line_merge(g) if g.geom_type == "MultiLineString" else g) if p.geom_type == "LineString" and p.length > 0]


def carriageway(ways):
    """All streets with sidewalks as one shape, with rounded corners where they meet."""
    road = union([l.buffer(w / 2, quad_segs=6) for l, w, kind, side in ways if side])
    corners = [p for p in parts(road.buffer(5, quad_segs=5).buffer(-5, quad_segs=8).difference(road)) if p.area < 14]  # a larger one is the strip between two lanes
    road = union([road, *[p.buffer(.02) for p in corners]]).buffer(.3, quad_segs=2).buffer(-.3, quad_segs=2)  # no slits
    return shapely.make_valid(union([shapely.Polygon(p.exterior, [i for i in p.interiors if shapely.Polygon(i).area > 6]) for p in parts(road)]).simplify(.06))


def dropped(ways, road):
    """Where a driveway, a path or paving reaches the carriageway, the kerb goes down."""
    edge = road.boundary; shapely.prepare(edge); near = road.buffer(DROP).difference(road); out = []
    for l, w, kind, side in ways:
        if side or kind == 3 or not edge.intersects(l): continue
        for p in shapely.get_parts(l.intersection(edge)):
            if p.geom_type == "Point": out.append(l.intersection(p.buffer(3)).buffer(w / 2 + (.3 if kind == 0 else .1), cap_style="flat"))
    return union(out).intersection(near)


def bands(ways):
    """Red strips in the paving of the pedestrian streets, along both sides and across."""
    out = []
    for l, w, kind, side in ways:
        if kind != 2: continue
        out += [l.offset_curve(s * w / 2).buffer(.31, cap_style="flat") for s in (-1, 1)]
        for t in np.arange(3, l.length, 7.5):
            p, q = l.interpolate(max(0, t - .2)), l.interpolate(min(l.length, t + .2)); dx, dz = q.x - p.x, q.y - p.y; k = math.hypot(dx, dz) or 1
            x, z, nx, nz = (p.x + q.x) / 2, (p.y + q.y) / 2, -dz / k * w / 2, dx / k * w / 2
            out.append(shapely.LineString([(x - nx, z - nz), (x + nx, z + nz)]).buffer(.31, cap_style="flat"))
    return union(out)


class Pieces:
    """Small polygons as short numbers: corners in centimetres, each as the step from the one before."""
    def __init__(self): self.xz, self.n, self.triangles = [], [], 0
    def add(self, poly):
        try: poly = shapely.remove_repeated_points(poly, .006)
        except shapely.errors.GEOSException: return  # a splinter that has no width left
        rings = [np.asarray(q.coords)[:-1] for q in (poly.exterior, *poly.interiors)]; v = np.concatenate(rings)
        if len(v) < 3 or len(rings[0]) < 3: return
        self.xz.append(np.round(v * 100).astype(int)); e = np.roll(v, -1, 0) - v; f = np.roll(e, -1, 0); turn = e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]
        if len(rings) == 1 and ((turn > -1e-9).all() or (turn < 1e-9).all()): self.n.append(len(v)); self.triangles += len(v) - 2; return  # convex: a fan does
        i = earcut.triangulate_float64(v, np.cumsum([len(q) for q in rings]).astype(np.uint32)); self.n += [-len(v), len(i) // 3, *i.tolist()]; self.triangles += len(i) // 3
    def done(self): return dict(n=self.n, d=np.diff(np.concatenate(self.xz), axis=0, prepend=0).ravel().tolist() if self.xz else [])


def outline(road, drops, everywhere=False):
    """The edge of the carriageway, which is on its left, with a point wherever it crosses the ground's triangles, and which stretches are dropped.
    What lies in other tiles is left out unless it is wanted, so a line can end at the edge of the tile, which is always such a point."""
    n, d, low = [], [], []; shapely.prepare(drops); wider = shapely.STRtree(parts(drops.buffer(.01)))
    for poly in parts(shapely.orient_polygons(road)):
        for ring in (poly.exterior, *poly.interiors):
            pts = []
            c = np.asarray(ring.coords)
            sides = shapely.linestrings(np.stack([c[:-1], c[1:]], 1)); ends = {}  # where a dropped stretch begins or ends within a side
            for i, k in zip(*wider.query(sides, predicate="intersects")):
                for q in shapely.get_parts(sides[i].intersection(wider.geometries[k])):
                    if q.geom_type == "LineString": ends.setdefault(i, set()).update(math.dist(c[i], e) / sides[i].length for e in q.coords)
            for m, (a, b) in enumerate(zip(c[:-1], c[1:])):
                t = {0., *ends.get(m, ())}
                for u, v in ((a[0], b[0]), (a[1], b[1]), (a[0] + a[1], b[0] + b[1])):
                    if abs(v - u) > 1e-9: t |= {q for k in range(math.ceil(min(u, v) / CELL), math.floor(max(u, v) / CELL) + 1) for q in [(k * CELL - u) / (v - u)] if k % N == 0 or (math.floor((a[0] + (b[0] - a[0]) * q) / STEP), math.floor((a[1] + (b[1] - a[1]) * q) / STEP)) in FINE}
                t = sorted(q for q in t if 0 <= q < 1); t = [q for i, q in enumerate(t) if not i or (q - t[i - 1]) * math.dist(a, b) > .05]
                pts += [(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q) for q in t]
            whole = np.round(np.array([*pts, pts[0]]) * 100).astype(int); whole = whole[np.r_[True, (np.diff(whole, axis=0) != 0).any(1)]]; m = (whole[1:] + whole[:-1]) / 200; here = np.array([everywhere or inside(*q) for q in m])
            if not here.any(): continue
            if not here.all(): s = int(np.flatnonzero(~here)[0]); whole = np.concatenate([whole[s:-1], whole[:s + 1]]); here = np.roll(here, -s)  # begin outside, so that no stretch is cut in two
            ends = np.flatnonzero(np.diff(np.r_[0, here.astype(int), 0]))
            for a, b in zip(ends[::2], ends[1::2]):
                p = whole[a:b + 1]; m = (p[1:] + p[:-1]) / 200; o = np.diff(p, axis=0); k = np.hypot(*o.T)
                n.append(len(p)); d.append(p); low.append(shapely.contains_xy(drops, m[:, 0] + o[:, 1] / k * .1, m[:, 1] - o[:, 0] / k * .1))
    if not d: return dict(n=[], d=[], flip=[])
    flip = np.flatnonzero(np.diff(np.concatenate(low).astype(int), prepend=0))
    return dict(n=n, d=np.diff(np.concatenate(d), axis=0, prepend=0).ravel().tolist(), flip=np.diff(flip, prepend=0).tolist())


def grid(i, j, n, i1, j1):
    """Cells of a square of n steps, from the point (i, j) of the ground's grid, as large as the ground allows, with the ground's triangles that each covers."""
    if i >= i1 or j >= j1: return
    if i + n <= i1 and j + n <= j1:
        h = H[j:j + n + 1, i:i + n + 1]; u = np.arange(n + 1) - n / 2; k = (u * u).sum() * (n + 1); flat = h.mean() + (h * u).sum() / k * u + ((h.T * u).sum() / k * u)[:, None]
        x, z, s = X0 + i * STEP, Z0 + j * STEP, n * STEP; at = lambda a, b, c: ((j + b) * (H.shape[1] - 1) + i + a) * 2 + c
        cut_ = any((X0 // STEP + i + a, Z0 // STEP + j + b) in FINE for a in range(n) for b in range(n))
        if n == 1 and cut_: yield from finer(FINE[X0 // STEP + i, Z0 // STEP + j], x, z, 0, 0, N, [at(0, 0, 0), at(0, 0, 1)]); return
        if not cut_ and abs(h - flat).max() < FLAT: yield shapely.box(x, z, x + s, z + s), [at(a, b, c) for a in range(n) for b in range(n) for c in (0, 1)]; return
        if n == 1: yield shapely.Polygon(((x, z), (x + s, z), (x, z + s))), [at(0, 0, 0)]; yield shapely.Polygon(((x + s, z), (x + s, z + s), (x, z + s))), [at(0, 0, 1)]; return
    m = n // 2 if n % 2 == 0 else 1
    for b in range(0, n, m):
        for a in range(0, n, m): yield from grid(i + a, j + b, m, i1, j1)


def finer(h, x, z, i, j, n, own):
    """The parts of a square that roadbed.py has cut finer, again as large as they are flat."""
    p = h[j:j + n + 1, i:i + n + 1]; u = np.arange(n + 1) - n / 2; k = (u * u).sum() * (n + 1); flat = p.mean() + (p * u).sum() / k * u + ((p.T * u).sum() / k * u)[:, None]; a, b, s = x + i * CELL, z + j * CELL, n * CELL
    if abs(p - flat).max() < FLAT: yield shapely.box(a, b, a + s, b + s), own
    elif n == 1: yield shapely.Polygon(((a, b), (a + s, b), (a, b + s))), own; yield shapely.Polygon(((a + s, b), (a + s, b + s), (a, b + s))), own
    else:
        for q in (0, n // 2):
            for r in (0, n // 2): yield from finer(h, x, z, i + r, j + q, n // 2, own)


def tile(t):
    """One square of the city, everything in it cut along the ground's triangles."""
    out = {k: Pieces() for k in NAMES}; i, j = int(boxes[t].bounds[0] - X0) // STEP, int(boxes[t].bounds[1] - Z0) // STEP
    made = list(grid(i, j, TILE // STEP, H.shape[1] - 1, H.shape[0] - 1)); cells = np.array([c for c, _ in made], dtype=object); small = [k for k, (c, own) in enumerate(made) if len(own) == 2 and own[0] in REFINED]; tree = shapely.STRtree(cells); above, gone, flank, bare = shapely.Polygon(), [], [], []
    for name, shape in order:
        g = shape[t]
        if g.is_empty and (name != "street" or pits[t].is_empty and not small): continue
        for poly in parts(g if above.is_empty or name in PAINT else g.difference(above), .3 if name in ("grass", "town", "walk", "parking") else .02):
            for piece in parts(shapely.intersection(cells[tree.query(poly, predicate="intersects")], poly), .002): out[name].add(piece)
        if name not in PAINT: above = above.union(g)
        if name == "street":  # the ground around the carriageways
            g = g.union(pits[t]); hit = np.union1d(tree.query(g, predicate="intersects"), small).astype(int); gone = sorted({n for i in hit for n in made[i][1]})
            bare = parts(shapely.difference(cells[hit], g), .002)
    cover = above.buffer(-.02); shapely.prepare(cover)
    for piece in bare:  # what lies wholly below paving is not drawn
        if not cover.contains(piece): out["earth"].add(piece)
    for line in lines(flanks[t]):
        for piece in shapely.get_parts(shapely.intersection(cells[tree.query(line, predicate="intersects")], line)):
            if piece.geom_type == "LineString": c = np.round(np.asarray(piece.coords) * 100).astype(int); flank += np.concatenate([c[:-1], c[1:]], 1).tolist()
    return out, gone, flank


def cut(ways, road, layers, walls, houses, rails, drives, stubs, holes):
    """ways: (line, width, kind, has sidewalks). road: the carriageways with sidewalks (outline.py). layers: name -> shape; walk: sidewalks wider than usual, verge: green in and behind them. drives: paving in front of garages and the way to the street, as one shape that reaches onto the carriageway. stubs: where a street goes on as a bridge or into a tunnel, holes: where there is no ground there. Returns what areas.json holds."""
    global NAMES, order, boxes, flanks, pits
    way_down = union([stubs, holes]); road = road.difference(way_down); beside = union([road, layers["bays"]]); beside = beside.buffer(1.2, quad_segs=2).buffer(-1.2, quad_segs=2).intersection(layers["bays"].buffer(1.5)).difference(road).difference(walls).buffer(-.4, join_style="mitre").buffer(.41, join_style="mitre").difference(road)  # parking along the street, up to the carriageway
    ramp = beside.intersection(road.buffer(DROP)); drops = union([dropped([*ways, *[(l, 3, 1, 0) for l in layers["across"]]], road), drives.buffer(.15).intersection(road.buffer(DROP).difference(road))]); kind = lambda *k: union([l.buffer(w / 2, quad_segs=3) for l, w, k_, side in ways if k_ in k and not side])
    walk = union([union([union([road, beside]).buffer(SIDEWALK, quad_segs=3).simplify(.1), layers["walk"].difference(way_down)]).difference(layers["verge"]), layers["slabs"]]); walk = union(parts(shapely.set_precision(walk, .001))); lane, path = kind(0), union([kind(1), layers["sand"]]).difference(layers["town"]); paved = union([walk, lane]); filled = union([paved, houses.intersection(paved.buffer(REACH))])
    filled = union([p for p in parts(filled.buffer(REACH / 2, quad_segs=3).buffer(-REACH / 2 - .01, quad_segs=3).intersection(paved.buffer(REACH)).difference(union([paved, layers["grass"]])), .5) if p.distance(houses) < .1])
    built = union([walk, houses, drives]); filled = union([filled, *[h for p in parts(union([paved, filled, road, houses, path, drives, layers["town"], layers["parking"]])) for r in p.interiors if (h := shapely.Polygon(r)).area < 30 and h.distance(built) < .1]]).difference(union([layers["grass"], layers["water"]]))  # and leftovers with paving all around
    bank = banks(area.buffer(5)).intersection(union([walk, filled, path, layers["town"]])).difference(union([walls, road.buffer(.14), lane, houses])); drops = drops.difference(bank)
    hem = walk.intersection(road.buffer(HEM, quad_segs=3)).difference(union([walls, drops.buffer(.05)])); guide = layers["guide"].intersection(walk).difference(union([walls, road.buffer(.14)]))
    order = [("street", road), ("ramp", ramp), ("drop", drops), ("beside", beside), ("stair", kind(3)), ("bed", union([l.buffer(1.6) for l in rails])), ("band_", bands(ways)), ("zone", kind(2)), ("square", layers["square"]),
             ("guide", guide), ("bank", bank), ("hem", hem), ("setts_", union([walk.intersection(layers["stones"]), filled.intersection(layers["stones"])]).difference(union([lane, path, walls]))), ("walk", union([walk, filled.difference(union([lane, path]))]).difference(walls)), ("lane", lane), ("drive", drives.difference(walls)), ("path", path), *[(k, layers[k]) for k in YARD if k in layers], *[(k, layers[k]) for k in ("parking", "water", "grass", "town")]]  # what comes first lies on top
    drops = union([drops, ramp]); order += [(k, layers[k].intersection(road)) for k in PAINT[:-1]]; order.append(("line", layers["paint"].intersection(union([road, beside, layers["parking"], lane]).buffer(-.02))))
    boxes = np.array([shapely.box(x, z, x + TILE, z + TILE) for x in range(X0, X1, TILE) for z in range(Z0, Z1, TILE)], dtype=object); NAMES = [k for k, _ in order] + ["earth"]
    order = [(k, shapely.intersection(shapely.intersection(g.difference(holes if k in ("parking", "water", "grass", "town") else way_down), area), boxes)) for k, g in order]; pits = shapely.intersection(shapely.intersection(holes, area), boxes); flanks = shapely.intersection(shapely.union_all([drops.boundary]).difference(road.buffer(.02)).intersection(road.buffer(DROP - .03)), boxes)  # not along the back, which is level with the sidewalk
    done = [tile(t) for t in range(len(boxes))]
    out = {k: Pieces() for k in NAMES}
    for o, _, _ in done:
        for k, v in o.items(): out[k].xz += v.xz; out[k].n += v.n; out[k].triangles += v.triangles
    flank = np.array([f for _, _, l in done for f in l] or [[0] * 4]).reshape(-1, 2); edge = outline(road, drops)
    print("flat surfaces, triangles:", {k: v.triangles for k, v in out.items()}, "steps of kerb", sum(edge["n"]))
    return dict(cut=np.diff(sorted({g for _, l, _ in done for g in l}), prepend=0).tolist(), edge=edge, flank=np.diff(flank, axis=0, prepend=0).ravel().tolist(), **{k: v.done() for k, v in out.items()})
