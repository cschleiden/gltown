"""Fetch scanned surfaces from Poly Haven (CC0) and make them ready for the game.
usage: fetch_materials.py OUT_DIR    needs: pip install pillow numpy scipy
Colour is evened out so that no patch repeats visibly, and most hues are taken down because the game tints them."""
import io, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

# our name: (Poly Haven name, size in pixels, share of its own hue that stays, mean brightness)
SURFACES = {
    "asphalt": ("asphalt_04", 1024, .5, 150), "setts": ("cobblestone_pavement", 1024, .9, 128), "slabs": ("concrete_pavement_02", 1024, .6, 165),
    "pavers": ("concrete_pavers_02", 1024, .35, 150), "tiles": ("clay_roof_tiles_03", 1024, .12, 180), "slates": ("roof_slates_03", 1024, .3, 200),
    "plaster": ("painted_plaster_wall", 512, .1, 238), "brick": ("red_brick_03", 1024, .12, 205), "stone": ("castle_wall_slates", 1024, .7, 200),
    "gravel": ("gravel_floor_02", 512, .5, 205), "bark": ("bark_platanus", 512, .6, 140),
    "trail": ("grass_path_3", 1024, .6, 165), "litter": ("forest_leaves_03", 1024, .9, 100),
}

def fetch(name, kind):
    url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{kind}_1k.jpg"
    request = urllib.request.Request(url, headers={"User-Agent": "city-walk/1.0"})
    return Image.open(io.BytesIO(urllib.request.urlopen(request, timeout=60).read())).convert("RGB")

CUT = {"slates": 3 / 29}  # share of the picture taken off the top: there is a ridge in it, which would come back every few metres

def cut(ours, p): return p.crop((0, round(p.height * CUT.get(ours, 0)), p.width, p.height))

def make(item):
    ours, (name, size, hue, mean) = item
    c = np.asarray(cut(ours, fetch(name, "diff")).resize((size, size), Image.LANCZOS), float)
    even = gaussian_filter(c, (size / 7, size / 7, 0), mode="wrap")
    c = c / np.maximum(even, 1) * even.mean((0, 1))
    grey = c @ [.2126, .7152, .0722]
    c = grey[..., None] + (c - grey[..., None]) * hue
    c = np.clip(c * mean / grey.mean(), 0, 255).astype("uint8")
    Image.fromarray(c).save(out / f"{ours}.webp", quality=78)
    if ours != "litter": cut(ours, fetch(name, "nor_gl")).resize((size, size), Image.LANCZOS).save(out / f"{ours}-n.webp", quality=82)
    return ours

if __name__ == "__main__":
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as pool: print(*pool.map(make, SURFACES.items()))
