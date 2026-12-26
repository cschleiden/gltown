"""Puts what tools/fetch_state.js saved where the build looks for it.
usage: unpack_state.py DATA PACK.bin...
Writes DATA/lod2.json.gz (old and new), DATA/cadastre/heights/E_N.bin.gz, DATA/osm-streets.json, and DATA/aerial/photos-X0_Z0.bin for each connected block of aerial photos."""
import json, subprocess, sys, tempfile
from pathlib import Path
from fetch_osm import keep

DATA, E0, N0 = Path(sys.argv[1]), 368785, 5650566
files = {}
for pack in sys.argv[2:]:
    raw = Path(pack).read_bytes(); end = raw.index(b"\n"); at = end + 1
    for name, size in json.loads(raw[:end]): files[name] = raw[at:at + size]; at += size
(DATA / "cadastre/heights").mkdir(parents=True, exist_ok=True); (DATA / "aerial").mkdir(exist_ok=True)
for n, b in files.items():
    if n.startswith("ndom50"): _, e, m, *_ = n.split("_"); (DATA / "cadastre/heights" / f"{e[-3:]}_{m}.bin.gz").write_bytes(b)
if b := files.get("osm-ways.json"): (DATA / "osm-streets.json").write_text(keep(json.loads(b)["elements"]))
photos = {(int(e), int(n)) for name in files if name.startswith("rgb_") for _, e, n in [name[:-4].split("_")]}
while photos:
    block, todo = set(), [photos.pop()]
    while todo:
        e, n = todo.pop(); block.add((e, n))
        for q in ((e + 500, n), (e - 500, n), (e, n + 500), (e, n - 500)):
            if q in photos: photos.remove(q); todo.append(q)
    l = [f"{k}_{e}_{n}.jpg" for k in ("nir", "rgb") for e, n in sorted(block)]; corner = min(e for e, _ in block) - E0, N0 - max(n for _, n in block) - 500
    with open(DATA / "aerial" / ("photos-%d_%d.bin" % corner), "wb") as f:
        f.write(json.dumps([[k, len(files[k])] for k in l]).encode() + b"\n"); [f.write(files[k]) for k in l]
    print("photos", corner, len(block))
with tempfile.TemporaryDirectory() as t:
    l = [n for n in files if n.startswith("LoD2")]; [(Path(t) / n).write_bytes(files[n]) for n in l]
    old = DATA / "lod2.json.gz"; new = DATA / "lod2.new.json.gz"
    subprocess.run([sys.executable, Path(__file__).with_name("pack_lod2.py"), new, *([old] if old.exists() else []), *(Path(t) / n for n in sorted(l))], check=True); new.replace(old)
