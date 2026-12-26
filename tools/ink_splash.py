"""Draws the scenes that take_splash.mjs photographed as comic pictures and lays them out as loading screens with the logo.
usage: python tools/ink_splash.py SCENES web/splash [SCREEN ...]   (pip install opencv-python-headless)   The screens are in tools/splash.json."""
import json, sys
from pathlib import Path
import cv2
import numpy as np

SPEC = json.loads(Path(__file__).with_name("splash.json").read_text())
W, H, BIG = 1672, 941, 1.5  # drawn larger than it is kept, for clean lines
hexes = lambda s: np.float32([int(s[i:i + 2], 16) for i in (5, 3, 1)])  # to BGR


def ink(name, mood):
    """One scene: flat colours in steps, black lines where depth or direction jumps, hatching and black in the shade, a painted sky."""
    m = SPEC["moods"][mood]; img = cv2.imread(str(SCENES / f"{name}.png")); h, w = img.shape[:2]
    far = np.fromfile(SCENES / f"{name}.far", np.float32).reshape(h, w); far = np.minimum(far, 9000)
    k = 1.5; img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); far = cv2.resize(far, img.shape[1::-1], interpolation=cv2.INTER_NEAREST); h, w = img.shape[:2]
    sky = (far > 8000).astype(np.uint8); sky = cv2.morphologyEx(sky, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); soft_sky = cv2.GaussianBlur(sky.astype(np.float32), (0, 0), 1.0)[..., None]
    # colours: smoothed inside their edges, then lightness in steps
    s = img
    for _ in range(4): s = cv2.bilateralFilter(s, 9, 34, 7)
    lab = cv2.cvtColor(np.float32(s) / 255, cv2.COLOR_BGR2LAB); L = lab[..., 0]
    L = np.clip((L - m.get("black", 6)) / m.get("range", 76), 0, 1) ** m.get("gamma", .85) * 100
    steps = 7; q = L / 100 * steps; f = q - np.floor(q); lab[..., 0] = (np.floor(q) + 1 / (1 + np.exp(-(f - .5) * 14))) / steps * 100
    lab[..., 1:] *= m.get("colour", 1.45); flat = np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2BGR), 0, 1) * 255
    # the light of the hour: one colour for the shade, one for the lit side
    t = (np.clip(lab[..., 0] / 100, 0, 1) ** .9)[..., None]; tint = hexes(m["shade"]) * (1 - t) + hexes(m["light"]) * t
    lum = flat.mean(2, keepdims=True); flat = flat * (1 - m["tint"]) + (tint * (.25 + .75 * lum / 255) * .55 + flat * tint / 255 * .75) * m["tint"]
    # lines
    d = 1 / np.maximum(far, .2); g = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
    second = np.maximum(abs(np.roll(d, 2, 1) + np.roll(d, -2, 1) - 2 * d), abs(np.roll(d, 2, 0) + np.roll(d, -2, 0) - 2 * d)) / d  # one over the distance runs evenly over anything flat, so only edges are left
    outline = np.clip((second - .035) / .06, 0, 1) * np.clip(1.5 - np.log10(np.maximum(far, 1)) / 3.2, .35, 1); heavy = (cv2.dilate(np.float32(second > .3), cv2.getStructuringElement(2, (3, 3))) * (far < 60))
    gray = np.float32(cv2.cvtColor(cv2.bilateralFilter(img, 7, 24, 5), cv2.COLOR_BGR2GRAY)) / 255
    e, e2 = g(gray, 1.1), g(gray, 1.9); drawn = np.clip((e2 * .985 - e - .006) / .02, 0, 1)  # dark strokes on the inside of edges
    drawn *= 1 - sky; line = np.maximum(np.maximum(outline, heavy), drawn * .92); line = np.clip(g(line, .7) * 1.45 - .12, 0, 1)
    # shade: hatching, then black
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); dark = g(L, 2.2); wave = np.sin((xx + yy * .85) * .62 + np.sin(yy * .03) * 1.2) * .5 + .5
    hatch = np.clip((wave - np.clip((dark - 4) / 17, 0, 1)) * 4, 0, 1) * (dark < 21) * (1 - sky); black = np.clip((4.2 - dark) / 2.6, 0, 1) * (1 - sky)
    line = np.maximum(line, np.maximum(hatch * .72, black))[..., None]
    # sky: bands from the horizon up, clouds in three flat tones with an edge
    seen = np.where(sky.any(1))[0]; low = min(int(np.percentile(np.where(sky)[0], 97)) if len(seen) else h, h); v = np.clip(yy / max(low, 1), 0, 1); stops = [hexes(c) for c in m["sky"]]; n = len(stops) - 1
    b = v * n + (g(np.random.default_rng(3).normal(0, 1, (h, w)).astype(np.float32), 26) * 2.2); b = np.clip(b, 0, n - .001); i = b.astype(int); fr = np.clip((b - i - .35) / .3, 0, 1)[..., None]; S = np.stack(stops); heaven = S[i] * (1 - fr) + S[i + 1] * fr
    hsv = cv2.cvtColor(cv2.GaussianBlur(img, (0, 0), 6), cv2.COLOR_BGR2HSV).astype(np.float32); cloud = np.clip(1 - hsv[..., 1] / 150, 0, 1) * hsv[..., 2] / 255
    for level, c in zip((.36, .5, .68), m["cloud"]): a = np.clip((cloud - level) * 22, 0, 1)[..., None]; heaven = heaven * (1 - a) + hexes(c) * a
    rim = np.clip(1 - abs(cloud - .36) * 60, 0, 1)[..., None] * .35; heaven = heaven * (1 - rim) + hexes(m["shade"]) * rim
    out = flat * (1 - soft_sky) + heaven * soft_sky; out = out * (1 - line) + np.float32([20, 12, 10]) * line
    return np.clip(out, 0, 255)


def lay(screen):
    sw, sh = int(W * BIG), int(H * BIG); page = np.zeros((sh, sw, 3), np.float32) + np.float32([14, 9, 8])
    for p in screen["panels"]:
        pts = np.float32(p["at"]) * [sw, sh]; x0, y0 = np.maximum(pts.min(0), 0); x1, y1 = np.minimum(pts.max(0), [sw, sh]); bw, bh = x1 - x0, y1 - y0
        art = ink(p["scene"], screen["mood"]); s = max(bw / art.shape[1], bh / art.shape[0]) * p.get("zoom", 1); fx, fy = p.get("focus", [.5, .5]); vw, vh = bw / s, bh / s
        ax, ay = np.clip(fx * art.shape[1] - vw / 2, 0, art.shape[1] - vw), np.clip(fy * art.shape[0] - vh / 2, 0, art.shape[0] - vh)
        placed = cv2.warpAffine(art.astype(np.float32), np.float32([[s, 0, x0 - ax * s], [0, s, y0 - ay * s]]), (sw, sh), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        mask = np.zeros((sh, sw), np.uint8); cv2.fillPoly(mask, [np.int32(pts * 16)], 255, cv2.LINE_AA, 4); a = mask[..., None] / 255.; page = page * (1 - a) + placed * a
    out = lambda at: np.float32([[v + (.02 if v >= 1 else -.02 if v <= 0 else 0) for v in q] for q in at])  # no line along the edge of the screen
    for p in screen["panels"]: cv2.polylines(page, [np.int32(out(p["at"]) * [sw, sh] * 16)], True, (14, 9, 8), int(13 * BIG), cv2.LINE_AA, 4)
    logo = cv2.imread(str(Path(__file__).with_name("logo.png")), cv2.IMREAD_UNCHANGED).astype(np.float32); x, y, share = screen["logo"]; k = share * sw / logo.shape[1]; logo = cv2.resize(logo, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); lh, lw = logo.shape[:2]; x, y = int(x * sw - lw / 2), int(y * sh - lh / 2)
    a = logo[..., 3:] / 255; page[y:y + lh, x:x + lw] = page[y:y + lh, x:x + lw] * (1 - a) + logo[..., :3] * a
    grain = cv2.GaussianBlur(np.random.default_rng(5).normal(0, 1, (sh, sw)).astype(np.float32), (0, 0), 1.1)[..., None] * 7; page = np.clip(page + grain, 0, 255).astype(np.uint8)
    return cv2.resize(page, (W, H), interpolation=cv2.INTER_AREA)


if __name__ == "__main__":
    SCENES, OUT = Path(sys.argv[1]), Path(sys.argv[2])
    for name, screen in SPEC["screens"].items():
        if sys.argv[3:] and name not in sys.argv[3:]: continue
        f = OUT / f"{name}.webp"; cv2.imwrite(str(f), lay(screen), [cv2.IMWRITE_WEBP_QUALITY, 84]); print(name, f.stat().st_size // 1024, "KB")
