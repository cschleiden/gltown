// What stands and lies on a roof: ridge tiles, vent pipes, aerials, dishes, panels; on flat roofs hoods, skylights, ventilation and the head of the stairs.
// None of it is in the survey. Which house gets what is chance, by period and by which way its roof faces.
import * as THREE from 'three';

const ZINC = new THREE.Color('#8d9396'), DARK = new THREE.Color('#43484b'), PALE = new THREE.Color('#c4c5c1'), PANEL = new THREE.Color('#0a0f1c'), RIM = new THREE.Color('#9da3a8'), DOME = new THREE.Color('#aebfc9'), PLASTER = new THREE.Color('#bdb8ad');
const SUN = [-.795, .606]; // where most of the light comes from, on the map

const inside = (q, x, z) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][2] > z !== q[j][2] > z && x < (q[j][0] - q[i][0]) * (z - q[i][2]) / (q[j][2] - q[i][2]) + q[i][0]) c = !c; return c; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const area = (q) => { let s = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; s += a[0] * b[2] - b[0] * a[2]; }); return Math.abs(s) / 2; };

// bin: always drawn; fine: only seen from close by. slopes, flats: { q: corners, n: direction }. dwelling: people live here. busy: { dormers } leave no room for panels.
export function roofscape({ bin, fine, hx, hz, period, rnd, slopes, flats, colour, dwelling, busy }) {
  const quad = (to, P, c, out) => { // out: a point the quad looks away from
    const [a, b, , d] = P, n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]), l = Math.hypot(...n); if (l < 1e-6) return;
    const m = [0, 1, 2].map((k) => (P[0][k] + P[2][k]) / 2 - out[k]), s = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? 1 / l : -1 / l, N = n.map((v) => v * s), o = to.at(hx, hz, 'render'); for (const i of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) to.put(o, P[i], N, (P[i][0] + P[i][2]) / 3, P[i][1] / 3, c);
  };
  const solid = (to, foot, U, V, W, c) => { // a box from the middle of its foot: half its width U, half its depth V, its height W
    const p = (u, v, w) => [0, 1, 2].map((k) => foot[k] + U[k] * u + V[k] * v + W[k] * w), mid = p(0, 0, .5);
    for (const s of [-1, 1]) { quad(to, [p(s, -1, 0), p(s, 1, 0), p(s, 1, 1), p(s, -1, 1)], c, mid); quad(to, [p(-1, s, 0), p(1, s, 0), p(1, s, 1), p(-1, s, 1)], c, mid); } quad(to, [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], c, mid);
  };

  const ridges = [], cap = colour.clone().multiplyScalar(.82); let sunny = null;
  slopes.forEach(({ q, n }, k) => {
    const h = Math.hypot(n[0], n[2]), top = Math.max(...q.map((p) => p[1])), low = Math.min(...q.map((p) => p[1])); if (h < .2) return;
    q.forEach((a, i) => { const b = q[(i + 1) % q.length], w = Math.hypot(b[0] - a[0], b[2] - a[2]); if (w < 1.5 || top - Math.min(a[1], b[1]) > .12) return; const m = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2], twin = ridges.find((r) => Math.hypot(r.m[0] - m[0], r.m[1] - m[1]) < .6); if (twin) twin.both = true; else ridges.push({ a, b, m, w }); });
    const at = (s, d, up) => { const t = [n[2] / h, -n[0] / h]; return [q[0][0] + t[0] * s + n[0] / h * d + n[0] * up, 0, q[0][2] + t[1] * s + n[2] / h * d + n[2] * up]; }; // s along the slope, d metres out on the map
    const on = (s, d, up) => { const p = at(s, d, 0), y = q[0][1] - (n[0] * (p[0] - q[0][0]) + n[2] * (p[2] - q[0][2])) / n[1], r = at(s, d, up); r[1] = y + n[1] * up; return r; }, bounds = q.map((p) => [(p[0] - q[0][0]) * n[2] / h - (p[2] - q[0][2]) * n[0] / h, ((p[0] - q[0][0]) * n[0] + (p[2] - q[0][2]) * n[2]) / h]), S = bounds.map((v) => v[0]), D = bounds.map((v) => v[1]), s0 = Math.min(...S), s1 = Math.max(...S), d0 = Math.min(...D), d1 = Math.max(...D);
    const slope = { on, s0, s1, d0, d1, q, n, h, steep: n[1], facing: (n[0] * SUN[0] + n[2] * SUN[1]) / h, k }; if (area(q) > 22 && top - low > 1.6 && slope.facing > .25 && (!sunny || slope.facing > sunny.facing)) sunny = slope;
    if (dwelling && area(q) > 12 && rnd(70 + k) < .55) { const s = s0 + (s1 - s0) * (.2 + .6 * rnd(71 + k)), d = d0 + (d1 - d0) * (.25 + .3 * rnd(72 + k)), p = on(s, d, -.05); if (inside(q, p[0], p[2])) solid(fine, p, [.055, 0, 0], [0, 0, .055], [0, .42, 0], period > 3 ? DARK : ZINC); }
  });
  for (const { a, b, both, w } of ridges) { if (!both) continue; const t = [(b[0] - a[0]) / w, (b[2] - a[2]) / w], y = Math.max(a[1], b[1]), P = (e, s, up) => [e[0] - t[1] * s, y + up, e[2] + t[0] * s], under = [a[0], y - 2, a[2]]; for (const s of [-1, 1]) { quad(fine, [P(a, s * .15, -.06), P(b, s * .15, -.06), P(b, s * .06, .075), P(a, s * .06, .075)], cap, under); } quad(fine, [P(a, -.06, .075), P(b, -.06, .075), P(b, .06, .075), P(a, .06, .075)], cap, under); }
  const crest = ridges.filter((r) => r.both).sort((a, b) => b.w - a.w)[0];

  if (dwelling && sunny && !busy && rnd(80) < .24) { // panels in even rows, with a hand's breadth of roof around them
    const { on, s0, s1, d0, d1, q, steep } = sunny, W = 1.08, H = 1.74 * steep, cols = Math.min(8, Math.floor((s1 - s0 - 1.4) / W)), rows = Math.min(3, Math.floor((d1 - d0 - 1) / H)), left = (s0 + s1 - cols * W) / 2, first = (d0 + d1 - rows * H) / 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = left + i * W, c = first + j * H, box = (e, up) => [on(a + e, c + e, up), on(a + W - e, c + e, up), on(a + W - e, c + H - e, up), on(a + e, c + H - e, up)]; if (!box(0, 0).every((p) => inside(q, p[0], p[2]))) continue; const under = on(a + W / 2, c + H / 2, -1); quad(bin, box(.012, .1), RIM, under); const o = bin.at(hx, hz, 'panel'), P = box(.045, .115), N = sunny.n; const way = cross([P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]])[1] > 0; for (const v of way ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) bin.put(o, P[v], N, 0, 0, PANEL); }
  }
  if (dwelling && crest && rnd(81) < (period < 5 ? .42 : .2)) { // an aerial or a dish on a pole by the ridge
    const { a, b } = crest, f = .12 + .2 * rnd(82), p = [a[0] + (b[0] - a[0]) * f, a[1] - .1, a[2] + (b[2] - a[2]) * f], dish = rnd(83) < .6, high = dish ? .75 : 2.1; solid(fine, p, [.02, 0, 0], [0, 0, .02], [0, high, 0], ZINC);
    if (dish) { const n = [.23, .5, .83], u = [.964, 0, -.267], v = cross(n, u), r = .36, c = [p[0] + n[0] * .1, p[1] + high, p[2] + n[2] * .1], ring = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI * 2; return [0, 1, 2].map((k) => c[k] + (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * r); }), heart = c.map((q, k) => q - n[k] * .07); for (let i = 0; i < 8; i += 2) for (const s of [1, -1]) quad(fine, [heart, ring[i], ring[i + 1], ring[i + 2]], PALE, heart.map((q, k) => q - n[k] * s)); solid(fine, c, [.012, 0, 0], [0, .012, 0], [n[0] * .34, n[1] * .34 - .12, n[2] * .34], DARK); }
    else { const t = rnd(84) * 3, d = [Math.cos(t), Math.sin(t)]; solid(fine, [p[0] - d[0] * .6, p[1] + high - .12, p[2] - d[1] * .6], [0, .012, 0], [-d[1] * .012, 0, d[0] * .012], [d[0] * 1.2, 0, d[1] * 1.2], ZINC); for (let i = 0; i < 6; i++) { const e = -.55 + i * .22, l = .32 - i * .03; solid(fine, [p[0] + d[0] * e + d[1] * l, p[1] + high - .1, p[2] + d[1] * e - d[0] * l], [0, .006, 0], [d[0] * .006, 0, d[1] * .006], [-d[1] * l * 2, 0, d[0] * l * 2], ZINC); } }
  }

  flats.forEach(({ q }, k) => { // hoods, domes, ventilation; on taller houses with a flat roof the stairs end in a small box
    const size = area(q); if (size < 45) return; const xs = q.map((p) => p[0]), zs = q.map((p) => p[2]), y = Math.max(...q.map((p) => p[1])), e = q.reduce((m, a, i) => { const b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return l > m.l ? { l, t: [(b[0] - a[0]) / l, (b[2] - a[2]) / l] } : m; }, { l: 0 }).t, taken = [];
    const spot = (i, r) => { for (let j = 0; j < 6; j++) { const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * rnd(100 + k * 40 + i * 13 + j * 2), z = Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * rnd(101 + k * 40 + i * 13 + j * 2); if ([[r, r], [-r, r], [r, -r], [-r, -r]].every(([a, b]) => inside(q, x + a, z + b)) && taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > t[2] + r)) { taken.push([x, z, r]); return [x, y - .05, z]; } } return null; };
    const box = (to, p, w, d, h, c) => solid(to, p, [e[0] * w, 0, e[1] * w], [-e[1] * d, 0, e[0] * d], [0, h, 0], c), many = Math.min(26, Math.round(size / (dwelling ? 55 : 90)));
    if (dwelling && size > 140 && rnd(90 + k) < .75) { const p = spot(0, 2.6); if (p) { box(bin, p, 1.7, 1.3, 2.3, PLASTER); box(bin, [p[0], p[1] + 2.3, p[2]], 1.82, 1.42, .12, ZINC); } }
    for (let i = 1; i <= many; i++) { const kind = rnd(91 + k * 7 + i), p = spot(i, kind < .3 ? 1.1 : .7); if (!p) continue;
      if (kind < .3) { box(bin, p, .62, .62, .3, PALE); box(bin, [p[0], p[1] + .3, p[2]], .55, .55, .14, DOME); } else if (kind < .45 && !dwelling) { box(bin, p, .95, .6, .9, PALE); box(fine, [p[0], p[1] + .9, p[2]], .4, .4, .12, DARK); } else { box(fine, p, .11, .11, .55, ZINC); box(fine, [p[0], p[1] + .55, p[2]], .17, .17, .07, DARK); }
    }
  });
}
