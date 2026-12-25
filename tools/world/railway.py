"""The S-Bahn line through the whole city, worked out once before the tiles: where it runs, how high the rails lie, where it stops, which streets cross it.
rails.py cuts this into tiles. tools/lines.json names the lines: `station` is where one ends inside the city, `every` minutes a train leaves there.

The tracks come from the map. Their height is the surveyed ground, evened out; where the line runs over a bridge, the ground is the street below, so the height
of the deck counts (levels.py), and beside it goes on straight. Platforms, stops and level crossings come from the map, too. Made up: platform heights (96 cm above the rail, as in Köln), masts, the timetable."""
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import gaussian_filter1d, map_coordinates
from . import base
from .levels import LEVELS, along
from .relief import near

LINES, TRACKS, OWN = [], [], set()  # what learn() finds: the lines, every track of their network as (track, is it the line itself), and which tracks of the map that covers
RAIL = .36  # the top of the rail above the surveyed ground
STEP = 2.5  # metres between two points of a track
EDGE, HIGH = 1.65, .96  # from the middle of the track to the edge of a platform, and how high it is above the rail
BEYOND = 1000  # so far a line goes on beyond the city
DRIVEN = {"primary": 8.5, "secondary": 7.5, "tertiary": 7, "residential": 5.5, "unclassified": 5.5, "living_street": 5, "service": 3.6, "track": 2.6}
WALKED = {"footway": 1.8, "cycleway": 2, "path": 1.4}
flagged = lambda r, kind, what: [f["between"] or [0, 1] for f in r[kind] or [] if what in (f["values"] or [])]

class Ground:  # surveyed heights around the tracks, metre by metre
    def __init__(self, x0, x1, z0, z1): self.x0, self.x1, self.z0, self.z1 = x0, x1, z0, z1; self.h = near(x0, x1, z0, z1, 1)
    def __call__(self, x, z): return map_coordinates(self.h, [np.clip(np.asarray(z, float), self.z0, self.z1) - self.z0, np.clip(np.asarray(x, float), self.x0, self.x1) - self.x0], order=1)

class Track:
    """Points along the middle of a track, as far apart as STEP: x, z, y (top of the rail) and the direction."""
    def __init__(self, line, soft):
        n = max(2, round(line.length / STEP)); p = shapely.get_coordinates(line.interpolate(np.linspace(0, line.length, n + 1)))
        if soft: p = np.c_[gaussian_filter1d(p[:, 0], 3, mode="mirror"), gaussian_filter1d(p[:, 1], 3, mode="mirror")]; p[0], p[-1] = line.coords[0], line.coords[-1]  # the map has corners, a railway has none
        self.set(p)
    def set(self, p):
        self.p = p; self.s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; d = np.gradient(p, axis=0); self.d = d / np.hypot(*d.T)[:, None]; self.n = np.c_[-self.d[:, 1], self.d[:, 0]]; self.line = shapely.LineString(p)
    def at(self, s, off=0):
        x, z, y, dx, dz = (np.interp(s, self.s, v) for v in (*self.p.T, self.y, *self.d.T)); return x - dz * off, z + dx * off, y, math.atan2(dx, dz)

def heights(t, ground, bridges, platforms, crossings):
    g = np.stack([ground(*(t.p + t.n * o).T) for o in (-1.2, 0, 1.2)]).max(0); s = t.s; keep = np.ones(len(s), bool)
    for b in bridges: keep &= ~shapely.contains_xy(b.buffer(14), *t.p.T)
    for q in platforms:  # the survey mixes the platform into the track beside it, so the other side counts
        c = shapely.contains_xy(q.buffer(4), *t.p.T); side = min((-2.5, 2.5), key=lambda o: q.distance(shapely.MultiPoint(t.p[c] + t.n[c] * -o)) if c.any() else 0); g[c] = np.minimum(g, ground(*(t.p + t.n * side).T))[c]
    decks = [l for v in LEVELS for l in v.lines if l.way.kind == "rail" and l.way.line.distance(t.line) < 14]
    for l in decks: keep &= ~shapely.contains_xy(l.way.line.buffer(14), *t.p.T)
    for l in (l for l in decks if l.way.line.distance(t.line) < .5):  # the deck of a bridge
        span = shapely.LineString(l.p); c = np.flatnonzero(shapely.contains_xy(span.buffer(1.2, cap_style="flat"), *t.p.T)); g[c] = np.interp(shapely.line_locate_point(span, shapely.points(t.p[c])), along(l.p), l.y); keep[c] = True
    keep &= (t.p[:, 0] > ground.x0) & (t.p[:, 1] < ground.z1)
    y = gaussian_filter1d(np.interp(s, s[keep], g[keep]), 14 / STEP, mode="nearest") + RAIL
    for c in crossings:  # there the rails lie in the street
        k = s[np.argmin(np.hypot(*(t.p - c["at"]).T))]
        if t.line.distance(shapely.Point(c["at"])) < 9: w = np.clip((np.abs(s - k) - c["wide"] / 2 - 3) / 25, 0, 1); w = w * w * (3 - 2 * w); y = y * w + float(ground(*np.array([c["at"]]).T)[0]) * (1 - w)
    t.y = y

def learn():
    segments = [r for r in base.LAYERS["segments"][0]]; rail = [r for r in segments if r["subtype"] == "rail" and r["class"] == "standard_gauge" and r["g"].geom_type == "LineString"]
    platforms = [r for r in base.LAYERS["infra"][0] if r["class"] == "platform" and dict(r["source_tags"] or []).get("railway") == "platform" and r["g"].geom_type == "Polygon"]
    stations = [r for r in base.LAYERS["infra"][0] if r["class"] in ("railway_station", "railway_halt")]
    city = shapely.union_all([shapely.box(x0, z0, x1, z1) for x0, x1, z0, z1 in base.AREAS.values()]); name = lambda g: min(stations, key=lambda r: r["g"].distance(g))
    graph, edges = defaultdict(set), {}
    for r in rail:
        c = [tuple(p) for p in shapely.get_coordinates(r["g"]).round(2).tolist()]
        for a, b in zip(c, c[1:]):
            if a != b: graph[a].add(b); graph[b].add(a)
    for spec in json.loads((Path(__file__).parents[1] / "lines.json").read_text()):
        last = [r["g"] for r in platforms if base.name_of(name(r["g"])) == spec["station"] and name(r["g"])["g"].distance(r["g"]) < 150]; last = shapely.union_all(last)
        start = min((p for p in graph if len(graph[p]) == 1 and last.distance(shapely.Point(p)) < 30), key=lambda p: last.distance(shapely.LineString([p, *graph[p]])))
        far, back, todo = {start: 0}, {}, [(0, start)]  # the shortest way over the tracks out of the city
        while todo:
            d, p = heapq.heappop(todo)
            if d > far[p]: continue
            if city.distance(shapely.Point(p)) > BEYOND: break
            for q in graph[p]:
                if p in back and (p[0] - back[p][0]) * (q[0] - p[0]) + (p[1] - back[p][1]) * (q[1] - p[1]) <= 0: continue  # trains do not turn on the spot
                if (e := d + math.dist(p, q)) < far.get(q, 1e9): far[q] = e; back[q] = p; heapq.heappush(todo, (e, q))
        way = [p]
        while way[-1] in back: way.append(back[way[-1]])
        main = Track(shapely.LineString(way), True); used = {frozenset(e) for e in zip(way, way[1:])}; seen, todo = {start}, [start]
        while todo:
            for q in graph[todo.pop()] - seen: seen.add(q); todo.append(q)
        rest = {frozenset((a, b)) for a in seen for b in graph[a]} - used; ends = {p for p in seen if len(graph[p]) == 1}
        rest = shapely.line_merge(shapely.MultiLineString([sorted(e) for e in rest])); others = [Track(l, False) for l in shapely.get_parts(rest) if city.buffer(150).intersects(l)]
        net = shapely.union_all([t.line for t in (main, *others)]).intersection(city.buffer(300)); x0, z0, x1, z1 = net.bounds; g = Ground(max(int(x0), base.AREAS and min(a[0] for a in base.AREAS.values()) - 380), int(x1) + 30, int(z0) - 30, min(int(z1) + 30, max(a[3] for a in base.AREAS.values()) + 380))
        bridges = [shapely.ops.substring(r["g"], a, b, normalized=True) for r in rail for a, b in flagged(r, "rail_flags", "is_bridge") if r["g"].distance(net) < 1]
        stops = [r["g"] for r in platforms if r["g"].distance(main.line) < 4]; crossings = []; main.stop = [False, True]
        for r in segments:
            wide = {**DRIVEN, **WALKED}.get(r["class"])
            if r["subtype"] != "road" or not wide or not r["g"].intersects(net): continue
            for p in shapely.get_parts(r["g"].intersection(net)):
                if p.geom_type != "Point" or any(b.distance(p) < 12 for b in bridges): continue
                f = r["g"].project(p, normalized=True)
                if any(a <= f <= b for what in ("is_tunnel", "is_bridge") for a, b in flagged(r, "road_flags", what)): continue
                q, o = (r["g"].interpolate(r["g"].project(p) + e) for e in (4, -4)); crossings.append(dict(at=(p.x, p.y), wide=wide, way=math.atan2(q.x - o.x, q.y - o.y), driven=r["class"] in DRIVEN))
        for t in (main, *others): heights(t, g, bridges, stops, crossings)
        for t in others:  # switches: a track begins where the smoothed one now lies, at its height
            p, y = t.p.copy(), t.y.copy()
            for e, i in ((0, np.arange(len(p))), (-1, np.arange(len(p))[::-1])):
                k = np.argmin(np.hypot(*(main.p - p[e]).T)); w = np.clip(1 - np.abs(t.s - t.s[e]) / 30, 0, 1)
                if main.line.distance(shapely.Point(t.p[e])) < 1.2: q = main.line.interpolate(main.line.project(shapely.Point(t.p[e]))); p += np.outer(w, [q.x - t.p[e][0], q.y - t.p[e][1]]); y += w * (main.y[k] - t.y[e])
            t.set(p); t.y = y; t.stop = [math.dist(l, m) < 3 for m in (t.p[0], t.p[-1]) for l in [min(ends, key=lambda q: math.dist(q, m))]]
        found = []
        for q in stops:
            s = main.line.project(shapely.points(shapely.get_coordinates(q))); a, b = s.min(), s.max(); m = main.at((a + b) / 2); c = shapely.centroid(q); side = 1 if (c.x - m[0]) * -math.cos(m[3]) + (c.y - m[1]) * math.sin(m[3]) > 0 else -1
            rows = []
            for v in np.linspace(a, b, max(2, round((b - a) / 4)) + 1):  # how far the platform reaches from the track, every few metres
                (x, z, y, h), (X, Z, *_) = main.at(v, side * .3), main.at(v, side * 14); cut = shapely.LineString([(x, z), (X, Z)]).intersection(q); w = max((math.dist((x, z), p) + .3 for p in shapely.get_coordinates(cut)), default=0); rows.append([float(v), w])
            for i, r in enumerate(rows):
                if r[1] < EDGE + 1: r[1] = max(EDGE + 1.2, min(rows[max(0, i - 1)][1], 9) if i else 0)
            found.append(dict(name=base.name_of(name(q)), side=side, a=float(a), b=float(b), rows=rows, shape=q))
        found.sort(key=lambda f: f["a"]); OWN.update(r["id"] for r in rail if tuple(shapely.get_coordinates(r["g"])[0].round(2).tolist()) in seen)
        LINES.append(dict(spec, shelter=shapely.union_all([q.buffer(14) for q in stops]), main=main, stops=found, crossings=crossings, ground=g, bridges=bridges, length=float(main.s[-1]))); TRACKS.extend([(main, True), *((t, False) for t in others)])
        LINES[-1]["masts"], LINES[-1]["over"] = masts(LINES[-1])
        print(spec["name"], round(main.s[-1]), "m, stops", [(f["name"], round(f["a"]), round(f["b"]), f["side"]) for f in found], "level crossings", [tuple(round(v) for v in c["at"]) for c in crossings], "other tracks", len(others), "steepest", round(float(np.abs(np.gradient(main.y, main.s)).max()) * 1000), "per mille,", len(LINES[-1]["masts"]), "masts, the widest gap", round(float(np.diff([m[0] for m in LINES[-1]["masts"]]).max())), "m")

def masts(l):
    """Masts of the overhead line, about every 55 m: (s, how far to the side, height of the contact wire above the rail). They keep clear of streets, platforms, other tracks and houses; below a bridge the wire hangs lower."""
    t, all_ = l["main"], shapely.union_all([o.line for o, _ in TRACKS if o is not l["main"]]); roads = [r for r in base.LAYERS["segments"][0] if r["subtype"] == "road" and r["g"].distance(t.line) < 40]
    over = [t.line.project(p) for r in roads for a, b in flagged(r, "road_flags", "is_bridge") for p in shapely.get_parts(shapely.ops.substring(r["g"], a, b, normalized=True).intersection(t.line)) if p.geom_type == "Point"]
    way = shapely.union_all([r["g"].buffer(WALKED.get(r["class"], DRIVEN.get(r["class"], 3)) / 2 + .8) for r in roads if not flagged(r, "road_flags", "is_tunnel")]); stand = shapely.union_all([*[q["shape"] for q in l["stops"]], *[b.buffer(3) for b in l["bridges"]]])
    houses = shapely.union_all([r["g"] for r in base.LAYERS["buildings"][0] if r["g"].distance(t.line) < 8]); shapely.prepare(way); shapely.prepare(houses)
    def place(s, reach):
        for e in sorted(np.arange(-reach, reach + 1, 1), key=abs):
            if any(abs(s + e - o) < 11 for o in over) or not 1 < s + e < l["length"] + .01: continue
            back = [f["side"] * (np.interp(s + e, *np.array(f["rows"]).T) - .5) for f in l["stops"] if f["a"] < s + e < f["b"]]  # at the back of the platform, where there is no room between the tracks
            for side in (-3.1, 3.1, *back):
                p = shapely.Point(t.at(s + e, side)[:2])
                if all_.distance(p) > 2.35 and (side in back or stand.distance(p) > .3) and houses.distance(p) > .5 and (side in back or not way.contains(p)): return float(s + e), float(side)
        return None
    out = []; s = 20.
    while s < l["length"] - 3:
        f = place(s, 14)
        if f: out.append((*f, 5.3))
        s = (f[0] if f else s) + 55
    if (f := place(l["length"] - 6, 10)) and f[0] - out[-1][0] > 12: out.append((*f, 5.3))  # the wire ends where the track does
    return sorted([*out, *[(float(o), 0, 4.95) for o in over]]), over

def city():
    """What the game knows from the start: the way of each line, its stops and level crossings."""
    out = []
    for l in LINES:
        t = l["main"]; k = np.unique(np.r_[np.arange(0, len(t.s), 2), len(t.s) - 1])
        cross, left = [], [c for c in l["crossings"] if c["driven"]]
        while left:  # a street over several tracks has one pair of barriers
            a = left[0]; near = [c for c in left if math.dist(c["at"], a["at"]) < 40]; left = [c for c in left if c not in near]; at = np.array([c["at"] for c in near]); own = [p for p in at if t.line.distance(shapely.Point(p)) < .8]
            if own: m = (at.min(0) + at.max(0)) / 2; e = at - at.mean(0); u = np.linalg.svd(e)[2][0] if len(at) > 1 else np.array([math.sin(a["way"]), math.cos(a["way"])]); cross.append(dict(s=round(float(t.line.project(shapely.Point(own[0]))), 1), x=round(float(m[0]), 2), z=round(float(m[1]), 2), y=round(float(l["ground"](m[:1], m[1:])[0]), 2), way=round(math.atan2(*u), 3), half=round(float(np.hypot(*(at - m).T).max()) + 4.5, 1), wide=a["wide"]))
        out.append(dict(name=l["name"], to=l["to"], via=l["via"], every=l["every"], stay=l["stay"], speed=l["speed"], way=np.round(np.c_[t.p, t.y][k] * 100).astype(int).ravel().tolist(), stops=[dict(name=f["name"], a=round(f["a"], 1), b=round(f["b"], 1), side=f["side"]) for f in l["stops"]], crossings=cross))
    return out
