// Ordinary houses that follow a photograph. Walls and roofs are surveyed; the fronts are written out in facades/*.json.
import * as THREE from 'three';
import { tower } from './towers.js';

const WHITE = '#f4f1ea', GREEN = '#2c5b4d', signs = new Map(); let sheet, tile = 0;
export const signboard = () => sheet ??= (() => { const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 1024; c.canvas.height = 1024; return c; })();
function lettering(text, back, ink) { // 16 boards of 1024 by 64 on one sheet
  if (signs.has(text)) return signs.get(text); const c = signboard(), y = tile++ * 64; c.fillStyle = back; c.fillRect(0, y, 1024, 64); c.fillStyle = ink; c.font = '600 44px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 512, y + 34, 980); signs.set(text, y / 1024); return y / 1024;
}

function front(ctx, facing, all, draw) { // calls draw with tools for the wall that faces the street; facing is [east, south]
  let best = null; for (const side of ctx.sides) { if (side.w < 4 || side.y0 > ctx.base + 2) continue; const d = -(side.n[0] * facing[0] + side.n[2] * facing[1]) * Math.min(side.w, 14); if (!best || d < best.d) best = { d, side }; }
  if (best) lay(ctx, best.side, draw, true);
  if (all) for (const side of ctx.sides) if (side !== best?.side && side.w > 6 && side.y0 < ctx.base + 2) lay(ctx, side, draw, false);
}
function lay(ctx, side, draw, main) {
  const { n, s0, s1, w } = side, H = Math.min(side.eave, side.y1) - ctx.ground, across = [n[2], 0, -n[0]], color = new THREE.Color(), base = ctx.ground;
  const quad = (name, pts, m, hex, uv) => { const o = ctx.bin.at(ctx.hx, ctx.hz, name); color.set(hex); for (const i of [0, 1, 2, 0, 2, 3]) { const [s, y, z] = pts[i], p = side.at(s, base + y); ctx.bin.put(o, [p[0] + n[0] * z, p[1], p[2] + n[2] * z], m, ...(uv ? uv[i] : [s / 3, y / 3]), color); } };
  const slab = (hex, a, b, y0, y1, z, name = 'render') => { // a flat box on the wall
    quad(name, [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], n, hex); quad(name, [[a, y1, z], [b, y1, z], [b, y1, 0], [a, y1, 0]], [0, 1, 0], hex); quad(name, [[a, y0, 0], [b, y0, 0], [b, y0, z], [a, y0, z]], [0, -1, 0], hex);
    quad(name, [[b, y0, z], [b, y0, 0], [b, y1, 0], [b, y1, z]], across, hex); quad(name, [[a, y0, 0], [a, y0, z], [a, y1, z], [a, y1, 0]], across.map((v) => -v), hex);
  };
  const picture = (t, c, y, a, b, z = .06, mat = 'openings') => { const u = t % 4 / 4 + .001, v = 1 - Math.floor(t / 4) / 4 - .249; quad(mat, [[c - a / 2, y, z], [c + a / 2, y, z], [c + a / 2, y + b, z], [c - a / 2, y + b, z]], n, '#fff', [[u, v], [u + .248, v], [u + .248, v + .248], [u, v + .248]]); };
  draw({ w, H, main, slab, picture, x: (f) => s0 + w * f,
    window(f, y, a, b, { arch, shutters, flowers, frame = WHITE, tile: t }  = {}) { const c = s0 + w * f; if (!arch) slab(frame, c - a / 2 - .1, c + a / 2 + .1, y - .1, y + b + .16, .05); picture(t ?? (arch ? 1 : 0), c, y, a, b); slab(frame, c - a / 2 - .16, c + a / 2 + .16, y - .2, y - .1, .16); if (shutters) for (const k of [-1, 1]) slab(GREEN, c + k * (a / 2 + .42) - .27, c + k * (a / 2 + .42) + .27, y - .05, y + b + .05, .07); if (flowers) picture(9, c, y - .35, a + .2, .7, .24); },
    shop(a, b, h, hex = '#2b3033') { const p = s0 + w * a, q = s0 + w * b, k = Math.max(1, Math.round((q - p) / 2.4)); slab(hex, p, q, .02, h, .05); for (let i = 0; i < k; i++) picture(7, p + (q - p) * (i + .5) / k, .4, (q - p) / k - .16, h - .6, .08); },
    sign(text, a, b, y, h, back, ink, z = .3) { const v = 1 - lettering(text, back, ink), p = s0 + w * a, q = s0 + w * b; slab(back, p, q, y, y + h, z); const e = z + .02; quad('boards', [[p, y, e], [q, y, e], [q, y + h, e], [p, y + h, e]], n, '#fff', [[0, v - .0615], [1, v - .0615], [1, v - .001], [0, v - .001]]); },
  });
}

// One written-out front, as found in facades/*.json: heights are metres, or a share of the wall ("37%"), or both ("37%+0.55"); x runs from 0 (left) to 1 (right).
function layOut(f, steps) {
  const m = (v) => { if (typeof v === 'number') return v; const [, share, more] = /^([\d.]+)%([+-][\d.]+)?$/.exec(v); return f.H * share / 100 + +(more ?? 0); };
  for (const t of steps) {
    const [a, b] = t.x ?? [0, 1], ys = [t.y ?? 0].flat();
    if (t.band) f.slab(t.band, f.x(a), f.x(b), m(ys[0]), m(ys[1]), t.out ?? .1);
    else if (t.windows) { const at = Array.isArray(t.windows) ? t.windows : Array.from({ length: Math.max(1, Math.round(f.w / t.windows)) }, (_, i, n = Math.max(1, Math.round(f.w / t.windows))) => (i + .5) / n); for (const y of ys) for (const x of at) f.window(x, m(y), t.w, m(t.h), { ...t, tile: t.metal ? 7 : undefined }); }
    else if (t.door !== undefined) f.picture(3, f.x(t.door), m(ys[0]), t.w, m(t.h), t.out ?? .08);
    else if (t.shop) f.shop(...t.shop, m(t.h), t.color);
    else if (t.sign) { if (f.main) f.sign(t.sign, a, b, m(ys[0]), t.h, t.back, t.ink, t.out); }
    else if (t.quoins) { for (let y = .9; y < f.H - .8; y += .75) for (const [p, q] of [[0, t.width], [1 - t.width, 1]]) f.slab(t.quoins, f.x(p), f.x(q), y, y + .66, .05); }
    else if (t.ribs) for (let i = 1; i < t.ribs; i++) f.slab(t.color, f.x(i / t.ribs) - .12, f.x(i / t.ribs) + .12, 0, f.H, t.out);
  }
}
export const photographed = (facades) => Object.fromEntries(Object.entries(facades).flatMap(([name, { front: steps, facing = [0, 1], all, ...o }]) => (o.tower ? tower(name, o) : [[name, () => ({ scale: 5, ...o, details: (ctx) => front(ctx, facing, all, (f) => layOut(f, steps)) })]])));
