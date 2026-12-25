"""How wide the carriageways are, from the NRW aerial photos, the surveyed houses and the widths that the map knows.
usage: measure_roads.py DATA PACK.bin [PACK.bin ...]     the packs come from tools/fetch_aerial.js
Writes DATA/road-widths.json {id of a segment: metres}. levels.py reads it; a street that is not in it gets the usual width of its class.

The map gives a width for few streets. For the others the photo is laid out straight along the street, 25 m at a time, and searched for the pair of edges that runs
along all of it, darker asphalt inside and brighter stone outside. Shade, parked cars and patched asphalt make a single find unsure (1.1 m off on average where the map
knows better), so the finds of a whole street are averaged and pull the usual width only part of the way. No street gets wider than the strip free of plants and houses."""
import gzip, io, json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d, map_coordinates, uniform_filter1d

DATA = Path(sys.argv[1]); R, HALF = .2, 11  # m per pixel; how far to each side
USUAL = dict(primary=9, secondary=8, tertiary=7, residential=6.2, unclassified=6.2, living_street=5.5, service=4.2); LEAST = dict(primary=6.5, secondary=6.5, tertiary=5.5, service=3)
TRUST = .4  # how far the finds pull the usual width
lod = json.load(gzip.open(DATA / "lod2.json.gz")); E0, N0 = lod["origin"]; utm = Transformer.from_crs(4326, 25832, always_xy=True)
houses = shapely.STRtree([shapely.Polygon(np.array(f[1]).reshape(-1, 3)[:, :2] / 100) for b in lod["buildings"] if not (b[1] or "").startswith("53001") for f in b[5] if f[0] == 2 and len(f[1]) >= 12])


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


def look(line, usual, photos):
    """The finds along a line as (width, how sure), and the width of the strip without plants and houses."""
    e = min(6, line.length / 5); s = np.arange(e, line.length - e, .4); at = lambda t: shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(t, 0, line.length)))
    if len(s) < 15: return [], None
    p, d = at(s), at(s + 1.5) - at(s - 1.5); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; bands = next((b for f in photos if (b := f.at(p[:, 0] - d[:, 1] * off[:, None], p[:, 1] + d[:, 0] * off[:, None])) is not None), None)
    if bands is None: return [], None
    plants = uniform_filter1d((bands[3] - bands[0]) / np.maximum(bands[3] + bands[0], 1), 3, axis=0); hit = [np.where(h.any(0), h.argmax(0) * R, HALF) for h in (plants[mid::-1] > .12, plants[mid:] > .12)]
    seen = (hit[0] > 1.4) & (hit[1] > 1.4); strip = np.percentile((hit[0] + hit[1])[seen], 25) if seen.sum() > 20 else None  # where no crown hangs over the middle
    q = shapely.points(p[::8]); k, i = houses.query_nearest(q, max_distance=15, all_matches=False); wall = np.full(len(q), 15.); wall[k] = shapely.distance(q[k], houses.geometries[i]); room = 2 * np.percentile(wall, 10) - 1; strip = min(strip or 99, room)
    rise = np.clip(np.gradient(gaussian_filter1d(np.log(bands[:3].mean(0) + 8), 1, axis=0), axis=0) / R, -.35, .35); open_ = plants <= .16; finds = []
    for k in np.array_split(np.arange(len(s)), max(1, round(line.length / 25))):
        v = np.where(open_[:, k], rise[:, k], 0); t = np.where(open_[:, k].mean(1) > .35, v.mean(1) / (v.std(1) / np.sqrt(len(k) / 4) + .015), 0); a, b = (gaussian_filter1d(np.where(side * off > 0, side * t, 0), .8) for side in (-1, 1))
        score = np.minimum(a[:, None], 4) + np.minimum(b, 4) - abs(apart - usual) / 3 - .6 * np.maximum(0, aside - .6); score[(apart < 4.4) | (apart > 11.2)] = -99; i, j = np.unravel_index(score.argmax(), score.shape)
        if min(a[i], b[j]) > .8: finds.append((apart[i, j], min(a[i], b[j])))
    return finds, strip


rows = [r for r in pq.read_table(DATA / "overture/segments.parquet").to_pylist() if r["class"] in USUAL and r["subclass"] not in ("driveway", "parking_aisle")]
def local(c): e, n = utm.transform(c[:, 0], c[:, 1]); return np.c_[np.asarray(e) - E0, N0 - np.asarray(n)]
lines = shapely.transform(shapely.from_wkb([r["geometry"] for r in rows]), local); photos = [Photo(p) for p in sys.argv[2:]]
def known(r):
    v = [(q["value"], (b := q["between"] or (0, 1))[1] - b[0]) for q in r["width_rules"] or []]; return sum(a * b for a, b in v) / sum(b for _, b in v) if v else None
street = lambda r: ((r["names"] or {}).get("primary") or r["id"], r["class"]); found, told, strips = defaultdict(list), defaultdict(list), {}
for r, l in zip(rows, lines):
    if l.geom_type != "LineString": continue
    f, strips[r["id"]] = look(l, USUAL[r["class"]], photos)
    if r["class"] != "service": found[street(r)] += f
    if w := known(r): told[street(r)].append((w, l.length))
out, off_by = {}, []
for r in rows:
    if r["id"] not in strips: continue
    usual, k = USUAL[r["class"]], street(r); f = np.array(found[k]); w = usual
    if len(f) > 1: o = np.argsort(f[:, 0]); c = np.cumsum(f[o, 1]); w += (np.clip(f[o, 0][np.searchsorted(c, c[-1] / 2)], usual - 2, usual + 3) - usual) * TRUST
    if known(r): off_by.append(abs(w - known(r)))
    if told[k]: t = np.array(told[k]); w = (t[:, 0] * t[:, 1]).sum() / t[:, 1].sum()
    w = max(2.5, known(r) or w); least = LEAST.get(r["class"], 4)
    if not known(r) and strips[r["id"]]: w = max(min(w, strips[r["id"]]), min(w, least))
    out[r["id"]] = round(float(w), 1)
(DATA / "road-widths.json").write_text(json.dumps(out, separators=(",", ":")))
print(len(out), "streets,", len(off_by), "with a width in the map, which the photo alone misses by %.2f m on average" % np.mean(off_by))
for c in USUAL: v = [out[r["id"]] for r in rows if r["class"] == c and r["id"] in out]; print(f"  {c:14}", len(v), "smallest, quarter, middle, three quarters, widest", np.percentile(v, [0, 25, 50, 75, 100]).round(1))
