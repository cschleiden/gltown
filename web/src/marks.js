// Landmarks from afar: what stands for them beyond the tiles that are loaded, in place of the plain blocks of backdrop.js. Walls, roofs and domes in flat colours, windows as dark panes: a few thousand triangles each.
// Every one is drawn in the frame of the building it stands for (schloss.js, burg.js) and has to agree with it, and with `at`, `base` and `own` of its file in sites/.
import * as THREE from 'three';
import { SEA } from './pieces.js';
import { BANDS } from './burg.js';

const MARKS = [
  { draw: schloss, at: [2156.467, 2808.578, -1.4034], base: 183.9, own: [[-82, -13], [77, -32], [77, 60], [69, 79], [69.5, 137], [22, 137], [14, 144], [-14, 144], [-22, 137], [-68, 137], [-72, 79], [-82, 60]] },
  { draw: rathaus, at: [2225, 3036, 0], base: 170, own: [[-26, -20], [-23, 17], [-27, 19], [-27, 48], [48, 48], [44, 18], [50, 15], [33, -20], [9, -36], [-13, -32]] },
];
const inside = (P, x, z) => P.reduce((yes, [a, b], i) => { const [c, d] = P[(i + 1) % P.length]; return b > z !== d > z && x < a + (c - a) * (z - b) / (d - b) ? !yes : yes; }, false);

export const marked = (x, z) => MARKS.some((m) => { const [X, Z, a] = m.at, c = Math.cos(a), s = Math.sin(a), u = x - X, w = z - Z; return inside(m.own, u * c - w * s, u * s + w * c); }); // is this house part of one of them?
export function marks(x0, z0, x1, z1, face) { // those in a rectangle; face(points, colour): three or four corners, anticlockwise as seen from outside
  for (const { draw, at: [X, Z, a], base } of MARKS) if (X >= x0 && X < x1 && Z >= z0 && Z < z1) { const c = Math.cos(a), s = Math.sin(a); draw(tools((P, hex) => face(P.map(([x, y, z]) => [X + x * c + z * s, y + base - SEA, Z - x * s + z * c]), paint(hex)))); }
}
const colours = new Map(), paint = (hex) => { if (!colours.has(hex)) colours.set(hex, new THREE.Color(hex)); return colours.get(hex); };

function tools(put) {
  const round = (P) => (P.reduce((s, [x, z], i) => { const [u, w] = P[(i + 1) % P.length]; return s + x * w - u * z; }, 0) < 0 ? P : [...P].reverse()); // rings run so that the outside is to the right
  const k = {
    put, round,
    strip(hex, P, low, high) { P = round(P); P.forEach(([x, z], i) => { const [u, w] = P[(i + 1) % P.length]; put([[x, low, z], [u, low, w], [u, high, w], [x, high, z]], hex); }); },
    lid(hex, P, y) { P = round(P); for (const t of THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, -z)), [])) put(t.map((i) => [P[i][0], y, P[i][1]]), hex); },
    box(hex, x0, x1, y0, y1, z0, z1, top = hex) { const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; k.strip(hex, P, y0, y1); k.lid(top, P, y1); },
    panes(hex, p, q, xs, [y0, y1], w = 1.5) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, at = (v, y) => [p[0] + dx * v - dz * .2, y, p[1] + dz * v + dx * .2]; for (const x of xs) put([at(x - w / 2, y0), at(x + w / 2, y0), at(x + w / 2, y1), at(x - w / 2, y1)], hex); }, // windows on a wall from p to q, left to right as seen from outside
    hip(hex, x0, x1, z0, z1, y, slope, over = .8) { // a roof on four sides
      x0 -= over; x1 += over; z0 -= over; z1 += over; const w = x1 - x0, d = z1 - z0, r = Math.min(w, d) / 2, h = y + r * slope, A = [x0, y, z1], B = [x1, y, z1], C = [x1, y, z0], D = [x0, y, z0], P = w > d ? [x0 + r, h, z0 + r] : [x0 + r, h, z1 - r], Q = w > d ? [x1 - r, h, z0 + r] : [x0 + r, h, z0 + r];
      for (const f of w > d ? [[A, B, Q, P], [C, D, P, Q], [B, C, Q], [D, A, P]] : [[A, B, P], [B, C, Q, P], [C, D, Q], [D, A, P, Q]]) put(f, hex);
    },
    turned(hex, x, z, sides, profile) { // a dome, a lantern or a spire. profile: [half width, height]
      const a = Math.PI / sides, e = 1 / Math.cos(a), pt = (i, [r, y]) => [x + Math.cos(a + 2 * i * a) * r * e, y, z + Math.sin(a + 2 * i * a) * r * e];
      for (let i = 0; i < sides; i++) for (let j = 0; j < profile.length - 1; j++) { const [p, q] = [profile[j], profile[j + 1]]; put(q[0] ? [pt(i + 1, p), pt(i, p), pt(i, q), pt(i + 1, q)] : [pt(i + 1, p), pt(i, p), pt(i, q)], hex); }
    },
    spire(hex, P, steps) { P = round(P); const c = P.reduce(([a, b], [x, z]) => [a + x / P.length, b + z / P.length], [0, 0]), at = ([x, z], [s, y]) => [c[0] + (x - c[0]) * s, y, c[1] + (z - c[1]) * s]; for (let j = 0; j < steps.length - 1; j++) P.forEach((p, i) => { const q = P[(i + 1) % P.length], [a, b] = [steps[j], steps[j + 1]]; put(b[0] ? [at(p, a), at(q, a), at(q, b), at(p, b)] : [at(p, a), at(q, a), at(p, b)], hex); }); },
  };
  return k;
}
const curve = (r, y, h, end, n) => [...Array(n + 1).keys()].map((i) => { const a = i / n * Math.acos(end / r); return [Math.cos(a) * r, y + h * Math.sin(a) / Math.sin(Math.acos(end / r))]; });
const spread = (w, n) => [...Array(n).keys()].map((i) => (i + .5) * w / n);

function schloss(k) {
  const WALL = '#efeee8', TRIM = '#c9c5b9', SLATE = '#5c5f65', SLATED = '#747d88', LEAD = '#9aa0a3', GLASS = '#646c74', RUBBLE = '#a8968a', E = 22.5, W = 16.35, YARD = -4.6, flip = (P) => P.map(([x, z]) => [-x, z]);
  const HOUSE = [[-10.9, 0], [10.9, 0], [10.9, 9.5], [20.4, 9.5], [20.4, 19.6], [19.9, 19.6], [19.9, 30.4], [30.9, 30.4], [30.9, -10.6], [12.6, -10.6], [12.6, -17.3], [4.8, -17.3], [4.8, -21.7]], WING = [[30.9, 19.6], [50, 19.6], [50, 66.4], [55, 66.4], [55, 81.4], [37.4, 81.4], [37.4, 30.4], [30.9, 30.4]];
  const wall = (P, top) => { k.strip(RUBBLE, P, -9, YARD + 4.6); k.strip(WALL, P, 0, top - .9); k.strip(TRIM, P, top - .9, top + .1); }, windows = (P, rows, gap) => { P = k.round(P); P.forEach((p, i) => { const q = P[(i + 1) % P.length], w = Math.hypot(q[0] - p[0], q[1] - p[1]), xs = spread(w, Math.round(w / gap)); if (w > 3.5) for (const r of rows) k.panes(GLASS, p, q, xs, r); }); };
  const ROUND = [...HOUSE.slice(1), ...flip(HOUSE.slice(1)).reverse()]; wall(ROUND, E); windows(ROUND, [[1.3, 4.2], [7.1, 10], [13.4, 16.2], [19.3, 20.7]], 4.4);
  for (const s of [-1, 1]) {
    const P = s > 0 ? WING : flip(WING), hip = (x0, x1, ...o) => k.hip(SLATE, Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), ...o); wall(P, W); windows(P, [[1, 4.6], [7.1, 10], [13, 14.6]], 4.4);
    hip(19.9, 30.9, -10.6, 20.2, E, .68); hip(37.4, 50, 19.6, 81.4, W, .62); hip(28, 50, 19.6, 30.4, W, .62); hip(37.4, 55, 66.4, 81.4, W, .5); k.box(SLATE, s * 40.8 - .75, s * 40.8 + .75, W + 1, W + 5.3, 36, 39);
    // the lower houses beside it and in front
    for (const [x0, x1, z0, z1, eave, slope, hex, foot] of [[58, s > 0 ? 75 : 80.5, 22, 36.4, 6.9, .44, RUBBLE, -7], [50, 58.5, 22.8, 31.5, 8.4, .5, RUBBLE, -7], [55.6, 67, 93, 126.3, 8.7, .62, RUBBLE, -8], [6.9, 16.7, 124.4, 134, 4.7, .27, '#b5a89c', -8]]) { const R = [[s * x0, z0], [s * x1, z0], [s * x1, z1], [s * x0, z1]]; k.strip(hex, R, foot, eave); windows(R, eave > 5 ? [[.9, 2.7], [4.5, 6.2]] : [[-1.2, .7], [2.1, 3.7]], 3.6); hip(x0, x1, z0, z1, eave, slope, .4); }
    for (const [x, z, r] of [[25.4 * s, 24.9, 5.35], [15.65 * s, 4.75, 4.65]]) { const y = E + .1, t = y + 8.3; k.turned(TRIM, x, z, 4, [[r + .9, y - .05], [r + .1, y + .3]]); k.turned(SLATE, x, z, 4, curve(r, y + .3, 4.6, 1.75, 6)); k.turned(LEAD, x, z, 8, [[1.9, y + 4.3], [1.9, y + 5.5], [1.5, y + 5.6]]); k.turned(SLATED, x, z, 8, [[1.5, y + 5.6], [1.5, t - .5]]); k.turned(LEAD, x, z, 8, [[1.5, t - .5], [2, t - .1], [1.7, t + .3]]); k.turned(SLATE, x, z, 8, [...curve(1.6, t + .3, 1.5, .3, 4), [.1, t + 2.1], [.3, t + 2.6], [0, t + 2.9]]); }
  }
  k.hip(SLATE, -30.9, 30.9, -10.6, 0, E, .68); k.hip(SLATE, -4.8, 4.8, -21.7, -8, E, .9);
  // the middle tower: a tent of slates, eight windows, the large dome, a small lantern and its ball
  const z = -8.6, t = 33.65; k.spire(SLATE, [[-13.1, -.3], [13.1, -.3], [13.1, -17.6], [-13.1, -17.6]], [[1, E + .1], [.4, 26.9], [.3, 27]]); k.turned(LEAD, 0, z, 8, [[4.07, 25], [4.07, 26.6], [4, 27.4], [3.75, 27.45]]); k.turned(SLATED, 0, z, 8, [[3.75, 27.45], [3.75, 33]]);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, m = [Math.sin(a) * 3.75, z + Math.cos(a) * 3.75], u = [Math.cos(a) * 1.55, -Math.sin(a) * 1.55]; k.panes('#3f464d', [m[0] - u[0], m[1] - u[1]], [m[0] + u[0], m[1] + u[1]], [1.55], [27.8, 31], 1.3); }
  k.turned(LEAD, 0, z, 8, [[3.75, 33], [4.35, 33.4], [4.25, t], [3.9, t + .4]]); k.turned(SLATE, 0, z, 8, curve(3.85, t + .4, 4.2, 1, 7)); k.turned(LEAD, 0, z, 8, [[1, t + 4.6], [.6, t + 4.9], [.6, t + 5.8], [1, t + 5.9], [.5, t + 6.3], [.15, t + 7.6]]); k.turned('#3a3d41', 0, z, 8, [[.1, t + 7.5], [.5, t + 8], [0, t + 8.6]]);
}

function rathaus(k) {
  const CONCRETE = '#a59c8f', ROOF = '#b4b6b2', GLASS = '#545c66', RUBBLE = '#a99b87', SLATE = '#5a5f68', pairs = (l) => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i], l[i + 1]]); return o; };
  BANDS.forEach(([top, ...rings], n) => { const next = BANDS[n + 1]?.[0] ?? -9; for (const R of rings) { const P = pairs(R); k.strip(CONCRETE, P, n === 7 ? -9 : top - 1.65, top); if (n < 7) k.strip(GLASS, P, Math.min(next, top - 2.9) - .05, top - 1.65); k.lid(ROOF, P, top - .2); } }); // bands of concrete, ribbons of windows
  const HALL = [[-13, -28.2], [-15.5, -24.9], [-17.4, -20.5], [-19, -13.8], [-20, -7.5], [-18.6, -2.2], [-15.3, 1.4], [-12.5, 3], [-8, 3], [-6.2, -1.3], [-5, -4.9], [-8.1, -14.2], [-6, -18.6], [-13, -18.6]]; k.strip(RUBBLE, HALL, -9, 10.8); k.lid(ROOF, HALL, 10.5);
  // the stair tower and the crystal on top of it
  const TOWER = [[25.3, -12.6], [22.2, -14.6], [19.3, -15.8], [16.9, -13.7], [17.4, -10.4], [15.9, -8.2], [16.8, -4.5], [19.4, -4.4], [22, -3.1], [24.8, -4.7], [26.1, -6.6], [26, -9]]; for (let i = 0; i < 6; i++) { const g = 20.6 - i * 2.9; k.strip(GLASS, TOWER, g - 1.25, g); k.strip(CONCRETE, TOWER, i < 5 ? g - 2.9 : -2, g - 1.25); }
  const crystal = (P, low, high, lean) => { const Q = k.round(P), h = Q[0] === P[0] ? high : [...high].reverse(), c = [20.9, -8.4], T = Q.map(([x, z], i) => [x + (c[0] - x) * lean, h[i], z + (c[1] - z) * lean]), m = [c[0], h.reduce((s, v) => s + v, 0) / h.length - .6, c[1]]; Q.forEach(([x, z], i) => { const j = (i + 1) % Q.length; k.put([[x, low, z], [Q[j][0], low, Q[j][1]], T[j], T[i]], CONCRETE); k.put([T[i], T[j], m], CONCRETE); }); };
  crystal([[17.4, -10.4], [15.9, -8.2], [16.3, -6.4], [16.8, -4.5], [19.4, -4.4], [22, -3.1], [24.8, -4.7], [26.1, -6.6], [26, -9.6], [22, -12]], 20.6, [23.6, 22.9, 24.6, 24.9, 23.2, 24.9, 23.4, 24.9, 25.2, 24], .09); crystal([[17, -10.6], [16.4, -8], [17.2, -5.1], [19.9, -4.9], [22.3, -3.9], [24.9, -5.6], [25.3, -8.8], [23, -12], [19.2, -12.4]], 22, [26.2, 25.2, 27.9, 26.6, 25.6, 28, 27.4, 26.8, 27.7], .12);
  crystal([[17.7, -11], [17.2, -8.2], [18.4, -5.6], [21.3, -4.9], [24, -6.5], [24.4, -9.5], [21.9, -11.8]], 25, [30.4, 29.2, 30.9, 29.6, 31.2, 29, 30.3], .11); crystal([[18.6, -10.5], [18.3, -8], [20.1, -6], [22.6, -6.9], [23.2, -9.6], [20.9, -11]], 28.5, [32, 32.9, 32.3, 33.1, 31.8, 32.4], .2); crystal([[19.3, -9.9], [19.2, -7.9], [21, -7], [22.4, -8.4], [21.2, -10.1]], 31, [33.3, 34.3, 33.7, 33.2, 33.8], .42);
  // the three towers of the old castle, and the lower houses at its ring wall
  for (const [P, eave, steps] of [[[[-13, -28.4], [-13, -22.7], [-7.3, -23], [-7.6, -30]], 19, [[1.09, 18.9], [.82, 20.5], [.6, 22], [.42, 24], [.3, 26.4], [0, 29.2]]], [[[-13, 2.7], [-13.1, 7.5], [-8.2, 8.2], [-7.6, 3]], 14.4, [[1.05, 14.4], [0, 18]]], [[[-11.3, 28], [-9.9, 30.7], [-6.6, 29.6], [-8, 26.2]], 10.2, [[1.06, 10.2], [0, 13.5]]]]) { k.strip(RUBBLE, P, -9, eave); k.spire(SLATE, P, steps); }
  for (const [P, top, hex] of [[[[-19.8, -5], [-21.2, 5], [-22.7, 15.6], [-14.2, 17.5], [-7.3, 15.8], [-7.2, 10], [-13, 7.5], [-12.6, 3], [-18.6, -2.2]], 2.6, RUBBLE], [[[-15.1, 34], [-19.3, 35.5], [-23.1, 35.5], [-26.2, 39.2], [-21.5, 44.7], [-14.4, 42.3], [-12.6, 38.4]], 2.4, CONCRETE], [[[-9.9, 30.7], [-17.7, 35.3], [-17, 39.6], [-14.4, 42.3], [-9.1, 39.5], [-6.6, 35.2], [-6.7, 29.8]], 5.4, CONCRETE]]) { k.strip(hex, P, -12, top); k.lid(ROOF, P, top); }
}
