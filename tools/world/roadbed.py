"""Streets lie even on the ground, as they are built, and the ground beside them is cut finer where it has to be.

The points of the ground are 5 m apart. On a slope, or beside a steep bank, the triangles between them run across a street and make it ripple. So the heights
of each carriageway are taken from the survey every 1.25 m and evened out along the street only, never across to what lies beside it. The sidewalk has the
height of the kerb, and a few metres further out the ground is as surveyed. Where triangles of 5 m cannot show that, the square is cut into finer ones (FINE).
Beside tunnel mouths, tracks and water, whose heights are settled elsewhere, nothing changes. `lay` does it for the whole city, before the tiles go their own ways."""
import math
import numpy as np
import shapely
from scipy.ndimage import distance_transform_edt, gaussian_filter1d
from . import base
from .base import STEP

N = 4; CELL = STEP / N  # parts of a square a side, and their size in metres
OUT, EVEN = 3., 9.  # metres: from the sidewalk to the untouched ground; how far heights are evened out
SOFT = 3
STEEP = .5  # rise per metre from which paving gives way to a bank faced with stone
TRACK = 6  # metres on either side of a track that stay
FINE, NODES = {}, {}  # (column, row) of a square -> its (N + 1)² heights; points of the ground's grid that change


def grid(x0, x1, z0, z1):
    """The points of the ground, with those that bridges, tunnels, water and streets change."""
    from .levels import EDITS
    from .relief import near
    h = near(x0, x1, z0, z1, STEP); i0, j0 = x0 // STEP, z0 // STEP
    for (i, j), (y, share) in EDITS.items():
        i, j = i - i0, j - j0
        if 0 <= i < h.shape[1] and 0 <= j < h.shape[0]: h[j, i] += (y - h[j, i]) * share
    if NODES:
        for j in range(h.shape[0]):
            for i in range(h.shape[1]):
                if (y := NODES.get((i + i0, j + j0))) is not None: h[j, i] = y
    return h


def refine(h):
    """The same surface with points every CELL metres: two triangles in each square."""
    r, c = h.shape; J, I = np.mgrid[0:(r - 1) * N + 1, 0:(c - 1) * N + 1]; j, i = np.minimum(J // N, r - 2), np.minimum(I // N, c - 2); b, a = J / N - j, I / N - i
    return np.where(a + b <= 1, h[j, i] * (1 - a - b) + a * h[j, i + 1] + b * h[j + 1, i], h[j + 1, i + 1] * (a + b - 1) + (1 - a) * h[j + 1, i] + (1 - b) * h[j, i + 1])


squares = lambda a: np.lib.stride_tricks.sliding_window_view(a, (N + 1, N + 1))[::N, ::N]  # the points of each square


def even(y, on, held):
    """Heights evened out within a shape: what flows from point to point never leaves it."""
    y = np.where(on, y, 0).astype(np.float32); right, down = on[:, 1:] & on[:, :-1], on[1:] & on[:-1]; free = np.where(on & ~held, .2, 0).astype(np.float32)
    for _ in range(round((EVEN / CELL) ** 2 / .4)):
        a, b = (y[:, 1:] - y[:, :-1]) * right, (y[1:] - y[:-1]) * down; f = np.zeros_like(y); f[:, :-1] += a; f[:, 1:] -= a; f[:-1] += b; f[1:] -= b; y += f * free
    return y


def banks(shape):
    """Where the ground beside the streets is too steep to be a sidewalk, as one smooth shape."""
    x0, z0, x1, z1 = (int(v // STEP) for v in shape.bounds); own = [(k, FINE[k]) for i in range(x0, x1 + 1) for j in range(z0, z1 + 1) if (k := (i, j)) in FINE]
    if not own: return shapely.Polygon()
    h = np.array([q for _, q in own]); at = np.array([k for k, _ in own]) * STEP; p, q, r, s = h[:, :-1, :-1], h[:, :-1, 1:], h[:, 1:, :-1], h[:, 1:, 1:]; out = []
    for steep, corners in ((np.hypot(q - p, r - p), ((0, 0), (1, 0), (0, 1))), (np.hypot(s - r, s - q), ((1, 0), (1, 1), (0, 1)))):
        k, j, i = np.nonzero(steep > STEEP * CELL); x, z = at[k, 0] + i * CELL, at[k, 1] + j * CELL
        if len(k): out.append(shapely.polygons(np.stack([np.c_[x + a * CELL, z + b * CELL] for a, b in corners], 1)))
    if not out: return shapely.Polygon()
    g = shapely.union_all(np.concatenate(out)).buffer(.9).buffer(-1.7).buffer(3.2); return shapely.union_all([c.simplify(.5).buffer(.6).buffer(-.6) for c in shapely.get_parts(g) if c.area > 6])


def lay():
    from .levels import EDITS, GROUND, LEVELS, along
    from .relief import heights, read
    roads = [w for w in GROUND if w.kind in (0, 2) and w.w >= 2.5 and w.line.length > 1]; tree = shapely.STRtree([w.line for w in roads]); rails = [w.line for w in GROUND if w.kind == "rail"]; tracks = shapely.STRtree(rails)
    ramps = [l for v in LEVELS if v.sort == "tunnel" for l in v.lines if l.role == "ramp"]
    fixed = shapely.union_all([l.way.line.buffer(l.way.half + 1) for l in ramps]); shapely.prepare(fixed)  # the open cuttings before tunnels have walls of their own
    free = shapely.union_all([l.way.line.buffer(45) for v in LEVELS for l in v.lines]).difference(fixed); shapely.prepare(free)
    ends = [(l, l.way.line.buffer(l.way.half + .8)) for v in LEVELS if v.sort != "tunnel" for l in v.lines if l.role == "ramp" and l.way.kind in (0, 2) and l.way.w >= 3.5]
    paths = [w for w in GROUND if w.kind in (1, 3) and w.line.length > .5]; ways = shapely.STRtree([w.line for w in paths]); stays = []  # a footpath that comes down from a bridge keeps its own height beside a lower street
    for l in (l for v in LEVELS if v.sort != "tunnel" for l in v.lines if l.role == "ramp" and l.way.kind in (1, 3)):
        e = -1 if l.own[0] > l.own[-1] else 0; end = shapely.Point(l.way.line.coords[e])
        for w in (paths[i] for i in ways.query(end, predicate="dwithin", distance=.3)):
            s = np.arange(0, min(15, w.line.length) + .1, .5); line = w.line if math.dist(w.line.coords[0], end.coords[0]) < .5 else w.line.reverse(); q = np.array([line.interpolate(v).coords[0] for v in s])
            stays.append((q, l.y[e] + (gaussian_filter1d(read(16, "terrain-nrw", *q.T, 1), 3, mode="nearest") - l.y[e]) * np.clip(s / 4, 0, 1), w.half + .8, shapely.LineString(q)))
    edits = [k for k in EDITS if not shapely.contains_xy(free, k[0] * STEP, k[1] * STEP)]; M, NEW, MOVED = 40, {}, []
    for t in base.tiles_of():
        X, Z = t[0] * base.TILE, t[1] * base.TILE + base.OFF; x0, x1, z0, z1 = X - M, X + base.TILE + M, Z - M, Z + base.TILE + M; around = shapely.box(x0, z0, x1, z1)
        near = [roads[i] for i in tree.query(around, predicate="intersects")]
        if not near: continue
        xs, zs = np.arange(x0, x1 + .1, CELL), np.arange(z0, z1 + .1, CELL); gx, gz = np.meshgrid(xs, zs); nodes = grid(x0, x1, z0, z1); plain = refine(nodes)
        hold = shapely.contains_xy(fixed, gx, gz) | shapely.contains_xy(shapely.union_all([rails[i].buffer(TRACK) for i in tracks.query(around, predicate="intersects")]), gx, gz)
        still = squares(hold).any((2, 3)); i0, j0 = x0 // STEP, z0 // STEP
        for i, j in edits:
            i, j = i - i0, j - j0
            if -1 < i <= still.shape[1] and -1 < j <= still.shape[0]: still[max(0, j - 1):j + 1, max(0, i - 1):i + 1] = True
        hold[:] = False
        for j, i in zip(*np.nonzero(still)): hold[j * N:j * N + N + 1, i * N:i * N + N + 1] = True
        on, side = np.zeros(gx.shape, bool), np.zeros(gx.shape)
        for walk in (0, 1):  # with sidewalks: 2 m and a little for the triangle at its edge
            k = shapely.contains_xy(shapely.union_all([w.line.buffer(w.w / 2 + .5) for w in near if bool(w.side) == bool(walk)]), gx, gz); on |= k; side[k] = 2.4 if walk else .6
        if not on.any(): continue
        source = np.where(hold, plain, heights(16, "terrain-nrw", xs, zs, 1)); firm = hold.copy()
        for l, shape in ends:  # where a street leaves the ground for a bridge it is as high as the bridge starts, and lower under it
            if not shape.intersects(around): continue
            k = shapely.contains_xy(shape, gx, gz) & ~hold; s = shapely.line_locate_point(l.way.line, shapely.points(gx[k], gz[k])); y = np.interp(s, along(l.p), l.y - .5 * l.own); near_ = np.abs(y - plain[k]) < 1.5
            at = np.nonzero(k); at = (at[0][near_], at[1][near_]); source[at] = y[near_]; firm[at] = on[at] = True; side[at] = .6
        bed = even(source, on, firm); far, (a, b) = distance_transform_edt(~on, return_indices=True); s = np.clip((far * CELL - side[a, b]) / OUT, 0, 1); s = s * s * (3 - 2 * s)
        y = bed[a, b] * (1 - s) + plain * s; own = np.zeros(on.shape, bool)
        for q, h, wide, line in stays:
            if not line.intersects(around): continue
            k = np.nonzero(shapely.dwithin(line, shapely.points(gx, gz), wide) & ~on & ~hold); own[k] = True
            if len(k[0]): y[k] = h[np.hypot(gx[k][:, None] - q[:, 0], gz[k][:, None] - q[:, 1]).argmin(1)]
        rest = hold | own | (far * CELL < 1.4) | (s >= 1)  # the corners of all triangles that touch the street stay level with it
        for _ in range(SOFT): q = np.pad(y, 1, mode="edge"); y = np.where(rest, y, (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) * .2 + y * .2)  # between two streets a bank instead of a jagged step
        y = np.round(np.where(hold, plain, y), 2)
        a, b = M // STEP, (base.TILE + M) // STEP  # what belongs to this tile
        for j, i in zip(*np.nonzero(np.abs(y[::N, ::N] - nodes) > .004)):
            if a <= i <= b and a <= j <= b: NEW[int(i + i0), int(j + j0)] = float(y[j * N, i * N]); MOVED.append(y[j * N, i * N] - nodes[j, i])
        off = squares(np.abs(y - refine(y[::N, ::N]))); street = squares(on).any((2, 3)); all_ = squares(y)
        for j, i in zip(*np.nonzero((off.max((2, 3)) > np.where(street, .05, .15)) & ~still)):
            if a <= i < b and a <= j < b: FINE[int(i + i0), int(j + j0)] = all_[j, i].copy()
    NODES.update(NEW); line = np.linspace(0, 1, N + 1)
    for (i, j), h in FINE.items():  # the squares agree on their edges
        for c, r, (p, q) in ((0, 0, (0, 0)), (N, 0, (1, 0)), (0, N, (0, 1)), (N, N, (1, 1))): h[r, c] = NODES.get((i + p, j + q), h[r, c])
        for (p, q), at in (((-1, 0), np.s_[:, 0]), ((1, 0), np.s_[:, N]), ((0, -1), np.s_[0, :]), ((0, 1), np.s_[N, :])):
            o = FINE.get((i + p, j + q)); e = h[at]
            if o is None: h[at] = e[0] + (e[-1] - e[0]) * line
            elif p + q > 0: h[at] = o[np.s_[:, 0] if p else np.s_[0, :]]
    print("streets laid even:", len(NODES), "points of the ground moved, by", round(float(np.mean([abs(v) for v in MOVED])) if MOVED else 0, 2), "m;", len(FINE), "squares cut finer")
