"""How wide the carriageways are, from what the map knows, the cadastre, the NRW aerial photos and the surveyed houses.
usage: measure_roads.py DATA PACK.bin [PACK.bin ...]     the packs come from tools/fetch_aerial.js
Writes DATA/road-widths.json {id of a segment: metres}. levels.py reads it; a street that is not in it gets the usual width of its class.

The map gives a width for few streets (width:carriageway or width, from Overture or DATA/osm-streets.json of tools/fetch_osm.py). Most others lie in the cadastre's
land use "Straßenverkehr", which is the carriageway from kerb to kerb, parking strips included; the sidewalks beside it are "Weg". Its width is measured across, both
sides on their own since the map's line need not run in the middle, and the narrower quarter of a segment taken, so that parking bays, turning places and junctions
do not widen all of it (half a metre off where the map knows a width, and .2 m wider in the middle).
Service ways and what the cadastre misses fall back on the photo: it is laid out straight along the street, 25 m at a time, and searched for the pair of edges that
runs along all of it, darker asphalt inside and brighter stone outside. Shade, parked cars and patched asphalt make a single find unsure, so the finds of a whole
street are averaged and pull the usual width of its class (moved by the lanes the map counts) only part of the way. Such a street gets no wider than the room between
the houses on its two sides; a service way also stays within the strip free of plants. Over streets crowns hang, so there they do not count."""
import gzip, io, json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d, map_coordinates, uniform_filter1d
from fetch_osm import load, metres, tags

DATA = Path(sys.argv[1]); R, HALF = .2, 11  # m per pixel; how far to each side
USUAL = dict(primary=9, secondary=8, tertiary=7, residential=6.2, unclassified=6.2, living_street=5.5, service=4.2); LEAST = dict(primary=6.5, secondary=6.5, tertiary=5.5, service=3)
TRUST = .4  # how far the finds pull the usual width
LANE, NARROW = 3.1, 4.5  # metres: a lane where the map counts three or more; a street that it gives one lane for both directions
MOVE, EASE = 3, 12  # metres: how far a line is moved at most to the middle of its carriageway; over how much of it it returns to where other ways meet it
PAVED = 1.5  # metres: where the cadastre's carriageway reaches up to a house (a forecourt, a turning place), the narrowest sidewalk is left in front of it
LEVEL = 30  # metres around a bridge or a tunnel where streets keep the map's line and do not take the cadastre's width
REACH, WIDER = 20, 3  # how far to each side houses and the kerb are looked for; how much wider than usual the cadastre may make a street (it widens at junctions)
lod = json.load(gzip.open(DATA / "lod2.json.gz")); E0, N0 = lod["origin"]; utm = Transformer.from_crs(4326, 25832, always_xy=True); osm = load(DATA)
houses = shapely.STRtree([shapely.make_valid(shapely.Polygon(np.array(f[1]).reshape(-1, 3)[:, :2] / 100)) for b in lod["buildings"] if not (b[1] or "").startswith("53001") for f in b[5] if f[0] == 2 and len(f[1]) >= 12])
cad = json.load(gzip.open(DATA / "cadastre.json.gz")); ring = lambda d: np.cumsum(np.array(d, float).reshape(-1, 2), 0) / 100  # x east, z south, as here
parcel = shapely.make_valid(shapely.union_all([shapely.Polygon(ring(r[0]), [ring(q) for q in r[1:] if len(q) > 7]).buffer(0) for u, r in cad["ground"] if u == "Straßenverkehr" and len(r[0]) > 7]))  # the carriageways
rim = shapely.get_parts(shapely.segmentize(parcel.boundary, 5)); rim = shapely.STRtree([shapely.LineString(c) for l in rim for c in np.lib.stride_tricks.sliding_window_view(shapely.get_coordinates(l), (2, 2))[:, 0]]); shapely.prepare(parcel)


class Photo:
    def __init__(self, pack):
        raw = Path(pack).read_bytes(); end = raw.index(b"\n"); at = end + 1; tiles = {}
        for name, size in json.loads(raw[:end]): layer, e, n = name[:-4].split("_"); tiles[layer, int(e), int(n)] = raw[at:at + size]; at += size
        self.W, self.N = min(k[1] for k in tiles), max(k[2] for k in tiles) + 500; w, h = round((max(k[1] for k in tiles) + 500 - self.W) / R), round((self.N - min(k[2] for k in tiles)) / R)
        rgb, heat = Image.new("RGB", (w, h)), Image.new("L", (w, h))
        for (layer, e, n), b in tiles.items(): (rgb if layer == "rgb" else heat).paste(Image.open(io.BytesIO(b)).convert("RGB" if layer == "rgb" else "L").resize((2500, 2500), Image.BILINEAR), (round((e - self.W) / R), round((self.N - n - 500) / R)))
        self.bands = [*np.moveaxis(np.asarray(rgb), -1, 0), np.asarray(heat)]
    def at(self, x, z):
        a, b = (x + E0 - self.W) / R, (z + self.N - N0) / R; h, w = self.bands[0].shape
        return None if a.min() < 5 or b.min() < 5 or a.max() > w - 6 or b.max() > h - 6 else np.stack([map_coordinates(c, [b, a], order=1, output=np.float32) for c in self.bands])


off = np.arange(-HALF, HALF + .01, R); mid = len(off) // 2; apart = off[None] - off[:, None]; aside = abs(off[None] + off[:, None]) / 2


def across(p, d, tree):
    """How far from each point, to its left and to its right, a ray first meets one of the shapes in the tree; REACH when it meets none."""
    q, far = shapely.points(p), np.full((2, len(p)), float(REACH))
    for k, side in enumerate((1, -1)):
        rays = shapely.linestrings(np.stack([p, p + side * np.c_[-d[:, 1], d[:, 0]] * REACH], 1)); i, j = tree.query(rays, predicate="intersects")
        if len(i): np.minimum.at(far[k], i, shapely.distance(q[i], shapely.intersection(rays[i], tree.geometries[j])))
    return far


def look(line, usual, photos, service):
    """The finds along a line as (width, how sure), how wide it can be at most, and its width in the cadastre and how far to its left the middle of that lies."""
    e = min(6, line.length / 5); s = np.arange(e, line.length - e, .4); at = lambda t: shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(t, 0, line.length)))
    if len(s) < 15: return [], None, None, 0
    p, d = at(s), at(s + 1.5) - at(s - 1.5); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    walls = across(p[::8], d[::8], houses); inside = shapely.contains_xy(parcel, *p[::8].T); k = across(p[::8], d[::8], rim); k = np.where(walls < REACH, np.clip(walls - PAVED, .5, k), k)[:, inside & (k < REACH).all(0)]; kerb, shift = (float(np.percentile(k.sum(0), 25)), float(np.median(k[0] - k[1]) / 2)) if inside.mean() > .6 and k.shape[1] > 2 else (None, 0)
    bands = next((b for f in photos if (b := f.at(p[:, 0] - d[:, 1] * off[:, None], p[:, 1] + d[:, 0] * off[:, None])) is not None), None)
    if bands is None: return [], None, kerb, shift
    plants = uniform_filter1d((bands[3] - bands[0]) / np.maximum(bands[3] + bands[0], 1), 3, axis=0); strip = 99
    if service:
        hit = [np.where(h.any(0), h.argmax(0) * R, HALF) for h in (plants[mid::-1] > .12, plants[mid:] > .12)]; seen = (hit[0] > 1.4) & (hit[1] > 1.4)
        if seen.sum() > 20: strip = np.percentile((hit[0] + hit[1])[seen], 25)  # where no crown hangs over the middle
    strip = min(strip, np.percentile(walls.sum(0), 10) - 1)
    rise = np.clip(np.gradient(gaussian_filter1d(np.log(bands[:3].mean(0) + 8), 1, axis=0), axis=0) / R, -.35, .35); open_ = plants <= .16; finds = []
    for k in np.array_split(np.arange(len(s)), max(1, round(line.length / 25))):
        v = np.where(open_[:, k], rise[:, k], 0); t = np.where(open_[:, k].mean(1) > .35, v.mean(1) / (v.std(1) / np.sqrt(len(k) / 4) + .015), 0); a, b = (gaussian_filter1d(np.where(side * off > 0, side * t, 0), .8) for side in (-1, 1))
        score = np.minimum(a[:, None], 4) + np.minimum(b, 4) - abs(apart - usual) / 3 - .6 * np.maximum(0, aside - .6); score[(apart < 4.4) | (apart > 11.2)] = -99; i, j = np.unravel_index(score.argmax(), score.shape)
        if min(a[i], b[j]) > .8: finds.append((apart[i, j], min(a[i], b[j])))
    return finds, strip, kerb, shift


rows = [r for r in pq.read_table(DATA / "overture/segments.parquet").to_pylist() if r["class"] in USUAL and r["subclass"] not in ("driveway", "parking_aisle")]
def local(c): e, n = utm.transform(c[:, 0], c[:, 1]); return np.c_[np.asarray(e) - E0, N0 - np.asarray(n)]
lines = shapely.transform(shapely.from_wkb([r["geometry"] for r in rows]), local); photos = [Photo(p) for p in sys.argv[2:]]
decks = [r for r in pq.read_table(DATA / "overture/segments.parquet", columns=["road_flags", "rail_flags", "geometry"]).to_pylist() if any(v in ("is_bridge", "is_tunnel") for f in (r["road_flags"] or []) + (r["rail_flags"] or []) for v in f["values"] or [])]
decks = shapely.union_all(shapely.transform(shapely.from_wkb([r["geometry"] for r in decks]), local)).buffer(LEVEL); shapely.prepare(decks)
near_deck = lambda l: decks.intersects(l)  # the cadastre is no carriageway there, and bridges and tunnels are laid out along the map's lines
def known(r):
    t = tags(osm, r)
    if w := metres(t.get("width:carriageway")): return w
    v = [(q["value"], (b := q["between"] or (0, 1))[1] - b[0]) for q in r["width_rules"] or []]; return sum(a * b for a, b in v) / sum(b for _, b in v) if v else metres(t.get("width"))
def usual(r):
    """The usual width of the class, moved by the lanes that the map counts."""
    w, t = USUAL[r["class"]], tags(osm, r); n = int(t["lanes"]) if t.get("lanes", "").isdigit() else 0
    return max(w, n * LANE + .5) if n >= 3 else min(w, NARROW) if n == 1 and t.get("oneway") not in ("yes", "-1") else w
street = lambda r: ((r["names"] or {}).get("primary") or r["id"], r["class"]); found, told, strips, kerbs, shifts = defaultdict(list), defaultdict(list), {}, {}, {}
for r, l in zip(rows, lines):
    if l.geom_type != "LineString": continue
    f, strips[r["id"]], kerbs[r["id"]], shifts[r["id"]] = look(l, usual(r), photos, r["class"] == "service")
    if r["class"] != "service": found[street(r)] += f
    if w := known(r): told[street(r)].append((w, l.length))
out, off_by, kerb_off, how = {}, [], [], defaultdict(int)
for r, l in zip(rows, lines):
    if r["id"] not in strips: continue
    u, k = usual(r), street(r); f = np.array(found[k]); w = u
    if len(f) > 1: o = np.argsort(f[:, 0]); c = np.cumsum(f[o, 1]); w += (np.clip(f[o, 0][np.searchsorted(c, c[-1] / 2)], u - 2, u + 3) - u) * TRUST
    kerb = kerbs[r["id"]] if r["class"] != "service" and not near_deck(l) else None
    if known(r): off_by.append(abs(w - known(r))); kerb_off += [abs(kerb - known(r))] if kerb else []
    if known(r): w = known(r); how["map"] += 1
    elif kerb: w = min(kerb, u + WIDER); how["cadastre"] += 1
    else:
        if told[k]: t = np.array(told[k]); w = (t[:, 0] * t[:, 1]).sum() / t[:, 1].sum()
        if strips[r["id"]]: w = max(min(w, strips[r["id"]]), min(w, LEAST.get(r["class"], 4)))
        how["the map elsewhere on the street" if told[k] else "photo"] += 1
    out[r["id"]] = round(float(max(2.5, w)), 1)
(DATA / "road-widths.json").write_text(json.dumps(out, separators=(",", ":")))
print(len(out), "streets,", dict(how), "-", len(off_by), "with a width in the map, which the photo alone misses by %.2f m on average, the cadastre by %.2f (median %.2f)" % (np.mean(off_by), np.mean(kerb_off), np.median(kerb_off)))

# The middle of the carriageway in the cadastre, as how far to move the map's line to the left (to the right when less than 0), along it: [metres from its
# beginning, metres to the left], from its beginning to its end. The line stays where other ways meet it, so that they still do; where it only goes on as the next segment both meet halfway.
ends = defaultdict(list)
for r in pq.read_table(DATA / "overture/segments.parquet", columns=["id", "connectors"]).to_pylist():
    for c in r["connectors"] or []: ends[c["connector_id"]].append((r["id"], c["at"]))
moved = {r["id"]: v if abs(v := float(np.clip(shifts.get(r["id"], 0), -MOVE, MOVE))) > .25 and r["class"] != "service" and not near_deck(l) else 0 for r, l in zip(rows, lines)}; along = {}
for r, l in zip(rows, lines):
    m = moved[r["id"]]
    if not m or l.geom_type != "LineString": continue
    knots = []
    for c in r["connectors"] or []:
        there = [(i, a) for i, a in ends[c["connector_id"]] if i != r["id"]]
        if len(there) == 1 and c["at"] in (0, 1) and there[0][1] in (0, 1) and moved.get(there[0][0]): i, a = there[0]; knots.append((c["at"] * l.length, (m + moved.get(i, 0) * (-1 if a == c["at"] else 1)) / 2))  # the same end of both: they run against each other
        elif there or c["at"] in (0, 1): knots.append((c["at"] * l.length, 0))
    p, knots = [], sorted(knots + [(e, 0) for e in (0, l.length) if all(abs(q - e) > .01 for q, _ in knots)])
    for (a, u), (b, v) in zip(knots, knots[1:]):
        t = min(EASE, (b - a) / 3); p += [(a, u), (a + t, m), (b - t, m)] if b - a > 1 else [(a, u)]
    p.append(knots[-1]); along[r["id"]] = [[round(a, 1), round(b, 2)] for a, b in p]
(DATA / "road-shifts.json").write_text(json.dumps(along, separators=(",", ":")))
print(len(along), "moved to the middle of their carriageway, by", np.percentile([abs(v) for v in moved.values() if v], [25, 50, 75, 100]).round(1), "m (quarter, middle, three quarters, most)")
for c in USUAL: v = [out[r["id"]] for r in rows if r["class"] == c and r["id"] in out]; print(f"  {c:14}", len(v), "smallest, quarter, middle, three quarters, widest", np.percentile(v, [0, 25, 50, 75, 100]).round(1))
