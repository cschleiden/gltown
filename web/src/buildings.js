// Houses from their footprints: walls with windows, shops at street level, tiled or flat roofs, a front door.
import * as THREE from 'three';
import { storeysOf } from './houses.js';
import { atStation } from './station.js';

const PLASTER = ['#f1ede4', '#ece4d3', '#f0e5c8', '#e3ded4', '#e0d3bd', '#d5cfc4', '#ecd6b8', '#dcbf9d', '#cfd3cf', '#f4f2ee', '#c79a7c', '#b98468'], BRICK = ['#a8624a', '#9b5a45', '#b27257', '#8f5a48'], ROOF = ['#56565b', '#47494f', '#7a5344', '#8a5742', '#5f5852', '#6b4a3f'];
const BAY = 2.7;

export function buildings(world, list, mats) {
  const chunks = new Map(), group = new THREE.Group(), A = new THREE.Color(), B = new THREE.Color();
  const bin = (x, z, name) => { const k = `${Math.floor(x / 250)},${Math.floor(z / 250)},${name}`; return chunks.get(k) ?? chunks.set(k, { p: [], n: [], u: [], c: [], s: [], name }).get(k); };
  const quad = (o, P, n, U, C) => { for (const i of [0, 1, 2, 0, 2, 3]) { o.p.push(...P[i]); o.n.push(...n); o.u.push(...U[i]); const c = C[i]; o.c.push(c.r, c.g, c.b); } };
  list.forEach(([ring, h, rect, use, holes], id) => {
    const rnd = (k) => { const s = Math.sin(id * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, pick = (l, k) => l[Math.floor(rnd(k) * l.length)];
    const rings = [ring, ...(holes ?? [])].map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; }), outer = rings[0], [hx, hz] = outer[0];
    if (use === 1 && atStation(hx, hz)) return; // built in station.js
    let low = Infinity, high = -Infinity; for (const [x, z] of outer) { const y = world.height(x, z); low = Math.min(low, y); high = Math.max(high, y); }
    if (use === 6) { for (const r of rings) r.forEach((a, i) => world.wall(a, r[(i + 1) % r.length], high + h)); world.solid(rings); return; } // drawn by landmarks.js
    const ground = (low + high) / 2, top = ground + h, eave = rect ? top - Math.min(4.2, h * .4) : top + (use === 1 || use === 2 ? 0 : .35), foot = use === 1 ? top - .35 : low - .6;
    const body = use === 4 ? pick(BRICK, 1) : use === 5 ? '#cbbfa9' : use === 2 ? '#dcd8cf' : pick(PLASTER, 1);
    const sides = [];
    A.set(body); B.copy(A).multiplyScalar(.8);
    const wall = (a, b, dir) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < .05) return; const n = [dz / l * dir, 0, -dx / l * dir], bays = Math.max(1, Math.round(l / BAY)), floors = storeysOf(eave - ground), fh = (eave - ground) / floors;
      const put = (name, y0, y1, u1, v0, v1, cell = ['home', 'shop'].includes(name) && [l / bays, fh]) => {
        if (cell) for (let i = 0; i < 6; i++) bin(hx, hz, name).s.push(...cell);
        const P = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], U = [[0, v0], [u1, v0], [u1, v1], [0, v1]], C = [B, B, A, A], s = (id * 3 + Math.round(l)) % 4 / 4; if (name === 'home') for (const q of U) q[0] += s;
        const turn = dir > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3]; quad(bin(hx, hz, name), turn.map((i) => P[i]), n, turn.map((i) => U[i]), turn.map((i) => C[i]));
      };
      const blank = l < 1.9 || use === 1 || use === 2;
      if (blank) put('plain', foot, eave, l / 5, (foot - ground) / 5, (eave - ground) / 5);
      else if (use === 5) put('church', foot, eave, Math.max(1, Math.round(l / 5)), (foot - ground) / (eave - ground), 1);
      else if (use === 4) { const n4 = Math.max(1, Math.round(l / 6)), v = Math.max(1, Math.round((eave - ground) / 5.5)); put('hall', foot, eave, n4, (foot - ground) / (eave - ground) * v, v, [l / n4, (eave - ground) / v]); }
      else if (use === 3 && floors > 1) { put('plain', foot, ground, l / 5, 0, .2); put('shop', ground, ground + fh, bays / 4, 0, 1); put('home', ground + fh, eave, bays / 4, 0, (floors - 1) / 2); }
      else put('home', foot, eave, bays / 4, (foot - ground) / fh / 2, floors / 2);
      sides.push({ a, b, l, n, use });
    };
    let first = true;
    for (const r of rings) {
      let area = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; area += a[0] * b[1] - b[0] * a[1]; }); const dir = (area > 0 ? 1 : -1) * (first ? 1 : -1); first = false;
      r.forEach((a, i) => { const b = r[(i + 1) % r.length]; wall(a, b, dir); if (use !== 1) world.wall(a, b, top); });
    }
    if (use !== 1) world.solid(rings);
    if (use === 0 && sides.length) { // the front door goes on the wall that is nearest to a street
      let best = null; for (const s of sides) if (s.l > 3) { const x = (s.a[0] + s.b[0]) / 2, z = (s.a[1] + s.b[1]) / 2, r = world.street(x + s.n[0] * 2, z + s.n[2] * 2, 40); if (r && (!best || r.d < best.d)) best = { d: r.d, x, z, s }; }
      if (best) { const { s, x, z } = best, ux = (s.b[0] - s.a[0]) / s.l * .58, uz = (s.b[1] - s.a[1]) / s.l * .58, X = x + s.n[0] * .05, Z = z + s.n[2] * .05, y = Math.max(ground - .1, world.height(x, z)), f = Math.sign(-uz * s.n[0] + ux * s.n[2]) || 1; const w = new THREE.Color('#fff');
        quad(bin(hx, hz, 'door'), [[X - ux * f, y, Z - uz * f], [X + ux * f, y, Z + uz * f], [X + ux * f, y + 2.25, Z + uz * f], [X - ux * f, y + 2.25, Z - uz * f]], s.n, [[0, 0], [.25, 0], [.25, 1], [0, 1]], [w, w, w, w]); }
    }
    const highest = top, roof = new THREE.Color(pick(ROOF, 2)).multiplyScalar(1.5);
    for (let n = 0; rect && n < rect.length; n += 8) {
      let q = [0, 1, 2, 3].map((i) => [rect[n + i * 2] / 10, rect[n + i * 2 + 1] / 10]); const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); if (len(q[0], q[1]) < len(q[1], q[2])) q = [q[1], q[2], q[3], q[0]];
      const L = len(q[0], q[1]), W = len(q[1], q[2]), ux = (q[1][0] - q[0][0]) / L, uz = (q[1][1] - q[0][1]) / L, vx = (q[2][0] - q[1][0]) / W, vz = (q[2][1] - q[1][1]) / W, cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2, rise = Math.min(1.1, (highest - eave) / (W / 2)), top = eave + rise * W / 2, over = .38, at = (u, v, y) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v], o = bin(hx, hz, 'tiles'), slope = Math.hypot(W / 2 + over, (W / 2 + over) * rise);
      for (const s of [-1, 1]) { const U = L / 2 + .25, V = (W / 2 + over) * s, y = top - (W / 2 + over) * rise, n = new THREE.Vector3(vx * s * rise, 1, vz * s * rise).normalize().toArray(); quad(o, [at(-U, V, y + .12), at(U, V, y + .12), at(U, 0, top + .12), at(-U, 0, top + .12)], n, [[0, 0], [U * 2 / 3.4, 0], [U * 2 / 3.4, slope / 3.4], [0, slope / 3.4]], [roof, roof, roof, roof]); }
      const g = bin(hx, hz, 'plain'); for (const s of [-1, 1]) { const u = L / 2 * s, n = [ux * s, 0, uz * s], P = [at(u, -W / 2, eave), at(u, W / 2, eave), at(u, 0, top)]; if (s * (ux * vz - uz * vx) > 0) P.reverse(); for (const p of P) { g.p.push(...p); g.n.push(...n); g.u.push((p[0] + p[2]) / 5, p[1] / 5); g.c.push(A.r, A.g, A.b); } }
      if (!n && L > 7 && rnd(5) < .7) { const c = new THREE.Color('#a86a52'), u = (rnd(6) - .5) * L * .6, r = .32; for (const [x0, z0, x1, z1, n] of [[-r, -r, r, -r, [-vx, 0, -vz]], [r, -r, r, r, [ux, 0, uz]], [r, r, -r, r, [vx, 0, vz]], [-r, r, -r, -r, [-ux, 0, -uz]]]) { const P = [at(u + x0, z0, top - .9), at(u + x1, z1, top - .9), at(u + x1, z1, top + .9), at(u + x0, z0, top + .9)]; if (ux * vz - uz * vx > 0) P.reverse(); quad(g, P, n, [[0, 0], [.1, 0], [.1, .3], [0, .3]], [c, c, c, c]); } }
    }
    if (!rect || rect.length > 8) {
      const v = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), all = v.flat(), o = bin(hx, hz, 'gravel'), c = new THREE.Color(use === 1 ? '#d8d8d6' : '#a5a29b'), y = rect ? eave + .02 : use === 1 || use === 2 ? top : top - .1;
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const [a, b, e] = [all[i], all[j], all[k]], up = (b.y - a.y) * (e.x - a.x) - (b.x - a.x) * (e.y - a.y) > 0; for (const p of up ? [a, b, e] : [a, e, b]) { o.p.push(p.x, y, p.y); o.n.push(0, 1, 0); o.u.push(p.x / 6, p.y / 6); o.c.push(c.r, c.g, c.b); }
        if (use === 1) for (const p of up ? [a, e, b] : [a, b, e]) { o.p.push(p.x, foot, p.y); o.n.push(0, -1, 0); o.u.push(p.x / 6, p.y / 6); o.c.push(c.r, c.g, c.b); } } // seen from below
    }
  });
  for (const o of chunks.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3], ['cell', o.s, 2]]) if (v.length) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.Mesh(g, mats[o.name]); m.castShadow = o.name !== 'door'; m.receiveShadow = true; group.add(m);
  }
  return group;
}
