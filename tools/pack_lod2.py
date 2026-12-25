"""Pack NRW LoD2 building tiles (CityGML) into one small file.
usage: pack_lod2.py OUT.json.gz TILE.gml...
The tiles are LoD2_32_{367..370}_{5649..5651}_1_NW.gml from
https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/ (Geobasis NRW, dl-de/zero-2-0).
That server only answers from Germany."""
import gzip, json, sys
from pathlib import Path
import xml.etree.ElementTree as ET

E0, N0 = 368785, 5650566
B, G = "{http://www.opengis.net/citygml/building/1.0}", "{http://www.opengis.net/gml}"
KIND = {B + "WallSurface": 0, B + "RoofSurface": 1, B + "GroundSurface": 2}

def cm(text):
    v = list(map(float, text.split()))
    return [round(c * 100) for i in range(0, len(v), 3) for c in (v[i] - E0, N0 - v[i + 1], v[i + 2])]

out, tiles = [], []
for path in map(Path, sys.argv[2:]):
    before = len(out)
    def add(b, parent):
        text = lambda tag: (b.findtext(B + tag) or "").strip() or None
        faces = [[KIND.get(s[0].tag, 3)] + [cm(q.text) for q in p.iter(G + "posList")] for s in b.findall(B + "boundedBy") for p in s.iter(G + "Polygon")]
        if faces: out.append([b.get(G + "id"), text("function"), text("roofType"), float(text("measuredHeight") or 0), parent, faces])
        for part in b.findall(f"{B}consistsOfBuildingPart/{B}BuildingPart"): add(part, b.get(G + "id"))
    for b in ET.parse(path).getroot().iter(B + "Building"): add(b, 0)
    tiles.append(f"{path.name} {len(out) - before}")
with gzip.open(sys.argv[1], "wt") as f:
    json.dump(dict(source="Geobasis NRW LoD2, dl-de/zero-2-0", origin=[E0, N0], unit="cm, x east, z south, height above sea level", tiles=tiles, buildings=out), f, separators=(",", ":"))
print(tiles)
