"""Keeps what the game needs of the property cadastre: python -I tools/pack_cadastre.py bgl-cadastre.json.gz DATA/cadastre.json.gz

Out come, in centimetres from the origin of the city (x east, z south), each line as its first point and then the steps from point to point: `plots` [use, address, rings],
`ground` [use, rings] (what the land is used for, plot by plot of the map), `lines` [what, points] of recorded barriers, `trees` [x, z] that were surveyed one by one.
The surveyors draw one edge of a wall or a hedge, its right or its left one (codes ending in 1 and 2), and sometimes both. Two edges less than 1.5 m apart become one line in the middle."""
import gzip
import json
import sys
import numpy as np
import shapely

E0, N0 = 368785, 5650566  # as in world/base.py
WHAT = {"1740": "fence", "1700": "wall", "1701": "wall", "1702": "wall", "1720": "retaining", "1721": "retaining", "1722": "retaining", "1101": "hedge", "1102": "hedge"}
NEAR = 1.5
raw = json.load(gzip.open(sys.argv[1])); off = np.array(raw["offset"]); layers = raw["layers"]

def points(q): p = np.cumsum(np.array(q).reshape(-1, 2), 0) + off - np.array([E0, N0]) * 100; return p * [1, -1]
def steps(p): return np.diff(np.round(np.asarray(p)).astype(int), axis=0, prepend=0).ravel().tolist()
def middle(edges):
    """Lines in the middle between edges that run side by side; an edge without a partner stays."""
    tree, gone, out = shapely.STRtree(edges), np.zeros(len(edges), bool), []
    for i in np.argsort([-l.length for l in edges]):
        if gone[i] or edges[i].length < .5: continue
        l = edges[i]; n = max(1, round(l.length / 1.)); p = shapely.get_coordinates(l.interpolate(np.linspace(0, l.length, n + 1))); m = p.copy(); band = l.buffer(NEAR, cap_style="flat")
        for j in tree.query(band, predicate="intersects"):
            if j == i or gone[j]: continue
            inside = edges[j].intersection(band).length / max(edges[j].length, .01)
            if inside < .8: continue
            gone[j] = True; q = shapely.shortest_line(shapely.points(p), edges[j]); d = shapely.length(q); c = shapely.get_coordinates(q)[1::2]; k = d < NEAR; m[k] = (p[k] + c[k]) / 2
        gone[i] = True; out.append(shapely.LineString(m).simplify(.08) if n > 1 else l)
    return out

plots = [[o["tntxt"].split(";")[0], o["lagebeztxt"], [steps(points(r)) for r in part]] for o in layers["ave:Flurstueck"] for part in o["g"]]
ground = [[o["nutzart"] + (": " + o["bez"] if "bez" in o else ""), [steps(points(r)) for r in part]] for o in layers["ave:Nutzung"] for part in o["g"]]
edges, seen = {}, set()
for k, field in (("adv:AX_SonstigesBauwerkOderSonstigeEinrichtung", "bauwerksfunktion"), ("adv:AX_Vegetationsmerkmal", "bewuchs")):
    for o in layers[k]:
        if (what := WHAT.get(o.get(field))) and not o.get("point"):
            for part in o["g"]:
                p = points(part[0]) / 100; key = (what, *sorted((tuple(p[0]), tuple(p[-1]))), len(p))
                if len(p) > 1 and key not in seen: seen.add(key); edges.setdefault((what, o.get(field)[-1] != "0"), []).append(shapely.LineString(p))
lines = [[w, steps(shapely.get_coordinates(l) * 100)] for (w, double), e in edges.items() for l in (middle(e) if double else e) if l.length > .5]
trees = [points(o["g"][0][0])[0].tolist() for o in layers["adv:AX_Vegetationsmerkmal"] if o.get("point") and o.get("bewuchs") in ("1011", "1012")]
print("plots", len(plots), "land use", len(ground), "barriers", {w: (sum(l[0] == w for l in lines), round(sum(shapely.LineString(np.cumsum(np.array(l[1]).reshape(-1, 2), 0) / 100).length for l in lines if l[0] == w)), "m") for w in sorted({l[0] for l in lines})}, "trees", len(trees))
with open(sys.argv[2], "wb") as f: f.write(gzip.compress(json.dumps(dict(source=raw["source"], plots=plots, ground=ground, lines=lines, trees=trees), separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
