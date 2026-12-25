// The Kombibad in Paffrath: the hall with its low wings, the water slide, the sail over the children's pool and what stands on the decks.
// Shape and places are measured in the aerial photo and the survey (sites/kombibad.json); brick and blue windows are known, how they are laid out is assumed.
import * as THREE from 'three';
import { bins } from './houses.js';

// Metres from the northwest corner of the hall, u to the east, v to the south, y from the deck of the large pool.
const LOW = 3.6, WING = 4.4, NORTH = 5.9, FOOT = -2.2;
const FLAT = [[-10.2, -7.8], [34, -7.8], [34, 11], [41.5, 11], [41.5, 60.1], [37.6, 60.1], [37.6, 70.3], [29.7, 70.3], [29.7, 65], [27, 65], [27, 55.4], [1.4, 55.4], [1.4, 46.4], [0, 46.4], [0, 17], [-10.2, 17]];
const HALL = [0, 25.3, 0, 46.4], ROOF = [[0, 8], [4, 8.9], [8.5, 9.5], [13.5, 9.5], [18.5, 9], [23.4, 8.1], [23.8, 8.1], [28.5, 9], [34, 9.5], [38, 9.4], [42.5, 8.8], [46.4, 8]]; // two flat arches, side by side
const BRICK = '#a58877', BLUE = '#2f5f9e', WHITE = '#ece9e2', METAL = '#d9dcdc', ROOFING = '#c9c8c3', STEEL = '#b9bfc0', WOOD = '#8a5a34', MINT = '#6fbfb8';

export function kombibad(world, site) {
  const [X, Z, a] = site.at, c = Math.cos(a), s = Math.sin(a), bin = bins(1e6), C = new THREE.Color(), mats = world.mats;
  const at = (u, v) => [X + u * c + v * s, Z - u * s + v * c], base = world.lie(...at(-3, 40)) + .1, under = (u, v) => world.lie(...at(u, v)) + .1 - base;
  mats.panes ??= new THREE.MeshStandardMaterial({ color: '#41545c', roughness: .09, metalness: .3, userData: { shared: true } }); mats.smooth ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: THREE.DoubleSide, userData: { shared: true } });
  const face = (name, P, hex, scale = 5) => { // a flat shape, counter-clockwise seen from outside, corners [u, y, v]
    const [p, q, r] = P, e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], f = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const N = [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], o = bin.at(X, Z, name), A = n.map(Math.abs); C.set(hex);
    for (let i = 1; i < P.length - 1; i++) for (const k of [0, i, i + 1]) { const [u, y, v] = P[k], [x, z] = at(u, v), uv = A[1] > .5 ? [u, v] : A[0] > .7 ? [v, y] : [u, y]; bin.put(o, [x, base + y, z], N, uv[0] / scale, uv[1] / scale, C); }
  };
  const box = (name, hex, u0, u1, y0, y1, v0, v1, scale) => {
    face(name, [[u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1]], hex, scale); face(name, [[u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0]], hex, scale); face(name, [[u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1]], hex, scale);
    face(name, [[u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0]], hex, scale); face(name, [[u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0]], hex, scale); face(name, [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], hex, scale);
  };
  const bar = (p, q, r, hex, n = 6) => { const A = new THREE.Vector3(...p), D = new THREE.Vector3(...q).sub(A).normalize(), S = new THREE.Vector3(Math.abs(D.y) > .9 ? 1 : 0, Math.abs(D.y) > .9 ? 0 : 1, 0).cross(D).normalize(), T = D.clone().cross(S), P = (e, i) => { const w = i / n * 2 * Math.PI, k = Math.cos(w) * r, m = Math.sin(w) * r; return [e[0] + S.x * k + T.x * m, e[1] + S.y * k + T.y * m, e[2] + S.z * k + T.z * m]; }; for (let i = 0; i < n; i++) face('smooth', [P(p, i), P(p, i + 1), P(q, i + 1), P(q, i)], hex); };
  const post = (u, v, top, r, hex) => { bar([u, under(u, v) - .3, v], [u, top, v], r, hex); world.trunk(...at(u, v), r + .05); };
  // Glass in blue frames on an upright wall from p to q (left to right seen from outside), n panes, bars across at the heights in rails.
  const glazing = (p, q, y0, y1, n, rails = [], hex = BLUE) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = [-d[1], d[0]], P = (t, y, out) => [p[0] + d[0] * t + o[0] * out, y, p[1] + d[1] * t + o[1] * out];
    face('panes', [P(0, y0, .04), P(l, y0, .04), P(l, y1, .04), P(0, y1, .04)], '#fff');
    const beam = (t0, t1, a, b, out = .11) => { face('smooth', [P(t0, a, out), P(t1, a, out), P(t1, b, out), P(t0, b, out)], hex); face('smooth', [P(t0, b, out), P(t1, b, out), P(t1, b, 0), P(t0, b, 0)], hex); face('smooth', [P(t1, a, out), P(t1, a, 0), P(t1, b, 0), P(t1, b, out)], hex); face('smooth', [P(t0, a, 0), P(t0, a, out), P(t0, b, out), P(t0, b, 0)], hex); face('smooth', [P(t0, a, 0), P(t1, a, 0), P(t1, a, out), P(t0, a, out)], hex); };
    for (let i = 0; i <= n; i++) { const t = Math.min(l - .05, Math.max(.05, l * i / n)); beam(t - .05, t + .05, y0, y1); } for (const y of [y0 + .05, ...rails, y1 - .05]) beam(0, l, y - .05, y + .05, .1);
  };

  // The low wings: brick, a white edge along the flat roof, gravel on top.
  const wall = (p, q, y0, y1, name = 'brickwall', hex = BRICK) => face(name, [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], hex);
  FLAT.forEach((q, i) => { const p = FLAT[(i + 1) % FLAT.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l * -.12, (q[0] - p[0]) / l * .12]; wall(p, q, FOOT, LOW); const P = (e, y, k) => [e[0] + n[0] * k, y, e[1] + n[1] * k];
    face('smooth', [P(p, LOW - .1, 1), P(q, LOW - .1, 1), P(q, LOW + .35, 1), P(p, LOW + .35, 1)], WHITE); face('smooth', [P(p, LOW + .35, 1), P(q, LOW + .35, 1), P(q, LOW + .35, -1.5), P(p, LOW + .35, -1.5)], WHITE); face('smooth', [P(q, LOW, -1.5), P(p, LOW, -1.5), P(p, LOW + .35, -1.5), P(q, LOW + .35, -1.5)], WHITE); face('smooth', [P(q, LOW - .1, 1), P(p, LOW - .1, 1), P(p, LOW - .1, 0), P(q, LOW - .1, 0)], WHITE);
    world.wall(at(...p), at(...q), base + LOW + .35); });
  world.solid([FLAT.map((p) => at(...p))]);
  const top = FLAT.map((p) => new THREE.Vector2(...p)); for (const t of THREE.ShapeUtils.triangulateShape(top, [])) { const P = t.map((i) => [FLAT[i][0], LOW, FLAT[i][1]]), up = (P[1][2] - P[0][2]) * (P[2][0] - P[0][0]) - (P[1][0] - P[0][0]) * (P[2][2] - P[0][2]) > 0; face('gravel', up ? P : [P[0], P[2], P[1]], ROOFING, 6); }
  const ribs = (u0, u1, v0, v1, y) => { const n = Math.round((u1 - u0) / .5); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; box('smooth', '#c3c7c7', u - .03, u + .03, y, y + .06, v0, v1); } };
  box('panel', METAL, -10.25, .1, LOW - .1, WING, -7.85, 17.05, 2.6); ribs(-10.2, 0, -7.8, 17, WING); box('panel', METAL, -2.8, 14.9, LOW, NORTH, -8.9, -2.7, 2.6); wall([14.9, -8.9], [-2.8, -8.9], FOOT, LOW); wall([-2.8, -8.9], [-2.8, -7.8], FOOT, LOW); wall([14.9, -7.8], [14.9, -8.9], FOOT, LOW); ribs(-2.8, 14.9, -8.9, -2.7, NORTH);
  { const q = [at(-2.8, -7.8), at(-2.8, -8.9), at(14.9, -8.9), at(14.9, -7.8)]; world.solid([q]); for (let i = 0; i < 3; i++) world.wall(q[i], q[i + 1], base + NORTH); }

  // The hall above them.
  const [u0, u1, v0, v1] = HALL, eave = 8;
  for (const [u, dir] of [[u0, -1], [u1, 1]]) for (let i = 0; i + 1 < ROOF.length; i++) { const [p, h] = ROOF[i], [q, k] = ROOF[i + 1], P = [[u, LOW, p], [u, LOW, q], [u, k, q], [u, h, p]]; face('panel', dir < 0 ? P : [P[1], P[0], P[3], P[2]], METAL, 2.6); }
  wall([u0, v1], [u1, v1], LOW, eave, 'panel', METAL); wall([u1, v0], [u0, v0], LOW, eave, 'panel', METAL); wall([u0, 17], [u0, v1], FOOT, LOW);
  const O = .5, line = [[-O, 7.9], ...ROOF.slice(1, -1), [v1 + O, 7.9]]; // the roof reaches over a little
  for (let i = 0; i + 1 < line.length; i++) { const [p, h] = line[i], [q, k] = line[i + 1]; face('panel', [[u0 - O, h + .12, q > p ? p : q], [u0 - O, k + .12, q], [u1 + O, k + .12, q], [u1 + O, h + .12, p]], '#e4e5e3', 2.6);
    for (let u = u0; u <= u1; u += .84) face('smooth', [[u, h + .17, p], [u, k + .17, q], [u + .07, k + .17, q], [u + .07, h + .17, p]], '#c9cdcc'); for (const [u, d] of [[u0 - O, -1], [u1 + O, 1]]) { const P = [[u, h - .22, p], [u, k - .22, q], [u, k + .16, q], [u, h + .16, p]]; face('smooth', d < 0 ? P : [P[1], P[0], P[3], P[2]], BLUE); } }
  for (const v of [-O, v1 + O]) box('smooth', BLUE, u0 - O, u1 + O, 7.68, 8.06, v - .04, v + .04);
  glazing([u0, 18.2], [u0, 45.6], .25, 6.6, 14, [2.5, 4.6]); glazing([-.1 + u0, .8], [-.1 + u0, 16.4], WING + .5, 7, 8, []); glazing([u1, 45.4], [u1, 1], 5, 7, 20, []); glazing([1, v1], [24.4, v1], 5, 7, 11, []); glazing([24.4, v0], [15.6, v0], 5, 7, 4, []);

  // Entrance side, court and wings.
  glazing([41.5, 59], [41.5, 30], .9, 3, 18, [2.35]); glazing([41.5, 20.6], [41.5, 12], .9, 3, 5, [2.35]); glazing([41.5, 28], [41.5, 22], -.05, 3.15, 6, [2.35]);
  box('smooth', BLUE, 41.5, 44.6, 3.2, 3.5, 20.6, 29.4); for (const v of [21.2, 28.8]) post(44.2, v, 3.2, .07, WHITE);
  glazing([3, 55.4], [26, 55.4], .1, 3, 12, [2.35]); glazing([29.7, 65.8], [29.7, 69.6], 0, 2.9, 2, [2.3]); glazing([-10.2, -5], [-10.2, 14], 2, 3, 9, []); glazing([33, -7.8], [16.5, -7.8], 1.9, 3, 8, []);
  box('smooth', '#b9bfbf', 9.5, 12, LOW, LOW + 1.5, 47.6, 50.2); box('smooth', '#b9bfbf', 27.3, 28.4, LOW, LOW + .7, 34.4, 50); box('smooth', '#b9bfbf', 12, 28.4, LOW, LOW + .7, 48.4, 49.5); // air ducts

  // The slide: an open trough on posts, 86 m from the tower down into the lower pool.
  const low = under(-30, 70), curve = new THREE.CatmullRomCurve3(site.slide.map(([u, v]) => new THREE.Vector3(u, 0, v)), false, 'centripetal'), L = curve.getLength(), n = 150, R = .48, rows = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t), y = low + .25 + 5.9 * (1 - t) ** 1.05, side = [-d.z, d.x]; rows.push(Array.from({ length: 9 }, (_, k) => { const w = Math.PI * (k / 8 * 1.16 - .08); return [p.x - side[0] * Math.cos(w) * R, y + R - Math.sin(w) * R, p.z - side[1] * Math.cos(w) * R]; })); }
  { const o = bin.at(X, Z, 'smooth'); C.set(MINT); const spot = ([u, y, v]) => { const [x, z] = at(u, v); return [x, base + y, z]; }, normal = (i, k) => { const p = curve.getPointAt(i / n), q = rows[i][k], y = low + .25 + 5.9 * (1 - i / n) ** 1.05 + R, e = [(p.x - q[0]) / R, (y - q[1]) / R, (p.z - q[2]) / R]; return [e[0] * c + e[2] * s, e[1], -e[0] * s + e[2] * c]; };
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) for (const [j, m] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) bin.put(o, spot(rows[i + j][k + m]), normal(i + j, k + m), 0, 0, C); }
  for (let i = 5; i < n - 3; i += 8) { const p = curve.getPointAt(i / n), y = rows[i][4][1]; if (y - under(p.x, p.z) < .5) continue; if (rows.some((r, j) => Math.abs(j - i) > 12 && j > i && Math.hypot(r[4][0] - p.x, r[4][2] - p.z) < .9)) continue; post(p.x, p.z, y, .08, STEEL); } // no post where the slide runs below itself
  { const [u, v] = site.slide[0], y = low + 6.05, w = 1.3; box('smooth', STEEL, u - w, u + w, y - .15, y, v - 2.4, v + .1); for (const [p, q] of [[-w, -2.3], [w, -2.3], [-w, 0], [w, 0]]) post(u + p, v + q, y + 1.1, .06, STEEL); // tower and stairs
    for (const h of [.55, 1.1]) { bar([u - w, y + h, v - 2.3], [u + w, y + h, v - 2.3], .025, STEEL); bar([u + w, y + h, v - 2.3], [u + w, y + h, v], .025, STEEL); }
    const steps = 30, run = 9.6, ground = under(u - 2, v + run); for (let i = 0; i < steps; i++) { const h = ground + (y - ground) * (i + 1) / steps, z = v - 1.1 + run * (1 - (i + 1) / steps); box('smooth', '#9aa1a2', u - w - 1.2, u - w, h - .05, h, z, z + .36); }
    for (const e of [u - w - 1.2, u - w]) { bar([e, ground, v - 1.1 + run], [e, y, v - 1.1], .07, STEEL); bar([e, ground + 1, v - 1.1 + run], [e, y + 1, v - 1.1], .025, STEEL); for (const f of [0, .33, .66, 1]) bar([e, f > .9 ? y - .1 : ground + (y - ground) * f, v - 1.1 + run * (1 - f)], [e, ground + 1 + (y - ground) * f, v - 1.1 + run * (1 - f)], .025, STEEL); }
    const q = [[u - w - 1.25, v - 1.1], [u - w + .05, v - 1.1], [u - w + .05, v - 1.1 + run], [u - w - 1.25, v - 1.1 + run]].map((p) => at(...p)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % 4], base + ground + 2)); }

  // The sail over the children's pool: two corners high, two low.
  { const S = site.sail, h = [2.9, 5.6, 2.9, 5.6].map((y) => y + under(-8, 108)), N = 12, P = (i, k) => { const x = i / N, z = k / N, m = 1.1 * (Math.sin(Math.PI * x) * Math.abs(z - .5) + Math.sin(Math.PI * z) * Math.abs(x - .5)) * .5, mix = (e) => (e(0) * (1 - x) + e(1) * x) * (1 - z) + (e(3) * (1 - x) + e(2) * x) * z, u = mix((j) => S[j][0]), v = mix((j) => S[j][1]), mu = (S[0][0] + S[1][0] + S[2][0] + S[3][0]) / 4, mv = (S[0][1] + S[1][1] + S[2][1] + S[3][1]) / 4, l = Math.hypot(u - mu, v - mv) || 1; return [u + (mu - u) / l * m, mix((j) => h[j]), v + (mv - v) / l * m]; };
    for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) face('smooth', [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)], '#f4f4f1'); S.forEach(([u, v], j) => post(u, v, h[j] + .25, .09, STEEL)); }

  // Small things: a red hut, a cover rolled up at the end of the large pool, loungers, the water mushroom, a wooden ship to climb on.
  { const [u, v] = site.hut, g = under(u, v), k = 1.25; box('render', '#e7dcc6', u - k, u + k, g - .2, g + 2.1, v - k, v + k); const t = [u, g + 3, v], e = k + .25, y = g + 2.05, Q = [[u - e, y, v + e], [u + e, y, v + e], [u + e, y, v - e], [u - e, y, v - e]]; Q.forEach((p, i) => face('smooth', [p, Q[(i + 1) % 4], t], '#c0442f')); glazing([u - .8, v + k], [u + .8, v + k], g + .95, g + 1.9, 2, [], WHITE); const q = [[-k, -k], [k, -k], [k, k], [-k, k]].map(([p, r]) => at(u + p, v + r)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % 4], base + g + 2.5)); }
  bar([-55.4, .75, 24.4], [-55.4, .75, 44.8], .5, '#eceeee', 14); for (const v of [24.2, 45]) box('smooth', STEEL, -55.6, -55.2, 0, .9, v - .1, v + .1); { const q = [[-55.95, 24], [-54.9, 24], [-54.9, 45.1], [-55.95, 45.1]].map((p) => at(...p)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % 4], base + 1.2)); }
  { const [p, q] = site.loungers, m = 18; for (let i = 0; i < m; i++) { const u = p[0] + (q[0] - p[0]) * i / m + (i % 5) * .1, v = p[1] + (i % 3) * .12, g = under(u, v); box('smooth', '#f3f4f3', u - .32, u + .32, g + .3, g + .36, v - .2, v + 1.1); face('smooth', [[u - .32, g + .34, v - .2], [u + .32, g + .34, v - .2], [u + .32, g + .85, v - .75], [u - .32, g + .85, v - .75]], '#f3f4f3'); for (const e of [-.28, .28]) for (const f of [-.1, 1]) box('smooth', '#dfe1e0', u + e - .025, u + e + .025, g, g + .3, v + f - .025, v + f + .025); } }
  { const [u, v] = site.mushroom, y = under(u, v); bar([u, y - .2, v], [u, y + 2.1, v], .13, '#e9f0f2', 10); const ring = (r, h) => Array.from({ length: 16 }, (_, i) => [u + Math.cos(-i * Math.PI / 8) * r, y + h, v + Math.sin(-i * Math.PI / 8) * r]), l = [[1.15, 1.95], [1.05, 2.25], [.6, 2.5], [.01, 2.6]].map((p) => ring(...p)); for (let i = 0; i < 3; i++) for (let k = 0; k < 16; k++) face('smooth', [l[i][k], l[i][(k + 1) % 16], l[i + 1][(k + 1) % 16], l[i + 1][k]], k % 4 < 2 ? '#e9f0f2' : '#5a9cc4'); }
  { const [u, v] = site.ship, g = under(u, v), q = [[-2.2, -1.1], [2.2, -1.1], [2.2, 1.1], [-2.2, 1.1]]; for (const [p, r] of [...q, [0, -1.1], [0, 1.1]]) post(u + p, v + r, g + 2.5, .09, WOOD); box('smooth', '#9c6b40', u - 2.2, u + 2.2, g + 1.1, g + 1.2, v - 1.1, v + 1.1); for (const y of [1.5, 1.85]) q.forEach((p, i) => { const r = q[(i + 1) % 4]; if (i !== 3) bar([u + p[0], g + y, v + p[1]], [u + r[0], g + y, v + r[1]], .05, WOOD); });
    face('smooth', [[u + 2.2, g + 1.15, v - .4], [u + 2.2, g + 1.15, v + .4], [u + 5, g + .25, v + .4], [u + 5, g + .25, v - .4]], '#c9ced0'); face('smooth', [[u - 2.5, g + 2.5, v + 1.3], [u + 2.5, g + 2.5, v + 1.3], [u + 2.5, g + 3.3, v], [u - 2.5, g + 3.3, v]], '#a8462f'); face('smooth', [[u + 2.5, g + 2.5, v - 1.3], [u - 2.5, g + 2.5, v - 1.3], [u - 2.5, g + 3.3, v], [u + 2.5, g + 3.3, v]], '#a8462f'); const w = [[-2.3, -1.2], [2.3, -1.2], [2.3, 1.2], [-2.3, 1.2]].map(([p, r]) => at(u + p, v + r)); world.solid([w]); w.forEach((p, i) => world.wall(p, w[(i + 1) % 4], base + g + 2)); }
  return bin.meshes(mats);
}
