"""Turn a photographed sky into the game's sky picture and the numbers for the sun that shines in it.
usage: pack_sky.py SKY_4k.hdr web/sky   (the sky in use: https://polyhaven.com/a/sunflowers_puresky, CC0; sky.js presses it down to the evening sun)
The picture is the part above the horizon, brightness b stored as sqrt(b / TOP)."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

TOP, BELOW = 4., 4.  # brightest value kept; degrees kept below the horizon

def read(path):
    b = Path(path).read_bytes(); i = b.index(b"\n\n") + 2; j = b.index(b"\n", i); size = b[i:j].split(); h, w = int(size[1]), int(size[3]); k = j + 1; out = np.empty((h, w, 4), np.uint8)
    for y in range(h):
        assert b[k] == 2 and b[k + 1] == 2, "only run-length coded files"
        k += 4
        for c in range(4):
            row = bytearray()
            while len(row) < w:
                n = b[k]
                if n > 128: row += b[k + 1:k + 2] * (n - 128); k += 2
                else: row += b[k + 1:k + 1 + n]; k += 1 + n
            out[y, :, c] = np.frombuffer(row, np.uint8)
    return out[..., :3].astype(np.float32) * np.exp2(out[..., 3:].astype(np.float32) - 136)

a = read(sys.argv[1]); h, w, _ = a.shape; up = np.pi / 2 - (np.arange(h) + .5) / h * np.pi; az = (np.arange(w) + .5) / w * 2 * np.pi
light = a.mean(2); y, x = np.unravel_index(light.argmax(), light.shape); area = (np.pi / h) * (2 * np.pi / w) * np.cos(up)[:, None]
apart = np.arccos(np.clip(np.sin(up)[:, None] * np.sin(up[y]) + np.cos(up)[:, None] * np.cos(up[y]) * np.cos(az[None] - az[x]), -1, 1))
disc = apart < np.radians(1.6); sun = (a * area[..., None])[disc].sum(0)  # light on a surface that faces it
sky = (np.minimum(a, 60) * (area * np.clip(np.sin(up), 0, 1)[:, None])[..., None]).sum((0, 1))
rows = round(h * (90 + BELOW) / 180); part = np.sqrt(np.clip(a[:rows], 0, TOP) / TOP)
out = Path(sys.argv[2]); out.mkdir(exist_ok=True); Image.fromarray((part * 255 + .5).astype(np.uint8)).save(out / "sky.webp", quality=93, method=6)
low = a[(up > 0) & (up < np.radians(5))].mean(0); half = np.abs((np.arange(w) + .5) / w - (x + .5) / w); near = np.minimum(half, 1 - half) < .08  # haze: the sky just above the horizon, under the sun and elsewhere
facts = dict(top=TOP, below=BELOW, sunUp=round(float(np.degrees(up[y])), 2), sunAt=round(float((x + .5) / w), 5), sun=[round(float(v), 3) for v in sun], sky=[round(float(v), 3) for v in sky], haze=[round(float(v), 3) for v in low[~near].mean(0)], glow=[round(float(v), 3) for v in low[near].mean(0)])
print(facts, (out / "sky.webp").stat().st_size // 1024, "KB", Image.open(out / "sky.webp").size)
