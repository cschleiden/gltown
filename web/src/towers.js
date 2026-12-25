// Highrises that are written out: balcony stacks, windows, parapets and roofs on top of the surveyed walls.
// facades/towers.json says which house has which layout, and where its middle is: [x, z, angle].
import * as THREE from 'three';

// Metres from the middle of the tower, u to the east and v to the south, y from the ground. Measured in the aerial photo; what a front looks like is assumed.
const LAYOUTS = {
  'two slabs': { // the three towers in Hand: two long slabs, a taller core with stairs and lifts between them
    floors: 14, height: 40.5, core: 43.9,
    stacks: [[1, 11.8, -6.7, -1.7, 1.9], [1, 11.8, 3.6, 8.8, 1.7], [-1, -10.3, -9.7, -4.6, 1.5], [-1, -11.8, 1, 6.2, 1.9]], // [east or west, wall, from, to, depth]
    fronts: [ // [facing, wall, from, to, windows [place, width, height, picture]]
      ['e', 11.8, -11.8, -6.7, [[.5, 1.9, 1.4]]], ['e', 11.8, -1.7, 3.6, [[.27, 1.5, 1.4], [.73, 1.5, 1.4]]], ['e', 11.8, 8.8, 13.8, [[.5, 1.9, 1.4]]],
      ['w', -10.3, -13.8, -9.7, [[.5, 1.9, 1.4]]], ['w', -10.3, -4.6, .9, [[.27, 1.5, 1.4], [.73, 1.5, 1.4]]], ['w', -11.8, 6.2, 11.8, [[.5, 1.9, 1.4]]],
      ['n', -11.8, 4.4, 11.8, [[.76, 1, 1.4]]], ['n', -13.8, -10.3, -2.9, [[.24, 1, 1.4]]], ['s', 13.8, 2.2, 11.8, [[.28, 1.9, 1.4], [.72, 1.9, 1.4]]], ['s', 11.8, -11.8, -2.9, [[.28, 1.9, 1.4], [.72, 1.9, 1.4]]],
      ['w', 2.2, 4.1, 13.8, [[.4, 1, 1.4], [.75, 1, 1.4]]], ['e', -2.9, 4.1, 11.8, [[.4, 1, 1.4], [.75, 1, 1.4]]], ['n', -10.2, -1.3, 2.8, [[.5, 1.7, 2.1]]],
    ],
    roofs: [[4.4, 11.8, -11.8, -6.2], [2.8, 11.8, -6.2, 4.1], [2.2, 11.8, 4.1, 13.8], [-10.3, -2.9, -13.8, .9], [-11.8, -2.9, .9, 11.8]],
    rims: [['e', 11.8, -11.8, 13.8], ['n', -11.8, 4.4, 11.8], ['s', 13.8, 2.2, 11.8], ['w', 2.2, 4.1, 13.8], ['w', 4.4, -11.8, -6.2], ['w', -10.3, -13.8, .9], ['w', -11.8, .9, 11.8], ['n', -13.8, -10.3, -2.9], ['s', 11.8, -11.8, -2.9], ['e', -2.9, 4.1, 11.8], ['e', -2.9, -13.8, -6.2]],
    top: [['e', 2.8, -10.2, 4.1], ['w', -2.9, -6.2, 4.1], ['w', -1.3, -10.2, -6.2], ['n', -10.2, -1.3, 2.8], ['s', 4.1, -2.9, 2.8]],
    solar: [[-9.2, -6.3, -12.9, -8.2], [-9.5, -7.4, -8, 11], [-7.2, -4.4, 5.2, 11], [7.9, 10.6, -10.9, -.6], [8.2, 10.6, .4, 12.7], [5.4, 7.9, 5.8, 12.7]],
    house: [-2.4, .5, -.1, 3.5, 2.4], door: [-1.3, 2.8, -10.2],
  },
};
const FACING = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] }, WHITE = '#f3f1ec', SHADE = '#c4c1b9', FRAME = '#8d9294', DARK = '#5e6265', DEEP = '#8f8c86';

function build({ bin, hx, hz, ground, world }, layout, [X, Z, angle]) {
  const c = Math.cos(angle), s = Math.sin(angle), color = new THREE.Color(), t = layout, place = (u, v) => [X + u * c + v * s, Z - u * s + v * c], turn = (u, y, v) => [u * c + v * s, y, -u * s + v * c];
  const face = (name, pts, n, hex, uv) => { // four corners [u, y, v], counter-clockwise seen from outside
    const o = bin.at(hx, hz, name), N = turn(...n); color.set(hex);
    for (const i of [0, 1, 2, 0, 2, 3]) { const [u, y, v] = pts[i], [x, z] = place(u, v), at = uv ? uv[i] : Math.abs(n[1]) > .5 ? [u / 4, v / 4] : [(n[0] ? v : u) / 4, y / 4]; bin.put(o, [x, ground + y, z], N, ...at, color); }
  };
  const box = (u0, u1, v0, v1, y0, y1, hex, skip = '', name = 'render') => { // skip: sides that nobody sees
    const has = (k) => !skip.includes(k);
    if (has('e')) face(name, [[u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1]], [1, 0, 0], hex); if (has('w')) face(name, [[u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0]], [-1, 0, 0], hex);
    if (has('s')) face(name, [[u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1]], [0, 0, 1], hex); if (has('n')) face(name, [[u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0]], [0, 0, -1], hex);
    if (has('t')) face(name, [[u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0]], [0, 1, 0], hex); if (has('b')) face(name, [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], [0, -1, 0], hex);
  };
  const on = (side, wall, a, b, y0, y1, out, hex, skip = '') => { const [p, q] = FACING[side], w1 = wall + (p + q) * out, lo = Math.min(wall, w1), hi = Math.max(wall, w1), back = { e: 'w', w: 'e', n: 's', s: 'n' }[side]; if (p) box(lo, hi, a, b, y0, y1, hex, skip + back); else box(a, b, lo, hi, y0, y1, hex, skip + back); }; // something flat on a wall
  const picture = (side, wall, m, y, w, h, tile, out = .07) => { // one of the drawn windows and doors, on a wall
    const [p, q] = FACING[side], at = wall + (p + q) * out, e = (side === 's' || side === 'w' ? 1 : -1) * w / 2, k = tile % 4 / 4 + .001, l = 1 - Math.floor(tile / 4) / 4 - .249;
    const P = [[m - e, y], [m + e, y], [m + e, y + h], [m - e, y + h]].map(([a, y]) => (p ? [at, y, a] : [a, y, at])); face('openings', P, [p, 0, q], '#fff', [[k, l], [k + .248, l], [k + .248, l + .248], [k, l + .248]]);
  };
  const fh = (t.height - .7) / t.floors, level = (i) => .35 + i * fh;
  for (const [side, wall, a, b, windows] of t.fronts) for (let i = 0; i < t.floors; i++) {
    const y = level(i); if (i) on(side, wall, a, b, y - .05, y + .03, .025, SHADE, side === 'e' || side === 'w' ? 'nsb' : 'ewb'); // the joint between two storeys
    if (!i && side === 'n' && wall === t.door[2]) continue;
    for (const [f, w, h, tile = 0] of windows) { const m = a + (b - a) * f; on(side, wall, m - w / 2 - .07, m + w / 2 + .07, y + .78, y + .86 + h, .05, FRAME); picture(side, wall, m, y + .85, w, h, tile); }
  }
  for (const [e, wall, v0, v1, depth] of t.stacks) {
    const side = e > 0 ? 'e' : 'w', out = wall + e * depth, lo = Math.min(wall, out), hi = Math.max(wall, out), front = (d) => (e > 0 ? [hi - d, hi] : [lo, lo + d]), inner = e > 0 ? 'w' : 'e';
    for (const [a, b] of [[v0, v0 + .16], [v1 - .16, v1]]) box(lo, hi, a, b, -1, t.height + .35, WHITE, inner + 'b');
    for (let i = 0; i < t.floors; i++) {
      const y = level(i), n = 2, W = (v1 - v0 - .32) / n; box(lo, hi, v0 + .16, v1 - .16, i ? y - .2 : -1, y, SHADE, inner + (i ? 'ns' : 'nsb'));
      box(...front(.12), v0 + .16, v1 - .16, y, y + 1.02, WHITE, 'nsb'); on(side, out - e * .06, v0 + .16, v1 - .16, y + 1.02, y + 1.07, .1, DARK, 'ns'); // the parapet and its rail
      on(side, wall, v0 + .16, v1 - .16, y, y + fh - .2, .14, DEEP, 'nstb');
      for (let k = 0; k < n; k++) picture(side, wall, v0 + .16 + W * (k + .5), y + .06, W - .5, fh - .55, 0, .18);
    }
    box(lo, hi, v0 + .16, v1 - .16, t.height - .3, t.height + .35, WHITE, inner + 'ns');
    const ring = [[lo, v0], [hi, v0], [hi, v1], [lo, v1]].map((p) => place(...p)); world.solid([ring]); ring.forEach((p, i) => world.wall(p, ring[(i + 1) % 4], ground + t.height));
  }
  const rim = (list, y) => { for (const [side, wall, a, b] of list) { const [p, q] = FACING[side], k = wall - (p + q) * .3, lo = Math.min(wall, k), hi = Math.max(wall, k); if (p) box(lo - .04, hi + .04, a, b, y - .15, y + .45, WHITE, 'b'); else box(a, b, lo - .04, hi + .04, y - .15, y + .45, WHITE, 'b'); } };
  rim(t.rims, t.height); rim(t.top, t.core);
  for (const [u0, u1, v0, v1] of t.solar) { const n = Math.max(1, Math.round((v1 - v0) / 1.05)), W = (v1 - v0) / n; for (let i = 0; i < n; i++) { const a = v0 + i * W + .04, b = v0 + (i + 1) * W - .04; face('render', [[u0, t.height + .16, b], [u1, t.height + .16, b], [u1, t.height + .34, a], [u0, t.height + .34, a]], [0, 1, 0], '#1b2433'); face('render', [[u1, t.height, a], [u0, t.height, a], [u0, t.height + .34, a], [u1, t.height + .34, a]], [0, 0, -1], DARK); } }
  const [a, b, d, e, h] = t.house; box(a, b, d, e, t.core, t.core + h, WHITE, 'b'); for (const [u, v, r] of [[1.6, -3, 5], [-.6, -7.6, 3.4]]) box(u - .04, u + .04, v - .04, v + .04, t.core, t.core + r, DARK, 'b');
  const [l, r, v] = t.door; for (let i = 0; i < 2; i++) picture('n', v, l + (r - l) * (i + .5) / 2, .12, (r - l) / 2 - .15, 2.4, 10); box(l - .3, r + .3, v - 2.6, v, 2.75, 2.95, WHITE, 's'); for (const u of [l - .1, r + .1]) box(u - .07, u + .07, v - 2.45, v - 2.31, 0, 2.75, DARK, 'tb');
}

// The looks of all parts of a tower: plain walls, and everything else drawn once, with the part that has the address (the others are marked with a star).
export const tower = (name, { tower: layout, at, ...o }) => [[name, () => ({ scale: 5, ...o, details: (ctx) => build(ctx, LAYOUTS[layout], at) })], [`${name}*`, () => ({ scale: 5, ...o })]];
