"""White lines on the road, by the German rules, from what the map knows: lane lines, stop and give-way lines, crossings, arrows, parking bays.

From the map: crossings and their kind, signals and the way they face, one-way streets, which street has priority (by its class), parking spaces.
By rule: where lines start, stop and are solid, and arrows (from the turns that a junction has), and a painted 30 where a street with that limit leaves one with more priority. Not in the map, so not drawn: cycle lanes."""
import math
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import gaussian_filter1d
from shapely import LineString, Point, Polygon

RANK = dict(primary=4, secondary=3, tertiary=2, unclassified=1, residential=1)
THIN, WIDE = .12, .5  # metres: lane lines; stop and give-way lines
DASH, GAP = 3, 6
SOLID = 18  # a lane line is solid for this long before a stop line
BAY = dict(perpendicular=2.5, parallel=5.7, diagonal=2.8)
union = lambda l: shapely.union_all(l) if len(l) else Polygon()


class Strand:
    """A street from one end to the other as far as nothing about it changes, in the direction of the map."""
    def __init__(self, line, w, rank, oneway, link, name): self.line, self.w, self.rank, self.oneway, self.link, self.name = line, w, rank, oneway, link, name; self.length = line.length; self.ring = False
    def at(self, t):
        t = min(self.length, max(0, t)); p, q = self.line.interpolate(max(0, t - .6)), self.line.interpolate(min(self.length, t + .6)); k = math.dist((p.x, p.y), (q.x, q.y)) or 1; m = self.line.interpolate(t)
        return np.array([m.x, m.y]), np.array([(q.x - p.x) / k, (q.y - p.y) / k])
    def lanes(self): return 2 if not self.ring and self.rank >= 2 and not self.link and self.w >= 6 else 1


right = lambda d: np.array([-d[1], d[0]])  # x is east and z south
def quad(p, d, along, across, u0=0., v0=0.):  # a rectangle in the frame of a street: v along it, u to the right
    r = right(d); return Polygon([p + d * (v0 + v) + r * (u0 + u) for u, v in ((0, 0), (across, 0), (across, along), (0, along))])


def strands(streets):
    groups = {}
    for l, w, cls, oneway, link, name in streets:
        if cls in RANK: groups.setdefault((w, RANK[cls], oneway, link, name), []).append(l)
    out = [Strand(l, *key) for key, ls in groups.items() for l in shapely.get_parts(shapely.line_merge(shapely.MultiLineString(ls), directed=True)) if l.length > 1]
    rings = [g for g in shapely.get_parts(shapely.polygonize(list(shapely.get_parts(union([s.line for s in out]))))) if g.area < 3000 and 4 * math.pi * g.area / g.length ** 2 > .88]  # roundabouts: the map does not name them, nor always say that they are one-way
    for s in out: s.ring = any(s.line.difference(g.exterior.buffer(.3)).length < 1 for g in rings)
    for s in out:
        if s.ring: s.rank, s.oneway = 9, True
    return out


def junctions(all_):
    """Where streets meet: the point, and the arms with the direction away from it."""
    tree = shapely.STRtree([s.line for s in all_]); spots = []
    for i, s in enumerate(all_):
        for j in tree.query(s.line.buffer(.5)):
            if j == i: continue
            o = all_[j].line; spots += [Point(c) for c in (s.line.coords[0], s.line.coords[-1]) if o.distance(Point(c)) < .4]
            if j > i: spots += [p for p in shapely.get_parts(s.line.intersection(o)) if p.geom_type == "Point"]
    out = []
    for group in shapely.get_parts(union([p.buffer(.6, quad_segs=2) for p in spots])):
        c = group.centroid; arms = []
        for j in tree.query(c.buffer(1)):
            s = all_[j]
            if s.line.distance(c) > .9: continue
            t = s.line.project(c)
            for way in (1, -1):
                if (s.length - t if way > 0 else t) < 1.5: continue
                p, _ = s.at(t); q, _ = s.at(t + way * min(8, s.length - t if way > 0 else t)); k = math.dist(p, q) or 1; arms.append(dict(s=s, t=t, way=way, d=(q - p) / k))
        if len(arms) > 2: out.append(dict(p=np.array([c.x, c.y]), arms=arms))
    return out


def clear_of(a, others):
    """How far from a junction an arm is free of the carriageways of the others."""
    far = 0
    for b in others:
        cos = float(a["d"] @ b["d"]); sin = math.sqrt(max(0, 1 - cos * cos))
        if sin > .3: far = max(far, b["s"].w / 2 / sin + max(0, cos) * a["s"].w / 2 / sin)
    return min(far, 22)


def arrow(p, d, turns):
    """An arrow on the lane, 5 m long, its foot at p; turns: some of l, s, r."""
    r = right(d); put = lambda pts: [p + d * v + r * u for u, v in pts]; out = []
    if "s" in turns: out += [LineString(put([(0, 0), (0, 3.3)])).buffer(.075, cap_style="flat"), Polygon(put([(-.32, 3.2), (.32, 3.2), (0, 5)]))]
    for side, sign in (("l", -1), ("r", 1)):
        if side not in turns: continue
        v = 1.2 if "s" in turns else 2.2; out += [LineString(put([(0, 0), (0, v), (sign * .18, v + .6), (sign * .55, v + .95)])).buffer(.075, cap_style="flat", join_style="bevel"), Polygon(put([(sign * .3, v + 1.35), (sign * .62, v + .3), (sign * 1.2, v + 1.4)]))]
    return union(out)


def crossing_kind(tags):
    kind, marks = tags.get("crossing"), tags.get("crossing:markings")
    if kind == "traffic_signals": return "lights"
    if marks == "zebra" or kind in ("uncontrolled", "marked") and marks in (None, "yes"): return "zebra"
    return "plain"


def thirty(p, d):
    """The 30 on the carriageway, 2.4 m tall, to be read by who drives along d. p: its middle."""
    r = right(d); put = lambda pts, u0: LineString([p + d * v + r * (u + u0) for u, v in pts]); arc = lambda v0, a0, a1: [(.27 * math.cos(a), v0 + .56 * math.sin(a)) for a in np.linspace(a0, a1, 9)]
    three = put([*arc(.56, 2.6, -1.5), *arc(-.56, 1.5, -2.6)], -.45); zero = put([(.28 * math.cos(a), .58 * (1 if math.sin(a) > 0 else -1) * (abs(math.sin(a)) > .01) + .54 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)], .45)
    return union([g.buffer(.085, cap_style="flat") for g in (three, zero)])


def markings(streets, points, bays, spaces, calm=lambda x, z: False, kerb=None):
    """streets: (line, width, class, one way, link, name). points: (point, class, tags). bays: (shape, tags) of parking beside the street, spaces: (shape, tags) of single places. calm(x, z): does the map have a limit of 30 there? kerb(points, directions, far): how far the edge of the carriageway is (outline.py).
    Returns the painted shapes, the lines on which people cross, and the rules behind the paint for whoever puts up signs: a list of
    dict(kind, x, z, dx, dz, w, oneway, name): a point on the middle of the street, the way one drives there, and the width of the carriageway.
    Kinds: zebra, lights, plain (crossings), stop (a signal's stop line), yield, yield_ring (into a roundabout), priority (the arm that the others yield to), oneway (where one begins)."""
    all_ = strands(streets); tree = shapely.STRtree([s.line for s in all_]); paint, across, blank, crossings, stops = [], [], [], [], []; count = {}
    rules = []; rule = lambda kind, s, t, way: rules.append(dict(kind=kind, **dict(zip(("x", "z", "dx", "dz"), (round(float(v), 2) for v in (*s.at(t)[0], *(s.at(t)[1] * way))))), w=s.w, oneway=s.oneway, name=s.name))
    def sides(s, c, d):
        """How far the kerbs are on the left and on the right of who drives along d, at c; a junction or a pocket does not count."""
        half = s.w / 2; return [half if not kerb or (k := float(kerb(np.array([c]), np.array([right(d) * e]), half + 3)[0])) > half + 2.9 else k for e in (-1, 1)]
    def middle(s):
        """The line that is painted: halfway between the surveyed kerbs, at most .8 m from the map's line where cars drive by, and without its corners."""
        n = max(2, math.ceil(s.length * 2) + 1); t = np.linspace(0, s.length, n); p, d = (np.array(v) for v in zip(*[s.at(q) for q in t])); step = t[1]; r = np.c_[-d[:, 1], d[:, 0]]
        if kerb and not s.oneway:
            far = s.w / 2 + 3; a, b = kerb(p, -r, far), kerb(p, r, far); ok = (a < far - .1) & (b < far - .1) & (a + b < s.w + 2.5)
            if ok.any(): p = p + r * gaussian_filter1d(np.interp(t, t[ok], np.clip((b - a) / 2, -.8, .8)[ok]), 7 / step, mode="nearest")[:, None]
        soft = gaussian_filter1d(p, 3 / step, axis=0, mode="nearest"); k = np.clip(np.minimum(t, s.length - t) / 9, 0, 1)[:, None]; p = p * (1 - k) + soft * k  # the ends stay
        def part(a, b): q = np.unique(np.r_[a, t[(t > a) & (t < b)], b]); return LineString(np.c_[np.interp(q, t, p[:, 0]), np.interp(q, t, p[:, 1])]).simplify(.01)
        return part
    def add(kind, *shapes): paint.extend(shapes); count[kind] = count.get(kind, 0) + 1
    def street_at(p, reach):
        near = [(all_[i].line.distance(p), i) for i in tree.query(p.buffer(reach))]; near = [n for n in near if n[0] < reach]
        return all_[min(near)[1]] if near else None
    for p, cls, tags in points:
        if cls != "crossing" or not (s := street_at(p, 1.5)): continue
        t = s.line.project(p); c, d = s.at(t); kind = crossing_kind(tags); l, r = (k + .4 for k in sides(s, c, d)); across.append(LineString([c - right(d) * (l + 2), c + right(d) * (r + 2)]))
        crossings.append((s, t, kind)); rule(kind, s, t, 1)
        done = union([b for b in blank if b.distance(p) < 12])  # two lanes that run together share a crossing
        if kind == "zebra": add("zebra crossings", *[quad(c, d, 4, .5, u, -2).difference(done) for u in np.arange(-l + .15, r, 1)]); blank.append(quad(c, d, 6, l + r, -l, -3))
        elif kind == "lights": add("crossings with signals", *[quad(c, d, THIN, .5, u, v).difference(done) for v in (-2, 2 - THIN) for u in np.arange(-l, r, .75)]); blank.append(quad(c, d, 5, l + r, -l, -2.5))
    knots = junctions(all_); by = {}
    for k in knots:
        for a in k["arms"]: by.setdefault(id(a["s"]), []).append((a, k))
    signals = [(p, tags) for p, cls, tags in points if cls == "traffic_signals"]; lit = shapely.STRtree([p for p, _ in signals])
    # Stop lines at signals, a metre before the crossing or the street that comes.
    for p, tags in signals:
        s = street_at(p, 1.5)
        if not s or s.ring: continue
        t = s.line.project(p); facing = tags.get("traffic_signals:direction"); ways = [1] if s.oneway else [1] if facing == "forward" else [-1] if facing == "backward" else [1, -1]
        for way in ways:
            ahead = [v for a, _ in by.get(id(s), []) if (v := (a["t"] - t) * way) > -6]
            if not facing and not s.oneway and not (ahead and min(ahead) < 30) and not any(o is s and abs(u - t) < 15 for o, u, _ in crossings): continue
            at = t
            for _ in range(3):  # back from a crossing, then from the junction, then from a crossing before it
                for o, u, kind in crossings:
                    if o is s and -8 < (u - at) * way < 3.2: at = u - way * 3.2
                for a, k in by.get(id(s), []):
                    if a["way"] == -way and (free := clear_of(a, [b for b in k["arms"] if b["s"] is not s])) and -8 < (a["t"] - at) * way < free + .6: at = a["t"] - way * (free + .6)
            if not 0 < at < s.length or any(o is s and w == way and abs(u - at) < 12 for o, u, w in stops): continue
            stops.append((s, at, way))
    for s, at, way in stops:
        c, d = s.at(at); d = d * way; l, r = sides(s, c, d); rule("stop", s, at, way); add("stop lines", quad(c, d, WIDE, (l if s.oneway else -THIN) + r, -l if s.oneway else THIN, -WIDE))
        if not (s.oneway and s.lanes() == 2): continue
        turns = set()  # what the junction ahead offers
        for a, k in by.get(id(s), []):
            if not -1 < (a["t"] - at) * way < 32: continue
            for b in k["arms"]:
                if b["s"].oneway and b["way"] < 0 or b is a: continue
                x, y = float(b["d"] @ right(d)), float(b["d"] @ d); turns.add("s" if y > .75 else "r" if x > .4 and y > -.8 else "l" if x < -.4 and y > -.8 else "")
        turns.discard("")
        if not turns & {"l", "r"}: continue
        left, rest = turns & {"l", "s"} or {"r"}, turns & {"r", "s"} or {"l"}
        for back in (9, 27):
            if (at - way * back) * way < (0 if way > 0 else -s.length) + 2: continue
            c, e = s.at(at - way * back); e = e * way
            for u, what in ((-s.w / 4, left), (s.w / 4, rest)): add("arrows", arrow(c + right(e) * u, e, what))
    # Priority: the street of the higher class goes on, the others give way.
    cuts = {}
    for k in knots:
        top = max(a["s"].rank for a in k["arms"]); main = [a for a in k["arms"] if a["s"].rank == top]; through = len(main) == 2 and float(main[0]["d"] @ main[1]["d"]) < -.6
        giving = False
        for a in k["arms"]:
            if through and a["s"].rank == top: continue
            far = clear_of(a, main if through else [b for b in k["arms"] if b is not a]); cuts.setdefault(id(a["s"]), []).append((a["t"], a["t"] + a["way"] * (far + .8)))
            if not through or top < 2 or a["s"].oneway and a["way"] > 0 or not far or any(math.dist(k["p"], signals[i][0].coords[0]) < 28 for i in lit.query(Point(k["p"]).buffer(28))): continue
            s = a["s"]; at = a["t"] + a["way"] * (far + .25); way = -a["way"]
            for o, u, kind in crossings:
                if o is s and kind != "plain" and abs(u - at) < 3: at = u - way * 2.6
            if not 0 < at < s.length: continue
            c, d = s.at(at); d = d * way; l, r = sides(s, c, d); u0, u1 = (-l if s.oneway else .1), r; add("give-way lines", *[quad(c, d, WIDE, .5, u, -WIDE) for u in np.arange(u0, u1 - .3, .75)])
            stops.append((s, at, way)); rule("yield_ring" if top == 9 else "yield", s, at, way); giving = True
            if top < 9 and s.rank == 1 and not s.oneway and s.length > 40 and calm(*s.at(at - way * 14)[0]):  # where a zone begins, for who turns into it
                rules[-1]["calm"] = True; q, e = s.at(at - way * 11); e = -e * way; add("painted 30", thirty(q + right(e) * min(s.w / 4, 1.7), e))
        for a in main if giving and top < 9 else []:
            if not (a["s"].oneway and a["way"] > 0): rule("priority", a["s"], a["t"] + a["way"] * 12, -a["way"])
    for s in all_:
        if s.oneway and not s.ring: rule("oneway", s, min(6, s.length / 2), 1)
    # Lines between lanes: broken, solid before a stop.
    blanked = union(blank)
    for s in all_:
        if s.lanes() < 2: continue
        keep = s.line.difference(blanked)
        for t0, t1 in cuts.get(id(s), []):
            a, b = sorted((max(0, min(s.length, t0)), max(0, min(s.length, t1))))
            if b > a: keep = keep.difference(shapely.ops.substring(s.line, a, b).buffer(.3, cap_style="flat"))
        firm = [tuple(sorted((at, at - way * SOLID))) for o, at, way in stops if o is s]; painted = []
        t = 1.
        while t < s.length: painted.append((t, min(s.length, t + DASH))); t += DASH + GAP
        run = middle(s); lines = [run(max(0, a), min(s.length, b)) for a, b in painted + firm if b > 0 and a < s.length]
        g = shapely.unary_union([l for l in lines if l.length > .5]).intersection(keep.buffer(1.4, cap_style="flat")).difference(blanked); add("streets with lane lines", g.buffer(THIN / 2, cap_style="flat"))
    # Where two carriageways lie side by side without a strip between them: a solid line if they run against each other.
    lone = [i for i, s in enumerate(all_) if s.oneway and not s.ring]
    for i in lone:
        s = all_[i]; shut = [sorted(c) for c in cuts.get(id(s), [])]
        for j in tree.query(s.line.buffer(10)):
            if j <= i or j not in lone: continue
            o, runs = all_[j], [[]]
            for t in np.arange(0, s.length, 1.5):
                c, d = s.at(t); u = o.line.project(Point(c)); e, f = o.at(u); far = math.dist(c, e); against = float(d @ f)
                if 0 < u < o.length and abs(against) > .95 and 3 < far < (s.w + o.w) / 2 + .6 and not any(a < t < b for a, b in shut): runs[-1].append((*(c + e) / 2, against))
                elif runs[-1]: runs.append([])
            for run in runs:
                if len(run) < 5: continue
                l = LineString([q[:2] for q in run]).simplify(.05); l = l if run[0][2] < 0 else shapely.MultiLineString([shapely.ops.substring(l, a, min(l.length, a + DASH)) for a in np.arange(1, l.length - 1, DASH + GAP)])
                add("lines between carriageways", l.buffer(THIN / 2, cap_style="flat").difference(blanked))
    # Parking bays: single places where the map has them, otherwise the strip shared out.
    held = shapely.STRtree([g.centroid for g, _ in spaces])
    def sides(g):
        q = [np.array(c) for c in g.minimum_rotated_rectangle.exterior.coords[:4]]; a, b = (q[0], q[1], q[2], q[3]) if math.dist(q[0], q[1]) > math.dist(q[1], q[2]) else (q[1], q[2], q[3], q[0]), None; return a
    for g, tags in spaces:
        if g.geom_type != "Polygon" or not 6 < g.area < 40: continue
        a, b, c, e = sides(g); add("mapped parking places", LineString([a, b]).buffer(.05), LineString([c, e]).buffer(.05))
        if tags.get("parking_space") == "disabled": add("wheelchair signs", wheelchair((a + b + c + e) / 4, (b - a) / math.dist(a, b)))
    for g, tags in bays:
        kind = tags.get("orientation")
        if g.geom_type != "Polygon" or kind not in BAY or len(held.query(g, predicate="contains")): continue
        a, b, c, e = sides(g); l = math.dist(a, b); d = (b - a) / l; r = (e - a) / (math.dist(a, e) or 1); deep = math.dist(a, e); n = int(tags["capacity"]) if str(tags.get("capacity", "")).isdigit() and .7 < l / int(tags["capacity"] or 1) / BAY[kind] < 1.5 else max(1, round(l / BAY[kind])); lean = deep * .6 if kind == "diagonal" else 0
        add("parking strips", union([LineString([a + d * l * i / n, a + d * (l * i / n + lean) + r * deep]).buffer(.05) for i in range(n + 1)]).intersection(g.buffer(.06)))
    print("markings", count)
    return union(paint), across, rules


def wheelchair(p, d):
    r = right(d); put = lambda pts: [p + d * v + r * u for u, v in pts]; wheel = Point(*(p - d * .25 + r * .02)).buffer(.42)
    return union([wheel.difference(wheel.buffer(-.1)).difference(Polygon(put([(.05, -.1), (.6, -.1), (.6, .4), (.05, .4)]))), Point(*(p + d * .75 - r * .12)).buffer(.13), LineString(put([(-.1, .55), (-.05, -.05), (.3, -.05), (.45, -.55), (.6, -.5)])).buffer(.06), LineString(put([(-.08, .28), (.25, .28)])).buffer(.05)])
