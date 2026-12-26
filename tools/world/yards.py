"""Front yards. The drive and the path to the door divide what lies before a house, and each part is one thing from edge to edge: lawn, paving, gravel or a planted bed, with a row of
stones around it. Whether something grows there comes from the aerial photo (greens.py), which is too coarse for clean edges; whether hard ground is paving or gravel, and the kind of bed, is made up."""
import math
import numpy as np
import random
import shapely
import zlib
from .base import wide
from .buildings import solids
from .garages import drives
from . import greens, sites
from .homes import LANE, STREET, Land, homes, lane, polys, street, walked, yards as owned
from .roads import clear_of

DEEP, SIDE = 13, 16  # how far a front yard reaches from the front wall, and how far to both sides of the door
LEAST = 2.5  # square metres, below which a part stays what the photo shows
STONE = .1  # width of the stones along an edge
walls = Land(shapely.union_all([s.buffer(.02) for s in solids])); taken = Land(shapely.union_all([drives, walked, sites.own, clear_of]))
def smooth(g, r):  # without corners and tongues narrower than 2 r
    o = g.buffer(-r, join_style="mitre", mitre_limit=2).buffer(r, join_style="mitre", mitre_limit=2)
    try: return o.intersection(g)
    except shapely.errors.GEOSException: return shapely.intersection(*(shapely.union_all(polys(shapely.set_precision(shapely.make_valid(q), .001))) for q in (o, g)))  # edges a hair apart

def planted(g):  # how much of a shape is green in the photo, 0 to 1, at points half a metre apart
    x0, z0, x1, z1 = g.bounds; x, z = (a.ravel() for a in np.meshgrid(np.arange(x0 + .25, x1, .5), np.arange(z0 + .25, z1, .5))); m = shapely.contains_xy(g, x, z)
    return (float((greens.cell_green(x[m], z[m]) >= 128).mean()), x[m], z[m]) if m.any() else (0., x[m], z[m])
def halves(g, m, n, deep=2):
    """Cuts a part that is half lawn, half paving where the two meet: along the way from the house to the street, or across it."""
    share, x, z = planted(g)
    if not deep or g.area < 14 or not .2 < share < .8: return [(g, share)]
    is_green = greens.cell_green(x, z) >= 128; best = None
    for u in ((-n[1], n[0]), n):
        s = (x - m[0]) * u[0] + (z - m[1]) * u[1]
        for t in np.arange(s.min() + 1.5, s.max() - 1.5, .5):
            a = s < t; gain = abs(is_green[a].mean() - is_green[~a].mean()) * math.sqrt(a.mean() * (1 - a.mean())) if a.any() and not a.all() else 0
            if best is None or gain > best[0]: best = gain, u, t
    if best is None or best[0] < .15: return [(g, share)]
    _, u, t = best; c = np.array(m) + np.array(u) * t; v = np.array([-u[1], u[0]]); far = shapely.Polygon([c - v * 90, c + v * 90, c + v * 90 + np.array(u) * 90, c - v * 90 + np.array(u) * 90])
    return [q for side in (g.intersection(far), g.difference(far)) for p in polys(side, 1) for q in halves(p, m, n, deep - 1)]

found = dict(lawn=[], paved=[], pebble=[], basalt=[], mulch=[])
for i, h in enumerate(homes):
    if not h.lives or not h.doors or not owned[i] or not h.foot.intersects(wide) or sites.own.intersects(h.foot): continue
    r = random.Random(zlib.crc32(f"{h.key} yard".encode())); _, m, n, _ = h.doors[0]; m, n = np.array(m), np.array(n); u = np.array([-n[1], n[0]])
    whole = shapely.union_all([g.buffer(.02) for g in owned[i]]); before = shapely.Polygon([m + u * a * SIDE + n * b for a, b in ((-1, -.2), (1, -.2), (1, DEEP), (-1, DEEP))]); g = whole.intersection(before)
    g = smooth(g.difference(shapely.union_all([walls.at(g), taken.at(g), street.at(g), lane.at(g)])), .35); drive = drives.intersects(whole); style = r.choices(("pebble", "basalt", "mulch"), (24, 18, 58))[0]; keen = r.random()
    for p in polys(g, LEAST):
        for q, share in halves(p, m, n):
            q = smooth(q, .2)
            for q in polys(q, LEAST):
                if share >= .5: kind = "lawn"
                elif q.area < (45 if drive and h.own else 16) and keen < (.75 if h.own else .5): kind = style  # hard, and nobody has to park there
                else: kind = "paved"
                found[kind].append(q.simplify(.08))
    # the other sides of a corner plot: clean edges, nothing else
    aside = whole.intersection(shapely.union_all([street.at(whole, 9), lane.at(whole, 9)]).buffer(9, quad_segs=2)).difference(before.buffer(.05)); aside = smooth(aside.difference(shapely.union_all([walls.at(aside), taken.at(aside), street.at(aside), lane.at(aside)])), .35)
    for p in polys(aside, 6):
        for q, share in halves(p, m, n): found["lawn" if share >= .5 else "paved"] += [q.simplify(.08) for q in polys(smooth(q, .2), 6)]
lawn, paved, *loose = (shapely.union_all(found[k]) for k in ("lawn", "paved", "pebble", "basalt", "mulch")); pebble, basalt, mulch = loose
beds = shapely.union_all(loose); hard = Land(shapely.union_all([drives, walked, STREET, LANE, paved]))
def ring(g): return g.difference(g.buffer(-STONE, join_style="mitre", mitre_limit=2))  # along the edge of a part, on its inner side
edging = shapely.union_all([*[ring(g).intersection(hard.at(g, .5).buffer(.45, quad_segs=1)) for g in polys(lawn)], *[(e := ring(g)).difference(walls.at(e, .3).buffer(.25, join_style="mitre")) for g in polys(beds)]])  # a lawn only has them towards paving, a bed all around but not along the house
layers = {k: g.difference(edging) for k, g in (("pebble", pebble), ("basalt", basalt), ("mulch", mulch))} | dict(curb_=edging)
parts = [(k, g) for k in ("pebble", "basalt", "mulch") for g in found[k]]  # for what grows in them (gardens.py)

# The photo's green follows, so that grass, shrubs and the painted ground agree
greens.lush[greens.painted([shapely.union_all([paved, beds])])] = 0; greens.lush[greens.painted([lawn])] = 1
print("front yards", {k: f"{len(v)}: {sum(g.area for g in v):.0f} m²" for k, v in found.items()}, "edging", round(edging.area / STONE), "m")
