"""Lay the bus lines over the streets of the game: web/data/buses.json out of buses.json from pack_buses.py.
usage: bus_ways.py DATA_DIR WEB_DATA_DIR      after build_map.py, whose stretches of street (`ways`) it uses. Seconds.
OUT: { "lines": [[line, to, trips, [way, ...], [x, z, x, z, ...]], ...] }: the ways one after the other, n when driven along the line and -n - 1 when against it, and the stops. One that leaves the built city and comes back is several."""
import base64, gzip, heapq, json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
import shapely
from pyproj import Transformer
E0, N0, STEP, NEAR = 368785, 5650566, 30, 22  # the origin as in world/base.py; metres between the points that are compared, and how far a street may be from the line
src, out = map(Path, sys.argv[1:3]); utm = Transformer.from_crs(4326, 25832, always_xy=True); ways = json.loads(gzip.decompress(base64.b64decode(json.loads((out / "map.json").read_text()))))["ways"]

def line(l): return shapely.LineString(np.cumsum(np.array(l).reshape(-1, 2), 0) / 10)
def local(lonlat): e, n = utm.transform(*np.array(lonlat, float).T); return np.c_[np.asarray(e) - E0, N0 - np.asarray(n)]
use = [i for i, w in enumerate(ways) if w[2] <= 4 and w[0] != w[1]]; shape = {i: line(ways[i][5]) for i in use}; long = {i: shape[i].length for i in use}; tree = shapely.STRtree([shape[i] for i in use]); leave = defaultdict(list)  # a run is (way, along)
def odd(i, ahead): return (0 if ways[i][3] & (2 if ahead else 4) else 3) + (4 if ways[i][2] == 3 else 0)  # against a one-way street or through a pedestrian one only where nothing else fits; buses may use streets that are closed to cars
def cost(i, ahead): return long[i] * (1 if ways[i][3] & (2 if ahead else 4) else 1.4)
for i in use: leave[ways[i][0]].append((i, True)); leave[ways[i][1]].append((i, False))
end = lambda r: ways[r[0]][1 if r[1] else 0]

def onward(start, most):  # to every run that begins within `most` metres after the end of this one: the metres, and the run before
    far, came, heap = {start: 0}, {}, [(0, start)]
    while heap:
        d, r = heapq.heappop(heap)
        if d > far[r]: continue
        for n in leave[end(r)]:
            if n[0] == r[0]: continue
            e = d + (cost(*r) if r != start else 0)
            if e < most and e < far.get(n, 1e9): far[n] = e; came[n] = r; heapq.heappush(heap, (e, n))
    return far, came

def match(points):  # the likeliest runs under a row of points (Newson and Krumm's way with a hidden Markov model, simplified)
    layers = []
    for k, p in enumerate(points):
        at, a, b = shapely.Point(p), points[max(0, k - 1)], points[min(len(points) - 1, k + 1)]; to = (b - a) / (np.hypot(*(b - a)) or 1); cand = []
        for i in tree.query(at.buffer(NEAR)):
            i = use[i]; s = shape[i].project(at); d = shape[i].distance(at)
            if d > NEAR: continue
            q = np.array(shape[i].interpolate(max(0, s - 2)).coords[0]), np.array(shape[i].interpolate(min(long[i], s + 2)).coords[0]); v = (q[1] - q[0]) / (np.hypot(*(q[1] - q[0])) or 1); c = float(v @ to)
            for ahead in (True, False): cand.append(((i, ahead), s if ahead else long[i] - s, d, c if ahead else -c))
        layers.append(cand)
    done, prev, trail = [], None, []
    def close():
        if not prev or len(trail) < 3: return
        r = min(prev, key=lambda r: prev[r][0]); runs = [r]
        for back in reversed(trail):
            if r not in back: break
            before, between = back[r]; add = [*between[::-1], before] if before != r or between else []
            runs += add; r = before
        runs = runs[::-1]; done.append([r for i, r in enumerate(runs) if not i or r != runs[i - 1]])
    reach = {}
    for k, cand in enumerate(layers):
        now, back = {}, {}; gap = float(np.hypot(*(points[k] - points[k - 1]))) if k else 0
        for r, s, d, c in cand:
            own = (d / 5) ** 2 + (1 - c) * 6 + odd(*r)
            if prev is None: now[r] = own, s; continue
            best = None
            for p, (total, was) in prev.items():
                if p == r and s >= was - 3: way, mid = s - was, []
                else:
                    if p not in reach: reach[p] = onward(p, 320)
                    far, came = reach[p]
                    if r not in far or r == p: continue
                    way = max(0, long[p[0]] - was) + far[r] + s; mid = []; q = came[r]
                    while q != p: mid.append(q); q = came[q]
                    mid.reverse()
                t = total + own + abs(way - gap) / 5
                if abs(way - gap) < 150 and (best is None or t < best[0]): best = t, p, mid
            if best: now[r] = best[0], s; back[r] = best[1], best[2]
        if prev is not None and not now: close(); prev, trail = None, []; now = {r: ((d / 5) ** 2 + (1 - c) * 6, s) for r, s, d, c in cand}
        elif prev is not None: trail.append(back)
        prev = now or None
        if prev is None: trail = []
    close(); return done

def between(a, b, most=600):  # the runs from the end of a to the beginning of b, or None
    far, came = onward(a, most); r = b; out = []
    if b == a or b not in far: return None
    while (r := came[r]) != a: out.append(r)
    return out[::-1]

def bay(runs, at):  # the lane in a bus station that has this stop on its right, where the line does not pass the stop itself; the timetable draws such lines over the street outside
    if min(shape[i].distance(shapely.Point(at)) for i, _ in runs) < 12 and not any(ways[i][2] == 4 for i in {i for i, _ in runs}): return []
    out = []; p = shapely.Point(at)
    for i in tree.query(p.buffer(12)):
        i = use[i]; s = shape[i].project(p); a, b = (shape[i].interpolate(min(max(0, s + e), long[i])) for e in (-1, 1)); side = (at[0] - a.x) * -(b.y - a.y) + (at[1] - a.y) * (b.x - a.x); r = i, bool(side > 0)
        if ways[i][2] == 4 and (s if r[1] else long[i] - s) > 8 and shape[i].distance(p) < 12: out.append((shape[i].distance(p), r))
    return [r for _, r in sorted(out)]
def from_bay(runs, at, ends):  # it sets off there, and gets there the way the buses come in
    for r in bay(runs[:3], at):
        for j in range(min(6, len(runs))):
            if runs[j][0] != r[0] and (out := between(r, runs[j], 320)) is not None: return [*min((c for e in ends if (c := between(e, r, 400)) is not None), key=len, default=[]), r, *out, *runs[j:]]
    return runs
def to_bay(runs, at):  # and here it arrives
    for r in bay(runs[-3:], at):
        for j in range(len(runs) - 1, max(-1, len(runs) - 7), -1):
            if runs[j][0] != r[0] and (out := between(runs[j], r, 200)) is not None: return [*runs[:j + 1], *out, r]
    return runs

found = defaultdict(int); stops = {}; names = {}; drawn = []
for b in json.loads((src / "buses.json").read_text()):
    if b["line"].startswith("N"): continue  # at night there is no night here
    p = local(b["way"]); at = local([s[:2] for s in b["stops"]]); called = {(round(float(x)), round(float(z))): s[2] for (x, z), s in zip(at, b["stops"])}; cut = [0, *(np.flatnonzero(np.hypot(*np.diff(p, axis=0).T) > 750) + 1), len(p)]  # a long straight stretch is a way that nobody drew
    for part in [p[i:j] for i, j in zip(cut, cut[1:]) if j - i > 1]:
        l = shapely.LineString(part); pts = np.array([l.interpolate(s).coords[0] for s in np.arange(0, l.length, STEP)])
        for runs in match(pts):
            if sum(long[r[0]] for r in runs) >= 150: drawn.append((b, runs, at, called, *(bool(np.hypot(*(p[k] - part[k])) < 1 and np.hypot(*(at[k] - p[k])) < 90) for k in (0, -1))))
drawn = [(b, to_bay(runs, at[-1]) if last else runs, at, called, first, last) for b, runs, at, called, first, last in drawn]; ends = {d[1][-1] for d in drawn if d[5]}
for b, runs, at, called, first, _ in drawn:
    if first: runs = from_bay(runs, at[0], ends)
    key = b["line"], b["to"], tuple(i if a else -i - 1 for i, a in runs); found[key] += b["trips"]; g = shapely.union_all([shape[i] for i, _ in runs]); here = {(round(float(x)), round(float(z))) for x, z in at if g.distance(shapely.Point(x, z)) < 25}; stops.setdefault(key, set()).update(here); names.update({q: called[q] for q in here})
lines = [[l, to, n, list(w), [v for s in sorted(stops[l, to, w]) for v in s]] for (l, to, w), n in sorted(found.items(), key=lambda i: (i[0][0], -i[1]))]
(out / "buses.json").write_text(json.dumps({"lines": lines, "names": [[*q, n] for q, n in sorted(names.items()) if any(q in v for v in stops.values())]}, ensure_ascii=False, separators=(",", ":")))
print("buses.json", (out / "buses.json").stat().st_size // 1024, "KB:", len(lines), "ways of", len({l[0] for l in lines}), "lines, over", len({i if i >= 0 else -i - 1 for l in lines for i in l[3]}), "stretches of street")
for name in sorted({l[0] for l in lines}): print(" ", name, "|", *sorted({l[1] for l in lines if l[0] == name}), sep="  ")
