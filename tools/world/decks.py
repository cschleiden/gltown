"""What the game needs of each level: its surfaces, edges, railings, supports, and for tunnels the ceiling and the mouths.

`shape` is a level seen from above. Its surfaces are cut like those of the ground (surfaces.py) and laid at the height of the level by web/src/levels.js, which draws the rest
as well. Where a level begins, and in the open cutting in front of a tunnel, the ground is taken away (`hole`)."""
import math
import numpy as np
import shapely
from shapely.ops import substring
from .levels import FOOTWAY, HEADROOM, along, flat, stations
from .markings import markings
from .railway import OWN
from .surfaces import Pieces, bands, carriageway, lines, outline, parts, union

CELL, CLEAR = 2.5, 1.95  # metres: how finely the surfaces are cut, and what a person needs to walk under something
room = lambda level: HEADROOM if any(l.way.kind in (0, 2) for l in level.lines) else FOOTWAY  # height of a tunnel


def thickness(level):
    wide = any(l.way.kind in (0, 2, "rail") for l in level.lines); long = max(l.way.line.length for l in level.lines if l.role == "span")
    return round(min(1.1, max(.3, .25 + min(long, 22) / 22)) * (1 if wide else .6), 2)


def shape_of(level, solids):
    caps = shapely.MultiPoint([((a + c) / 2, (b + d) / 2) for a, b, c, d, _, _ in level.caps]); g = [flat(l.way.line, l.way.half) for l in level.lines]
    ends = [(shapely.Point(l.way.line.coords[e]), l.way.half) for l in level.lines for e in (0, -1)]; ahead = union([shapely.Polygon(((a, b), (c, d), (c - ux * 9, d - uz * 9), (a - ux * 9, b - uz * 9))) for a, b, c, d, ux, uz in level.caps])
    g += [p.buffer(min(h, min(k for q, k in ends if q.distance(p) < .3)), quad_segs=5).difference(ahead) for p, h in ends if not len(level.caps) or p.distance(caps) > .5]  # round the corners between lines
    whole = union(g)
    if level.surveyed and any(l.way.kind in (0, 2) for l in level.lines):  # as wide as the survey says
        broad = union([flat(l.way.line, l.way.half + 4) for l in level.lines if l.role == "span"]); whole = union([whole, union([s for s in solids if s.intersects(whole)]).intersection(broad).simplify(.25)])
    whole = max(parts(whole.buffer(.05, join_style="mitre").buffer(-.05, join_style="mitre").simplify(.03)), key=lambda p: p.area)
    return shapely.Polygon(whole.exterior, [i for i in whole.interiors if shapely.Polygon(i).area > 2])


def runs(p, keep, least=1.):
    """The stretches of a line of points whose steps are to be kept."""
    out, now = [], []
    for i, k in enumerate(keep):
        if k: now = now or [p[i]]; now.append(p[i + 1])
        elif now: out.append(now); now = []
    if now: out.append(now)
    if len(out) > 1 and keep[0] and keep[-1] and np.allclose(p[0], p[-1]): out[0] = out.pop()[:-1] + out[0]
    return [r for r in map(np.array, out) if along(r)[-1] > least]


def deck(level, solids, lie, streets_below, others):
    """lie(points): the ground as it is drawn. streets_below(shape): whether something runs there, so that no pier can stand. others(shape): the carriageways on the ground there."""
    low = union([flat(substring(l.way.line, s[k[0]], s[k[-1]]), l.way.half + 1) for l in level.lines if l.role == "ramp" for s, k in [(along(l.p), np.flatnonzero(abs(l.y - lie(l.p)) < .3))] if len(k) > 1])
    shape = shape_of(level, solids); beside = others(shape).intersection(low); shape = max(parts(shape.difference(beside.buffer(.01))), key=lambda p: p.area); level.shape = shape; tunnel = level.sort == "tunnel"; thick = thickness(level); head = room(level); top = lambda q: np.array([max(level.top(*c)[0], -1e9) for c in q])
    cap = shapely.MultiLineString([((a, b), (c, d)) for a, b, c, d, _, _ in level.caps]).buffer(.12) if level.caps else shapely.Polygon()
    cap = cap.union(beside.buffer(.12))  # and where another street lies alongside
    # Surfaces
    ways = [(l.way.line, l.way.w, 0 if l.way.kind == "rail" else l.way.kind, l.way.side) for l in level.lines if l.way.kind != "rail"]; road = carriageway(ways).intersection(shape) if any(w[3] for w in ways) else shapely.Polygon()
    kind = lambda k: union([l.buffer(w / 2, quad_segs=3) for l, w, k_, side in ways if k_ == k and not side]); paint = markings([(l.way.line, l.way.w, l.way.cls, *l.way.more, l.way.name) for l in level.lines if l.way.side and l.role == "span"], [], [], [])[0] if not road.is_empty else shapely.Polygon()
    order = [("street", road), ("line", paint.intersection(road)), ("stair", kind(3)), ("bed", union([l.way.line.buffer(1.6) for l in level.lines if l.way.kind == "rail"])), ("band_", bands(ways)), ("zone", kind(2)), ("lane", kind(0)), ("path", kind(1)), ("walk", shape)]
    x0, z0, x1, z1 = shape.bounds; cells = np.array([shapely.box(x * CELL, z * CELL, x * CELL + CELL, z * CELL + CELL) for x in range(math.floor(x0 / CELL), math.ceil(x1 / CELL)) for z in range(math.floor(z0 / CELL), math.ceil(z1 / CELL))], dtype=object)
    cells = cells[shapely.intersects(cells, shape)]; out = {}; above = shapely.Polygon()
    def cover(g):
        p = Pieces()
        for piece in parts(shapely.intersection(cells, g), .002): p.add(piece)
        return p.done()
    for name, g in order:
        g = g.intersection(shape); out[name] = cover(g if name == "line" else g.difference(above)); above = above if name == "line" else union([above, g])
    flats = dict({k: v for k, v in out.items() if v["n"]}, edge=outline(road, shapely.Polygon(), True) if not road.is_empty else dict(n=[], d=[], flip=[]), flank=[])
    # The edge all around, but not where the street goes on
    rim, fence, holes, roofs, mouths, piers, walls = [], [], [], [], [], [], []; ring = [np.asarray(shapely.segmentize(r, CELL).coords) for r in (shapely.orient_polygons(shape).exterior, *shapely.orient_polygons(shape).interiors)]  # the level on the left
    def side(p): d = np.diff(p, axis=0); l = np.maximum(np.hypot(*d.T), 1e-6); m = (p[1:] + p[:-1]) / 2; return m, np.c_[d[:, 1], -d[:, 0]] / l[:, None]
    if tunnel:
        for l in level.lines:  # where the ground closes over it
            n = max(2, math.ceil(l.way.line.length / .5)); s = np.linspace(0, l.way.line.length, n + 1); q = np.array([l.way.line.interpolate(t).coords[0] for t in s]); shut = lie(q) > np.interp(s, along(l.p), l.y) + head + .35; shut = shut & (l.role == "span"); a = 0
            while a <= n:
                b = a
                while b < n and shut[b + 1] == shut[a]: b += 1
                g = flat(substring(l.way.line, s[a], s[min(n, b + 1)]), l.way.half + .02) if s[min(n, b + 1)] > s[a] else shapely.Polygon()
                (roofs if shut[a] else holes).append(g)
                for e, i in ((-1, a), (1, min(n, b + 1))):
                    if shut[a] and (0 < i < n or l.role == "span") and not (i in (0, n) and any(m is not l and m.role == "span" and m.way.line.distance(shapely.Point(q[i])) < .3 for m in level.lines)):
                        u = (q[min(n, i + 1)] - q[max(0, i - 1)]); u = u / np.hypot(*u); mouths.append([*q[i], *(u * e), l.way.half])
                a = b + 1
        hole, roof = union(holes).intersection(shape.buffer(.02)).difference(union(roofs)), union(roofs).intersection(shape)
    else:
        for l in level.lines:
            if l.role != "ramp": continue
            low = l.y - lie(l.p) < .3; k = np.flatnonzero(low)
            if len(k): s = along(l.p); g = substring(l.way.line, s[k[0]], s[k[-1]]); holes.append(flat(g, l.way.half) if g.geom_type == "LineString" and g.length > .1 else shapely.Polygon())
        hole, roof = union(holes).intersection(shape), shapely.Polygon()
        for l in level.lines:  # piers, clear of what runs below
            n = math.ceil(l.way.line.length / 20) - 1
            if l.role != "span" or n < 1 or any(m is not l and m.role == "span" and m.way.half > l.way.half and flat(m.way.line, m.way.half + 1).intersection(l.way.line).length > .5 * l.way.line.length for m in level.lines): continue
            for t in l.way.line.length * np.arange(1, n + 1) / (n + 1):
                for off in (0, 2, -2, 4, -4, 6, -6):
                    s = t + off; q, r = l.way.line.interpolate(s), l.way.line.interpolate(s + .2); u = np.array([r.x - q.x, r.y - q.y]) / .2; h = l.way.half * .6 if l.way.kind != 1 else .3; foot = shapely.LineString([(q.x - u[1] * h, q.y + u[0] * h), (q.x + u[1] * h, q.y - u[0] * h)]).buffer(1.2)
                    if 3 < s < l.way.line.length - 3 and not streets_below(foot) and np.interp(s, along(l.p), l.y) - thick - lie([(q.x, q.y)])[0] > 1.5: piers.append([q.x, q.y, *u, h]); break
    for p in ring:
        m, out_ = side(p); free = ~shapely.contains_xy(cap, *m.T); rim += runs(p, free, .1); y, g = top(m), lie(m + out_ * .7); deep = (y - g > .5) if not tunnel else (g - y > 1) & ~shapely.contains_xy(roof.buffer(.1), *m.T)
        for i in range(1, len(deep) - 1): deep[i] |= deep[i - 1] and deep[i + 1]
        fence += runs(p, free & deep)
    if not tunnel:  # where it is too low to walk under
        x, z = np.meshgrid(np.arange(math.floor(x0), x1 + 1) + .5, np.arange(math.floor(z0), z1 + 1) + .5); q = np.c_[x.ravel(), z.ravel()]; q = q[shapely.contains_xy(shape.buffer(-.3), *q.T) & ~shapely.contains_xy(hole, *q.T)]; q = q[top(q) - thick - lie(q) < CLEAR] if len(q) else q
        low = union([shapely.box(a - .5, b - .5, a + .5, b + .5) for a, b in q]); walls = [np.asarray(w.coords) for w in lines(low.simplify(.6).boundary.difference(shape.boundary.buffer(1.1)))] if len(q) else []
    level.hole = hole; level.stub = union([flat(l.way.line, l.way.half + .02) for l in level.lines if l.role == "ramp"]).difference(beside)
    seams = [c for s in lines(road.boundary.intersection(beside.buffer(.05))) for a, b in zip(s.coords, s.coords[1:]) for c in [(*a, *b, 0, 0)] if math.dist(a, b) > .01] if not road.is_empty and not beside.is_empty else []
    cm = lambda l: [np.diff(np.round(np.asarray(p) * 100).astype(int), axis=0, prepend=0).ravel().tolist() for p in l]; num = lambda l, n=2: [[round(float(v), n) for v in p] for p in l]
    return dict(sort=level.sort, ground=lie.points, surveyed=round(level.surveyed, 2), thick=thick, head=head, lines=[dict(p=np.round(np.c_[l.p, l.y], 2).ravel().tolist(), own=np.round(l.own, 2).tolist(), street=l.way.kind in (0, 2)) for l in level.lines], shape=cm([shape.exterior.coords, *[i.coords for i in shape.interiors]]), hole=cm([p.exterior.coords for p in parts(hole, .05)]),
                caps=num([*level.caps, *seams]), flats=flats, under=cover(shape.difference(hole)) if not tunnel else None, roof=cover(roof) if tunnel else None, rim=cm(rim), fence=cm(fence), low=cm(walls), piers=num(piers), mouths=num(mouths), rails=cm([l.way.line.coords for l in level.lines if l.way.kind == "rail" and l.way.more[0] not in OWN]))
