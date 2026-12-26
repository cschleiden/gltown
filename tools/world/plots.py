"""Where one plot ends and the next begins, what the surveyors have drawn on the ground, and how high things stand there.

Plots, land use, walls, fences and hedges come from the property cadastre (Geobasis NRW, tools/fetch_cadastre.js and pack_cadastre.py), hedges and fences that it
lacks from the map, heights from the state's height map of 2025 (tools/fetch_state.js): 50 cm, made from aerial photos, so a hedge shows and a wire fence does not."""
import gzip
import json
import numpy as np
import shapely
from . import base
from .base import E0, N0, SRC

PLOTS, GROUND, LINES, HIGH = [], [], [], None  # (use, address, shape); (use, shape); (what, line, source, tags)
TREES, HIGH_AT = None, (0, 0)  # the north-west corner of the height map
MAPPED = dict(fence="fence", hedge="hedge", wall="wall", retaining_wall="retaining", guard_rail="rail")

def prepare():
    global HIGH, HIGH_AT, TREES
    points = lambda d: np.cumsum(np.array(d, float).reshape(-1, 2), 0) / 100
    d = json.load(gzip.open(SRC / "cadastre.json.gz")); shape = lambda r: shapely.make_valid(shapely.Polygon(points(r[0]), [points(q) for q in r[1:] if len(q) > 7])); near = shapely.box(*city().buffer(400).bounds)
    close = lambda r: near.contains(shapely.Point(*np.array(r[0][:2]) / 100))
    PLOTS.extend((u, a, shape(r)) for u, a, r in d["plots"] if len(r[0]) > 7 and close(r)); GROUND.extend((u, shape(r)) for u, r in d["ground"] if len(r[0]) > 7 and close(r))
    LINES.extend((w, shapely.LineString(points(p)), "cadastre", {}) for w, p in d["lines"] if len(p) > 3 and close([p]))
    drawn = shapely.STRtree([l[1] for l in LINES])
    for r in base.LAYERS["infra"][0]:
        if (w := MAPPED.get(r["class"])) and (r.get("level") or 0) == 0:
            for l in shapely.get_parts(shapely.boundary(r["g"]) if "Polygon" in r["g"].geom_type else r["g"]):
                if l.geom_type != "LineString" or l.length < 1: continue
                for q in shapely.get_parts(l.difference(shapely.union_all([LINES[i][1].buffer(1.5) for i in drawn.query(l, predicate="dwithin", distance=1.5)]))):  # the cadastre has it already
                    if q.geom_type == "LineString" and q.length > 1: LINES.append((w, q, "map", dict(r["source_tags"] or [])))
    squares = {tuple(map(int, p.name.split(".")[0].split("_"))): p for p in (SRC / "cadastre/heights").glob("*.bin.gz")}; west, north = min(e for e, _ in squares), max(n for _, n in squares) + 1  # a file for each square kilometre, named after its south-west corner
    HIGH_AT = west * 1000 - E0, N0 - north * 1000; HIGH = np.zeros((2000 * (north - min(n for _, n in squares)), 2000 * (max(e for e, _ in squares) + 1 - west)), np.uint8)
    for (e, n), p in squares.items(): r, c = (north - 1 - n) * 2000, (e - west) * 2000; HIGH[r:r + 2000, c:c + 2000] = np.frombuffer(gzip.decompress(p.read_bytes()), np.uint8).reshape(2000, 2000)
    TREES = [shapely.STRtree([p[-1] for p in PLOTS]), shapely.STRtree([g[-1] for g in GROUND]), shapely.STRtree([l[1] for l in LINES])]
    print("cadastre:", len(PLOTS), "plots, recorded metres", {(w, s): round(sum(l[1].length for l in LINES if l[0] == w and l[2] == s)) for w, s in sorted({(l[0], l[2]) for l in LINES})})

def city(): return shapely.union_all([shapely.box(x0, z0, x1, z1) for x0, x1, z0, z1 in base.AREAS.values()])
def plots(shape): return [PLOTS[i] for i in np.sort(TREES[0].query(shape, predicate="intersects"))]
def ground(shape): return [GROUND[i] for i in np.sort(TREES[1].query(shape, predicate="intersects"))]
def lines(shape): return [LINES[i] for i in np.sort(TREES[2].query(shape, predicate="intersects"))]

def high(p):
    """How high something stands at points (x, z), in metres above the ground; 0 beyond the height map."""
    c, r = ((np.asarray(p)[..., k] - HIGH_AT[k]) * 2 for k in (0, 1)); c, r = np.floor(c).astype(int), np.floor(r).astype(int); ok = (c >= 0) & (r >= 0) & (c < HIGH.shape[1]) & (r < HIGH.shape[0])
    return np.where(ok, HIGH[np.clip(r, 0, HIGH.shape[0] - 1), np.clip(c, 0, HIGH.shape[1] - 1)], 0) / 10

ACROSS = np.arange(-3.5, 3.51, .5)  # metres to the left and right of a line at which its heights are read
def ridge(line, step=1.):
    """What stands along a line: for each metre a point on the line, how high it is there, how far to the side its top is, and what it looks like: 2 a hedge, 1 hidden under a tree or beside a house, 0 nothing that the photos show."""
    n = max(1, round(line.length / step)); t = (np.arange(n) + .5) * line.length / n; p = shapely.get_coordinates(line.interpolate(t)); d = shapely.get_coordinates(line.interpolate(np.minimum(t + .25, line.length))) - shapely.get_coordinates(line.interpolate(np.maximum(t - .25, 0))); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    side = np.c_[-d[:, 1], d[:, 0]]; h = high(p[:, None] + side[:, None] * ACROSS[None, :, None]); mid = np.abs(ACROSS) <= 1.25; k = np.argmax(h[:, mid] - .05 * np.abs(ACROSS[mid]), 1); top = h[:, mid][np.arange(n), k]; off = ACROSS[mid][k]
    left, right = (np.min(np.where(m, h, 99), 1) for m in (ACROSS[None] < off[:, None] - .9, ACROSS[None] > off[:, None] + .9)); low, more = np.minimum(left, right), np.maximum(left, right)
    look = np.where((top > .7) & (top < 4) & (top - low > .55 * top) & (top - more > .25 * top), 2, np.where(top > 1.3, 1, 0)); return p, side, top, off, look
