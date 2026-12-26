"""Pack NRW LoD2 building tiles (CityGML) into one small file.
usage: pack_lod2.py OUT.json.gz TILE...    a tile is a .gml, a .gml.gz, or a file this program made before, so that an area can be added
The tiles are LoD2_32_{km east}_{km north}_1_NW.gml, for Hand, Paffrath and the centre 365 to 370 by 5649 to 5652, from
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

out, tiles, have = [], [], set()
for path in map(Path, sys.argv[2:]):
    if path.name.endswith(".json.gz"):
        old = json.load(gzip.open(path)); assert old["origin"] == [E0, N0]
        out += old["buildings"]; tiles += old["tiles"]; have |= {i for b in out for i in (b[0], b[4]) if i}; continue  # b[4]: a house that is all parts has no line of its own
    before = len(out)
    def add(b, parent):
        text = lambda tag: (b.findtext(B + tag) or "").strip() or None
        faces = [[KIND.get(s[0].tag, 3)] + [cm(q.text) for q in p.iter(G + "posList")] for s in b.findall(B + "boundedBy") for p in s.iter(G + "Polygon")]
        if faces: out.append([b.get(G + "id"), text("function"), text("roofType"), float(text("measuredHeight") or 0), parent, faces])
        for part in b.findall(f"{B}consistsOfBuildingPart/{B}BuildingPart"): add(part, b.get(G + "id"))
    with gzip.open(path) if path.suffix == ".gz" else open(path, "rb") as f: root = ET.parse(f).getroot()
    for b in root.iter(B + "Building"):
        if b.get(G + "id") not in have: add(b, 0); have.add(b.get(G + "id"))  # a house on the edge can be in two tiles
    tiles.append(f"{path.name} {len(out) - before}")
with gzip.open(sys.argv[1], "wt") as f:
    json.dump(dict(source="Geobasis NRW LoD2, dl-de/zero-2-0", origin=[E0, N0], unit="cm, x east, z south, height above sea level", tiles=tiles, buildings=out), f, separators=(",", ":"))
print(tiles)
