"""Streets on another level than the ground: bridges and road tunnels, found in the map and put at their height by rule.

Which stretch is a bridge or a tunnel is in the map. How high it lies is not. The heights of a deck come from the building survey, which holds bridges as solids of
their own (function 53001); a bridge that it lacks, and the floor of a tunnel, runs straight from one end to the other, where the ground, from which the survey has
taken the bridges away, is at the height of the street. A `Level` is what hangs together: its lines with their heights, and its shape seen from above."""
import json
import math
import numpy as np
import shapely
from collections import defaultdict
from scipy.ndimage import gaussian_filter1d
from shapely.ops import substring

SIDEWALK, HEADROOM, FOOTWAY = 2.0, 4.6, 2.7  # metres; the last two are the height of a tunnel for cars and for people
STEPPED = .62  # how steep steps may be
STEEP = {0: .07, 1: .12, 2: .07, 3: STEPPED, "rail": .03}  # rise per metre that a street of each kind may have between the deck and the ground
RISE, LONGEST = 3.0, 16  # over how many metres a level grows out of the ground, and how far from the bridge it may begin
flat = lambda l, w: l.buffer(w, cap_style="flat", join_style="round", quad_segs=4)
parts = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "LineString" and p.length > .05]
key = lambda c: (round(c[0], 1), round(c[1], 1))


class Way:
    """A street, path or track, or a stretch of one. kind: 0 street, 1 path, 2 pedestrian street, 3 steps, "rail"."""
    def __init__(self, line, w, kind, side, name="", cls="", more=()): self.line, self.w, self.kind, self.side, self.name, self.cls, self.more = line, w, kind, side, name, cls, more
    deep = False  # in a tunnel or in the cutting before it, where walls stand close to the street
    def part(self, a, b): p = Way(substring(self.line, a, b), self.w, self.kind, self.side, self.name, self.cls, self.more); p.deep = self.deep; return p
    @property
    def half(self): return self.w / 2 + (.6 if self.deep and self.side else SIDEWALK if self.side else .7 if self.kind == "rail" else .45)  # from the middle to the edge of the deck


def split(line, flags):
    """A line as (on the ground, on bridges, in tunnels). Flags hold for all of it or for the shares given in `between`."""
    marks = [(*(f["between"] or (0, 1)), v) for f in flags or [] for v in f["values"] or [] if v in ("is_bridge", "is_tunnel")]; out = {"is_bridge": [], "is_tunnel": [], None: []}
    cuts = sorted({0., 1., *(min(1, max(0, v)) for a, b, _ in marks for v in (a, b))})
    for a, b in zip(cuts, cuts[1:]):
        if (b - a) * line.length < .3: continue
        what = {v for p, q, v in marks if p <= (a + b) / 2 <= q}; what = "is_tunnel" if "is_tunnel" in what else "is_bridge" if what else None
        if out[what] and out[what][-1][1] == a: out[what][-1][1] = b
        else: out[what].append([a, b])
    return [[(a * line.length, b * line.length) for a, b in out[k]] for k in (None, "is_bridge", "is_tunnel")]


class Survey:
    """The bridges of the building survey: how high the top of the deck is at a point."""
    def __init__(self, buildings):
        self.faces, planes, self.solids = [], [], []
        for b in buildings:
            tops = [np.array(f[1]).reshape(-1, 3) / 100 for f in b[5] if f[0] == 1]; tops = [t for t in tops if len(t) > 3 and shapely.Polygon(t[:, :2]).area > .02]
            if not tops: continue
            self.solids.append(shapely.union_all([shapely.make_valid(shapely.Polygon(t[:, :2])).buffer(.02) for t in tops]).buffer(-.02))
            for t in tops: self.faces.append(shapely.Polygon(t[:, :2])); planes.append((t[0], np.linalg.lstsq(np.c_[t[:, :2] - t[0, :2], np.ones(len(t))], t[:, 2], rcond=None)[0]))
        self.planes, self.tree = planes, shapely.STRtree(self.faces); self.used = set(); self.at = shapely.STRtree(self.solids)
    def top(self, x, z):
        hit = self.tree.query(shapely.Point(x, z), predicate="within"); return max((float(self.planes[i][1] @ (x - self.planes[i][0][0], z - self.planes[i][0][1], 1)) for i in hit), default=np.nan)


def steady(s, y, rate):
    """Heights along a line without the survey's stray values: those that no street could reach from most of the others are left out and bridged."""
    y = y.copy(); known = np.flatnonzero(~np.isnan(y))
    while len(known) > 2:
        d = np.abs(y[known][:, None] - y[known]) > rate * np.abs(s[known][:, None] - s[known]) + .35; bad = d.sum(1)
        if not bad.max(): break
        known = np.delete(known, bad.argmax())
    return (np.interp(s, s[known], y[known]), len(known) / len(s)) if len(known) > 1 else (np.full(len(s), np.nan), 0)


class Line:
    """A way with heights: points every two metres or so, y above sea level, and how far it has grown out of the ground (0 to 1)."""
    def __init__(self, way, y, own, role): self.way, self.role = way, role; self.p, self.y, self.own = stations(way.line), np.asarray(y, float), np.asarray(own, float)


def stations(line, step=2.0):
    c = np.asarray(line.coords); n = np.hypot(*np.diff(c, axis=0).T); at = np.r_[0, np.cumsum(n)]; more = np.linspace(0, at[-1], max(2, math.ceil(at[-1] / step) + 1)); s = np.unique(np.round(np.r_[at, more], 3))
    s = s[np.r_[True, np.diff(s) > .05]]; s[-1] = at[-1]; return np.c_[np.interp(s, at, c[:, 0]), np.interp(s, at, c[:, 1])]


along = lambda p: np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]


class Level:
    def __init__(self, sort, lines, survey): self.sort, self.lines, self.caps, self.surveyed = sort, lines, [], survey
    def top(self, x, z):
        """Height of the level at a point, and how much of it is its own rather than the ground's: the nearest lines decide."""
        a = b = c = 0
        for l in self.lines:
            p, q = l.p[:-1], l.p[1:]; d = q - p; t = np.clip(((x - p[:, 0]) * d[:, 0] + (z - p[:, 1]) * d[:, 1]) / np.maximum((d * d).sum(1), 1e-9), 0, 1); r = (p[:, 0] + d[:, 0] * t - x) ** 2 + (p[:, 1] + d[:, 1] * t - z) ** 2; i = r.argmin(); w = 1 / (r[i] ** 2 + .01)
            a += w; b += w * (l.y[i] + (l.y[i + 1] - l.y[i]) * t[i]); c += w * (l.own[i] + (l.own[i + 1] - l.own[i]) * t[i])
        return b / a, c / a


def sides(line, at, off):
    """Points beside a line, `off` metres to one side, at some distances from its beginning."""
    c = np.array([line.interpolate(t).coords[0] for t in at]); u = np.array([line.interpolate(min(line.length, t + .5)).coords[0] for t in at]) - np.array([line.interpolate(max(0, t - .5)).coords[0] for t in at]); u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; return c + np.c_[-u[:, 1], u[:, 0]] * off


MOUTH = 8  # m


def cutting(line, half, ground):
    """How far from the mouth of a tunnel the street runs between walls: until the ground on one side is as high as the street. The map puts the mouth a few metres off, so the first ones do not count."""
    s = np.arange(0, line.length, 2.); y = ground(sides(line, s, 0)); depth = np.min([np.max([ground(sides(line, s, k * (half + o))) for o in (2, 3.5, 5)], axis=0) for k in (-1, 1)], axis=0) - y; flat_ = np.flatnonzero((depth < .5) & (s >= MOUTH))
    n = s[flat_[0]] if len(flat_) else s[-1]; return n if n > MOUTH else 0


def find(segments, survey, ground, blocked, area):
    """segments: (way, flags). ground(points) -> heights above sea level, bare. blocked(line) -> whether it runs through a house. Returns the levels and the ways that stay on the ground."""
    ways, up, down = [], [], []
    for way, flags in segments:
        on, over, under = split(way.line, flags); ways += [way.part(a, b) for a, b in on]; up += [way.part(a, b) for a, b in over]; down += [way.part(a, b) for a, b in under]
    for w in down: w.deep = True
    streets = shapely.STRtree([w.line for w in ways]); plain = list(ways)
    def over(line): return [p.coords[0] for i in streets.query(line, predicate="crosses") if plain[i].kind in (0, 2) for p in shapely.get_parts(plain[i].line.intersection(line)) if p.geom_type == "Point"]
    for solid in survey.solids:  # bridges that the map does not call so
        if any(w.line.intersection(solid).length > 1.5 for w in up): continue
        q = np.array(solid.minimum_rotated_rectangle.exterior.coords); long = max(math.dist(q[0], q[1]), math.dist(q[1], q[2])); best = []
        for i in streets.query(solid, predicate="intersects"):
            w = plain[i]; c = w.line.intersection(solid.buffer(.5))
            if c.geom_type != "LineString" or c.length < .6 * long: continue
            a, b = sorted(w.line.project(shapely.Point(c.coords[e])) for e in (0, -1)); g = ground([w.line.interpolate(t).coords[0] for t in (max(0, a - 4), (a + b) / 2, min(w.line.length, b + 4))]); mid = g[1]; dip = min(g[0], g[2]) - mid
            if dip > .5: best.append((dip, i, a, b))
        if best: _, i, a, b = max(best); w = plain[i]; up.append(w.part(a, b)); ways.remove(w); ways += [w.part(*t) for t in ((0, a), (b, w.line.length)) if t[1] - t[0] > .3]
    def beside(own):  # whether a way for feet runs along a street, on the same level
        w = max(own, key=lambda w: w.line.length); m = w.line.interpolate(.5, normalized=True)
        return all(o.kind in (1, 3) for o in own) and any(plain[i].kind == 0 and plain[i].line.distance(m) < plain[i].half + w.half + 2 and not plain[i].line.intersects(w.line) for i in streets.query(m, predicate="dwithin", distance=20))
    out = []
    for sort, list_ in (("bridge", up), ("tunnel", down)):
        # stretches that touch make one level
        near = shapely.STRtree([w.line for w in list_]); boss = list(range(len(list_)))
        def top(i):
            while boss[i] != i: i = boss[i]
            return i
        for i, w in enumerate(list_):
            for j in near.query(w.line, predicate="dwithin", distance=.3): boss[top(i)] = top(j)
        sets = defaultdict(list)
        for i, w in enumerate(list_): sets[top(i)].append(w)
        for own in sets.values():
            if not area.contains(shapely.union_all([w.line for w in own]).buffer(20)): ways += own if sort == "bridge" else []
            elif sort == "tunnel" and beside(own): pass  # the sidewalk of a street below a bridge
            elif (level := lift(sort, own, ways, survey, ground, blocked, over)): out.append(level)
            elif sort == "bridge": ways += own  # too low to be anything but a street over a pipe
    return out, ways


def lift(sort, own, ways, survey, ground, blocked, over):
    ends = defaultdict(list)  # where stretches begin and end
    for k, w in enumerate(own):
        for e in (0, -1): ends[key(w.line.coords[e])].append((k, e))
    tree = shapely.STRtree([w.line for w in ways]); leaving = {}
    for c in ends:  # the streets that go on from there on the ground
        l = []
        for i in tree.query(shapely.Point(c).buffer(.3), predicate="intersects"):
            w = ways[i]
            if w.line.length < .5: continue
            for e in (0, -1):
                if math.dist(w.line.coords[e], c) < .3: l.append((i, e))
        leaving[c] = l
    outward = lambda i, e, s: ways[i].line.interpolate(min(s, ways[i].line.length) if e == 0 else max(0, ways[i].line.length - s))
    heights, share = [], []
    for w in own:
        p = stations(w.line); s = along(p); raw = np.array([survey.top(*q) for q in p]) if sort == "bridge" else np.full(len(p), np.nan); y, n = steady(s, raw, .12 if w.kind != 3 else STEPPED); heights.append(y); share.append(n if n > .3 else 0)
        if not share[-1]: heights[-1] = np.full(len(p), np.nan)
        elif w.kind == "rail": heights[-1] = np.polyval(np.polyfit(s, y, 1), s)  # rails do not bend within a bridge
    reach = np.r_[1.5:6.1, 8:LONGEST + 1:2]; beside = {c: [(ways[i].kind, ground([outward(i, e, q).coords[0] for q in reach])) for i, e in l] for c, l in leaving.items()}  # the ground from there on
    def miss(c, h):  # what is missing between a deck and the ground beside it, beyond what a slope makes up for; the smallest way first
        return min(((d := l - h)[(r := np.maximum(abs(d) - reach * STEEP[kind], 0)).argmin()] * (r.min() > 0) for kind, l in beside[c]), key=abs, default=np.nan)
    gaps = [[miss(key(w.line.coords[e]), h[e]) if len(ends[key(w.line.coords[e])]) == 1 and n else np.nan for e in (0, -1)] for w, h, n in zip(own, heights, share)]
    if any(share) and np.nanmin([99, *np.abs(gaps).ravel()]) > 1 and not np.isnan(gaps).all(): heights, share = [np.full(len(h), np.nan) for h in heights], [0] * len(own)  # the survey saw treetops instead of the deck: nothing leads up there
    for k, w in enumerate(own):  # where one end of a street lies wrong, the deck is turned there
        if share[k] and w.kind in (0, "rail") and np.nanmax([0, *np.abs(gaps[k])]) > .5: s = along(stations(w.line)); heights[k] = heights[k] + np.interp(s, [0, s[-1]], np.nan_to_num(gaps[k]))
    level = {}  # the height at every end
    for c, l in ends.items():
        seen = [heights[k][e] for k, e in l if not np.isnan(heights[k][e])]
        if seen: level[c] = float(np.mean(seen))
        elif (h := [float(np.interp(w.line.project(shapely.Point(c)), along(stations(w.line)), heights[k])) for k, w in enumerate(own) if share[k] and w.line.distance(shapely.Point(c)) < .3]): level[c] = h[0]  # it meets another one half way
        elif beside[c]: level[c] = float(np.median([g[:5] for _, g in beside[c]]))
    for _ in range(3):  # an end in the middle of another stretch, or one that leads nowhere
        for c, l in ends.items():
            if c in level: continue
            for k, w in enumerate(own):
                if all(k != j for j, _ in l) and not np.isnan(heights[k]).any() and w.line.distance(shapely.Point(c)) < .3: level[c] = float(np.interp(w.line.project(shapely.Point(c)), along(stations(w.line)), heights[k]))
        for k, w in enumerate(own):
            if not np.isnan(heights[k]).any(): continue
            a, b = (level.get(key(w.line.coords[e])) for e in (0, -1))
            if a is None and b is None: continue
            s = along(stations(w.line)); heights[k] = np.interp(s, [0, s[-1]], [b if a is None else a, a if b is None else b])
    for k, w in enumerate(own):
        if np.isnan(heights[k]).any(): heights[k] = ground(stations(w.line))
    if sort == "bridge" and not any(share) and (crossed := [c for w in own if w.kind != 3 for c in over(w.line)]) and max((y - ground(stations(w.line))).max() for w, y in zip(own, heights) if w.kind != 3) < 1.5 and any(w.kind == 3 for w in own):
        top = max(float(ground([c])[0]) for c in crossed) + HEADROOM + .7  # a footbridge with steps up to it: as high as a street below needs
        for k, w in enumerate(own):
            n = len(heights[k]); ends_at = [heights[k][e] if w.kind == 3 and len(ends[key(w.line.coords[e])]) < 2 else top for e in (0, -1)]; heights[k] = np.interp(np.linspace(0, 1, n), [0, 1], ends_at)
        level = {c: float(np.mean([heights[k][e] for k, e in l])) for c, l in ends.items()}
    below = np.concatenate([(y - ground(stations(w.line))) * (1 if sort == "bridge" else -1) for w, y in zip(own, heights)])
    if below.max() < (.5 if sort == "bridge" else 3.5): return None
    if sort == "tunnel" and sum(w.line.length for w in own if blocked(w.line)) > .5 * sum(w.line.length for w in own) and below.max() < 6: return None  # a way through a house
    if sort == "tunnel":  # it dips where the straight way would come out of the ground
        for k, w in enumerate(own):
            s = along(stations(w.line)); most = ground(stations(w.line)) - (HEADROOM if w.kind in (0, 2) else FOOTWAY) - 1; most[(s < 8) | (s > s[-1] - 8)] = 1e9
            heights[k] = np.minimum(heights[k], (most[:, None] + STEEP[w.kind] * np.abs(s[:, None] - s)).min(0))
    lines = [Line(w, y, np.ones(len(y)), "span") for w, y in zip(own, heights)]; taken = {}
    for c, l in leaving.items():  # up to the bridge the street leaves the ground, which slopes there already
        for i, e in l:
            w = ways[i]
            if sort == "tunnel" and w.kind in (0, 2) and (n := cutting(w.line if e == 0 else w.line.reverse(), w.w / 2, ground)):
                q = w.part(0, n) if e == 0 else w.part(w.line.length - n, w.line.length); q.deep = True; d = along(stations(q.line)); d = d if e == 0 else d[-1] - d; y = ground(stations(q.line)); y = np.where(d < MOUTH, np.minimum(y, y[d >= MOUTH][0 if e == 0 else -1]), y); y = gaussian_filter1d(y, 1.5, mode="nearest"); y += (level[c] - y[0 if e == 0 else -1]) * np.clip(1 - d / 10, 0, 1)
                lines.append(Line(q, y, np.clip((n - d) / RISE, 0, 1), "ramp")); taken.setdefault(i, [0, w.line.length]); taken[i][0 if e == 0 else 1] = n if e == 0 else w.line.length - n; continue
            most = min(LONGEST, w.line.length * (.45 if w.line.length > 8 else 1)); s = np.arange(min(RISE, most), most + .01, .5)
            g = ground([outward(i, e, q).coords[0] for q in s]); pitch = np.abs(g - level[c]) / s; good = np.flatnonzero(pitch <= STEEP[w.kind]); n = good[0] if len(good) else pitch.argmin(); n = min(len(s) - 1, n + (2 if len(good) else 0))
            if pitch[n] > max(.3, 2 * STEEP[w.kind]): continue  # it ends below, perhaps at a lift
            q = w.part(0, s[n]) if e == 0 else w.part(w.line.length - s[n], w.line.length); d = along(stations(q.line)); d = d if e == 0 else d[-1] - d; y = level[c] + (g[n] - level[c]) * d / s[n]
            lines.append(Line(q, y, np.clip((s[n] - d) / min(RISE, s[n]), 0, 1), "ramp")); taken.setdefault(i, [0, w.line.length]); taken[i][0 if e == 0 else 1] = s[n] if e == 0 else w.line.length - s[n]
    out = Level(sort, lines, max(share, default=0)); out.clearance = float(below.max())
    for i, (a, b) in taken.items():
        w = ways[i]; ways[i] = w.part(a, b)
        for at, cut, e in ((a, a > 0, 0), (b, b < w.line.length, 1)):  # the joints, across the street
            if not cut: continue
            p, q = (w.line.interpolate(max(0, at - .1)), w.line.interpolate(min(w.line.length, at + .1))); l = math.hypot(q.x - p.x, q.y - p.y); m = w.line.interpolate(at); n = (-(q.y - p.y) / l, (q.x - p.x) / l); h = w.half + .1; way = 1 if e == 0 else -1
            out.caps.append((m.x - n[0] * h, m.y - n[1] * h, m.x + n[0] * h, m.y + n[1] * h, -way * (q.x - p.x) / l, -way * (q.y - p.y) / l))  # and the direction in which the level lies
    return out


# For the whole city at once, before its tiles go their own ways (build_world.py calls it): a bridge can reach over the edge of a tile.
LEVELS, GROUND, SURVEYED, EDITS = [], [], [], {}  # levels; the ways that stay on the ground; outlines of the surveyed bridges; points of the ground's grid that change: (column, row) -> (height, how much of it)
WIDTH = dict(motorway=11, trunk=9, primary=9, secondary=8, tertiary=7, residential=6.2, unclassified=6.2, living_street=5.5,
             service=4.2, pedestrian=5, track=2.6, cycleway=2, footway=1.8, path=1.4, steps=2, bridleway=1.6, unknown=3)
DRIVE = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "pedestrian", "track"}
def oneway(r): return any(a["access_type"] == "denied" and not a["between"] and (w := a["when"] or {}).get("heading") == "backward" and not w.get("mode") for a in r["access_restrictions"] or [])


def prepare():
    from . import base
    from .relief import bare
    from fetch_osm import load, no_sidewalks, tags
    wide = json.loads(p.read_text()) if (p := base.SRC / "road-widths.json").exists() else {}  # what the map, the cadastre or the aerial photos say (tools/measure_roads.py)
    osm = load(base.SRC)  # the tags that Overture leaves out (tools/fetch_osm.py)
    segments = []; whole = lambda flags, what: any(what in (f["values"] or []) and not f["between"] for f in flags or [])
    for r in base.LAYERS["segments"][0]:
        for line in parts(r["g"]):
            if r["subtype"] == "road" and r["class"] in WIDTH:
                look = 2 if r["class"] in ("pedestrian", "living_street") else 3 if r["class"] == "steps" else 0 if r["class"] in DRIVE else 1; walk = r["class"] in ("primary", "secondary", "tertiary", "residential", "unclassified") and not no_sidewalks(tags(osm, r))
                segments.append((Way(line, 3 if r["subclass"] == "driveway" else 3.6 if r["class"] == "service" and any(v in ("is_bridge", "is_tunnel") for f in r["road_flags"] or [] for v in f["values"] or []) else wide.get(r["id"], WIDTH[r["class"]]), look, walk, base.name_of(r) or "", r["class"], (oneway(r), whole(r["road_flags"], "is_link"))), r["road_flags"]))
            elif r["subtype"] == "rail" and not whole(r["rail_flags"], "is_abandoned"): segments.append((Way(line, 3, "rail", False, "", "rail", (r["id"],)), r["rail_flags"]))
    buildings, at, _ = base.SURVEY; survey = Survey([b for b in buildings if (b[1] or "").startswith("53001")]); SURVEYED[:] = survey.solids
    def through_a_house(line):
        x, z = line.interpolate(.5, normalized=True).coords[0]; k = np.flatnonzero(np.hypot(at[:, 0] - x, at[:, 1] - z) < 80 + line.length / 2); feet = [shapely.Polygon(np.array(f[1]).reshape(-1, 3)[:, :2] / 100).buffer(0) for i in k if not (buildings[i][1] or "").startswith("53001") for f in buildings[i][5] if f[0] == 2 and len(f[1]) >= 12]
        return shapely.union_all(feet).intersection(line).length > .5 * line.length if feet else False
    land = shapely.union_all([shapely.box(i * base.TILE, j * base.TILE + base.OFF, (i + 1) * base.TILE, (j + 1) * base.TILE + base.OFF) for i, j in base.tiles_of()])
    LEVELS[:], GROUND[:] = find([s for s in segments if land.intersects(s[0].line)], survey, bare, through_a_house, land); reshape(base.STEP, bare)
    print("levels:", *[f"{v.sort} {' / '.join(sorted({l.way.name or l.way.cls for l in v.lines}))} {v.clearance:.1f} m {'surveyed' if v.surveyed else 'from the ground'}" for v in LEVELS], sep="\n  ")


def reshape(step, ground):
    """The points of the ground are `step` apart, too far for a wall. Below a bridge the points on and beside a street take the height of its middle, so that it is no ditch.
    Beside the cutting before a tunnel, which has walls of its own (decks.py), they take the height of the land behind the wall."""
    def nodes(shape):
        x0, z0, x1, z1 = shape.bounds; i, j = (v.ravel() for v in np.meshgrid(np.arange(math.ceil(x0 / step), math.floor(x1 / step) + 1), np.arange(math.ceil(z0 / step), math.floor(z1 / step) + 1))); k = shapely.contains_xy(shape, i * step, j * step); return i[k], j[k]
    streets = [w for w in GROUND if w.kind in (0, 2) and w.w >= 3.5]; tree = shapely.STRtree([w.line for w in streets])
    for v in LEVELS:
        own = shapely.union_all([flat(l.way.line, l.way.half) for l in v.lines if l.role == "span"]); ramps = [l for l in v.lines if l.role == "ramp"]
        if v.sort == "tunnel":
            for l in ramps:
                if not l.way.deep: continue
                line, h = l.way.line, l.way.half; i, j = nodes(flat(line, h + 1.8)); s = np.array([line.project(shapely.Point(a * step, b * step)) for a, b in zip(i, j)]); c = np.array([line.interpolate(t).coords[0] for t in s]); left = sides(line, s, 1.) - c; k = np.sign(((np.c_[i, j] * step - c) * left).sum(1)); k[k == 0] = 1
                there = np.array([np.median([ground(sides(line, [t], e * (h + o)))[0] for o in (2, 2.8, 3.6)]) for t, e in zip(s, k)]); y = np.interp(s, along(l.p), l.y); joint = s if l.own[0] < .5 else line.length - s; high = y + np.maximum(there - y, 0) * np.clip(joint / 15, 0, 1)
                EDITS.update({(int(a), int(b)): (float(q), 1.) for a, b, q in zip(i, j, high)})
            continue
        for l in ramps:  # where a street leaves the ground: the points around it as high as the street itself, or a car would jump
            w = l.way; e = -1 if l.own[0] > l.own[-1] else 0; end = shapely.Point(w.line.coords[e])
            if w.kind not in (0, 2) or w.w < 3.5: continue
            on, y = [*l.p], [*(l.y - .5 * l.own)]; past = [0.] * len(on)
            for o in (streets[i] for i in tree.query(end, predicate="dwithin", distance=.3)):
                if o.line.length < 3: continue
                s = np.arange(1, min(16, o.line.length), 1.); s = s if math.dist(o.line.coords[0], end.coords[0]) < .5 else o.line.length - s; q = sides(o.line, s, 0); on += [*q]; y += [*ground(q)]; past += [abs(v - s[0]) for v in s]
            i, j = nodes(shapely.MultiPoint(on).buffer(w.half + 3.5)); c = np.c_[i, j] * step; k = np.hypot(c[:, None, 0] - np.array(on)[:, 0], c[:, None, 1] - np.array(on)[:, 1]).argmin(1); y = np.array(y)[k]; share = np.clip((15 - np.array(past)[k]) / 8, 0, 1) * (np.abs(y - ground(c)) < 1.5)
            for a, b, q, f in zip(i, j, y, share):
                if f > 0: EDITS.setdefault((int(a), int(b)), (float(q), float(f)))
        spare = shapely.union_all([flat(l.way.line, l.way.half + 2) for l in ramps]); below = [m for m in (streets[i].line.intersection(own) for i in tree.query(own, predicate="intersects")) if not m.is_empty and v.top(*m.centroid.coords[0])[0] - ground(m.centroid.coords)[0] > 3]
        if not below: continue
        centre = shapely.union_all(below); i, j = nodes(centre.buffer(40)); p = np.c_[i, j] * step; best, height = np.full(len(p), 1.), np.zeros(len(p)); tight = shapely.contains_xy(own.buffer(4), *p.T)  # the bank carries the bridge there
        for w in (streets[i] for i in tree.query(centre, predicate="dwithin", distance=50)):
            for line in parts(w.line.intersection(centre.buffer(50))):
                if line.length < 2: continue
                s = np.arange(0, line.length + .5, 1.); c = sides(line, s, 0); y = gaussian_filter1d(np.median([ground(sides(line, s, o * w.half)) for o in (-.3, 0, .3)], axis=0), 2.5, mode="nearest"); d = np.hypot(p[:, None, 0] - c[:, 0], p[:, None, 1] - c[:, 1]); k = d.argmin(1); d = d.min(1) / (w.half + np.where(tight, 3, 3.5)); near = d < best; best[near] = d[near]; height[near] = y[k][near]
        use = (best < 1) & ~shapely.contains_xy(spare, *p.T); t = np.clip((40 - shapely.distance(centre, shapely.points(p))) / 12, 0, 1); EDITS.update({(int(a), int(b)): (float(q), float(e)) for a, b, q, e in zip(i[use], j[use], height[use], t[use])})
