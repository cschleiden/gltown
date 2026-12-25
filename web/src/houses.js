// The surveyed buildings: every wall and roof stands as NRW measured it. Windows, doors and colours are ours.
import * as THREE from 'three';
import { signboard } from './photographed.js';
import { extras } from './extras.js';

const BRICK = ['#a8624a', '#9b5a45', '#b27257', '#8f5a48'];
const CLINKER = ['#c79a86', '#bd8f7c', '#cfae95', '#b58a7a', '#d9cdbb'];
const AGES = [null, // what houses of a period tend to look like: shares of brick and slate fronts, window drawing, plaster and roof colours. Made up to fit the region, not measured.
  { brick: .14, slate: .34, home: 'oldhome', plaster: ['#efe6d2', '#e8d9b8', '#f4efe4', '#dcc9a6', '#d9b48c', '#c9d0c6', '#e6c8b0'], roof: ['#47494f', '#4c4c50', '#5a4238', '#56565b'] }, // before 1919
  { brick: .2, slate: .14, home: 'oldhome', plaster: ['#e3d3b2', '#d8c6a4', '#cdb894', '#ece4d3', '#c4b79c', '#d3a989'], roof: ['#8a5742', '#7a5344', '#6b4a3f', '#56565b'] }, // to 1949
  { brick: .14, slate: .03, home: 'home', plaster: ['#f1ede4', '#ece4d3', '#e3ded4', '#d5cfc4', '#ecd6b8', '#f0e5c8', '#cfd3cf', '#e8d3c4'], roof: ['#5f5852', '#6b4a3f', '#7a5344', '#4c4c50'] }, // to 1969
  { brick: .36, slate: .02, home: 'home', plaster: ['#f4f2ee', '#f2efe8', '#e8e4da', '#ddd8cc', '#e6dcc8'], roof: ['#4f4038', '#5a463b', '#47494f', '#5f5852'] }, // to 1989
  { brick: .1, slate: 0, home: 'newhome', plaster: ['#f6f5f2', '#f4f2ee', '#eceae6', '#d9d8d5', '#efe6d6', '#c9c6c1'], roof: ['#3f4146', '#47494f', '#4c4c50', '#7a4a3a'] }, // since 1990
], ROOF = ['#56565b', '#47494f', '#4c4c50', '#7a5344', '#8a5742', '#5f5852', '#6b4a3f'], BAY = 2.7, SEA = 80, ZINC = new THREE.Color('#8b9194');

export const bins = (size = 250) => { // triangles sorted by material and patch of the city
  const chunks = new Map();
  return {
    at(x, z, name) { const k = `${Math.floor(x / size)},${Math.floor(z / size)},${name}`; return chunks.get(k) ?? chunks.set(k, { p: [], n: [], u: [], c: [], name }).get(k); },
    put(o, p, n, u, v, c) { o.p.push(p[0], p[1], p[2]); o.n.push(n[0], n[1], n[2]); o.u.push(u, v); o.c.push(c.r, c.g, c.b); },
    meshes(mats) {
      const group = new THREE.Group();
      for (const o of chunks.values()) {
        const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
        const m = new THREE.Mesh(g, mats[o.name]); m.castShadow = !['door', 'openings', 'boards'].includes(o.name); m.receiveShadow = true; group.add(m);
      }
      return group;
    },
  };
};

export function houses(world, list, mats, looks, seen = {}, from = 0, to = Infinity) { // seen: roof colours known from the air; from, to: which of the list
  const bin = bins(), A = new THREE.Color(), B = new THREE.Color(), C = new THREE.Color(), white = new THREE.Color('#fff');
  list.slice(from, to).forEach(([use, ox, oz, oy, spots, walls, roofs, floors, toned, mark], n) => {
    const id = from + n;
    const tone = toned % 1000, age = AGES[Math.floor(toned / 1000)] ?? AGES[3];
    const rnd = (k) => { const s = Math.sin(tone * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, pick = (l, k) => l[Math.floor(rnd(k) * l.length)];
    const P = []; for (let i = 0; i < spots.length; i += 3) P.push([(ox + spots[i]) / 10, (oy + spots[i + 2]) / 10 - SEA, (oz + spots[i + 1]) / 10]); // x, height, z
    const rings = (f) => (typeof f[0] === 'number' ? [f] : f).map((r) => r.map((i) => P[i])), hx = ox / 10, hz = oz / 10, base = oy / 10 - SEA, look = looks?.[mark]?.(ox / 10, oz / 10, Math.max(...spots.filter((_, i) => i % 3 === 2)) / 10);
    if (look?.lower) for (const p of P) p[1] = Math.max(base, Math.min(p[1], base + look.lower(p[0], p[2]))); // where the survey's simple roof hides the real one
    const footings = floors.map((f) => rings(f)[0]), near = footings[0] ?? [[hx, base, hz]]; let ground = 0; for (const p of near) ground += world.height(p[0], p[2]) / near.length;
    let top = base; for (const p of P) top = Math.max(top, p[1]);
    if (use !== 1) for (const f of footings) world.solid([f.map((p) => [p[0], p[2]])]);
    A.set(look?.wall ?? (use === 4 ? pick(BRICK, 1) : use === 5 ? '#cbbfa9' : use === 2 ? '#dcd8cf' : pick(age.plaster, 1))); B.copy(A).multiplyScalar(.8);
    const sides = [], style = use || look ? 0 : rnd(5) < age.brick ? 1 : top - base < 11.5 && rnd(5) > 1 - age.slate * 1.3 ? 2 : 0, bricks = style === 1, home = [age.home, 'brickhome', 'slatehome'][style], wall = ['plain', 'brickwall', 'slatewall'][style]; if (style === 2) { A.set('#8f959c'); B.copy(A).multiplyScalar(.7); } if (bricks) { A.set(pick(CLINKER, 1)); B.copy(A).multiplyScalar(.85); }

    for (const f of walls) {
      const [q] = rings(f); let nx = 0, nz = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
      const l = Math.hypot(nx, nz); if (l < .1) continue; nx /= l; nz /= l; const n = [nx, 0, nz];
      const along = (p) => p[0] * nz - p[2] * nx; let s0 = Infinity, s1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of q) { const s = along(p); s0 = Math.min(s0, s); s1 = Math.max(s1, s); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const w = s1 - s0, foot = y0 < base + 1.5, at = (s, y) => { const p = q[0], d = s - along(p); return [p[0] + nz * d, y, p[2] - nx * d]; };
      if (foot && use !== 1) { const a = at(s0, y0), b = at(s1, y0); world.wall([a[0], a[2]], [b[0], b[2]], y1); }
      // The upright part up to the lowest top edge carries windows; what rises above it is plain gable.
      let eave = y1; for (const s of [s0, s1]) { let h = -Infinity; for (const p of q) if (Math.abs(along(p) - s) < .15) h = Math.max(h, p[1]); if (h > y0 + .3) eave = Math.min(eave, h); }
      const boxy = q.length < 6 && foot && eave > y0 + 1 && q.every((p) => p[1] < y0 + .15 || p[1] > eave - .15), plain = (r, lift) => {
        const o = bin.at(hx, hz, look?.cloth ?? wall), m = look?.scale ?? 5; for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(r.map((p) => new THREE.Vector2(along(p), p[1])), [])) { const t = [r[i], r[j], r[k]], cr = (along(t[1]) - along(t[0])) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (along(t[2]) - along(t[0])); for (const p of cr > 0 ? t : [t[0], t[2], t[1]]) bin.put(o, p, n, along(p) / m, p[1] / m, p[1] < ground + .5 ? B : A); }
      };
      const strip = (name, a, b, u1, v0, v1, shift = 0) => { const o = bin.at(hx, hz, name), Q = [[s0, a, 0, v0], [s1, a, u1, v0], [s1, b, u1, v1], [s0, b, 0, v1]]; for (const i of [0, 1, 2, 0, 2, 3]) { const [s, y, u, v] = Q[i]; bin.put(o, at(s, y), n, u + shift, v, i < 2 ? B : A); } };
      if (look?.hidden) continue;
      if (!boxy || look || use === 1 || use === 2 || w < 1.9) { plain(q); if (look && w > .8) sides.push({ s0, s1, y0, y1, eave, at, n, w, q }); continue; }
      const high = eave - ground, low = y0 - .3, bays = Math.max(1, Math.round(w / BAY)), storeys = Math.max(1, Math.round(high / 3)), fh = high / storeys, shift = Math.floor(rnd(9 + (s0 | 0)) * 4) / 4;
      if (use === 5) strip('church', low, eave, Math.max(1, Math.round(w / 5)), (low - ground) / high, 1);
      else if (use === 4) { const v = Math.max(1, Math.round(high / 5.5)); strip('hall', low, eave, Math.max(1, Math.round(w / 6)), (low - ground) / high * v, v); }
      else if (use === 3 && storeys > 1) { strip('plain', low, ground, w / 5, 0, .2); strip('shop', ground, ground + fh, bays / 4, 0, 1); strip(age.home, ground + fh, eave, bays / 4, 0, (storeys - 1) / 2, shift); }
      else strip(home, low, eave, bays / 4, (low - ground) / fh / 2, storeys / 2, shift);
      if (y1 > eave + .15) plain([at(s0, eave), at(s1, eave), ...q.filter((p) => p[1] > eave + .1)].sort((a, b) => { const c = [(s0 + s1) / 2, eave + .1], g = (p) => Math.atan2(p[1] - c[1], along(p) - c[0]); return g(a) - g(b); }));
      if (use === 0) sides.push({ s0, s1, y0, at, n, w, bays, storeys, fh });
    }
    let door = null; const slopes = [];
    if (use === 0 && !look && ground - base > -2 && top - ground > 3.5) { // the front door goes on the wall that is nearest to a street
      let best = null; for (const s of sides) if (s.w > 3) { const m = s.at((s.s0 + s.s1) / 2, 0), r = world.street(m[0] + s.n[0] * 2, m[2] + s.n[2] * 2, 40); if (r && (!best || r.d < best.d)) best = { d: r.d, s, m }; }
      if (best) { const { s, m } = best, y = Math.max(ground - .1, world.height(m[0], m[2])); door = { s, m, y }; const c = (s.s0 + s.s1) / 2, o = bin.at(hx, hz, 'door'), Q = [[-.58, 0, 0, 0], [.58, 0, 1, 0], [.58, 2.25, 1, 1], [-.58, 2.25, 0, 1]].map(([d, h, u, v]) => { const p = s.at(c + d, y + h); return [[p[0] + s.n[0] * .05, p[1], p[2] + s.n[2] * .05], u, v]; }); for (const i of [0, 1, 2, 0, 2, 3]) bin.put(o, Q[i][0], s.n, Q[i][1], Q[i][2], white); }
    }

    const [pitch, flatly] = seen[id] ?? [], real = !look?.roof && pitch; // from the air: the true colour, so it is divided by how light the scanned surface is
    C.set(look?.roof ?? (pitch || pick(use ? ROOF : age.roof, 2))); const flat = new THREE.Color(flatly || (use === 1 ? '#d8d8d6' : '#a5a29b')); if (flatly) flat.multiplyScalar(1.6);
    const slate = real ? C.r < C.b * 1.35 : C.getHSL({}).s < .13; C.multiplyScalar(!real ? 1.5 : slate ? 1.7 : 2.1);
    for (const f of look?.bald || look?.hidden ? [] : roofs) {
      const rs = rings(f), q = rs[0]; let nx = 0, ny = 0, nz = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
      const l = Math.hypot(nx, ny, nz); if (l < .05) continue; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } nx /= l; ny /= l; nz /= l; const n = [nx, ny, nz], level = ny > .985 || use === 1, h = Math.hypot(nx, nz) || 1;
      const o = bin.at(hx, hz, level ? 'gravel' : slate ? 'slates' : 'tiles'), col = level ? flat : C, up = (p) => (level ? [p[0] / 6, p[2] / 6] : [(p[0] * nz - p[2] * nx) / h / 3.4, p[1] / h / 3.4]);
      if (!level && rs.length === 1) slopes.push({ q, n });
      const v = rs.map((r) => r.map((p) => new THREE.Vector2(p[0], p[2]))), all = rs.flat();
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const [a, b, c] = [all[i], all[j], all[k]], turn = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; for (const p of turn ? [a, b, c] : [a, c, b]) { const t = up(p); bin.put(o, p, n, t[0], t[1], col); } }
      if (!level && use !== 1) q.forEach((a, i) => { // a thin edge that stands out over the wall
        const b = q[(i + 1) % q.length], dx = b[0] - a[0], dz = b[2] - a[2], w = Math.hypot(dx, dz); if (w < 1 || Math.abs(a[1] - b[1]) > .2 || a[1] > (top + ground) / 2 + (top - ground) * .35) return;
        const ex = nx / h * .4, ez = nz / h * .4, ey = -.4 * h / ny, c = [a[0] + ex, a[1] + ey, a[2] + ez], d = [b[0] + ex, b[1] + ey, b[2] + ez]; if ((a[0] - q[(i + 2) % q.length][0]) * nx + (a[2] - q[(i + 2) % q.length][2]) * nz < .1) return;
        const Q = (dz * nx - dx * nz) > 0 ? [a, c, d, b] : [b, d, c, a]; for (const m of [0, 1, 2, 0, 2, 3]) { const t = up(Q[m]); bin.put(o, Q[m], n, t[0], t[1], col); }
        const g = bin.at(hx, hz, 'render'), out = [nx / h, 0, nz / h], low = (p, k, y) => [p[0] + out[0] * k, p[1] + y, p[2] + out[2] * k]; // the gutter under it
        for (const [R, m] of [[[low(c, .06, .02), low(d, .06, .02), low(d, .06, -.12), low(c, .06, -.12)], out], [[low(c, .06, -.12), low(d, .06, -.12), low(d, -.46, -.12), low(c, -.46, -.12)], [0, -1, 0]]]) for (const i of [0, 1, 2, 0, 2, 3]) bin.put(g, R[i], m, 0, 0, ZINC);
        if (w > 5 && use < 4 && !look) for (const p of [low(c, -.33, -.1)]) { const r = [(d[0] - c[0]) / w, 0, (d[2] - c[2]) / w], foot = Math.min(p[1], world.height(p[0], p[2])), q = [p[0] + r[0] * .35, 0, p[2] + r[2] * .35], ring = [[-.05, 0], [-.05, .1], [.05, .1], [.05, 0]].map(([a, b]) => [q[0] + r[0] * a + out[0] * b, q[2] + r[2] * a + out[2] * b]);
          for (const [i, m] of [[0, r.map((v) => -v)], [1, out], [2, r]]) { const [a, b] = [ring[i], ring[i + 1]], F = [[a[0], foot, a[1]], [b[0], foot, b[1]], [b[0], p[1], b[1]], [a[0], p[1], a[1]]]; for (const j of [0, 1, 2, 0, 2, 3]) bin.put(g, F[j], m, 0, 0, ZINC); } } // and the pipe that leads down from it
      });
    }
    if ((use === 0 || use === 3) && !look && top - ground > 4.5) extras({ bin, hx, hz, period: Math.floor(toned / 1000), rnd, skin: wall, wall: A, roof: { name: slate ? 'slates' : 'tiles', colour: C }, roofs: slopes, sides, door, ground, storeys: Math.max(0, ...sides.map((s) => s.storeys)) });
    if (look?.details) look.details({ bin, sides, hx, hz, base, ground, white, world });
  });
  if (looks) mats.boards ??= new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.CanvasTexture(signboard().canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }), roughness: .7, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, userData: { shared: true } });
  if (looks && list.some((h) => h[9])) mats.boards.map.needsUpdate = true; // new names may have been painted on the sheet
  return bin.meshes(mats);
}
