"""Cuts what lies far away, and the map, into squares of 1 km, so that the start of the game stays small however large the city gets.
far/I_J.json: houses as blocks, trees, walks and the picture of the ground of up to 2 x 2 tiles, fetched within 2 km of the player and dropped again (web/src/backdrop.js, trees.js).
map/I_J.json: houses, small streets and small areas of the map, fetched when the map shows them (web/src/paper.js). city.json and map.json keep what is needed of the whole city at once."""
import base64
import io
import json
import shutil
from collections import defaultdict
from PIL import Image

SIDE = 2  # tiles along a square
SMALL = 40  # pixels of the picture of the whole city per tile, for what is further away than the squares
WHOLE = 600  # decimetres: areas of the map longer than this are in map.json, because they show on the whole city, as are streets of the classes up to MAIN and whatever is longer than LONG
MAIN, LONG = 2, 6000
FAR = ("walks", "blocks", "trees")

def fresh(folder): shutil.rmtree(folder, ignore_errors=True); folder.mkdir(parents=True); return folder

def split_city(whole, sheet, out, pack):
    """whole: city.json with everything in its tiles; sheet: the picture of the ground of all tiles. Writes city.json, city.webp and far/."""
    folder, squares, tile = fresh(out / "far"), defaultdict(dict), whole["tile"]; x0, z0 = whole["bounds"][0] // tile, (whole["bounds"][1] - whole["off"]) // tile; pixels = sheet.width // ((whole["bounds"][2] - whole["bounds"][0]) // tile)
    for k, t in whole["tiles"].items():
        i, j = map(int, k.split("_")); squares[i // SIDE, j // SIDE][k] = {n: t.pop(n) for n in FAR}; t["planted"] = len(squares[i // SIDE, j // SIDE][k]["trees"]) // 5
    for (I, J), tiles in squares.items():
        a, b = (I * SIDE - x0) * pixels, (J * SIDE - z0) * pixels; part = Image.new("RGB", (SIDE * pixels,) * 2, "#c6cda9"); part.paste(sheet, (-a, -b)); f = io.BytesIO(); part.save(f, "WEBP", quality=80, method=4)
        (folder / f"{I}_{J}.json").write_text(pack(dict(tiles=tiles, webp=base64.b64encode(f.getvalue()).decode())))
    sheet.resize((sheet.width * SMALL // pixels, sheet.height * SMALL // pixels), Image.LANCZOS).save(out / "city.webp", quality=80, method=4)
    whole["square"] = SIDE; (out / "city.json").write_text(pack(whole)); sizes = [f.stat().st_size for f in folder.iterdir()]
    print("city.json", (out / "city.json").stat().st_size // 1024, "KB, city.webp", (out / "city.webp").stat().st_size // 1024, "KB,", len(sizes), "squares in far/,", sum(sizes) // 1024, "KB, the largest", max(sizes) // 1024, "KB")

def extent(line):  # of a line [x, z, dx, dz, ...]: its middle and its longer side
    x = z = 0; xs, zs = [], []
    for k in range(0, len(line), 2): x += line[k]; z += line[k + 1]; xs.append(x); zs.append(z)
    return (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2, max(max(xs) - min(xs), max(zs) - min(zs))

def split_map(data, tile, off, out, pack):
    """data: map.json with everything in it. Things go whole into the square of their middle, so they may reach over its edge by half of LONG. Writes map.json and map/."""
    folder, side = fresh(out / "map"), tile * SIDE; squares = defaultdict(lambda: dict(areas=defaultdict(list), streams=[], roads=[], rails=[], houses=[]))
    def sort(items, line, whole, put):
        keep = []
        for o in items:
            x, z, long = extent(line(o))
            if long > LONG or whole(o, long): keep.append(o)
            else: put(squares[int(x / 10 // side), int((z / 10 - off) // side)], o)
        return keep
    for k, l in data["areas"].items(): data["areas"][k] = sort(l, lambda o: o[0], lambda o, long: long > WHOLE, lambda s, o: s["areas"][k].append(o))
    data["streams"] = sort(data["streams"], lambda o: o, lambda o, long: False, lambda s, o: s["streams"].append(o))
    data["rails"] = sort(data["rails"], lambda o: o, lambda o, long: True, None)
    data["roads"] = sort(data["roads"], lambda o: o[3], lambda o, long: o[0] <= MAIN, lambda s, o: s["roads"].append(o))
    data["houses"] = sort(data["houses"], lambda o: o[1], lambda o, long: o[0] == 4, lambda s, o: s["houses"].append(o))  # landmarks show from afar
    for (i, j), s in squares.items(): (folder / f"{i}_{j}.json").write_text(pack(s))
    data.update(square=side, reach=LONG / 20, squares=[f"{i}_{j}" for i, j in squares]); (out / "map.json").write_text(pack(data)); sizes = [f.stat().st_size for f in folder.iterdir()]
    print("map.json", (out / "map.json").stat().st_size // 1024, "KB,", len(sizes), "squares in map/,", sum(sizes) // 1024, "KB, the largest", max(sizes) // 1024, "KB", {k: len(json.dumps(v)) // 1024 for k, v in data.items()})
