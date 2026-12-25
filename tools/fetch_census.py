"""Cuts the 100 m building ages of the German census 2022 down to Bergisch Gladbach (Statistisches Bundesamt, dl-de/by-2-0).
usage: fetch_census.py DATA/census-age.json [Gebaeude_nach_Baujahr_Jahrzehnte.zip]"""
import csv, io, json, sys, urllib.request, zipfile
from pyproj import Transformer
URL = "https://www.destatis.de/static/DE/zensus/gitterdaten/Gebaeude_nach_Baujahr_Jahrzehnte.zip"
src = sys.argv[2] if len(sys.argv) > 2 else io.BytesIO(urllib.request.urlopen(URL).read())
to = Transformer.from_crs(4326, 3035, always_xy=True); back = Transformer.from_crs(3035, 25832, always_xy=True)
xs, ys = zip(*[to.transform(x, y) for x in (7.04, 7.24) for y in (50.92, 51.04)]); box = min(xs), min(ys), max(xs), max(ys)
z = zipfile.ZipFile(src); name = next(n for n in z.namelist() if "100m" in n); cells = []
with z.open(name) as f:
    rows = csv.reader(io.TextIOWrapper(f, "utf-8-sig"), delimiter=";"); head = next(rows); print(head)
    ix, iy, n = head.index("x_mp_100m"), head.index("y_mp_100m"), next(i for i, h in enumerate(head) if h.startswith("Insgesamt"))
    ages = [i for i in range(n + 1, len(head)) if head[i].strip() and "erl" not in head[i].lower()]
    for r in rows:
        x, y = int(r[ix]), int(r[iy])
        if box[0] <= x <= box[2] and box[1] <= y <= box[3]:
            e, m = back.transform(x, y); cells.append([round(e), round(m), *[int(r[i]) if r[i].strip().isdigit() else 0 for i in ages]])
json.dump(dict(source="Statistisches Bundesamt, Zensus 2022, dl-de/by-2-0", classes=[head[i] for i in ages], cells=cells), open(sys.argv[1], "w"), separators=(",", ":"))
print(len(cells), "cells", dict(zip([head[i] for i in ages], [sum(c[k + 2] for c in cells) for k in range(len(ages))])))
