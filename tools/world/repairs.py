"""What years of digging do to a road: patches cut into the asphalt, trenches for pipes and cables, sealed joints and cracks, covers in the middle.

None of it is mapped. Every street draws its own from where it begins, so that both tiles at an edge agree."""
import math
import random
import shapely
import shapely.ops
from .roads import clear_of, streets, ways
from .surfaces import carriageway, union

GUTTER = .36  # metres along the kerb that stay as they are
road = carriageway(ways).buffer(-GUTTER).difference(clear_of.buffer(.5)); shapely.prepare(road)
mend, worn, seam, covers = [], [], [], []  # darker and lighter asphalt, tar, and (x, z, heading) of manholes
count = {}


def box(l, t, u, long, wide, turn=0.):
    """A rectangle beside the middle of the street: t along it, u to the right."""
    a, b = l.interpolate(max(0, t - .5)), l.interpolate(min(l.length, t + .5)); k = math.dist(a.coords[0], b.coords[0]) or 1; dx, dz = (b.x - a.x) / k, (b.y - a.y) / k; dx, dz = dx * math.cos(turn) - dz * math.sin(turn), dz * math.cos(turn) + dx * math.sin(turn)
    x, z = (a.x + b.x) / 2 - dz * u, (a.y + b.y) / 2 + dx * u; at = lambda f, s: (x + dx * f * long / 2 - dz * s * wide / 2, z + dz * f * long / 2 + dx * s * wide / 2)
    return shapely.Polygon([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)])


def patch(r, what, shape):
    (mend if r.random() < .62 else worn).append(shape); seam.extend([shape.boundary.buffer(.016, cap_style="flat", join_style="mitre")] if r.random() < .45 else []); count[what] = count.get(what, 0) + 1


def strip(r, l, a, b, u, wide): return shapely.ops.substring(l, a, b).offset_curve(u).buffer(wide / 2, cap_style="flat", join_style="mitre", mitre_limit=2)


for l, w, cls, oneway, link, name in streets:
    if l.length < 12 or w < 3: continue
    r = random.Random("%d %d" % (round(l.coords[0][0] * 4), round(l.coords[0][1] * 4))); L, half = l.length, w / 2 - GUTTER; wear = r.choice((.1, .2, .3, .6)) * (1.25 if cls in ("residential", "living_street", "unclassified") else .8)
    t = r.uniform(5, 30)
    while t < L - 3:  # manholes, often with newer asphalt around them
        v = box(l, t, r.choice((0, 0, r.uniform(-.9, .9))), 1.3, 1.3); c = v.centroid; covers.append((c.x, c.y, r.random() * 6))
        if r.random() < .3: patch(r, "around covers", v)
        t += r.uniform(28, 52)
    t = r.uniform(4, 40) / wear
    while t < L - 3:  # holes that were filled
        long, wide = r.uniform(.9, 4.2), min(r.uniform(.7, 2.2), half * 1.6); u = r.uniform(-1, 1) * max(0, half - wide / 2); shape = box(l, t, u, long, wide, r.uniform(-.02, .02))
        if r.random() < .12: shape = shape.union(box(l, t + long * .4, u + wide * r.uniform(-.4, .4), long * .7, wide * .8))  # two that grew together
        patch(r, "patches", shape); t += r.uniform(14, 62) / wear
    t = r.uniform(10, 90) / wear
    while t < L - 5:  # a pipe to a house, right across or to the middle
        far = r.random() < .5; patch(r, "trenches across", box(l, t, 0 if far else r.choice((-1, 1)) * w / 4, r.uniform(.6, 1.1), w + 1 if far else w / 2 + .6, r.uniform(-.06, .06))); t += r.uniform(40, 130) / wear
    if L > 35 and r.random() < .2:  # a cable along the kerb
        a = r.uniform(3, L * .4); b = min(L - 3, a + r.uniform(20, 110)); shape = strip(r, l, a, b, r.choice((-1, 1)) * (half - r.uniform(.4, .9)), r.uniform(.45, .8))
        if not shape.is_empty: patch(r, "trenches along", shape)
    if w > 5 and r.random() < .2: seam.append(shapely.ops.substring(l, 2, L - 2).offset_curve(r.uniform(.16, .3)).buffer(.022, cap_style="flat")); count["joints"] = count.get("joints", 0) + 1  # where two lanes of asphalt meet
    t = r.uniform(3, 30) / wear
    while t < L - 4:  # cracks filled with tar
        along = r.random() < .55; n = r.randint(5, 11); u = r.uniform(-.8, .8) * half; pts = []
        for i in range(n): pts.append((t + i * .7, u) if along else (t, -half * .9 + i * 1.8 * half / (n - 1) * r.uniform(.96, 1.04))); u += r.gauss(0, .13); t += 0 if along else r.gauss(0, .16)
        q = [box(l, min(L - 1, max(1, a)), b, .1, .1).centroid for a, b in pts]; seam.append(shapely.LineString(q).buffer(.017, quad_segs=1, cap_style="flat", join_style="bevel")); count["sealed cracks"] = count.get("sealed cracks", 0) + 1
        if r.random() < .25: seam.append(shapely.LineString([q[n // 2], (q[n // 2].x + r.uniform(-1, 1), q[n // 2].y + r.uniform(-1, 1))]).buffer(.022, cap_style="flat"))
        t += r.uniform(15, 80) / wear
mend, worn, seam = (union(k).intersection(road) for k in (mend, worn, seam)); worn = worn.difference(mend)
print("repairs", count)
