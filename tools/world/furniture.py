"""What stands in the street: road signs, signals, lamps, bus stops, bins, benches, bicycle racks, power boxes, café tables, market stalls, covers in the road.

From the map: signals, crossings, bus stops and what they have, benches, bins, bicycle racks, letter boxes, containers for glass, bollards, boards, charging points, fee
car parks. Signs follow the paint on the road (`rules` in markings.py) and the streets' classes. By rule: street lamps, street name signs, power boxes, covers and gullies,
tables and boards in front of shops, and the market on the squares that markets.json names. Everything keeps clear of carriageways, driveways, doors and walls, and of
what has been placed before it, so the order below is the order of importance. How each thing looks is in web/src/clutter.js."""
import json
import math
from pathlib import Path
import random
import numpy as np
import shapely
from shapely import LineString, Point
from . import base, limits
from .base import area, dump, layer, name_of
from .buildings import hands
from .garages import drives
from .ground import houses, lots, rules, squares, town
from .gardens import fringe
from .props import parked
from .repairs import covers
from .roadbed import banks
from .levels import DRIVE
from .outline import kerb, road
from .roads import clear_of, streets, ways
from .shops import KIND_NAMES, shops
from .water import PARTS
from .surfaces import SIDEWALK, dropped
from .trees import trees

zone = getattr(base, "wide", area)  # where the city is built in tiles, their neighbours' edges are worked out too, and only what lies in the tile is written
rnd = random.Random(23); throw = lambda x, z: rnd.seed(f"{x:.0f} {z:.0f}")  # chance goes by place, so that it falls the same way whatever is built around it
KERB = .5  # metres from the kerb to the middle of a post
CLASS = dict(primary=4, secondary=3, tertiary=2, unclassified=1, residential=1)

# Where there is room
drops = shapely.union_all([dropped(ways, road), drives]); lane = shapely.union_all([l.buffer(w / 2) for l, w, kind, side in ways if kind == 0 and not side])
busy = shapely.union_all([road, lane, clear_of]); lot = shapely.union_all(lots)
for g in (road, drops, busy, houses, town, lot): shapely.prepare(g)
CELL = 6; held = {}
def hold(x, z, r): held.setdefault((x // CELL, z // CELL), []).append((x, z, r))
def alone(x, z, r): return all(math.hypot(x - a, z - b) >= r + c for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, c in held.get((x // CELL + i, z // CELL + j), ()))
for x, z, *_ in trees: hold(x, z, .35)
for x, z in fringe: hold(x, z, .35)  # hedges, fences and walls of the gardens
for c in parked:
    for t in (-1.5, 0, 1.5): hold(c[0] + math.sin(c[2]) * t, c[1] + math.cos(c[2]) * t, .95)
steep = banks(zone); shapely.prepare(steep)
def free(x, z, r=.12, wall=.15, way=drops, off=.25):
    """Is there room for something round here: off the carriageway, clear of walls, and not in anybody's way in."""
    p = Point(x, z); return zone.contains(p) and not steep.dwithin(p, r) and not busy.dwithin(p, r + off) and not houses.dwithin(p, r + wall) and not (way and way.dwithin(p, r)) and alone(x, z, r)

items, signs, names, titles = [], [], [], {}  # (thing, x, z, heading), (picture, x, z, heading, height), (street, x, z, heading, height)
turned = lambda dx, dz: math.atan2(dx, dz)  # the heading of something that faces this way
def put(name, x, z, a, r=.12): items.append((name, x, z, a)); hold(x, z, r)
def sign(x, z, a, *plates, back=()):
    """A post with plates, from the top down. back: plates on its other side."""
    tall = 0
    for l, h in ((plates, a), (back, a + math.pi)):
        y = 2.1 + sum(HIGH[p] + .04 for p in l)
        tall = max(tall, y)
        for p in l: y -= HIGH[p] + .04; signs.append((p, x, z, h, y + HIGH[p] / 2))
    put("post26" if tall < 2.75 else "post30" if tall < 3.2 else "post34", x, z, a, .1)
HIGH = dict(yield_=.9, main=.84, first=.9, zebra=.6, zone30=.6, end30=.6, noentry=.6, oneway=.3, onewayleft=.3, nostop=.6, parking=.6, play=.6, zonefoot=.6, ring=.6, halt=.5, goods=.32, ticket=.32); HIGH["yield"] = HIGH.pop("yield_"); HIGH |= dict.fromkeys(["stop30", *[f"limit{v}" for v in limits.KNOWN]], .6) | dict(weekdays=.34, daily=.2)

class Way:
    """A place on a street with the direction of travel."""
    def __init__(self, x, z, dx, dz, w): self.x, self.z, self.dx, self.dz, self.w = x, z, dx, dz, w
    def back(self): return Way(self.x, self.z, -self.dx, -self.dz, self.w)
    def edge(self, side, along=0):
        """How far the kerb is on that side."""
        far = self.w / 2 + 3; d = float(kerb(np.array([[self.x + self.dx * along, self.z + self.dz * along]]), np.array([[-self.dz * side, self.dx * side]]), far)[0]); return d if d < far else self.w / 2
    def spot(self, side, along=0, off=KERB, r=.1, slide=(0, .8, -.8, 1.6, -1.6, 2.6, -2.6, 4, -4), **k):
        """Beside the kerb, right (1) or left (-1) of who drives here; moved a little if something is there."""
        for s in slide:
            far = self.edge(side, along + s)
            for more in (0, .35, .8, 1.4, 2.2):
                u = side * (far + off + more); x, z = self.x + self.dx * (along + s) - self.dz * u, self.z + self.dz * (along + s) + self.dx * u
                if free(x, z, r, **k): return x, z
        return None
def along(l, t, w):
    p, q, o = l.interpolate(max(0, t - .6)), l.interpolate(min(l.length, t + .6)), l.interpolate(t); k = math.dist((p.x, p.y), (q.x, q.y)) or 1
    return Way(o.x, o.y, (q.x - p.x) / k, (q.y - p.y) / k, w)
lines = shapely.STRtree([s[0] for s in streets])
def street_at(x, z, reach, ok=lambda s: True):
    """The nearest street: itself, and the place on it."""
    p = Point(x, z); l = sorted((streets[i][0].distance(p), i) for i in lines.query(p.buffer(reach)) if ok(streets[i]))
    if not l or l[0][0] > reach: return None, None
    s = streets[l[0][1]]; return s, along(s[0], s[0].project(p), s[1])
count = {}
def tell(what, n=1): count[what] = count.get(what, 0) + n
infra = [(r["g"], r["class"], dict(r["source_tags"] or []), name_of(r)) for r in layer("infra") if r["g"].intersects(zone)]
mapped = lambda *kinds: [(g if g.geom_type == "Point" else g.centroid, t, n) for g, c, t, n in infra if c in kinds and zone.contains(g)]

# Signals. Those of one junction follow one plan: its main street and the streets across take turns, and people walk while the cars beside them drive (web/src/signals.js).
at = [Way(r["x"], r["z"], r["dx"], r["dz"], r["w"]) for r in rules]; lamps, plans, lone = [], {}, set()  # lamps: (thing, x, z, heading, 0 main street or 1 across, second at which its plan begins)
lit = [i for i, r in enumerate(rules) if r["kind"] in ("stop", "lights")]; todo = set(lit)
while todo:
    group = [todo.pop()]
    for i in group: more = {k for k in todo if math.dist((at[i].x, at[i].z), (at[k].x, at[k].z)) < 30}; todo -= more; group += more
    first = max(group, key=lambda i: (at[i].w, at[i].x, at[i].z)); x, z = (sum(getattr(at[i], k) for i in group) / len(group) for k in "xz")
    if not any(rules[i]["kind"] == "stop" for i in group): lone |= set(group)
    for i in group: plans[i] = (int(abs(at[i].dx * at[first].dx + at[i].dz * at[first].dz) < .7), int(abs(round(x / 4) * 37 + round(z / 4) * 17) % 70))
for i in lit:
    r, w = rules[i], at[i]; across, start = plans[i]
    if r["kind"] == "stop":
        for side in (1, -1) if r["oneway"] and r["w"] > 6 else (1,):
            if p := w.spot(side, .4, slide=(0, .5, 1, 1.6, -.6, 2.4), way=None): lamps.append(("signal", *p, turned(-w.dx, -w.dz), across, start)); hold(*p, .12); tell("signals")
    else:
        for side in (1, -1):
            if p := w.spot(side, 2.4, way=None, slide=(0, .4, -.4, -4.8, -5.2, 1)): lamps.append(("walk", *p, turned(w.dz * side, -w.dx * side), 1 - across, start)); hold(*p, .12); tell("signals for walkers")
        if i in lone:  # a crossing between junctions has its own signals for the cars
            for v in (w,) if r["oneway"] else (w, w.back()):
                if p := v.spot(1, -3.2, way=None, slide=(0, -.5, -1, .5)): lamps.append(("signal", *p, turned(-v.dx, -v.dz), across, start)); hold(*p, .12); tell("signals")

# Signs that go with the paint.
def twin(x, z, dx, dz):
    """Does the other half of a divided road run beside this one?"""
    for i in lines.query(Point(x, z).buffer(18)):
        s = streets[i]; d = s[0].distance(Point(x, z))
        if s[3] and 2 < d < 18 and (v := along(s[0], s[0].project(Point(x, z)), 0)) and v.dx * dx + v.dz * dz < -.8: return True
    return False
def rank(w): s, _ = street_at(w.x, w.z, 2); return CLASS.get(s[2], 0) if s else 0
for r, w in zip(rules, at):
    k, face = r["kind"], turned(-w.dx, -w.dz)
    if k == "zebra":
        for v in (w,) if r["oneway"] else (w, w.back()):
            for side in (1, -1) if r["oneway"] else (1,):
                if p := v.spot(side, -2.5, way=None, slide=(0, -.5, .4, -1, -1.8, -3)): sign(*p, turned(-v.dx, -v.dz), "zebra"); tell("zebra signs")
    elif k in ("yield", "yield_ring"):
        if p := w.spot(1, 0): sign(*p, face, "yield", *(["ring"] if k == "yield_ring" else [])); tell("give way")
        s, _ = street_at(w.x, w.z, 2)
        if r.get("calm") and s and (p := w.spot(-1, -7)): sign(*p, turned(w.dx, w.dz), "zone30", back=["end30"]); tell("30 zones")
    elif k == "priority":
        if p := w.spot(1, 0, slide=(0, 1, -1, 2, -2, 4, 6)): sign(*p, face, "main" if rank(w) >= 3 else "first"); tell("priority")
    elif k == "oneway" and not twin(w.x + w.dx * 12, w.z + w.dz * 12, w.dx, w.dz):
        for side, what in ((1, "onewayleft"), (-1, "oneway")):
            if p := w.spot(side, 0): sign(*p, turned(w.dz * side, -w.dx * side), what); tell("one-way")

# Speed limits (limits.py), on the right; after a junction where there is room.
for x, z, dx, dz, w, plates, back in limits.SIGNS:
    if not zone.contains(Point(x, z)) or plates[0] == "zone30" and any(s[0] == "zone30" and math.dist(s[1:3], (x, z)) < 30 for s in signs): continue
    if p := Way(x, z, dx, dz, w).spot(1, 0, slide=(0, 2, 4, -2, 6, 9, 12, 16, 20)): sign(*p, turned(-dx, -dz), *plates, back=back); tell("speed limits")

# No entry at the far end of a one-way street, unless its other half runs beside it.
ends = [(Point(s[0].coords[0]), s) for s in streets if s[3]]
for s in streets:
    l, w, cls, oneway, link, name = s
    if not oneway or link or l.length < 25 or cls not in CLASS: continue
    e = along(l, l.length - 5, w); last = Point(l.coords[-1])
    if any(p.dwithin(last, 1) for p, o in ends if o is not s): continue
    if twin(e.x, e.z, e.dx, e.dz): continue
    for side in (1, -1):
        if p := e.spot(side, 0): sign(*p, turned(e.dx, e.dz), "noentry"); tell("no entry")

# Living streets and pedestrian streets begin where they leave another street.
others = shapely.STRtree([s[0] for s in streets if s[2] in CLASS])
for r in layer("segments"):
    if r["class"] not in ("living_street", "pedestrian") or not name_of(r) or not r["g"].intersects(zone) or r["g"].geom_type != "LineString" or r["g"].length < 30: continue
    for l in (r["g"], shapely.reverse(r["g"])):
        if not len(others.query(Point(l.coords[0]), predicate="dwithin", distance=.8)): continue
        w = along(l, 4, 5)
        if p := w.spot(1, 0, off=.2, slide=(0, 1, 2, 3, 4, 6)): sign(*p, turned(-w.dx, -w.dz), *(["play"] if r["class"] == "living_street" else ["zonefoot", "goods"])); tell("living and pedestrian streets")

# Bus stops, with what the map says they have.
for g, t, n in mapped("bus_stop"):
    s, w = street_at(g.x, g.y, 14, lambda s: s[2] in DRIVE)
    if not w: continue
    side = (g.x - w.x) * -w.dz + (g.y - w.z) * w.dx
    if side < -.4: w = w.back()  # buses stop on their right
    p = (g.x, g.y) if free(g.x, g.y, .1, way=None) and busy.dwithin(g, 2.2) else w.spot(1, 0, way=None)
    if not p: continue
    a = turned(-w.dx, -w.dz); put("busstop", *p, a); tell("bus stops"); signs.append(("halt", *p, a, 2.62)); signs.append(("halt", *p, a + math.pi, 2.62)); v = Way(p[0], p[1], w.dx, w.dz, 0); inward = turned(w.dz, -w.dx)
    if t.get("shelter") == "yes":
        for back in (3.4, -3.4, 4.6, -4.6, 6):
            for off in (1.05, 1.4, .8, 1.9, 2.5):
                x, z = v.x - v.dx * back - v.dz * off, v.z - v.dz * back + v.dx * off
                if all(free(x + v.dx * k - v.dz * q, z + v.dz * k + v.dx * q, .25, wall=.05, off=.1) for k in (-1.8, 0, 1.8) for q in (-.55, .55)): break
            else: continue
            put("shelter", x, z, inward, .9); hold(x - v.dx * 1.4, z - v.dz * 1.4, .8); hold(x + v.dx * 1.4, z + v.dz * 1.4, .8); tell("shelters"); break
    elif t.get("bench") == "yes" and (q := v.spot(1, -2.4, off=1.5, r=.6)): put("bench", *q, inward, .8)
    if t.get("bin") == "yes" and (q := v.spot(1, .9, off=.3, r=.2, way=None)): put("bin", *q, inward, .25); tell("bins")

# Street names at every corner of two named streets.
knots = {}
for l, w, cls, oneway, link, name in [*streets, *[(r["g"], 5, r["class"], 0, 0, name_of(r)) for r in layer("segments") if r["class"] in ("pedestrian", "living_street") and r["g"].geom_type == "LineString"]]:
    if not name or l.length < 6: continue
    for m in (l, shapely.reverse(l)):
        c = m.coords[0]; q = m.interpolate(min(9, m.length)); k = math.dist(c[:2], (q.x, q.y)) or 1; knots.setdefault((round(c[0]), round(c[1])), {}).setdefault(name, ((q.x - c[0]) / k, (q.y - c[1]) / k, w))
done = []
for (x, z), arms in sorted(knots.items(), key=lambda k: -max(v[2] for v in k[1].values())):
    if len(arms) < 2 or not zone.contains(Point(x, z)) or any(math.dist((x, z), d) < 26 for d in done): continue
    (n1, a), (n2, b) = list(arms.items())[:2]; found = None
    for s in (1, -1):  # the corner between them, then the one across
        for far in [f * .5 for f in range(4, 30)]:
            u, v = a[0] + b[0], a[1] + b[1]
            if math.hypot(u, v) < .5: u, v = -a[1], a[0]  # one street changes its name
            k = math.hypot(u, v); p = (x + s * u / k * far, z + s * v / k * far)
            if free(*p, .1, off=.4): found = p; break
        if found: break
    if not found: continue
    done.append((x, z)); put("post30", *found, 0, .1); tell("street names")
    for (n, arm), y in zip(((n1, a), (n2, b)), (2.95, 2.75)): names.append((titles.setdefault(n, len(titles)), *found, math.atan2(-arm[1], arm[0]), y))

# Lamps: tall ones on through streets, small ones at home, old ones in the pedestrian streets.
for l, w, cls, oneway, link, name in streets:
    if cls not in CLASS or l.length < 16: continue
    big = CLASS[cls] >= 2; t, side = 9., 1
    while t < l.length - 4:
        v = along(l, t, w); p = v.spot(side, 0, r=.5, off=.7, slide=(0, 1.2, -1.2, 2.5, -2.5, 4), wall=-.3)
        if p and not any(math.dist(p, q[1:3]) < 17 for q in items if q[0] in ("lamp", "homelamp") and abs(q[1] - p[0]) < 17): put("lamp" if big else "homelamp", *p, turned(v.dz * side, -v.dx * side)); tell("lamps")
        t += 31 if big else 33; side = side if oneway and w > 5 else -side
inner = [r["g"].intersection(zone) for r in layer("segments") if r["class"] == "pedestrian" and r["g"].geom_type == "LineString"]; inner = [p for g in inner for p in shapely.get_parts(shapely.line_merge(shapely.union_all([g]))) if p.geom_type == "LineString" and p.length > 14]
for l in inner:
    t, side = 6., 1
    while t < l.length - 3:
        v = along(l, t, 5)
        if (p := v.spot(side, 0, off=.8, r=.7, slide=(0, 1.5, -1.5, 3))) and not any(q[0] == "globe" and math.dist(p, q[1:3]) < 14 for q in items): put("globe", *p, turned(v.dz * side, -v.dx * side), .15); tell("old lamps")
        t += 26; side = -side
for g, t, n in mapped("street_lamp"):
    if free(g.x, g.y): put("homelamp", g.x, g.y, 0); tell("lamps")

# The market.
MARKETS = json.loads((Path(__file__).parents[1] / "markets.json").read_text())
for r in layer("land_use"):
    m = MARKETS.get(name_of(r) or "")
    if not m or r["class"] not in ("pedestrian", "plaza"): continue
    q = list(r["g"].minimum_rotated_rectangle.exterior.coords); a, b = max(((q[i], q[i + 1]) for i in (0, 1)), key=lambda e: math.dist(*e)); L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); c = r["g"].centroid
    room = r["g"].buffer(-1.5); left = m["stalls"]; water = [g for g, *_ in mapped("fountain", "artwork")]
    for row in m["rows"]:
        for i in range(-12, 13):
            s = 1 if row > 0 else -1; x, z = c.x + d[0] * i * 3.9 - d[1] * row, c.y + d[1] * i * 3.9 + d[0] * row; box = LineString([(x - d[0] * 1.5, z - d[1] * 1.5), (x + d[0] * 1.5, z + d[1] * 1.5)]).buffer(1.1, cap_style="flat")
            if not left or not room.contains(box) or houses.dwithin(box, 4) or any(box.distance(p) < 5 for p in water) or not all(free(x + d[0] * k, z + d[1] * k, 1, way=None) for k in (-1.1, 0, 1.1)): continue
            left -= 1; throw(x, z); put(f"stall{rnd.choice((1, 1, 2, 2, 3, 4))}", x, z, turned(d[1] * s, -d[0] * s), 1.2); hold(x + d[0], z + d[1], 1.1); hold(x - d[0], z - d[1], 1.1); tell("market stalls")

# In front of the shops.
KIND = [KIND_NAMES[s[5]] for s in shops]
for n, (s, kind) in enumerate(zip(shops, KIND)):
    x, z, nx, nz, w = s[0] / 10, s[1] / 10, s[2] / 1000, s[3] / 1000, s[4] / 10; tx, tz = nz, -nx; throw(x, z); door = -1 if n % 2 else 1  # the side its door is on, as in shops.js
    spot = lambda u, out: (x + tx * u + nx * out, z + tz * u + nz * out); hold(*spot(door * (w / 2 - .6), .8), .55); face = turned(nx, nz); paved = town.contains(Point(spot(0, 2)))
    def stands(name, u, out, r, a=0., gap=1.):  # leaves a way past
        p = spot(u, out)
        if free(*p, r, wall=0, off=gap): put(name, *p, face + a, r); return p
    if kind == "flowers":
        if stands("buckets", -door * (w / 2 - .8), .75, .5): tell("flower stands")
    elif kind == "food" and rnd.random() < .6:
        if stands("crates", -door * (w / 2 - 1.1), .7, .5): hold(*spot(-door * (w / 2 - .5), .7), .5); tell("crates")
    if kind in ("cafe", "bakery", "restaurant") and (paved or not busy.dwithin(Point(spot(0, 1.9)), 2.2)):
        t, c, shade = rnd.choice((1, 2)), rnd.choice((1, 2)), rnd.choice((1, 2, 3, 4)); u = -(w / 2 - .7)
        for row in (1.95, 4.3) if paved and kind != "bakery" else (1.95,):
            u = -(w / 2 - .7)
            while u < w / 2 - .3:
                if p := stands(f"table{t}", u, row, .78, gap=.6):
                    tell("café tables"); start = rnd.random() * 6
                    for i in range(rnd.choice((2, 3, 3, 4))): b = start + i * 1.57; items.append((f"chair{c}", p[0] + math.sin(b) * .62, p[1] + math.cos(b) * .62, b + math.pi + (rnd.random() - .5) * .5))
                    if kind != "bakery" and shade % 2 == round(u) % 2: items.append((f"parasol{shade}", p[0] + tx * .85, p[1] + tz * .85, face)); hold(p[0] + tx * .85, p[1] + tz * .85, .1)
                u += 2.15
    if kind in ("cafe", "bakery", "restaurant", "flowers", "fashion", "books", "home") and rnd.random() < .5 and (paved or not busy.dwithin(Point(spot(0, 1.3)), 1.2)) and stands(f"aboard{dict(cafe=2, bakery=2, restaurant=1).get(kind, 3)}", door * (w / 2 - 1.5), 1.6 if paved else 1.1, .35, gap=.7): tell("boards")

# Single things from the map.
def wall_near(x, z, reach):  # the nearest wall: the place on it, and which way it looks
    p = Point(x, z); q = shapely.shortest_line(shapely.boundary(houses.intersection(p.buffer(reach + 1))), p) if houses.dwithin(p, reach) else None
    if not q or q.length < .05: return None
    (a, b), (c, e) = q.coords; k = -1 if houses.contains(p) else 1; return a, b, k * (c - a) / q.length, k * (e - b) / q.length
def to_street(x, z): _, w = street_at(x, z, 40); return turned(w.x - x, w.z - z) if w else 0
def near(x, z, r, **k):  # a free place at this point or close by
    for far in (0, .6, 1.2, 2, 3, 4.5):
        for i in range(1 if not far else 8):
            p = x + math.sin(i * .785) * far, z + math.cos(i * .785) * far
            if free(*p, r, **k): return p
for g, t, n in mapped("bench"):
    if p := near(g.x, g.y, .6): put("bench", *p, to_street(*p), .85); tell("benches")
for g, t, n in mapped("waste_basket"):
    if p := near(g.x, g.y, .2): put("bin", *p, to_street(*p), .25); tell("bins")
for g, t, n in mapped("post_box"):
    if p := near(g.x, g.y, .28): put("postbox", *p, to_street(*p), .4); tell("letter boxes")
for g, t, n in mapped("recycling"):
    if t.get("recycling_type") == "centre": continue
    l = (["igloow", "igloog", "igloob"] if t.get("recycling:glass_bottles") == "yes" else []) + (["clothes"] if t.get("recycling:clothes") == "yes" else []); a = to_street(g.x, g.y)
    for i, what in enumerate(l or ["clothes"]):
        if p := near(g.x + math.cos(a) * i * 1.85, g.y - math.sin(a) * i * 1.85, .85, off=.1): put(what, *p, a, .9); tell("containers")
for g, t, n in mapped("vending_machine"):
    if "cigarettes" in t.get("vending", "") and (q := wall_near(g.x, g.y, 8)): put("smokes", q[0], q[1], turned(q[2], q[3]), .3); tell("cigarette machines")
    elif "parking" in t.get("vending", "") and (p := near(g.x, g.y, .22)): put("meter", *p, to_street(*p), .3); tell("ticket machines")
for g, t, n in mapped("charging_station"):
    for i in range(min(3, max(1, int(t["capacity"]) // 2 if str(t.get("capacity", "")).isdigit() else 1))):
        if p := near(g.x + i * 2.6, g.y, .25): put("charger", *p, to_street(*p), .4); tell("charging points")
kerbs = road.boundary; shapely.prepare(kerbs)
def off_road(p):
    """Bollards that the map has beside a street can end up on the carriageway, whose width is assumed: those go behind the kerb. None is left for one in the middle of the street."""
    if not road.dwithin(p, .2): return p
    a, b = shapely.shortest_line(kerbs, p).coords; d = math.dist(a, b)
    if d > 2.2: return None
    if d < .01: return next((q for i in range(12) if not road.dwithin(q := Point(p.x + math.sin(i * .5236) * .35, p.y + math.cos(i * .5236) * .35), .2)), None)
    k = (.3 if road.contains(p) else -.3) / d; q = Point(a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k); return None if road.dwithin(q, .2) else q
for g, c, t, n in infra:
    if c != "bollard" or not zone.contains(g): continue
    for i in range(1 if g.geom_type == "Point" else int(g.length // 1.5) + 1):
        p = g if g.geom_type == "Point" else g.interpolate(i * 1.5)
        if not (p := off_road(p)): tell("bollards left out"); continue
        if not houses.dwithin(p, .1) and alone(p.x, p.y, .1): put("bollard" if t.get("bollard") == "removable" or c == "bollard" and n else "steelpost", p.x, p.y, 0, .1); tell("bollards")
for g, t, n in mapped("information"):
    if t.get("information") in ("board", "map") and (p := near(g.x, g.y, .5)): put("board", *p, to_street(*p), .6); tell("boards with the town's history")
    elif t.get("information") == "guidepost" and (p := near(g.x, g.y, .1)): put("guide", *p, to_street(*p)); tell("guideposts")

# Bicycles: at the mapped racks as many as fit, and small racks by rule in the pedestrian streets.
def racks(x, z, n, full, a):
    throw(x, z)
    for i in range(n):
        u = (i - (n - 1) / 2) * .95; p = x + math.cos(a) * u, z - math.sin(a) * u
        if not free(*p, .4, wall=.35, off=.1): continue
        items.append(("rack", *p, a)); tell("bicycle racks"); hold(p[0] + math.sin(a) * .5, p[1] + math.cos(a) * .5, .35); hold(p[0] - math.sin(a) * .5, p[1] - math.cos(a) * .5, .35)
        for side in (-1, 1):
            if rnd.random() < full: items.append((f"bike{rnd.choice((1, 1, 1, 2, 3, 4))}", p[0] + math.cos(a) * side * .23 + math.sin(a) * rnd.uniform(-.12, .12), p[1] - math.sin(a) * side * .23, a + (math.pi if rnd.random() < .4 else 0) + rnd.uniform(-.06, .06))); tell("bicycles")
for g, t, n in mapped("bicycle_parking", "bicycle_rental"):
    if t.get("bicycle_parking") == "building" or houses.contains(g): continue
    cap = int(t["capacity"]) if str(t.get("capacity", "")).isdigit() else 8; q = wall_near(g.x, g.y, 9); racks(g.x, g.y, min(14, max(2, cap // 2)), .55, turned(q[2], q[3]) if q else to_street(g.x, g.y))
for l in inner:
    for t in range(16, int(l.length) - 4, 38):
        v = along(l, t, 5); side = 1 if t // 38 % 2 else -1
        if p := v.spot(side, 0, off=1.4, r=1.3): racks(*p, 4, .5, turned(v.dz * side, -v.dx * side))
    for t in range(10, int(l.length) - 2, 34):
        v = along(l, t, 5); side = 1 if t // 34 % 2 else -1; a = turned(v.dz * side, -v.dx * side)
        if (p := v.spot(side, 0, off=.9, r=.6)) and rnd.random() < .7:
            put("bench", *p, a, .9); tell("benches")
            if q := Way(*p, v.dx, v.dz, 0).spot(1, 1.5, off=0, r=.2, slide=(0, .3, -3, -3.3)): put("bin", *q, a, .25); tell("bins")
        if p := v.spot(-side, 5, off=.7, r=.5): put("tub", *p, 0, .55); tell("flower tubs")

# Boxes for power and telephone, at the back of the sidewalk, but not in front of a landmark.
sights = shapely.union_all([g for name, g in hands])
for l, w, cls, oneway, link, name in streets:
    if cls not in CLASS: continue
    throw(*l.coords[0]); t = rnd.uniform(15, 90)
    while t < l.length - 8:
        v = along(l, t, w); side = rnd.choice((1, -1)); a = turned(v.dz * side, -v.dx * side)
        if (p := v.spot(side, 0, off=SIDEWALK - .24, r=.2, wall=-.03, slide=(0, 2, -2, 4))) and not sights.dwithin(Point(*p), 9):
            put("cabinet" if rnd.random() < .55 else "switchbox", *p, a, .65); tell("power boxes")
            if rnd.random() < .3 and (q := Way(*p, v.dx, v.dz, 0).spot(1, 1.25, off=0, r=.2, wall=-.03, slide=(0,))): put("switchbox", *q, a, .4); tell("power boxes")
        t += rnd.uniform(90, 170)

# Car parks: a sign at the way in, with the ticket rule where it costs something.
for g, c, t, n in infra:
    if c != "parking" or g.geom_type != "Polygon" or g.area < 350 or t.get("access") in ("private", "no") or t.get("parking") in ("underground", "multi-storey", "street_side") or not zone.contains(g): continue
    _, w = street_at(g.centroid.x, g.centroid.y, 80, lambda s: s[2] in CLASS)
    if not w: continue
    e = shapely.shortest_line(g, Point(w.x, w.z)).coords[0]
    if p := near(*e, .1): sign(*p, to_street(*p), "parking", *(["ticket"] if t.get("fee") == "yes" else [])); tell("car park signs")
for l, w, cls, oneway, link, name in streets:  # no stopping on the main roads
    if CLASS.get(cls, 0) < 3 or link: continue
    for t in range(60, int(l.length) - 20, 170):
        for v in (along(l, t, w),) if oneway else (along(l, t, w), along(l, t, w).back()):
            if p := v.spot(1, 0): sign(*p, turned(-v.dx, -v.dz), "nostop"); tell("no stopping")

# Covers in the road (repairs.py), caps over valves, gullies along the kerb, and what grows in its joints.
edge = road.boundary; shapely.prepare(edge)
items += [("cover", x, z, a) for x, z, a in covers]; tell("manhole covers", len(covers))
for l, w, kind, side in ways:
    if kind not in (0, 2) or l.length < 12: continue
    throw(*l.coords[0])
    if not side:
        for t in range(8, int(l.length) - 3, 44): v = along(l, t + rnd.uniform(-3, 3), w); u = rnd.uniform(-.8, .8); items.append(("cover", v.x - v.dz * u, v.z + v.dx * u, rnd.random() * 6)); tell("manhole covers")
        continue
    for t in range(11, int(l.length) - 3, 27):
        v = along(l, t, w)
        for s in (-1, 1):
            u = s * (v.edge(s) - .2); x, z = v.x - v.dz * u, v.z + v.dx * u
            if .1 < edge.distance(Point(x, z)) < .3 and road.contains(Point(x, z)): items.append(("drain", x, z, turned(v.dz, -v.dx))); tell("gullies")
        if t % 5 == 0 and (p := v.spot(rnd.choice((1, -1)), 0, off=1.1, r=.4)): items.append(("hatch", *p, turned(v.dz, -v.dx))); tell("covers in the sidewalk")
    t = rnd.uniform(4, 40)
    while t < l.length - 3:  # caps over valves, often two or three together
        v = along(l, t, w); u = rnd.uniform(-.8, .8) * w / 2
        for k in range(rnd.choice((1, 1, 2, 3))): f = k * .45; items.append(("cap", v.x + v.dx * f - v.dz * u, v.z + v.dz * f + v.dx * u, turned(v.dx, v.dz))); tell("valve caps")
        t += rnd.uniform(15, 60)
    main = CLASS.get(next((s[2] for s in streets if s[0] is l), ""), 0) >= 3; t = rnd.uniform(0, 9)
    while t < l.length:  # less where many cars pass
        v = along(l, t, w); s = rnd.choice((-1, 1)); u = s * (v.edge(s) + rnd.choice((-.01, -.01, .15))); x, z = v.x - v.dz * u, v.z + v.dx * u
        if edge.distance(Point(x, z)) < .2: items.append((rnd.choice(("weed1", "weed2", "weed3")), x, z, rnd.random() * 6)); tell("weeds")
        t += rnd.expovariate(1 / (14 if main else 6))

own = lambda l: [q for q in l if base.X0 <= q[1] < base.X1 and base.Z0 <= q[2] < base.Z1]
out_there = shapely.union_all([road.buffer(-.05), *PARTS]); shapely.prepare(out_there); keep = lambda l: [q for q in l if q[0] in ("cover", "drain", "hatch", "cap", "weed1", "weed2", "weed3") or not shapely.contains_xy(out_there, q[1], q[2])]  # what the map has beside a street or stream can end up in it
lamps = own(keep(lamps)); items, signs, names = own(keep(items)), own(keep(signs)), own(names); used = sorted({n[0] for n in names}); names = [(used.index(n[0]), *n[1:]) for n in names]; titles = [list(titles)[i] for i in used]
THINGS, PICTURES = sorted({i[0] for i in items}), sorted({s[0] for s in signs})
flat = lambda l, kinds: [round(v * 100) if k else (kinds.index(v) if kinds else v) for q in l for k, v in enumerate(q)]
print("furniture", len(items), "signs", len(signs), count)
dump("furniture.json", dict(lamps=[[int(n == "walk"), round(x * 100), round(z * 100), round(a * 100), k, s] for n, x, z, a, k, s in lamps], things=THINGS, items=flat(items, THINGS), pictures=PICTURES, signs=flat(signs, PICTURES), streets=titles, names=flat(names, None)))
