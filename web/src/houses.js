// The surveyed buildings: every wall and roof stands as NRW measured it. Windows, doors and colours are ours.
import { dressBlank } from './blank.js';
import { beside, character, trimmings, porch } from './facades.js';
import { roofscape } from './roofs.js';
import { gone } from './station.js';
import * as THREE from 'three';
import { LAYER } from './lawn.js';
import { glazed } from './night.js';
import { sendNames, signboard } from './photographed.js';
import { extras, balconies } from './extras.js';
import { layout, pierce } from './layout.js';
import { DOOR, HAS, NEAR, collector } from './windows.js';

const BRICK = ['#a8624a', '#9b5a45', '#b27257', '#8f5a48'];
const CLINKER = ['#c79a86', '#bd8f7c', '#cfae95', '#b58a7a', '#d9cdbb'];
const AGES = [null, // what houses of a period tend to look like: shares of brick and slate fronts, window drawing, plaster and roof colours. Made up to fit the region, not measured.
  { brick: .14, slate: .34, home: 'oldhome', plaster: ['#efe6d2', '#e8d9b8', '#f4efe4', '#dcc9a6', '#d9b48c', '#c9d0c6', '#e6c8b0'], roof: ['#47494f', '#4c4c50', '#5a4238', '#56565b'] }, // before 1919
  { brick: .2, slate: .14, home: 'oldhome', plaster: ['#ece2cc', '#e6d8bb', '#f0ebdf', '#e2d2b4', '#ead9c0', '#dfe0d8', '#e3c3a6'], roof: ['#8a5742', '#7a5344', '#6b4a3f', '#56565b'] }, // to 1949
  { brick: .14, slate: .03, home: 'home', plaster: ['#f1ede4', '#ece4d3', '#e3ded4', '#d5cfc4', '#ecd6b8', '#f0e5c8', '#cfd3cf', '#e8d3c4'], roof: ['#5f5852', '#6b4a3f', '#7a5344', '#4c4c50'] }, // to 1969
  { brick: .36, slate: .02, home: 'home', plaster: ['#f4f2ee', '#f2efe8', '#e8e4da', '#ddd8cc', '#e6dcc8'], roof: ['#4f4038', '#5a463b', '#47494f', '#5f5852'] }, // to 1989
  { brick: .1, slate: 0, home: 'newhome', plaster: ['#f6f5f2', '#f4f2ee', '#eceae6', '#d9d8d5', '#efe6d6', '#c9c6c1'], roof: ['#3f4146', '#47494f', '#4c4c50', '#7a4a3a'] }, // since 1990
], ROOF = ['#56565b', '#47494f', '#4c4c50', '#7a5344', '#8a5742', '#5f5852', '#6b4a3f'], AGED = [null, .4, .4, .36, .24, .05], DONE = [null, .28, .28, .26, .22, .5], BAY = 2.7, SEA = 80, ZINC = new THREE.Color('#8b9194'), CAP = new THREE.Color('#8f9292'), STONE = new THREE.Color('#8d8880');
// AGED: the share of houses of each period whose walls and roof have not been done up for a long time; DONE: the share that was done up lately. The others are in between.
const REDONE = ['#f3f2ee', '#e6e4de', '#cfcfca', '#c2b8a8', '#e4d2ae', '#d6b594', '#b4beb8', '#a9adb0', '#dcc7b6'].map((c) => new THREE.Color(c)), GRIME = new THREE.Color('#a89e88'), ANTHRACITE = new THREE.Color('#3b3f43'), YELLOWED = new THREE.Color('#ddd6c2'); // colours of the last years; what old paint turns into
const PLASTER = .92; // how much of their colour plastered walls send back. Goes with the tone curve (film.js): ACES needed .78 to keep the sun from washing out all that stands on a wall, this curve does not
const BOARD = [['#e9e4d8', '#e9e4d8', '#4c4c50'], ['#e9e4d8', '#6a5444'], ['#efece4', '#5d4a3c', '#6a5444'], ['#4f3c30', '#5d4a3c', '#efece4'], ['#efece4', '#8f9498', '#4a4e52']].map((l) => l.map((c) => new THREE.Color(c))); // boards along the roof edge, by period
const REACH = [{ eave: .5, side: .25, top: .25, flat: .06 }, { eave: .4, side: .15, top: .15, flat: .05 }, { eave: .3, side: .12, top: .12, flat: .05 }]; // how far a roof stands out, in metres: since the war, before it, and new houses, halls and garages

export const bins = (size = 250) => { // triangles sorted by material and patch of the city. age: how much the weather has done to the house that is being built, 1 (nothing) to 2; without it every surface looks used in the same way
  const chunks = new Map();
  return {
    age: 0,
    at(x, z, name) { const k = `${Math.floor(x / size)},${Math.floor(z / size)},${name}`; return chunks.get(k) ?? chunks.set(k, { p: [], n: [], u: [], c: [], s: [], o: [], name }).get(k); },
    put(o, p, n, u, v, c, below = 99) { if (this.age) o.o.push(this.age, below); o.p.push(p[0], p[1], p[2]); o.n.push(n[0], n[1], n[2]); o.u.push(u, v); o.c.push(c.r, c.g, c.b); },
    meshes(mats) {
      const group = new THREE.Group();
      for (const o of chunks.values()) { if (!o.p.length) continue;
        const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3], ['cell', o.s, 2], ['old', o.o, 2]]) if (v.length && (k !== 'old' || mats[o.name].defines?.AGES !== undefined)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
        const m = new THREE.Mesh(g, mats[o.name]); m.castShadow = !['door', 'openings', 'boards'].includes(o.name); m.receiveShadow = true; group.add(m);
      }
      return group;
    },
  };
};

// Storeys of a wall: as many as fit at the usual height of the time, never lower than a room can be.
export const storeysOf = (high, old) => { let n = Math.max(1, Math.round(high / (old ? 3.2 : 2.8))); while (n > 1 && high / n < (old ? 2.7 : 2.5)) n--; return n; };

// The windows of a drawing: half their width and where they begin and end above the floor, in metres, and the smallest cell they fit in (as in materials/buildings.js), with a little wall around.
const OPENING = { oldhome: [.78, .4, 2.7, 1.6, 2.9, .1], newhome: [1.05, .15, 2.55, 2.05, 2.55, .02], home: [.95, .55, 2.45, 1.9, 2.5, .1], widehome: [1.3, .55, 2.45, 2.5, 2.5, .1], brickhome: [.95, .55, 2.45, 1.9, 2.5, .1], slatehome: [1.2, .55, 2.5, 2.3, 2.5, .1], shop: [1.25, .6, 2.3, 2.6, 2.9, 0], hall: [2.4, 2.1, 4.6, 4.9, 4.6, 0] };
// The same windows in pixels of the drawing (materials/buildings.js): half the width by column and row, top, bottom, how deep they sit.
const wideOne = (c) => (c % 4 === 2 ? 75 : 59), DRAWN = { oldhome: [() => 50, 46, 204, .2], newhome: [(c) => (c % 2 ? 56 : 92), 42, 238, .22], widehome: [(c) => [110, 59, 110, 44][c % 4], 62, 190, .15], home: [wideOne, 62, 194, .17], brickhome: [wideOne, 62, 194, .12], slatehome: [wideOne, 62, 194, .1] }, PX = 1024 / 10.8, PY = 256 / 3;
const FRAMES = [null, ['#f4f1e8', '#f4f1e8', '#5a4636'], ['#f4f2ec', '#e9e4d8'], ['#f6f6f3', '#f6f6f3', '#e9e6de'], ['#f6f6f3', '#6b4630', '#f6f6f3', '#4f3626'], ['#3b3f43', '#f4f5f4', '#55585b']].map((l) => l?.map((c) => new THREE.Color(c)));
const LEAVES = [null, ['#4a2f22', '#1f4637', '#6b2a22', '#2c3e52'], ['#5a4030', '#1f4637', '#7a4a2c'], ['#6b4a32', '#d9d6cd', '#7a5a3e', '#8f9599'], ['#5a3b28', '#6b4630', '#d8d5cc', '#7a2f26'], ['#3b3f43', '#e8e8e5', '#6b3a2c', '#51606a']].map((l) => l?.map((c) => new THREE.Color(c)));
const DOORS = [DOOR.panels, DOOR.old, DOOR.panels, DOOR.glazed, DOOR.panels, DOOR.strip];
const PLINTH = [0, .55, .5, .4, .3, .15]; // how high the base of a house shows above the ground, by period

const dressed = (wall) => new THREE.Color().setRGB(...(wall.r * .3 + wall.g * .6 + wall.b * .1 > .5 ? [.44, .37, .28] : [.84, .81, .74])); // ledges and window surrounds of old houses: sandstone on a light wall, white on a dark one, as in windows.js and materials/buildings.js
// What stands out from the wall of an old house: ledges, corner strips, hoods and sills. Real edges, since they have to throw a shadow. at: a place on the wall, s metres along and y high.
export function ledge(bin, o, at, n, s0, s1, y0, y1, out, c, ends = true) {
  const p = (s, y, k) => { const q = at(s, y); return [q[0] + n[0] * k, y, q[2] + n[2] * k]; }, quad = (P, N) => { for (const i of [0, 1, 2, 0, 2, 3]) bin.put(o, P[i], N, (P[i][0] * n[2] - P[i][2] * n[0]) / 2, (P[i][1] + (N[1] ? P[i][0] * n[0] + P[i][2] * n[2] : 0)) / 2, c); };
  quad([p(s0, y0, out), p(s1, y0, out), p(s1, y1, out), p(s0, y1, out)], n); quad([p(s0, y1, out), p(s1, y1, out), p(s1, y1, 0), p(s0, y1, 0)], [0, 1, 0]); quad([p(s0, y0, 0), p(s1, y0, 0), p(s1, y0, out), p(s0, y0, out)], [0, -1, 0]);
  if (ends) { quad([p(s1, y0, out), p(s1, y0, 0), p(s1, y1, 0), p(s1, y1, out)], [n[2], 0, -n[0]]); quad([p(s0, y0, 0), p(s0, y0, out), p(s0, y1, out), p(s0, y1, 0)], [-n[2], 0, n[0]]); }
}

const clip = (poly, axis, at, side) => { // what of a polygon lies on one side of a line
  const out = [], d = (p) => (p[axis] - at) * side; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], u = d(a), v = d(b); if (u >= 0) out.push(a); if (u * v < 0) { const t = u / (u - v); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return out;
};
const within = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > y !== poly[j][1] > y && x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };

// How a roof goes on past the walls. For every edge that is open to the air (mask, one bit per edge, from the survey) gives the edge [a, b] and where it ends up [c, d], within the slope.
// Corners meet; next to an edge that joins another slope the line of ridge, hip or valley is carried on.
function rim(q, [nx, ny, nz], mask, reach) {
  let area = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; area += a[0] * b[2] - b[0] * a[2]; });
  const turn = area > 0 ? 1 : -1, h = Math.hypot(nx, nz), E = q.map((a, i) => {
    const b = q[(i + 1) % q.length], dx = b[0] - a[0], dz = b[2] - a[2], w = Math.hypot(dx, dz) || 1e-6, o = [dz / w * turn, -dx / w * turn];
    const kind = ny > .985 ? 'flat' : Math.abs(a[1] - b[1]) > .12 * w + .03 ? 'side' : o[0] * nx + o[1] * nz > 0 ? 'eave' : 'top', on = mask >> i & 1;
    return { a, b, w, o, on, kind, r: on ? kind === 'eave' ? Math.min(reach.eave, .55 * ny / h) : reach[kind] : 0 };
  });
  const past = (e, f, v, from) => { // the corner v of edge e, whose other edge there is f; from: the far end of f
    let x = e.o[0] * e.r, z = e.o[1] * e.r;
    if (f.on) { const det = e.o[0] * f.o[1] - e.o[1] * f.o[0]; if (Math.abs(det) > .3) { x = (e.r * f.o[1] - f.r * e.o[1]) / det; z = (f.r * e.o[0] - e.r * f.o[0]) / det; } }
    else { const tx = v[0] - from[0], tz = v[2] - from[2], l = Math.hypot(tx, tz) || 1, t = (tx * e.o[0] + tz * e.o[1]) / l; if (t > .4) { x = tx / l * e.r / t; z = tz / l * e.r / t; } }
    return [v[0] + x, v[1] - (nx * x + nz * z) / ny, v[2] + z];
  };
  return E.map((e, i) => { const k = q.length, p = E[(i + k - 1) % k], n = E[(i + 1) % k]; return e.on && e.w > .3 ? { ...e, c: past(e, p, e.a, p.a), d: past(e, n, e.b, n.b) } : null; }).filter(Boolean);
}

// The survey draws round walls in steps of half a metre. Steps that follow each other become one up to CHORD m long, as long as it stays within 5 cm of the old line, so that a window fits in.
const CHORD = 2.3;
function straightened(list) {
  const key = (p) => `${p[0].toFixed(1)} ${p[2].toFixed(1)} ${p[1].toFixed(1)}`, starts = new Map(), steps = new Map();
  for (const o of list) {
    if (o.blocked || o.q.length !== 4) continue; const y = o.q.map((p) => p[1]), lo = Math.min(...y), hi = Math.max(...y); if (hi - lo < 2.6) continue;
    const i = [0, 1, 2, 3].find((i) => o.q[i][1] < lo + .06 && o.q[(i + 1) % 4][1] < lo + .06); if (i === undefined) continue; const [a, b, c, d] = [0, 1, 2, 3].map((k) => o.q[(i + k) % 4]);
    if (Math.min(c[1], d[1]) < hi - .06 || Math.hypot(b[0] - c[0], b[2] - c[2]) > .05 || Math.hypot(a[0] - d[0], a[2] - d[2]) > .05 || Math.hypot(b[0] - a[0], b[2] - a[2]) > 1.5) continue;
    steps.set(o, { a, b, c, d }); starts.set(key(a), o);
  }
  if (steps.size < 4) return list;
  const used = new Set(), out = [], ends = new Set([...steps.values()].map((t) => key(t.b)));
  const chain = (o) => { let run = []; const close = () => { if (run.length > 1) { const s = steps.get(run[0]), e = steps.get(run.at(-1)); out.push({ q: [s.a, e.b, e.c, s.d] }); } else out.push(...run); run = []; };
    while (o && !used.has(o)) { used.add(o); if (run.length) { const s = steps.get(run[0]).a, t = steps.get(o), dx = t.b[0] - s[0], dz = t.b[2] - s[2], l = Math.hypot(dx, dz); if (l > CHORD || Math.abs(t.c[1] - steps.get(run[0]).d[1]) > .06 || run.some((r) => { const m = steps.get(r).b; return Math.abs((m[0] - s[0]) * dz - (m[2] - s[2]) * dx) > .05 * l; })) close(); } run.push(o); o = starts.get(key(steps.get(o).b)); } close(); };
  for (const [o, t] of steps) if (!ends.has(key(t.a))) chain(o); for (const o of steps.keys()) if (!used.has(o)) chain(o);
  return [...list.filter((o) => !steps.has(o)), ...out];
}

// A window in every step of a round wall, so that they join to a band around it; a shop's ground floor has taller ones.
function ribbon({ f, ground, tall, first, last, shop }) {
  const free = [], holes = [];
  for (let k = first; k < last; k++) { free.push(k * 100); const low = shop && k === 0, a = ground + k * tall + (low ? .3 : .95); holes.push({ c: (f.s0 + f.s1) / 2, h: f.w / 2 - .1, a, b: ground + k * tall + (low ? 2.65 : 2.35), cell: k * 100 }); }
  return { free, holes };
}

export function* houses(world, list, mats, looks, seen = {}, from = 0, to = Infinity) { // seen: roof colours known from the air; from, to: which of the list. One house at a time
  if (world.city?.small) NEAR.value = 18; // phones
  const bin = bins(), fine = bins(200), stones = bins(100), glass = collector(), A = new THREE.Color(), B = new THREE.Color(), C = new THREE.Color(), white = new THREE.Color('#fff');
  const build = ([use, ox, oz, oy, spots, walls, roofs, floors, toned, mark, open, row, blocked], n) => {
    if (gone(ox / 10, oz / 10)) return;
    if (use === 1) { const span = (k) => { let a = 1e9, b = -1e9; for (let i = k; i < spots.length; i += 3) { a = Math.min(a, spots[i]); b = Math.max(b, spots[i]); } return (b - a) / 10; }; if (span(2) > 5.5 && Math.min(span(0), span(1)) > 25) use = 4; } // the survey calls some large halls open roofs, though they have walls all around
    const id = from + n;
    const tone = toned % 1000, age = AGES[Math.floor(toned / 1000)] ?? AGES[3];
    const rnd = (k) => { const s = Math.sin(tone * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, pick = (l, k) => l[Math.floor(rnd(k) * l.length)];
    const alike = (k) => { const s = Math.sin((row || tone) * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, same = (l, k) => l[Math.floor(alike(k) * l.length)]; // the same for all houses that were built together as a row or a pair
    const P = []; for (let i = 0; i < spots.length; i += 3) P.push([(ox + spots[i]) / 10, (oy + spots[i + 2]) / 10 - SEA, (oz + spots[i + 1]) / 10]); // x, height, z
    const rings = (f) => (typeof f[0] === 'number' ? [f] : f).map((r) => r.map((i) => P[i])), hx = ox / 10, hz = oz / 10, base = oy / 10 - SEA, look = looks?.[mark]?.(ox / 10, oz / 10, Math.max(...spots.filter((_, i) => i % 3 === 2)) / 10);
    if (look?.lower) for (const p of P) p[1] = Math.max(base, Math.min(p[1], base + look.lower(p[0], p[2]))); // where the survey's simple roof hides the real one
    const levels = floors.map((f) => rings(f)[0]), footings = levels.filter((f) => f[0][1] < base + 1.5 || levels.length < 2), ceilings = levels.filter((f) => !footings.includes(f)), near = footings[0] ?? [[hx, base, hz]]; let ground = 0, fh = 0; for (const p of near) ground += world.height(p[0], p[2]) / near.length;
    let top = base; for (const p of P) top = Math.max(top, p[1]);
    if (use !== 1) for (const f of footings) world.solid([f.map((p) => [p[0], p[2]])]);
    A.set(look?.wall ?? (use === 4 ? pick(BRICK, 1) : use === 5 ? '#cbbfa9' : use === 2 ? '#dcd8cf' : rnd(11) < .25 ? pick(age.plaster, 1) : same(age.plaster, 1))); if ((use === 0 || use === 3) && !look) { const { h, s, l } = A.getHSL({}); A.setHSL(h, Math.min(1, s * 1.25), l).multiplyScalar(PLASTER * (.94 + rnd(12) * .12)); } B.copy(A).multiplyScalar(look ? .8 : 1);
    const era_ = Math.floor(toned / 1000), kept = rnd(31), lived_ = (use === 0 || use === 3) && !look, tired = lived_ && kept < (AGED[era_] ?? .35), redone = lived_ && kept > 1 - (DONE[era_] ?? .25), care = tired ? .1 + rnd(32) * .3 : redone ? .8 + rnd(32) * .2 : .45 + rnd(32) * .3; // care: how well it is looked after, 0 to 1
    bin.age = fine.age = stones.age = 1 + (look ? .3 : use > 1 && use !== 3 ? .6 : tired ? .62 + rnd(32) * .38 : redone ? .02 + rnd(32) * .05 : .2 + rnd(32) * .2);
    if (tired) A.lerp(GRIME.clone().multiplyScalar(.8 + A.g * .3), .2 + rnd(33) * .22); else if (redone && rnd(34) < .45) A.copy(pick(REDONE, 35)).multiplyScalar(PLASTER * (.96 + rnd(12) * .06)); if (tired || redone) B.copy(A); // houses of a row share a colour, unless one of them was painted since
    for (const c of ceilings) { const o = fine.at(hx, hz, 'render'), l = c.map((p) => new THREE.Vector2(p[0], p[2])); for (const t of THREE.ShapeUtils.triangulateShape(l, [])) { const [a, b, d] = t.map((i) => c[i]), s = (b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]); if (Math.abs(s) > 1e-4) for (const p of s > 0 ? [a, b, d] : [a, d, b]) fine.put(o, p, [0, -1, 0], p[0] / 2, p[2] / 2, A); } } // over a street that runs under the house (tools/world/passages.py)
    const sides = [], pitched = roofs.some((f) => { const h = rings(f)[0].map((p) => p[1]); return Math.max(...h) - Math.min(...h) > 1; }), style = use || look ? 0 : alike(5) < age.brick ? 1 : pitched && top - base < 11.5 && alike(5) > 1 - age.slate * 1.3 ? 2 : 0, bricks = style === 1, wall = use === 4 ? 'brickwall' : ['plain', 'brickwall', 'slatewall'][style], old = age.home === 'oldhome'; let home = [age.home, 'brickhome', 'slatehome'][style]; if (style === 2) { A.set('#8f959c'); B.copy(A).multiplyScalar(.7); } if (bricks) { A.set(same(CLINKER, 1)); B.copy(A); }

    // First look at every wall: its outline [metres along it, height], and how high a neighbour covers it.
    const faces = [], outside = (s, k = .5) => { const m = s.at(k, 0); return world.height(m[0] + s.n[0] * .5, m[2] + s.n[2] * .5); };
    const outlines = walls.map((f, k) => ({ q: rings(f)[0], blocked: blocked?.[k] }));
    for (const { q, blocked } of look ? outlines : straightened(outlines)) {
      let nx = 0, nz = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
      const l = Math.hypot(nx, nz); if (l < .1) continue; nx /= l; nz /= l; const n = [nx, 0, nz];
      const along = (p) => p[0] * nz - p[2] * nx; let s0 = Infinity, s1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of q) { const s = along(p); s0 = Math.min(s0, s); s1 = Math.max(s1, s); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const w = s1 - s0, foot = y0 < base + 1.5, at = (s, y) => { const p = q[0], d = s - along(p); return [p[0] + nz * d, y, p[2] - nx * d]; };
      if (foot && use !== 1) { const a = at(s0, y0), b = at(s1, y0); world.wall([a[0], a[2]], [b[0], b[2]], y1); }
      let eave = y1; for (const s of [s0, s1]) { let h = -Infinity; for (const p of q) if (Math.abs(along(p) - s) < .15) h = Math.max(h, p[1]); if (h > y0 + .3) eave = Math.min(eave, h); } // above it is the gable
      const cover = blocked ? base + blocked / 10 : -Infinity, boxy = q.length < 6 && foot && eave > y0 + 1 && q.every((p) => p[1] < y0 + .15 || p[1] > eave - .15);
      if (!look?.hidden) faces.push({ q, n, s0, s1, y0, y1, eave, at, w, foot, cover, boxy, poly: q.map((p) => [along(p), foot && !look && use !== 1 && p[1] < y0 + .15 ? p[1] - .3 : p[1]]) });
    }
    if ((use === 0 || use === 3) && !look) { // walls that go round in narrow steps
      const ends = faces.map((f) => [f.s0, f.s1].map((s) => f.at(s, 0))), bend = (i, k) => faces.findIndex((g, j) => j !== i && g.w < 3.5 && g.boxy && faces[i].n[0] * g.n[0] + faces[i].n[2] * g.n[2] > .87 && faces[i].n[0] * g.n[0] + faces[i].n[2] * g.n[2] < .9999 && Math.abs(g.eave - faces[i].eave) < 1 && Math.hypot(ends[j][1 - k][0] - ends[i][k][0], ends[j][1 - k][2] - ends[i][k][2]) < .1);
      const arc = faces.filter((f, i) => f.boxy && f.w >= .9 && f.w < 3.5 && f.eave - f.y0 > 2.6 && f.cover < f.y0 + 1 && (bend(i, 0) >= 0 || bend(i, 1) >= 0)); if (arc.length >= 4) for (const f of arc) f.round = true;
    }
    const era = Math.floor(toned / 1000), tallest = faces.reduce((m, f) => (f.foot && f.w > 2.5 ? Math.max(m, f.eave) : m), ground + 2.5), floors_ = storeysOf(tallest - ground, old), char = (use === 0 || use === 3) && !look ? character({ period: era, alike, storeys: floors_, kind: style, wall: A, pitched }) : null, bay = char?.bay ?? BAY; if (char?.wide) home = 'widehome';
    // The ground floor lies a few steps above the ground at the front door, which is on the wall nearest to a street; storeys follow from there up to the eaves. Downhill a basement shows, uphill the earth covers the lowest windows.
    const bare = faces.filter((f) => f.foot && f.cover < f.y0 + 2 && f.w > 2.5), period = Math.floor(toned / 1000), lived = (use === 0 || use === 3) && !look; let door = null, front = null; const slopes = [], flats = [];
    if (lived && top - ground > 3.5) {
      for (const s of bare) if (s.w > 3 && s.eave - ground > 2.4) { const bays = Math.max(1, Math.round(s.w / bay)), mid = Math.floor((bays - 1) / 2 + rnd(6) * .99), way = Array.from({ length: bays }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).find((i) => within(s.poly, s.s0 + (i + .5) * s.w / bays, s.y0 + 1)) ?? mid, c = s.s0 + (way + .5) * s.w / bays, /* not over a street under the house */ m = s.at(c, 0), r = world.street(m[0] + s.n[0] * 2, m[2] + s.n[2] * 2, 40); if (r && (!front || r.d < front.d)) front = { d: r.d, s, m, way, c }; }
      const told = use === 0 ? world.doors?.[id] : undefined; if (told) { // the front door as tools/world/homes.py has it, in the nearest column of windows
        const [x, z, nx, nz] = told.map((v) => v / 100); let off = .6; for (const s of bare) { const a = s.at(s.s0, 0), b = s.at(s.s1, 0), l = s.w, u = ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / l, d = Math.abs((x - a[0]) * s.n[0] + (z - a[2]) * s.n[2]); if (s.n[0] * nx + s.n[2] * nz < .95 || u < 0 || u > l || d > off) continue;
          const bays = Math.max(1, Math.round(l / bay)), way = Math.min(bays - 1, Math.floor(u / l * bays)), c = s.s0 + (way + .5) * l / bays; if (!within(s.poly, c, s.y0 + 1)) continue; off = d; front = { d: 0, s, m: s.at(c, 0), way, c }; } }
      if (front) { const y = outside(front.s, front.c), up = use === 3 ? .08 : (PLINTH[period] ?? .3) * (.6 + rnd(13) * .5); if (front.s.eave - y - up > 2.3) { ground = y + up; if (use === 0 && told !== 0) door = { s: front.s, m: front.m, way: front.way, y: ground, below: y }; } }
    }
    if (use === 0 || use === 3) { const wide = bare.reduce((a, b) => (!a || b.w > a.w ? b : a), null), high = Math.max(2.2, (front?.s ?? wide)?.eave - ground || top - ground); fh = Math.min(high / storeysOf(high, old), old ? 3.5 : 3.1); } // what is left below the eaves stays wall

    const frame = lived ? redone && era > 1 && rnd(36) < .6 ? ANTHRACITE : tired && era < 5 && rnd(36) < .5 ? YELLOWED : same(FRAMES[period] ?? FRAMES[3], 15) : null, railed = rnd(16) < .8, blinds = period > 2 && style !== 2 ? .45 : 0, rim_ = style === 1 ? A.clone().multiplyScalar(.75) : style === 2 ? new THREE.Color('#e9e6dc') : A;
    const stately = lived && home === 'oldhome' && use === 0, strips = stately && alike(41) < .4, SAND = dressed(A), stone = stones.at(hx, hz, 'render'), hood = (at, n, half, high) => { // a hood and a sill, a hair larger than those in windows.js, which they hide
      if (!stately || world.city?.small) return; const put = (s, y0, y1, out) => ledge(stones, stone, (a) => [at[0] + n[2] * a, 0, at[2] - n[0] * a], n, -half - s, half + s, at[1] + y0, at[1] + y1, out, SAND);
      put(.245, high + .145, high + .245, .13); put(.215, -.145, -.035, .1);
    };
    const window3 = (at, n, half, high, deep, wide, k, chance, floor) => { // one window from parts
      const old_ = home === 'oldhome', parts = (home === 'newhome' ? wide : wide && !old_ && !(home === 'widehome' && chance < .35)) ? HAS.three : HAS.two, blind = blinds && chance > 1 - blinds ? .12 + ((chance * 97) % 1) ** 2 * .8 : 0;
      glass.add('window', at, n, half, high, deep, parts + (old_ ? HAS.transom + HAS.surround : HAS.sill) + (style === 2 ? HAS.trim + (wide ? 0 : HAS.shutters) : 0) + (home === 'newhome' && wide && k > 0 && railed ? HAS.rail : 0) + (blind ? HAS.blind : 0), chance, blind, floor, rim_, frame); hood(at, n, half, high);
    };
    if (lived && fh >= 2.2) for (const f of faces) if (use === 0 && f.boxy && f.cover < f.y0 + 1 && f.w >= 1.9) sides.push({ s0: f.s0, s1: f.s1, y0: f.y0, at: f.at, n: f.n, w: f.w, bays: Math.max(1, Math.round(f.w / bay)), storeys: Math.max(1, Math.floor((f.eave - ground + .4) / fh)), fh, wall: f });
    const hung = sides.length && top - ground > 4.5 ? balconies(sides, front?.s, period, rnd) : null, patios = [];
    const shop = (p, half) => world.fronts?.some(([x, z, nx, nz, w]) => { const dx = p[0] - x / 10, dz = p[2] - z / 10; nx /= 1000; nz /= 1000; return Math.abs(dx * nx + dz * nz) < .8 && Math.abs(dx * nz - dz * nx) < w / 20 + half + .1 && p[1] < ground + 2.6; }); // a shop front (shops.js) covers this place
    const deco = (at, n, half, high, gap, room) => { if (char && !world.city?.small && (char.border || char.shutters || char.panels) && !shop(at, half + .7)) trimmings({ look: char, at, n, half, high, gap, room, put: (P, N, c) => { const o = fine.at(hx, hz, 'render'); for (const i of [0, 1, 2, 0, 2, 3]) fine.put(o, P[i], N, (P[i][0] + P[i][2]) / 2, P[i][1] / 2, c); } }); }; let hue = A;
    for (const [face_, f] of faces.entries()) { hue = A;
      const { q, n, s0, s1, y0, y1, eave, at, w, foot, cover, boxy, poly } = f;
      const sheet = (name, shape, uv, cell) => { if (shape.length < 3) return; const o = bin.at(hx, hz, name); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(shape.map((p) => new THREE.Vector2(p[0], p[1])), [])) { const t = [shape[i], shape[j], shape[k]], cr = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]); if (Math.abs(cr) < 1e-5) continue; for (const p of cr > 0 ? t : [t[0], t[2], t[1]]) { bin.put(o, at(p[0], p[1]), n, ...uv(p[0], p[1]), hue !== A ? hue : p[1] < ground + .5 ? B : A, under < 1e4 ? under - p[1] : 99); if (cell) o.s.push(...cell); } } };
      const under = y1 > eave + .5 || faces.some((g) => g !== f && Math.abs(g.y0 - y1) < .4 && g.n[0] * n[0] + g.n[2] * n[2] > .99 && Math.abs((g.q[0][0] - q[0][0]) * n[0] + (g.q[0][2] - q[0][2]) * n[2]) < .2 && g.s1 > s0 + .2 && g.s0 < s1 - .2) ? Infinity : y1; // the height of the roof over this wall, where it is level
      const m = look?.scale ?? 5, plain = (shape) => sheet(look?.cloth ?? wall, shape, (s, y) => [s / m, y / m]);
      const empty = () => { if (foot && !look?.scale && !world.city?.small && cover < y0 + 1) dressBlank({ f, garages: world.garageDoors, foot: (k) => outside(f, k), roofed: under < 1e4 ? roofs.length > 0 && pitched : true, tone: A, base: B.clone().multiplyScalar(.72), rnd: (k) => rnd(k + face_ * 31), box: (a, b, c, d, out, colour) => ledge(fine, fine.at(hx, hz, 'render'), at, n, a, b, c, d, out, colour), leaf: (p, N, u, v, colour) => fine.put(fine.at(hx, hz, 'laths'), p, N, u, v, colour) }); };
      if (look || use === 1 || use === 2 || (w < 1.9 && !f.round) || (use === 4 && w < 3.5)) { plain(poly); if (!look && use !== 1) empty(); if (look && w > .8) sides.push({ s0, s1, y0, y1, eave, at, n, w, q }); continue; }
      if (use === 5) { if (!boxy || eave - ground < 2.2) plain(poly); else { const lie = [clip(poly, 1, eave, -1), clip(poly, 1, eave, 1)], u = Math.max(1, Math.round(w / 5)); sheet('church', lie[0], (s, y) => [(s - s0) / w * u, (y - ground) / (eave - ground)]); plain(lie[1]); } continue; }
      // Rows and columns of cells. A cell gets a window where the whole window lies in the wall, above the ground and above a neighbour's roof; the others are bare wall.
      const works = use === 4, bays = Math.max(1, Math.round(w / (works ? 6 : bay))), cw = w / bays, tall = works ? (eave - ground) / Math.max(1, Math.round((eave - ground) / 5.5)) : fh, shift = Math.floor(rnd(9 + (s0 | 0)) * 4) / 4, taken = [];
      if (tall < 2.2) { plain(poly); empty(); continue; }
      const earth = Array.from({ length: bays }, (_, i) => (foot ? outside(f, s0 + (i + .5) * cw) : -Infinity)), first = Math.floor((y0 - ground) / tall), last = Math.ceil((y1 - ground) / tall), glazed = use === 3 && foot && storeysOf(eave - ground, old) > 1 && cover < y0 + 1 && (f === front?.s || world.street(...[0, 2].map((i) => at((s0 + s1) / 2, 0)[i] + n[i] * 2), 14)), groups = [];
      // The opening of a drawing in a cell cw by tall whose floor is at the height given: half its width, lower and upper edge.
      const opening = (name, cw, tall, floor) => { const [half, lo, hi, nx, ny, raise] = OPENING[name], small = Math.min(1, cw / nx, tall / ny), lift = raise && small > .999 ? Math.max(0, Math.min(.55, raise + (tall - 2.8) * .35)) : 0; return { small, lift, h: Math.min(half * small, cw / 2 - .02), a: floor + lo * small + lift, b: Math.min(floor + tall + .3, floor + hi * small + lift) }; };
      const fits = ({ h, a, b }, c, e) => a > e + .15 && a > cover + .2 && [[-h, a], [0, a], [h, a], [-h, (a + b) / 2], [h, (a + b) / 2], [-h, b], [0, b], [h, b]].every(([d, y]) => within(poly, c + d, y));
      // What sets a street front, a side and a garden wall apart: some cells lose their window of the usual kind and get another one, or none.
      const plan = f.round ? ribbon({ f, ground, tall, first, last, shop: use === 3 }) : lived && front ? layout({ f, front, door, period, bays, cw, tall, ground, earth, storeys: Math.max(1, Math.round((eave - ground) / tall)), shop: use === 3, street: () => { const m = at((s0 + s1) / 2, 0); return world.street(m[0] + n[0] * 2, m[2] + n[2] * 2, 9); }, hung: hung?.wall === f ? hung : null, rnd: (k) => rnd(100 + face_ * 17 + k) }) : null;
      if (char?.blocks && plan) { const steps = plan.holes.filter((o) => o.stairs); if (steps.length) { plan.holes = plan.holes.filter((o) => !o.stairs); plan.holes.push({ ...steps[0], h: .48, a: steps[0].a, b: Math.min(eave - .45, steps.at(-1).b + .5), blocks: true }); } } // one tall strip of glass bricks lights the stairs
      const holes = (plan?.holes ?? []).filter((o) => fits(o, o.c, o.patio ? o.a - 1 : (earth[Math.max(0, Math.min(bays - 1, Math.floor((o.c - s0) / cw)))]))), gone = new Set(plan ? [...plan.free, ...holes.map((o) => o.cell)] : []);
      const even = Array.from({ length: bays + 1 }, (_, i) => s0 + i * cw);
      for (let k = first; k < last; k++) {
        const name = works ? 'hall' : glazed && k === 0 ? 'shop' : home, floor = ground + k * tall, o = opening(name, cw, tall, floor), on = earth.map((e, i) => !(door?.s === f && k === 0 && i === door.way) && !gone.has(k * 100 + i) && fits(o, s0 + (i + .5) * cw, e));
        if (!works && floor > eave - 1.8 && y1 > eave + 1 && w > 1.9 && !on.some((v) => v)) { // in the gable, where no whole row fits: one window under the ridge, smaller if need be
          const top = q.reduce((b, p) => (p[1] > b[1] ? p : b), q[0]), ridge = top[0] * n[2] - top[2] * n[0]; let done = false;
          for (const f of [1, .85, .7, .58]) { const c = OPENING[name][3] * f, high = OPENING[name][4] * f, m = Math.max(s0 + c / 2 + .1, Math.min(s1 - c / 2 - .1, ridge)); if (!fits(opening(name, c, high, floor), m, -Infinity)) continue; groups.push({ name, on: [false, true, false], edges: [s0, m - c / 2, m + c / 2, s1], from: floor, to: floor + high, k, cw: c, tall: high, alone: true }, { name, on: [false], edges: [s0, s1], from: floor + high, to: 1e4, k, cw, tall, alone: true }); done = true; break; }
          if (done) break;
        }
        const g = groups.at(-1); if (g && g.name === name && !(char?.two && k === 1) && !(char?.gable && ground + k * tall > eave - .9 && g.from <= eave - .9) && g.on.every((v, i) => v === on[i])) g.to = floor + tall; else groups.push({ name, on, edges: even, from: floor, to: floor + tall, k, cw, tall });
      }
      for (const [j, g] of groups.entries()) {
        let part = poly; if (j) part = clip(part, 1, g.from, 1); if (j < groups.length - 1) part = clip(part, 1, g.to, -1);
        hue = char?.two && g.k < 1 && !g.alone ? char.two : char?.gable && g.from > eave - .9 && g.from > ground + 1 ? char.gable : A;
        const cols = g.name === 'hall' ? 1 : 4, rows = g.name === 'hall' || g.name === 'shop' ? 1 : 2, count = g.on.length, { edges, cw, tall, k } = g, built = DRAWN[g.name] && frame;
        for (let i = 0; i < count;) {
          let e = i + 1; while (e < count && g.on[e] === g.on[i]) e++; let bit = part; if (i) bit = clip(bit, 0, edges[i], 1); if (e < count) bit = clip(bit, 0, edges[e], -1);
          if (g.on[i]) sheet(g.name, bit, (s, y) => [((s - edges[i]) / cw + i) / cols + shift, ((y - g.from) / tall + k) / rows], [cw, built ? -tall : tall]);
          else for (const p of pierce(bit, door?.s === f ? [...holes, { c: front.c, h: .62, a: ground, b: ground + 2.3 }] : holes)) plain(p);
          i = e;
        }
        if (built) for (let i = 0; i < count; i++) if (g.on[i]) for (let r = k, floor = g.from; floor < g.to - .1; r++, floor += tall) {
          const [half, t, b, deep] = DRAWN[g.name], { small, lift } = opening(g.name, cw, tall, floor), px = half((i + shift * 4) % 4, r % 2 ? 0 : 1), s = (edges[i] + edges[i + 1]) / 2, y = floor + lift + (256 - b) / PY * small, h = Math.sin((s + s0) * 12.9 + r * 78.2 + tone) * 43758.5; taken.push({ c: s, h: px / PX * small, a: y, b: y + (b - t) / PY * small }); window3(at(s, y), n, px / PX * small, (b - t) / PY * small, deep, px > 70 && g.name !== 'oldhome', r, h - Math.floor(h), y - floor); deco(at(s, y), n, px / PX * small, (b - t) / PY * small, r > k || groups[j - 1]?.on[i] && groups[j - 1].name === g.name ? tall - (b - t) / PY * small : 0, Math.min(s - s0, s1 - s));
        }
      }
      for (const o of holes) { // the unusual ones: a hole with a drawing in it, which gives way to the window from parts near the player
        if (o.blocks) { const b = bin.at(hx, hz, 'blocks'); for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = at(o.c + (x * 2 - 1) * o.h, y ? o.b : o.a); bin.put(b, [p[0] - n[0] * .015, p[1], p[2] - n[2] * .015], n, x * o.h * 2 / .8, (o.b - o.a) * y / .8, white); } taken.push(o); continue; }
        const back = .19, b = bin.at(hx, hz, 'door'), u = o.patio ? 3 : o.h < .42 ? 1 : 2, old_ = home === 'oldhome', small = o.b - o.a < 1;
        for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) bin.put(b, at(o.c + (x * 2 - 1) * o.h, y ? o.b : o.a), n, u / 4 + .004 + x * .242, .004 + y * .992, frame);
        const chance = Math.sin(o.c * 12.9 + o.a * 78.2 + tone) * 43758.5, luck = chance - Math.floor(chance), blind = !small && !o.stairs && blinds && luck > 1 - blinds ? .12 + ((luck * 97) % 1) ** 2 * .7 : 0;
        glass.add('window', at(o.c, o.a), n, o.h - .005, o.b - o.a - .005, back - .01, (u === 1 ? 0 : o.h > 1.05 ? HAS.three : HAS.two) + (o.patio ? 0 : old_ && !small ? HAS.surround : HAS.sill) + (style === 2 && !o.patio ? HAS.trim : 0) + (blind ? HAS.blind : 0), luck, blind, o.patio ? 0 : small ? 1.4 : .9, rim_, frame);
        taken.push(o); if (!o.patio && !small) { hood(at(o.c, o.a), n, o.h, o.b - o.a); if (char?.border) deco(at(o.c, o.a), n, o.h, o.b - o.a, 0, Math.min(o.c - s0, s1 - o.c)); }
        if (o.patio && !o.high) { const y = outside(f, o.c); if (o.a - y > .06) patios.push({ s: f, m: at(o.c, 0), y: o.a, below: y, half: o.h + .25 }); }
      }
      f.taken = taken;
      if (stately && foot && cover < y0 + 1 && w > 2.5) { // ledges between the storeys and under the eaves, and strips at the corners
        const turns = (s) => { const e = at(s, 0); return faces.some((g) => g !== f && g.foot && g.w > 1 && [g.s0, g.s1].some((v) => { const p = g.at(v, 0); return Math.hypot(p[0] - e[0], p[2] - e[2]) < .1; }) && (() => { const m = g.at((g.s0 + g.s1) / 2, 0); return (m[0] - e[0]) * n[0] + (m[2] - e[2]) * n[2] < -.3; })()); }, ends = [turns(s0), turns(s1)];
        const free = (y0, y1) => taken.filter((o) => o.a - .16 < y1 && o.b + .26 > y0).sort((a, b) => a.c - b.c), run = (y0, y1, out, c) => { let s = s0 - (ends[0] ? out : 0); for (const o of free(y0, y1)) { if (o.c - o.h - .26 > s + .1) ledge(stones, stone, at, n, s, o.c - o.h - .26, y0, y1, out, c); s = Math.max(s, o.c + o.h + .26); } const e = s1 + (ends[1] ? out : 0); if (e > s + .1) ledge(stones, stone, at, n, s, e, y0, y1, out, c); };
        const storeys = Math.max(1, Math.round((eave - ground) / fh)), brim = eave - .34, line = ground + fh + Math.max(0, Math.min(.55, .1 + (fh - 2.8) * .35)); if (storeys > 1) run(line + .03, line + .21, .1, SAND); // over the band in the drawing
        if (!free(brim - .2, brim + .16).length) { run(brim, brim + .16, .15, SAND); run(brim - .14, brim, .08, SAND); }
        if (strips) for (const [k, s] of [s0, s1].entries()) if (ends[k] && !taken.some((o) => Math.abs(o.c - s) < o.h + .75)) ledge(stones, stone, at, n, k ? s - .42 : s - .045, k ? s + .045 : s + .42, y0 - .3, brim - .14, .045, SAND);
      }
      if (!groups.some((g) => g.on.some((v) => v)) && !holes.length && door?.s !== f) empty();
      else if (lived && foot && cover < y0 + 1) { // the base: a band of darker render that follows the ground
        const parts = Math.max(1, Math.round(w / 4)), h = (PLINTH[period] ?? .3) * .9, over = Array.from({ length: parts + 1 }, (_, i) => { const s = s0 + w * i / parts; return [s, Math.min(Math.max(outside(f, s) + .12, Math.min(ground - .04, outside(f, s) + h)), eave - .3)]; }), o = fine.at(hx, hz, 'render'), set = (s, y, out) => { const p = at(s, y); return [p[0] + n[0] * out, y, p[2] + n[2] * out]; };
        for (let i = 0; i < parts; i++) { const [a, b] = [over[i], over[i + 1]], down = y0 - .4, quad = (P, N) => { for (const k of [0, 1, 2, 0, 2, 3]) fine.put(o, P[k], N, (P[k][0] + P[k][2]) / 2, P[k][1] / 2, STONE); }; if (Math.max(a[1], b[1]) < down + .2) continue; quad([set(a[0], down, .035), set(b[0], down, .035), set(b[0], b[1], .035), set(a[0], a[1], .035)], n); quad([set(a[0], a[1], .035), set(b[0], b[1], .035), set(b[0], b[1], 0), set(a[0], a[1], 0)], [0, 1, 0]); }
      }
    }
    const porchside = rnd(66) < .5 ? -1 : 1, shut = door && shop(front.m, 1.2); if (door && !world.city?.small && !shut) porch({ look: char, c: front.c, y: door.y, homes: floors_, side: porchside, number: world.numbers?.[id], box: (s0, s1, y0, y1, out, c) => ledge(fine, fine.at(hx, hz, 'render'), front.s.at, front.s.n, s0, s1, y0, y1, out, c) });
    if (door) { door.wall = door.s; const { s, y, c = front.c } = door, o = bin.at(hx, hz, 'door'), Q = [[-.62, 0, 0, 0], [.62, 0, .25, 0], [.62, 2.3, .25, 1], [-.62, 2.3, 0, 1]].map(([d, h, u, v]) => { const p = s.at(c + d, y + h); return [[p[0] - s.n[0] * .2, p[1], p[2] - s.n[2] * .2], u, v]; }); for (const i of [0, 1, 2, 0, 2, 3]) bin.put(o, Q[i][0], s.n, Q[i][1], Q[i][2], white);
      const leaf = pick(LEAVES[period] ?? LEAVES[3], 17), jamb = (a, b, y0, y1, N) => { const P = [[a, y0, 0], [a, y0, 1], [b, y1, 1], [b, y1, 0]].map(([d, h, k]) => { const p = s.at(c + d, y + h); return [p[0] - s.n[0] * .2 * k, p[1], p[2] - s.n[2] * .2 * k]; }), o = bin.at(hx, hz, wall); for (const i of N[3] ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) bin.put(o, P[i], N.slice(0, 3), P[i][0] + P[i][2], P[i][1] / 5, A); };
      const T = [s.n[2], 0, -s.n[0]]; jamb(-.62, -.62, 0, 2.3, [...T, 1]); jamb(.62, .62, 0, 2.3, [-T[0], 0, -T[2], 0]); jamb(-.62, .62, 2.3, 2.3, [0, -1, 0, 1]);
      glass.add('door', s.at(c, y), s.n, .615, 2.295, .185, DOORS[(period || 3) - (rnd(18) < .35 ? 1 : 0)] || DOOR.panels, rnd(19), 0, 0, leaf, rnd(20) < .5 ? leaf : frame); }

    if (lived && top - ground > 2.8 && !shut) { // for homely.js: what stands around the house
      const out = front ? faces.filter((f) => f !== front.s && f.foot && f.cover < f.y0 + 1 && f.w > 2.6 && f.boxy) : [], turned = (f) => f.n[0] * front.s.n[0] + f.n[2] * front.s.n[2], home_ = (f) => f && Object.assign(f, { taken: f.taken ?? [] });
      if (front) (world.homes ??= []).push({ rnd, ground, period, storeys: floors_, care, number: world.numbers?.[id], hung, door: door && { c: front.c, y: door.y, side: porchside * beside(char) }, front: home_(front.s), back: home_(out.filter((f) => turned(f) < -.7 && f.w > 3.4).sort((a, b) => (b.taken?.some((o) => o.patio) ? 50 : 0) + b.w - (a.taken?.some((o) => o.patio) ? 50 : 0) - a.w)[0]), sides: out.filter((f) => Math.abs(turned(f)) < .7).sort((a, b) => b.w - a.w).slice(0, 2).map(home_) });
    }

    const [pitch, flatly] = seen[id] ?? [], real = !look?.roof && pitch; // from the air: the true colour, so it is divided by how light the scanned surface is
    C.set(look?.roof ?? (pitch || pick(use ? ROOF : age.roof, 2))); const flat = new THREE.Color(flatly || (use === 1 ? '#d8d8d6' : '#a5a29b')); if (flatly) flat.multiplyScalar(1.6);
    const slate = real ? C.r < C.b * 1.35 : C.getHSL({}).s < .13; C.multiplyScalar(!real ? 1.5 : slate ? 1.7 : 2.1);
    const board = same(BOARD[Math.floor(toned / 1000) - 1] ?? BOARD[2], 3);
    for (const [k, f] of look?.bald || look?.hidden ? [] : roofs.entries()) {
      const rs = rings(f), q = rs[0]; let nx = 0, ny = 0, nz = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
      const l = Math.hypot(nx, ny, nz); if (l < .05) continue; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } nx /= l; ny /= l; nz /= l; const n = [nx, ny, nz], level = ny > .985 || use === 1, h = Math.hypot(nx, nz) || 1;
      const o = bin.at(hx, hz, level ? 'gravel' : slate ? 'slates' : 'tiles'), col = level ? flat : C, up = (p) => (level ? [p[0] / 6, p[2] / 6] : [(p[0] * nz - p[2] * nx) / h / 3.4, p[1] / h / 3.4]);
      if (rs.length === 1) (level ? flats : slopes).push({ q, n });
      const v = rs.map((r) => r.map((p) => new THREE.Vector2(p[0], p[2]))), all = rs.flat();
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const [a, b, c] = [all[i], all[j], all[k]], turn = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; for (const p of turn ? [a, b, c] : [a, c, b]) { const t = up(p); bin.put(o, p, n, t[0], t[1], col); } }
      const mask = open?.[k]; if (!mask || ny < .15) continue;
      const flat4 = (m, name, Q, face, c, uv = () => [0, 0]) => { // a quad that looks the way face points
        const [a, b, e] = Q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], R = (u[1] * v[2] - u[2] * v[1]) * face[0] + (u[2] * v[0] - u[0] * v[2]) * face[1] + (u[0] * v[1] - u[1] * v[0]) * face[2] > 0 ? Q : [Q[3], Q[2], Q[1], Q[0]];
        const o = m.at(hx, hz, name); for (const i of [0, 1, 2, 0, 2, 3]) m.put(o, R[i], face, ...uv(R[i]), c);
      };
      for (const { a, b, c, d, w, o: [ox, oz], r, kind } of rim(q, n, mask, REACH[look ? 1 : use || Math.floor(toned / 1000) > 4 ? 2 : old ? 1 : 0])) {
        const out = [ox, 0, oz], to = (p, k, y) => [p[0] + ox * k, p[1] + y, p[2] + oz * k];
        if (kind === 'flat') { if (!look) { const top = use === 1 ? .02 : .1, back = (p, e) => [p[0] - (e[0] - p[0]) * 3, p[1] + top, p[2] - (e[2] - p[2]) * 3]; flat4(fine, 'render', [to(c, 0, -.16), to(d, 0, -.16), to(d, 0, top), to(c, 0, top)], out, CAP); flat4(fine, 'render', [to(c, 0, top), to(d, 0, top), back(b, d), back(a, c)], [0, 1, 0], CAP); } continue; } // the metal edge of a flat roof
        flat4(bin, o.name, [a, c, d, b], n, C, up);
        flat4(fine, 'render', [to(c, 0, .01), to(d, 0, .01), to(d, 0, -.16), to(c, 0, -.16)], out, board); flat4(fine, 'render', [to(c, 0, -.15), to(d, 0, -.15), to(b, 0, -.15), to(a, 0, -.15)], [-nx, -ny, -nz], board); // the board along the edge and the underside
        if (kind !== 'eave' || w < 1) continue;
        flat4(fine, 'render', [to(c, .11, -.01), to(d, .11, -.01), to(d, .1, -.12), to(c, .1, -.12)], out, ZINC); flat4(fine, 'render', [to(c, .1, -.12), to(d, .1, -.12), to(d, 0, -.13), to(c, 0, -.13)], [0, -1, 0], ZINC); // the gutter
        if (w < 4 || use > 3 || look || a[1] - ground < 1.8) continue; // and the pipe that leads down from it
        const t = [(b[0] - a[0]) / w, 0, (b[2] - a[2]) / w], p = [a[0] + t[0] * .3, 0, a[2] + t[2] * .3], foot = Math.min(a[1], world.height(p[0] + ox * .1, p[2] + oz * .1)), neck = a[1] - .75, P = (s, k, y) => [p[0] + t[0] * s + ox * k, y, p[2] + t[2] * s + oz * k];
        flat4(fine, 'render', [P(-.045, .12, foot), P(.045, .12, foot), P(.045, .12, neck), P(-.045, .12, neck)], out, ZINC); for (const s of [-1, 1]) flat4(fine, 'render', [P(s * .045, .02, foot), P(s * .045, .12, foot), P(s * .045, .12, neck), P(s * .045, .02, neck)], t.map((v) => v * s), ZINC);
        flat4(fine, 'render', [P(-.045, .12, neck), P(.045, .12, neck), P(.045, r + .05, c[1] - .12), P(-.045, r + .05, c[1] - .12)], [ox * .7, -.7, oz * .7], ZINC);
      }
    }
    const busy = (use === 0 || use === 3) && !look && top - ground > 4.5 && extras({ bin, hx, hz, period: Math.floor(toned / 1000), rnd, skin: wall, wall: A, roof: { name: slate ? 'slates' : 'tiles', colour: C }, roofs: slopes, hung, patios, door: door && { ...door, shop: shop(front.m, 1.2) }, ground, frame, glass });
    if (!look && top - ground > 3.2) roofscape({ bin, fine, hx, hz, period: Math.floor(toned / 1000), rnd, slopes, flats, colour: C, dwelling: (use === 0 || use === 3) && top - ground > 4.5, busy });
    if (look?.details) look.details({ bin, sides, hx, hz, base, ground, white, world });
  };
  for (const [n, h] of list.slice(from, to).entries()) { build(h, n); yield; }
  if (looks) mats.boards ??= glazed(new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.CanvasTexture(signboard().canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }), roughness: .7, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, userData: { shared: true } }), `vMapUv.y > ${(1 - 128 / signboard().canvas.height).toFixed(4)}`);
  if (looks) sendNames(mats.boards.map, world.city?.drawn && world.city.renderer); yield;
  const group = bin.meshes(mats); yield; const thin = fine.meshes(mats); yield; for (const m of thin.children) m.layers.set(LAYER); const trim = [...thin.children.map((m) => [m, 140, false]), ...stones.meshes(mats).children.map((m) => [m, 160, true])]; yield; for (const [m, far, shadow] of trim) { m.castShadow = shadow; m.userData.far = far; m.geometry.computeBoundingSphere(); m.boundingSphere = m.geometry.boundingSphere; group.add(m); } yield; for (const m of glass.meshes(mats.glazing, world)) group.add(m); // edges, gutters, pipes and dressed stone: too thin to see from afar
  return group;
}
