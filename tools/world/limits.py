"""Signs for the speed limits that the map knows, where the German rules want them: where a limit begins, changes or ends on a street, and again after junctions.

In town 50 goes without a sign. 30 in side streets is a zone with a sign at its entrance; those that leave a street with more priority are found in markings.py, the
others here. The map gives limits for stretches of a street, by direction and by time of day; where it has none, no sign is put up. Worked out for the whole city at once,
since how far it is to the last sign depends on what lies beyond a tile."""
import math
import re
import numpy as np
import shapely
import shapely.ops
from . import base

RANK = dict(motorway=5, trunk=5, primary=4, secondary=3, tertiary=2, unclassified=1, residential=1)
AGAIN, AFTER = 260, 9  # metres: how far apart the same sign stands on one way; how far behind a junction, before half the street that crosses is added
SIGNS = []  # (x, z, dx, dz, width, plates, plates on the back): a place on the middle of a street, the way one drives there, and what stands on the right
KNOWN = {5, 10, 20, 30, 50, 60, 70, 100}  # what signs.js can draw


class Way:  # a stretch of street in one direction, from one point where something changes to the next
    def __init__(self, a, b, line, rank, limit, timed, name, w, ring): self.a, self.b, self.line, self.rank, self.limit, self.timed, self.name, self.w, self.ring = a, b, line, rank, limit, timed, name, w, ring
    def heading(self, end):
        l = self.line; t = l.length if end else 0; p, q = l.interpolate(max(0, t - 6)), l.interpolate(min(l.length, t + 6)); k = math.dist((p.x, p.y), (q.x, q.y)) or 1; return (q.x - p.x) / k, (q.y - p.y) / k


def ways():
    """Every street of the map, cut where streets meet and where a limit changes."""
    from .levels import WIDTH, oneway
    import json
    wide = json.loads(p.read_text()) if (p := base.SRC / "road-widths.json").exists() else {}; out = []
    for r in base.LAYERS["segments"][0]:
        if r["subtype"] != "road" or r["class"] not in RANK or r["g"].geom_type != "LineString" or r["g"].length < 1: continue
        l, limits = r["g"], r["speed_limits"] or []; nodes = {round(c["at"], 6): c["connector_id"] for c in r["connectors"] or []}; nodes.setdefault(0., r["id"] + "a"); nodes.setdefault(1., r["id"] + "b")
        for q in limits:
            for t in q["between"] or []: nodes.setdefault(round(t, 6), f"{r['id']} {t:.5f}")
        at = sorted(nodes)
        for s, t in zip(at[:-1], at[1:]):
            if (t - s) * l.length < .5: continue
            part = shapely.ops.substring(l, s, t, normalized=True); mid = (s + t) / 2
            for way in ("forward",) if oneway(r) else ("forward", "backward"):
                limit = timed = None
                for q in limits:
                    v, when = (q["max_speed"] or {}).get("value"), q["when"] or {}
                    if v not in KNOWN or when.get("heading") not in (None, way) or q["between"] and not q["between"][0] <= mid <= q["between"][1]: continue
                    if when.get("during"): timed = (v, when["during"])
                    elif not (when.get("mode") or when.get("vehicle") or when.get("using") or when.get("recognized")): limit = v
                e = (nodes[s], nodes[t], part) if way == "forward" else (nodes[t], nodes[s], shapely.reverse(part)); out.append(Way(*e, RANK[r["class"]], limit, timed, base.name_of(r), wide.get(r["id"], WIDTH[r["class"]]), r["subclass"] == "link"))
    return out


def prepare():
    all_ = ways(); into, out = {}, {}
    for w in all_: into.setdefault(w.b, []).append(w); out.setdefault(w.a, []).append(w)
    must, may = [], []
    for n in sorted(out):
        for w in out[n]:
            if w.ring or w.rank == 5: continue
            u = w.heading(0); come = [v for v in into.get(n, []) if v.b == w.a and not (v.a == w.b and abs(v.line.length - w.line.length) < .1)]
            on = [v for v in come if (h := v.heading(1))[0] * u[0] + h[1] * u[1] > .6 and (v.name == w.name or abs(v.rank - w.rank) <= 1)]; before = max(on, key=lambda v: (v.name == w.name, v.rank)) if on else None  # the street that goes on here
            cross = [v for v in [*come, *out[n]] if v is not w and v is not before and abs((h := v.heading(v in come))[0] * u[1] - h[1] * u[0]) > .4]; others = [v for v in come if v is not before]
            zone = w.limit == 30 and w.rank == 1; plates, back, need = None, (), False
            if zone:
                if before and before.rank == 1 and before.limit not in (None, 30) or not cross and before and before.limit not in (None, 30): plates, back, need = ["zone30"], ["end30"], True
            elif w.timed and w.timed[0] != w.limit: plates = [f"limit{w.timed[0]}", hours(w.timed[1])]; need = not before or before.timed != w.timed
            elif w.limit and w.limit != 50: plates = [f"limit{w.limit}"]; need = before.limit != w.limit if before else any(v.limit != w.limit for v in others)
            elif w.limit == 50 and before and before.limit not in (None, 50) and not (before.limit == 30 and before.rank == 1): plates, need = ["stop30" if before.limit == 30 else "limit50"], True
            elif before and before.timed and not w.timed and w.limit == before.limit: plates, need = ["stop30"], True
            if not plates or None in plates or not need and not cross: continue
            t = min(AFTER + max([v.w / 2 for v in cross], default=-5), w.line.length * .6); p = w.line.interpolate(t); q, o = w.line.interpolate(min(w.line.length, t + 1)), w.line.interpolate(max(0, t - 1)); k = math.dist((q.x, q.y), (o.x, o.y)) or 1
            (must if need else may).append((p.x, p.y, (q.x - o.x) / k, (q.y - o.y) / k, w.w, plates, list(back)))
    for need, l in ((True, must), (False, may)):
        for s in sorted(l, key=lambda s: s[:2]):
            near = 25 if need else AGAIN
            if not any(o[5] == s[5] and math.dist(o[:2], s[:2]) < near and o[2] * s[2] + o[3] * s[3] > .3 for o in SIGNS): SIGNS.append(s)
    count = {}
    for s in SIGNS: count[" ".join(s[5])] = count.get(" ".join(s[5]), 0) + 1
    print("speed limits:", round(sum(w.line.length for w in all_ if w.limit)), "of", round(sum(w.line.length for w in all_)), "m of lanes with one in the map; signs", count)


def hours(during): return {"07:00-17:00": "daily", "Mo-Fr07:00-17:00": "weekdays"}.get(re.sub(r"\s", "", during))
