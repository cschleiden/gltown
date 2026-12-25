"""Puts each Rocketbox avatar's three pictures on one sheet: body left, head top right, hair and lashes (cut out) bottom right.
usage: pack_people.py ROCKETBOX_CHECKOUT web/people"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
repo, out = map(Path, sys.argv[1:3])
def sheet(bin):
    t = next((repo / "Assets/Avatars").glob(f"*/{bin.stem}/Textures")); one = lambda k: Image.open(next(t.glob(f"*_{k}_color.tga")))
    s = Image.new("RGBA", (1536, 1024)); s.paste(one("body").convert("RGB").resize((1024, 1024), 1), (0, 0)); s.paste(one("head").convert("RGB").resize((512, 512), 1), (1024, 0))
    if any(t.glob("*_opacity_color.tga")): s.paste(one("opacity").convert("RGBA").resize((512, 512), 1), (1024, 512))
    s.save(out / f"{bin.stem}.webp", quality=80, method=4); return bin.stem, (out / f"{bin.stem}.webp").stat().st_size // 1024
with ThreadPoolExecutor(4) as ex: print(list(ex.map(sheet, [p for p in out.glob("*_*_*.bin")])))
