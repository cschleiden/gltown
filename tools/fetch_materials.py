"""Fetch scanned surfaces from Poly Haven (CC0) and make them ready for the game.
usage: fetch_materials.py OUT_DIR [NAME ...]    needs: pip install pillow numpy scipy
Colour is evened out so that no patch repeats visibly, and most hues are taken down because the game tints them."""
import io, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label

# our name: (Poly Haven name, size in pixels, share of its own hue that stays, mean brightness)
SURFACES = {
    "asphalt": ("asphalt_04", 1024, .5, 150), "setts": ("cobblestone_pavement", 1024, .9, 128), "slabs": ("concrete_pavement_02", 1024, .6, 165),
    "pavers": ("concrete_pavers_02", 1024, .35, 150), "tiles": ("clay_roof_tiles_03", 1024, .12, 180), "slates": ("roof_slates_03", 1024, .3, 200),
    "plaster": ("painted_plaster_wall", 512, .1, 238), "brick": ("red_brick_03", 1024, .12, 205), "stone": ("castle_wall_slates", 1024, .7, 200),
    "rubble": ("rough_block_wall", 1024, .2, 172),
    "gravel": ("gravel_floor_02", 512, .5, 205), "bark": ("bark_platanus", 512, .6, 140),
    "trail": ("grass_path_3", 1024, .6, 165), "litter": ("forest_leaves_03", 1024, .9, 100),
}

def fetch(name, kind):
    url = f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{kind}_1k.jpg"
    request = urllib.request.Request(url, headers={"User-Agent": "city-walk/1.0"})
    return Image.open(io.BytesIO(urllib.request.urlopen(request, timeout=60).read())).convert("RGB")

# Surfaces with depth: how matt the highest points are, which feet, tyres and rain have polished. NAME-d.webp holds how open a point is to the sky, how matt, how high.
DEEP = {"setts": .62, "slabs": .74, "pavers": .72, "tiles": .70, "brick": .80, "stone": .84, "trail": .92, "gravel": .92}
CUT = {"slates": 3 / 29}  # share of the picture taken off the top: there is a ridge in it, which would come back every few metres

OCHRE = {"rubble": .13}  # share of the stones that are rusty yellow, as in the walls of Bergisch Gladbach's town hall; the rest differ a little in how light they are

def stones(ours, name, size, c):  # finds the single stones by the depth of the joints between them and gives each its own shade
    if ours not in OCHRE: return c
    c = c.mean() + (c - c.mean()) * .62  # the light in the scan is harder than ours, which comes on top of it
    high = np.asarray(fetch(name, "disp").resize((size, size), Image.LANCZOS), float)[..., 0]
    rise = high - gaussian_filter(high, size / 22, mode="wrap"); marks, n = label(rise > np.percentile(rise, 38)); luck = np.random.default_rng(3)
    shade = np.ones((n + 1, 3)); shade[1:] = luck.uniform(.88, 1.1, (n, 1)); rusty = 1 + np.flatnonzero(luck.random(n) < OCHRE[ours]); shade[rusty] *= [1.03, .95, .8]
    return c * gaussian_filter(shade[marks], (3, 3, 0), mode="wrap")

def cut(ours, p): return p.crop((0, round(p.height * CUT.get(ours, 0)), p.width, p.height))

def make(item):
    ours, (name, size, hue, mean) = item
    c = np.asarray(cut(ours, fetch(name, "diff")).resize((size, size), Image.LANCZOS), float)
    even = gaussian_filter(c, (size / 7, size / 7, 0), mode="wrap")
    c = c / np.maximum(even, 1) * even.mean((0, 1))
    grey = c @ [.2126, .7152, .0722]
    c = grey[..., None] + (c - grey[..., None]) * hue
    c = np.clip(stones(ours, name, size, c * mean / grey.mean()), 0, 255).astype("uint8")
    Image.fromarray(c).save(out / f"{ours}.webp", quality=78)
    if ours != "litter": cut(ours, fetch(name, "nor_gl")).resize((size, size), Image.LANCZOS).save(out / f"{ours}-n.webp", quality=82)
    if ours in DEEP: depth(ours, name)
    return ours

def depth(ours, name, size=512):
    share = lambda v, lo, hi: np.clip((v - np.percentile(v, lo)) / max(np.percentile(v, hi) - np.percentile(v, lo), 1), 0, 1)
    arm = np.asarray(cut(ours, fetch(name, "arm")).resize((size, size), Image.LANCZOS), float); high = np.asarray(cut(ours, fetch(name, "disp")).resize((size, size), Image.LANCZOS), float)[..., 0]
    high = share(high - gaussian_filter(high, size / 9, mode="wrap"), 1.5, 90)  # waves over the whole picture would only make the surface swim
    open_ = .45 + .55 * share(arm[..., 0], 1, 60)
    matt = .97 + (DEEP[ours] - .97) * high ** 1.5 + (arm[..., 1] - arm[..., 1].mean()) / 255 * 1.5
    Image.fromarray((np.clip(np.dstack([open_, matt, high]), 0, 1) * 255).astype("uint8")).save(out / f"{ours}-d.webp", quality=84)

if __name__ == "__main__":
    for ours in set(SURFACES) - set(sys.argv[2:] or SURFACES): del SURFACES[ours]
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as pool: print(*pool.map(make, SURFACES.items()))
