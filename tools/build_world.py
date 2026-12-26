"""Turn the downloaded map layers into the files the game loads.
usage: build_world.py DATA_DIR WEB_DATA_DIR [AREA | X_Z ...]
AREA is a name in world/areas.json, X_Z a single tile; without either all tiles are built, a few seconds each. Tiles that are not named stay as they were.
Each step in world/ does its work when it is imported and may use what earlier steps made. Local frame: metres, x = east, z = south, origin on Konrad-Adenauer-Platz (EPSG:25832).
Writes WEB_DATA_DIR/tiles/X_Z.json, one per tile (zipped JSON in a JSON string, since shared pages serve no other kinds), city.json and city.webp (what is known of the whole city from the start), far/I_J.json (what is seen from afar, in squares of 1 km, see world/squares.py)."""
import base64, gzip, json, multiprocessing, multiprocessing.connection, os, subprocess, sys, time
from pathlib import Path
from world import base, far, heights, levels, limits, plots, railway, roadbed, water

pack = lambda v: json.dumps(base64.b64encode(gzip.compress(json.dumps(v, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)).decode())
KEEP = base.OUT.parent.parent / "build"  # what each tile tells the whole city, kept so that a tile can be built alone

def build(t):
    key = f"{t[0]}_{t[1]}"; log = open(KEEP / f"{key}.log", "w"); sys.stdout = sys.stderr = log; os.dup2(log.fileno(), 1); os.dup2(log.fileno(), 2)
    start = time.time(); base.use_tile(*t)
    from world import terrain, buildings, roads, garages, ground, shops, props, trees, gardens, furniture, rails, light  # noqa: F401, in this order
    water.build()
    far.tile()
    (base.OUT / "tiles" / f"{key}.json").write_text(pack(base.near)); (KEEP / f"{key}.json").write_text(json.dumps(base.far)); print("done in", round(time.time() - start), "s")

if __name__ == "__main__":
    names = sys.argv[3:]; (base.OUT / "tiles").mkdir(parents=True, exist_ok=True); KEEP.mkdir(exist_ok=True)
    wanted = [t for t in base.tiles_of() if not names or f"{t[0]}_{t[1]}" in names or t in base.tiles_of([n for n in names if n in base.AREAS] or ["-"] )]
    base.load(); plots.prepare(); heights.learn(); levels.prepare(); water.prepare(); roadbed.lay(); railway.learn(); limits.prepare(); run = multiprocessing.get_context("fork"); left, busy, failed = list(wanted), {}, []
    for t in wanted: (KEEP / f"{t[0]}_{t[1]}.json").unlink(missing_ok=True)
    while left or busy:  # one process per tile
        while left and len(busy) < (os.cpu_count() or 2): t = left.pop(0); busy[t] = run.Process(target=build, args=(t,)); busy[t].start()
        multiprocessing.connection.wait([p.sentinel for p in busy.values()])
        for t, p in list(busy.items()):
            if p.is_alive(): continue
            p.join(); del busy[t]
            if p.exitcode: failed.append(t); print("tile", t, "FAILED, see build/%d_%d.log" % t)
    if failed: sys.exit(1)
    far.city(KEEP, pack); sizes = [p.stat().st_size for p in (base.OUT / "tiles").glob("*.json")]
    web = base.OUT.parent; start = [base.OUT / "tiles" / f"{i}_{j}.json" for i in (-1, 0) for j in (-1, 0)] + [base.OUT / "far" / f"{i}_{j}.json" for i in (-1, 0) for j in (-1, 0)]  # what is fetched before the first picture, for the loading bar
    (base.OUT / "size.json").write_text(str(sum(f.stat().st_size for f in [base.OUT / "city.json", base.OUT / "city.webp", *start, *(web / "textures").glob("*.webp"), web / "trees/leaves.webp", web / "sky/sky.webp"] if f.exists())))
    print(len(wanted), "tiles built;", len(sizes), "in all,", sum(sizes) // 1024, "KB, the largest", max(sizes) // 1024, "KB", flush=True)
    if not names: subprocess.run([sys.executable, "-W", "ignore", Path(__file__).with_name("build_map.py"), base.SRC, base.OUT], check=True)  # the map of the game
