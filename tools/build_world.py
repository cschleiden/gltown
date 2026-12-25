"""Turn the downloaded map layers into the files the game loads.
usage: build_world.py DATA_DIR WEB_DATA_DIR
Each step in world/ does its work when it is imported and may use what earlier steps made.
Local frame: metres, x = east, z = south, origin on Konrad-Adenauer-Platz (EPSG:25832)."""
from world import terrain, buildings, roads, garages, ground, shops, props, trees, furniture, light  # noqa: F401, in this order
from world.base import OUT

web = OUT.parent; files = [*OUT.glob("*.json"), OUT / "ground.webp", OUT / "light.webp", *(web / "textures").glob("*.webp"), *(web / "trees").glob("*.webp"), *(web / "sky").glob("*.webp")]
(OUT / "size.json").unlink(missing_ok=True); (OUT / "size.json").write_text(str(sum(f.stat().st_size for f in files if f.name != "size.json")))  # for the loading bar
