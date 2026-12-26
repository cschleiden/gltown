// What keeps a long wall without windows from being one empty surface: a base, a coping, flat piers every few metres, and on some of them ivy that has climbed up from the ground.
import * as THREE from 'three';

const IVY = ['#5f7a34', '#4f6b2e', '#6f7f35', '#7a4a2a'].map((c) => new THREE.Color(c)), shade = new THREE.Color(), smooth = (t) => t * t * (3 - 2 * t);

// f: a wall as houses.js knows it; foot(s): the ground in front of it; roofed: something lies on top; box(s0, s1, y0, y1, out, colour); leaf(corner, normal, u, v, colour): three make a triangle
export function dressBlank({ f, foot, roofed, tone, base, rnd, box, leaf }) {
  const { s0, s1, y0, eave, at, n, w } = f, low = Math.max(y0, Math.min(foot(s0 + .3), foot(s1 - .3))), tall = eave - low; if (w < 6 || tall < 2) return;
  const parts = Math.max(1, Math.round(w / 4.6)), step = w / parts, piers = rnd(51) < .75 && tall < 9;
  for (let i = 0; i < parts; i++) { const a = s0 + i * step, y = Math.max(foot(a + .2), foot(a + step - .2)) + .38; if (y < eave - .4) box(a, a + step, y0 - .3, y, .04, base); }
  if (piers) for (let i = 0; i <= parts; i++) { const c = i === 0 ? s0 + .2 : i === parts ? s1 - .2 : s0 + i * step; box(c - .2, c + .2, y0 - .3, eave - (roofed ? .05 : 0), .07, tone); }
  if (!roofed) box(s0 - .06, s1 + .06, eave, eave + .09, .12, base);
  if (rnd(52) > .5) return;
  for (let k = 0, spots = w > 16 ? 2 : 1; k < spots; k++) { // ivy: a skin of leaves, thick in the middle and gone at its ragged edge
    const wide = Math.min(w * .6, 2.6 + rnd(53 + k) * 5), c = s0 + wide / 2 + rnd(55 + k) * (w - wide), high = Math.min(tall - .1, 1.6 + rnd(57 + k) * 4.5), cols = Math.ceil(wide / .32), rows = Math.ceil(high / .32), seed = rnd(59 + k) * 90, tint = IVY[Math.floor(rnd(61 + k) * IVY.length)];
    const wob = (a) => Math.sin(a * 1.7 + seed) * .5 + Math.sin(a * 4.3 + seed * 2) * .3 + Math.sin(a * 9.1 + seed * 3) * .2;
    const point = (i, j) => { const x = i / cols * 2 - 1, up = j / rows, top = high * Math.max(.12, smooth(Math.max(0, 1 - Math.abs(x) ** 1.8)) * (.78 + .22 * wob(i * .55))), s = c + x * wide / 2 * (1 - .25 * up) + .12 * wob(j + 7), y = foot(Math.max(s0, Math.min(s1, s))) - .1 + up * top, edge = Math.min(1, (1 - Math.abs(x)) * 4, (1 - up) * 3.2 + .02); // edge: 0 where it ends
      const out = edge * (.1 + .07 * wob(i * 1.9 + j * 2.7)) + (edge > .02 ? .02 : -.02), q = at(s, y); return { p: [q[0] + n[0] * out, y, q[2] + n[2] * out], s, y, lift: wob(i * 1.3 + j * 3.1), dark: .62 + .38 * edge }; };
    const g = Array.from({ length: cols + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => point(i, j)));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = g[i + a][j + b], tilt = v.lift * .5, N = [n[0] + n[2] * tilt, .35, n[2] - n[0] * tilt], l = Math.hypot(...N); leaf(v.p, N.map((x) => x / l), v.s / 1.1, v.y / 1.1, shade.copy(tint).multiplyScalar(v.dark * (1 + v.lift * .22))); }
  }
}
