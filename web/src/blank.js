// What keeps a long wall without windows from being one empty surface: a base, a coping, flat piers every few metres, and on some of them ivy that has climbed up from the ground.
import * as THREE from 'three';

const IVY = ['#5f7a34', '#4f6b2e', '#6f7f35', '#587038'].map((c) => new THREE.Color(c)), shade = new THREE.Color(), smooth = (t) => t * t * (3 - 2 * t);

// f: a wall as houses.js knows it; foot(s): the ground in front of it; roofed: something lies on top; box(s0, s1, y0, y1, out, colour); leaf(corner, normal, u, v, colour): three make a triangle
export function dressBlank({ f, foot, roofed, tone, base, rnd, box, leaf, garages = [] }) { // garages: as in garages.json, whose doors are kept free
  const { s0, s1, y0, eave, at, n, w } = f, low = Math.max(y0, Math.min(foot(s0 + .3), foot(s1 - .3))), tall = eave - low; if (w < 6 || tall < 2) return;
  const P = at(s0, 0), Q = at(s1, 0), t = [(Q[0] - P[0]) / (s1 - s0), (Q[2] - P[2]) / (s1 - s0)], doors = [];
  for (let i = 0; i < garages.length; i += 6) { const x = garages[i] / 100 - P[0], z = garages[i + 1] / 100 - P[2], s = s0 + x * t[0] + z * t[1], half = garages[i + 3] / 200 + .1; if (Math.abs(x * n[0] + z * n[2]) < .5 && s + half > s0 && s - half < s1) doors.push([s - half, s + half]); }
  const free = (a, b) => doors.every(([c, d]) => b < c || a > d), between = (a, b) => { let l = [[a, b]]; for (const [c, d] of doors) l = l.flatMap(([a, b]) => b < c || a > d ? [[a, b]] : [[a, c], [d, b]].filter(([a, b]) => b - a > .05)); return l; };
  const parts = Math.max(1, Math.round(w / 4.6)), step = w / parts, piers = rnd(51) < .75 && tall < 9;
  for (let i = 0; i < parts; i++) { const a = s0 + i * step, y = Math.max(foot(a + .2), foot(a + step - .2)) + .38; if (y < eave - .4) for (const [b, c] of between(a, a + step)) box(b, c, y0 - .3, y, .04, base); }
  if (piers) for (let i = 0; i <= parts; i++) { const c = i === 0 ? s0 + .2 : i === parts ? s1 - .2 : s0 + i * step; if (free(c - .2, c + .2)) box(c - .2, c + .2, y0 - .3, eave - (roofed ? .05 : 0), .07, tone); }
  if (!roofed) box(s0 - .06, s1 + .06, eave, eave + .09, .12, base);
  if (rnd(52) > .5) return;
  for (let k = 0, spots = w > 16 ? 2 : 1; k < spots; k++) { // ivy: a skin of leaves, thick in the middle and gone at its ragged edge
    const wide = Math.min(w * .6, 2.6 + rnd(53 + k) * 5), c = s0 + wide / 2 + rnd(55 + k) * (w - wide), high = Math.min(tall - .1, 1.6 + rnd(57 + k) * 4.5), cols = Math.ceil(wide / .32), rows = Math.ceil(high / .32), seed = rnd(59 + k) * 90, tint = IVY[Math.floor(rnd(61 + k) * IVY.length)];
    if (!free(c - wide / 2 - .2, c + wide / 2 + .2)) continue;
    const wob = (a) => Math.sin(a * 1.1 + seed) * .45 + Math.sin(a * 2.9 + seed * 2) * .35 + Math.sin(a * 6.1 + seed * 3) * .2;
    const point = (i, j) => { const x = i / cols * 2 - 1, up = j / rows, top = high * Math.max(.12, smooth(Math.max(0, 1 - Math.abs(x) ** 1.8)) * (.68 + .32 * wob(i * .8))), s = c + x * wide / 2 * (1 - .25 * up) + .12 * wob(j + 7), y = foot(Math.max(s0, Math.min(s1, s))) - .1 + up * top, edge = Math.min(1, (1 - Math.abs(x)) * 4, (1 - up) * 3.2 + .02); // edge: 0 where it ends
      const out = edge * (.1 + .07 * wob(i * 1.9 + j * 2.7)) + (edge > .02 ? .02 : -.02), q = at(s, y); return { p: [q[0] + n[0] * out, y, q[2] + n[2] * out], s, y, lift: wob(i * 1.3 + j * 3.1), dark: .62 + .38 * edge }; };
    const g = Array.from({ length: cols + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => point(i, j))), T = [n[2], 0, -n[0]]; let seed_ = 1 + Math.floor(seed * 1000); const dice = () => (seed_ = seed_ * 16807 % 2147483647) / 2147483647; dice();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { // behind the leaves it is dark; the leaves hang like tiles, each with its tip down, and get fewer toward the edge
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = g[i + a][j + b]; leaf(v.p.map((q, k) => q - n[k] * .02), n, 0, 0, shade.copy(tint).multiplyScalar(.3)); }
      const [a, b, c, d] = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]], many = Math.round(5 + 12 * Math.min(a.dark, c.dark));
      for (let q = 0; q < many; q++) { const u = dice() * 1.3 - .15, w = dice() * 1.3 - .15, m = [0, 1, 2].map((k) => (a.p[k] * (1 - u) + b.p[k] * u) * (1 - w) + (d.p[k] * (1 - u) + c.p[k] * u) * w), size = .042 + dice() * .05, lean = (dice() - .5) * 1.4, out = .015 + dice() * .06, S = [T[0] * Math.cos(lean), Math.sin(lean), T[2] * Math.cos(lean)], D = [T[0] * Math.sin(lean), -Math.cos(lean), T[2] * Math.sin(lean)], sway = (dice() - .5) * .9, N = [n[0] + T[0] * sway, .5, n[2] + T[2] * sway], L = Math.hypot(...N), at_ = (x, y, o) => m.map((v, k) => v + (S[k] * x + D[k] * y) * size + n[k] * (out + o)); shade.copy(tint).multiplyScalar((.55 + .75 * dice()) * (.7 + .3 * out / .075)); for (const v of [at_(0, -.6, -.01), at_(-.75, 0, 0), at_(0, 1, .03), at_(0, -.6, -.01), at_(0, 1, .03), at_(.75, 0, 0)]) leaf(v, N.map((x) => x / L), 0, 0, shade); }
    }
  }
}
