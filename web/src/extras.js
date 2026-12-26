// What stands out from a plain house: dormers, roof windows, chimneys, balconies, a step and a canopy at the door.
// Which house gets what is a guess from its period and shape; the survey only has the walls and roofs.
import * as THREE from 'three';
import { HAS } from './windows.js';

const WHITE = new THREE.Color('#fff'), CONCRETE = new THREE.Color('#c9c6bf'), IRON = new THREE.Color('#3b4043'), CLINKER = new THREE.Color('#9a6450'), LEAD = new THREE.Color('#6d7377'), GLASS = new THREE.Color('#26313a');
const WINDOW = 13, RAILING = 15, WANT = [null, // shares by period: dormers, roof windows, chimney, balconies
  { dormers: .42, lights: .2, chimney: .9, balconies: .12 }, { dormers: .34, lights: .25, chimney: .9, balconies: .1 }, { dormers: .2, lights: .3, chimney: .8, balconies: .45 }, { dormers: .26, lights: .35, chimney: .65, balconies: .75 }, { dormers: .3, lights: .4, chimney: .25, balconies: .85 }];

const inside = (q, x, z) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][2] > z !== q[j][2] > z && x < (q[j][0] - q[i][0]) * (z - q[i][2]) / (q[j][2] - q[i][2]) + q[i][0]) c = !c; return c; };

// Balconies hang on one wall, the garden side if there is one wide enough, else the widest without the front door. places: metres from the middle of the wall, half their width, and the column of windows they belong to.
export function balconies(sides, front, period, rnd) {
  const storeys = Math.max(...sides.map((s) => s.storeys)), garden = (s) => (front && s.n[0] * front.n[0] + s.n[2] * front.n[2] < -.7 ? 1 : 0);
  const wide = sides.filter((s) => s.wall !== front && s.w > 6.5 && s.storeys > 1).sort((a, b) => garden(b) - garden(a) || b.w - a.w)[0]; if (!wide || rnd(25) >= (WANT[period] ?? WANT[3]).balconies * (storeys > 2 ? 1 : .55)) return null;
  const { w, bays } = wide, bay = w / bays, pairs = Math.max(1, Math.floor(bays / (storeys > 2 ? 3 : 4))), places = [];
  for (let i = 0; i < pairs; i++) { const way = Math.min(bays, Math.round((i + .5) * bays / pairs + .5)) - 1, s = (way + .5) * bay - w / 2, half = Math.min(1.7, bay * .62); if (Math.abs(s) + half <= w / 2 - .1) places.push({ way, s, half }); }
  return places.length ? { wall: wide.wall, wide, places, solid: rnd(26) < .45 } : null;
}

export function extras({ bin, hx, hz, period, rnd, skin, wall, roof, roofs, hung, patios, door, ground, frame: paint, glass }) {
  const want = WANT[period] ?? WANT[3], tileAt = (t) => [t % 4 / 4 + .001, 1 - Math.floor(t / 4) / 4 - .249];
  const quad = (name, P, c, uv) => { // corners in order round the edge, seen from outside
    const [a, b, , d] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, o = bin.at(hx, hz, name);
    const m = { tiles: 3.4, slates: 3.4, render: 3 }[name] ?? 5, U = uv ?? [[0, 0], [Math.hypot(...u) / m, 0], [Math.hypot(...u) / m, Math.hypot(...v) / m], [0, Math.hypot(...v) / m]]; // metres of a picture, as in houses.js
    for (const i of [0, 1, 2, 0, 2, 3]) bin.put(o, P[i], [n[0] / l, n[1] / l, n[2] / l], U[i][0], U[i][1], c);
  };
  const picture = (P, t, wide = 1) => { const [u, v] = tileAt(t); quad('openings', P, WHITE, [[u, v], [u + .248 * wide, v], [u + .248 * wide, v + .248], [u, v + .248]]); };
  // A place on a wall or eave: s metres along it, o metres out from it, y height. Seen from outside, s runs to the right.
  const frame = (x, z, nx, nz) => (s, o, y) => [x + nz * s + nx * o, y, z - nx * s + nz * o];
  const block = (name, at, s0, s1, o0, o1, y0, y1, c, below) => {
    quad(name, [at(s0, o1, y0), at(s1, o1, y0), at(s1, o1, y1), at(s0, o1, y1)], c); quad(name, [at(s1, o1, y0), at(s1, o0, y0), at(s1, o0, y1), at(s1, o1, y1)], c); quad(name, [at(s0, o0, y0), at(s0, o1, y0), at(s0, o1, y1), at(s0, o0, y1)], c);
    quad(name, [at(s0, o1, y1), at(s1, o1, y1), at(s1, o0, y1), at(s0, o0, y1)], c); if (below) quad(name, [at(s0, o0, y0), at(s1, o0, y0), at(s1, o1, y0), at(s0, o1, y0)], c);
  };

  // Roofs. Every slope with a level lower edge can carry a row of dormers or roof windows.
  const dormers = rnd(21) < want.dormers, lights = !dormers && rnd(22) < want.lights; let peak = null;
  roofs.forEach(({ q, n: [nx, ny, nz] }, k) => {
    for (const p of q) if (!peak || p[1] > peak.p[1] + .01) peak = { p, q };
    if (!dormers && !lights) return;
    const h = Math.hypot(nx, nz), t = h / ny; if (t < .5 || t > 2.2) return; // too flat or too steep
    let e = null; q.forEach((a, i) => { const b = q[(i + 1) % q.length], w = Math.hypot(a[0] - b[0], a[2] - b[2]); if (Math.abs(a[1] - b[1]) < .15 && (!e || a[1] < e.y - .2 || Math.abs(a[1] - e.y) < .2 && w > e.w)) e = { a, b, w, y: a[1] }; });
    const top = Math.max(...q.map((p) => p[1])); if (!e || e.w < 4.5 || e.y > Math.min(...q.map((p) => p[1])) + .2 || top - e.y < 2.7) return;
    const at = frame((e.a[0] + e.b[0]) / 2, (e.a[2] + e.b[2]) / 2, nx / h, nz / h), ok = (s, o) => { const p = at(s, o, 0); return inside(q, p[0], p[2]); };
    const count = Math.max(1, Math.min(7, Math.floor(e.w / (dormers ? 3.7 : 4.4)))), step = e.w / count;
    for (let i = 0; i < count; i++) {
      const s = (i + .5) * step - e.w / 2;
      if (lights) { // a pane that lies in the slope
        if (rnd(30 + i + k * 7) < .3) continue; const o0 = -1.5 / t, o1 = -2.6 / t; if (!ok(s - .6, o0) || !ok(s + .6, o1)) continue;
        const lie = (a, o, d) => at(a, o, e.y - o * t + d); quad('render', [lie(s - .47, o0, .07), lie(s + .47, o0, .07), lie(s + .47, o1, .07), lie(s - .47, o1, .07)], LEAD); quad('water', [lie(s - .38, o0 - .08, .09), lie(s + .38, o0 - .08, .09), lie(s + .38, o1 + .08, .09), lie(s - .38, o1 + .08, .09)], GLASS); continue;
      }
      const w = .75, o0 = -.7 / t, y0 = e.y + .7, y1 = Math.min(y0 + 1.5, top - .55), rise = Math.min(.55, top - y1 - .05), back = (y) => -(y - e.y) / t; if (y1 - y0 < 1.1 || !ok(s - w - .15, o0) || !ok(s + w + .15, o0) || !ok(s - w - .1, back(y1)) || !ok(s + w + .1, back(y1)) || !ok(s, back(y1 + rise) + .05)) continue;
      quad(skin, [at(s - w, o0, y0), at(s + w, o0, y0), at(s + w, o0, y1), at(s - w, o0, y1)], wall); quad(skin, [at(s - w, o0, y1), at(s + w, o0, y1), at(s, o0, y1 + rise), at(s, o0, y1 + rise)], wall); // front and its small gable
      quad(skin, [at(s + w, o0, y0), at(s + w, back(y1), y1), at(s + w, back(y1), y1), at(s + w, o0, y1)], wall); quad(skin, [at(s - w, back(y1), y1), at(s - w, o0, y0), at(s - w, o0, y1), at(s - w, back(y1), y1)], wall);
      picture([at(s - .55, o0 + .02, y0 + .12), at(s + .55, o0 + .02, y0 + .12), at(s + .55, o0 + .02, y1 - .06), at(s - .55, o0 + .02, y1 - .06)], WINDOW); if (paint) glass.add('window', at(s, o0 + .03, y0 + .12), [nx / h, 0, nz / h], .55, y1 - y0 - .18, .001, HAS.two + HAS.sill, rnd(60 + i + k * 7) * .5, 0, .8, wall, paint);
      const f = o0 + .22, v = w + .17, d = .17 * rise / w; // its roof
      quad(roof.name, [at(s + v, f, y1 - d), at(s + v, back(y1 - d), y1 - d), at(s, back(y1 + rise), y1 + rise), at(s, f, y1 + rise)], roof.colour); quad(roof.name, [at(s - v, back(y1 - d), y1 - d), at(s - v, f, y1 - d), at(s, f, y1 + rise), at(s, back(y1 + rise), y1 + rise)], roof.colour);
    }
  });
  if (peak && roofs.length && rnd(23) < want.chimney) { // by the ridge, a little way from its end
    const { p, q } = peak; let m = [0, 0]; for (const a of q) { m[0] += a[0] / q.length; m[1] += a[2] / q.length; }
    const f = .22 + rnd(24) * .3, x = p[0] + (m[0] - p[0]) * f, z = p[2] + (m[1] - p[2]) * f, a = roofs[0].n, l = Math.hypot(a[0], a[2]) || 1, at = frame(x, z, a[0] / l, a[2] / l), y = p[1] + .75;
    block('render', at, -.3, .3, -.27, .27, y - 2.6, y, period < 4 ? CLINKER : LEAD); quad('render', [at(-.3, -.27, y - 2.6), at(-.3, -.27, y), at(.3, -.27, y), at(.3, -.27, y - 2.6)], period < 4 ? CLINKER : LEAD); block('render', at, -.36, .36, -.33, .33, y, y + .09, CONCRETE, true);
  }

  if (hung) { // balconies, one above the other
    const { wide, places, solid } = hung, { s0, w, n } = wide, p = wide.at(s0 + w / 2, 0), at = frame(p[0], p[2], n[0], n[2]), c = solid ? wall.clone().multiplyScalar(.93) : IRON;
    for (const { s, half } of places) {
      for (let k = 1; k < wide.storeys; k++) {
        const y = ground + k * wide.fh + .12; block('render', at, s - half, s + half, 0, 1.35, y - .18, y, CONCRETE, true);
        const rail = [[[s - half, 1.33], [s + half, 1.33]], [[s + half, 1.33], [s + half, 0]], [[s - half, 0], [s - half, 1.33]]];
        for (const [a, b] of rail) {
          if (solid) { const P = [at(...a, y), at(...b, y), at(...b, y + .95), at(...a, y + .95)]; quad('render', P, c); } // the material shows both sides
          else for (let m = 0, parts = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 1.4)); m < parts; m++) { const mid = (f) => [a[0] + (b[0] - a[0]) * f / parts, a[1] + (b[1] - a[1]) * f / parts], P = [at(...mid(m), y), at(...mid(m + 1), y), at(...mid(m + 1), y + 1), at(...mid(m), y + 1)]; picture(P, RAILING); picture([P[1], P[0], P[3], P[2]], RAILING); }
        }
      }
    }
  }

  const steps = ({ s: side, m, y, below, half = .8 }) => { const at = frame(m[0], m[2], side.n[0], side.n[2]); for (let i = 0, count = Math.max(1, Math.ceil((y - below) / .18)); i < count; i++) block('render', at, -half, half, i ? .72 + i * .28 : 0, 1 + i * .28, below - .4, y + .01 - i * (y - below) / count, CONCRETE); return at; };
  for (const p of patios) steps(p);
  if (door) { // a step, and on some houses a small roof over it
    const { y } = door, at = steps(door);
    if (!door.shop && rnd(27) < (period > 2 ? .6 : .25)) block('render', at, -.95, .95, 0, .95, y + 2.45, y + 2.55, period > 3 ? LEAD : CONCRETE, true);
  }
  return dormers || lights; // whether the slopes are taken
}
