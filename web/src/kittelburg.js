// An der Kittelburg 51: the right half of a pair of plastered houses under one dark tiled roof, with deep eaves on wooden braces, and its garage.
// Walls, roof planes, overhangs and chimneys are measured in the survey, its height map and the aerial photo (sites/kittelburg-51.json). Windows and colours are set by eye.
// The left half (number 49) is drawn plainly as its mirror image so that the roof is whole; its windows and those towards the gardens are assumed.
// Frame: x to the right along the street front from the wall between both halves, y in metres above the sea, z from the ridge towards the street.
import * as THREE from 'three';
import { timber } from './materials/timber.js';
import { builder } from './masonry.js';
import { extend } from './pannenberg.js';

const PLASTER = '#ecdcbe', PLINTH = '#9da3ac', TILE = '#4d4a4a', RIDGE = '#454243', ZINC = '#8f9696', LEAD = '#b3b6b6', BOARDS = '#ffcfa0', BEAM = '#74533b', WHITE = '#eeeeea', STEEL = '#a9afb3', DARK = '#3c3d41', CLAY = '#8a4a30', BLACK = '#26262a';
const S = .69, TOP = 83.79, THICK = .2, GROUND = 74; // fall of every roof plane, main ridge, thickness of the roof
const RIGHT = 9.75, LEFT = -7.1, FRONT = 7.5, BACK = -7.85, HIP = 1.9; // edges of the roof; the ends of the ridge are cut off so far to both sides
const A = { y: TOP - S * 1.26, z: 1.26, eave: 4.5, hip: 5.05 }; // the gable towards the street, over both halves: ridge, where it leaves the main roof, its eaves, where its own cut-off end begins
const B = { x: 4.6, y: TOP - S * 2.4, z: -2.4 }, C = { x: -3.3, y: TOP - S * 3.6, z: -3.6 }, MID = (B.x + C.x - B.z + C.z) / 2; // the gables towards the garden, and where they meet

const main = (x, z) => TOP - S * Math.max(Math.abs(z), x - (RIGHT - HIP), LEFT + HIP - x), street = (x, z) => A.y - S * Math.max(Math.abs(x), z - A.hip), garden = (g, x) => g.y - S * Math.abs(x - g.x);
const roof = (x, z) => Math.max(main(x, z), z < B.z ? garden(B, x) : 0, z < C.z ? garden(C, x) : 0);
const between = (x0, x1, y0, y1) => ({ x: (x0 + x1) / 2, y: y0, w: x1 - x0, h: y1 - y0 });

export function kittelburg(world, site) {
  const [X, Z, a] = site.at, c = Math.cos(a), s = Math.sin(a), at = (x, z) => [X + x * c + z * s, Z - x * s + z * c], mats = world.mats; if (!mats.planks) Object.assign(mats, timber(world.city.anisotropy));
  const parts = [], frame = (x, z, nx, nz) => { const p = at(x, z), q = at(x + nx, z + nz), b = extend(builder(world, p, [q[0] - p[0], q[1] - p[1]], 0)); parts.push(b); return b; };
  const stretch = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return Object.assign(frame(...p, -d[1], d[0]), { l, along: (t, deep = 0) => [p[0] + d[0] * t + d[1] * deep, p[1] + d[1] * t - d[0] * deep] }); }; // a wall from p to q, left to right as seen from outside: x along it, z out of it; along: a point so far along it, and so deep inside
  const whole = frame(0, 0, 0, 1), ground = (x, z) => world.lie(...at(x, z)) + 80;
  walls(stretch); tiles(whole); woodwork(whole); outside(whole, ground); garage(whole, ground);

  const block = (P, top) => { const q = P.map((p) => at(...p)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % q.length], top - 80)); };
  block([[-6.46, -7.12], [5.05, -7.15], [5.05, -5.16], [8.09, -5.16], [8.09, .39], [9.12, .39], [9.12, 5.16], [5.36, 5.16], [3.81, 6.85], [-3.81, 6.85], [-5.33, 5.16], [-6.46, 5.16]], 81); block([[12.1, -3.87], [15.6, -3.87], [15.6, 5.17], [12.1, 5.17]], 76.4);
  world.wall(at(15.72, 5.2), at(15.72, 10), -5.3); for (const [p, q] of [[[9.1, .3], [9.1, -7.2]]]) world.wall(at(...p), at(...q), -4.4);
  const floor = (x0, x1, z0, z1, y) => world.deck([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((p) => { const [u, v] = at(...p); return [u, y - 80 + .02, v]; })); floor(4.3, 8.9, 5.1, 7.3, 74.17); floor(8.09, 9.1, -7.2, .39, 74.6); floor(5.05, 8.09, -7.2, -5.16, 74.6);
  const all = new THREE.Group(); for (const b of parts) all.add(...b.k.done(mats).children); return all;
}

// ---- walls ----
function walls(stretch) {
  const wall = (p, q, holes = [], { bends = [], over = roof, foot = 73 } = {}) => { // up to the underside of the roof, which changes its slope at `bends` (metres along the wall)
    const b = stretch(p, q), ends = [[1e-3, 0], ...bends.map((t) => [t, t]), [b.l - 1e-3, b.l]].map(([t, x]) => [x, Math.min(...[0, .3].map((deep) => over(...b.along(t, deep)))) - THICK + .03]), all = [[0, foot], [b.l, foot], ...ends.reverse()], base = GROUND + .55;
    b.k.wear.age = .12; b.wall('render', PLASTER, all, holes, -.3, 0);
    let x = 0; for (const h of [...holes.filter((h) => h.y < base).sort((a, b) => a.x - b.x), { x: b.l + 1, w: 2 }]) { if (h.x - h.w / 2 - x > .02) b.box('render', PLINTH, x, h.x - h.w / 2, foot, base, -.01, .022); x = h.x + h.w / 2; }
    for (const h of holes) if (!h.own) b.window(h, 0, { hex: WHITE, lights: h.lights ?? (h.w > 1 ? 2 : 1), kind: h.kind ?? 0, blind: h.blind, sill: h.y > GROUND + .5 ? WHITE : 0, transom: h.transom }); return b;
  };
  const o = (x, y, w, h, more) => ({ x, y, w, h, ...more });
  // towards the street: the gable of both halves, the slanted wall with the door, the wall under the deep eaves
  wall([-3.81, 6.85], [3.81, 6.85], [o(1.9, 78, 1.35, 1.6, { kind: 1 }), o(5.7, 78, 1.35, 1.6, { kind: 1 }), o(1.8, 75.2, 1.5, 1.35), o(5.8, 75.2, 1.5, 1.35, { kind: 3 }), o(3.25, 80.35, .6, .75), o(4.35, 80.35, .6, .75)], { bends: [2.01, 5.61], over: street });
  for (const right of [true, false]) {
    const p = right ? [[3.81, 6.85], [5.36, 5.16]] : [[-5.33, 5.16], [-3.81, 6.85]], d = o(right ? 1.3 : .98, 74.2, 1.3, 2.12, { own: true }), b = wall(...p, [d]), x0 = d.x - .65, y = d.y, m = right ? x0 + .88 : x0 + .42, z = -.12;
    b.box('render', WHITE, x0, x0 + 1.3, y, y + 2.12, z - .06, z); b.box('render', '#d9dad6', x0, x0 + 1.3, y - .06, y + .03, z - .06, .02); // a white door with three panes, beside it a row of small ones
    const pane = (x0, x1, y0, y1) => { b.glass([[x0, y0, z + .012], [x1, y0, z + .012], [x1, y1, z + .012], [x0, y1, z + .012]], 0); const t = .035; for (const e of [[x0 - t, x1 + t, y0 - t, y0], [x0 - t, x1 + t, y1, y1 + t], [x0 - t, x0, y0, y1], [x1, x1 + t, y0, y1]]) b.box('render', WHITE, ...e, z, z + .035); };
    const [a, c] = right ? [x0 + .1, m - .12] : [m + .12, x0 + 1.2], [e, f] = right ? [m + .1, x0 + 1.22] : [x0 + .08, m - .1]; for (const [u, v] of [[.14, .68], [.8, 1.32], [1.44, 2]]) pane(a, c, y + u, y + v); for (let i = 0; i < 5; i++) pane(e, f, y + .14 + i * .38, y + .44 + i * .38);
    b.box('render', '#c9cac6', m - .008, m + .008, y, y + 2.12, z, z + .012); b.box('render', STEEL, right ? m - .075 : m + .05, right ? m - .05 : m + .075, y + .9, y + 1.25, z + .02, z + .075); b.box('render', '#8d9192', x0 - .02, x0 + 1.32, y + 2.12, y + 2.15, z, .03);
  }
  const front = wall([5.36, 5.16], [9.12, 5.16], [o(.5, 75.35, .46, 1.1), o(1.98, 75.22, 1.5, 1.26, { lights: 2, blind: .3, kind: 0 })]); // a narrow window beside the door, and the one with the flower boxes
  for (const x of [1.61, 2.35]) { front.box('render', CLAY, x - .33, x + .33, 75.24, 75.4, .03, .2); front.cards('blooms', Array.from({ length: 34 }, () => [x + (front.rnd() - .5) * .62, 75.42 + front.rnd() * .15, .05 + front.rnd() * .16, .055 + front.rnd() * .04, front.rnd() < .5 ? 3 : 1, .75 + front.rnd() * .4])); }
  for (const y of [75.3, 75.42]) front.rod([1.2, y, .23], [2.78, y, .23], .008, STEEL); front.box('render', '#d8d9d6', .95, 1.13, 76.15, 76.35, 0, .12); front.round('render', '#e3e2da', 1.04, .17, [[0, 76], [.08, 76.03], [.09, 76.12], [.05, 76.2]], 12);
  wall([-6.46, 5.16], [-5.33, 5.16], [o(.55, 75.35, .46, 1.1)]);
  // towards the garage: the wall jumps back by a metre behind its first five metres, the roof goes on over both
  const beside = wall([9.12, 5.16], [9.12, .39], [o(2.55, 78.3, 1.35, 1.6, { lights: 1 })], { bends: [5.16 - 1.27] }); beside.box('render', '#c9ccca', .2, .46, 78.15, 78.42, 0, .13); beside.round('render', '#b3261c', .33, .07, [[.055, 78.42], [.055, 78.56], [.03, 78.6], [0, 78.6]], 12); beside.box('render', '#b9b8b0', 3.3, 3.5, 76.35, 76.6, 0, .02); beside.box('render', '#6b6c6a', 3.34, 3.46, 76.39, 76.56, .02, .024);
  wall([9.12, .39], [8.09, .39]);
  wall([8.09, .39], [8.09, -5.16], [o(1.3, 80.6, .66, 1.05), o(1.9, 77.95, 1.1, 1.35), o(3.9, 75.5, 1.2, 1.1)], { bends: [.63] });
  // towards the garden, assumed: a corner left open under the roof, with a terrace and a balcony
  wall([8.09, -5.16], [5.05, -5.16], [o(1.5, 74.62, 2, 2.15), o(1.5, 77.2, 1.7, 2.1)], { bends: [.7] }); wall([5.05, -5.16], [5.05, -7.15]);
  wall([5.05, -7.15], [0, -7.15], [o(2.4, 74.62, 2.2, 2.15), o(1.4, 77.7, 1.2, 1.5), o(3.4, 77.7, 1.2, 1.5)], { bends: [.45] }); wall([0, -7.15], [-6.46, -7.12], [o(2, 74.62, 2.2, 2.15), o(5, 75.3, 1.2, 1.3), o(2.6, 77.7, 1.2, 1.5), o(4.4, 77.7, 1.2, 1.5)], { bends: [3.3] });
  wall([-6.46, -7.12], [-6.46, 5.16], [o(2.2, 77.9, 1.2, 1.4), o(6.4, 80.7, 1, 1.1), o(10.4, 78.3, 1.35, 1.6, { lights: 1 })], { bends: [7.12 - 1.26, 7.12 + 1.26] });
}

// ---- roof ----
function tiles(f) {
  const up = Math.hypot(1, S), plane = (P, fy, dir) => { // P: corners [x, z], fy: its height there, dir: the way it falls
    const Q = P.map((p) => new THREE.Vector2(...p)), pos = [], uv = [], low = []; for (const t of THREE.ShapeUtils.triangulateShape(Q, [])) {
      const v = t.map((i) => [P[i][0], fy(...P[i]), P[i][1]]), n = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]); if (n < 0) v.reverse();
      for (const [x, y, z] of v) { pos.push(x, y, z); uv.push((x * dir[1] - z * dir[0]) / 3.4, -(x * dir[0] + z * dir[1]) * up / 3.4); } low.push([...v].reverse().map(([x, y, z]) => [x, y - THICK, z]));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); f.k.add('tiles', g, TILE, 0); for (const t of low) f.face('planks', BOARDS, t, 3);
  };
  const h = HIP, r = RIGHT, l = LEFT, wide = 3.6, foot = A.z + wide, end = (x) => B.z - Math.abs(x - B.x);
  for (const [s, e] of [[1, r], [-1, l]]) { plane([[0, 0], [0, A.z], [s * wide, foot], [s * wide, FRONT], [e, FRONT], [e, h], [e - s * h, 0]], (x, z) => TOP - S * z, [0, 1]); plane([[e - s * h, 0], [e, h], [e, -h]], (x) => TOP - S * s * (x - e + s * h), [s, 0]);
    plane([[0, A.z], [s * A.eave, A.z + A.eave], [s * A.eave, FRONT], [s * (FRONT - A.hip), FRONT], [0, A.hip]], (x) => A.y - S * Math.abs(x), [s, 0]); }
  plane([[0, A.hip], [FRONT - A.hip, FRONT], [A.hip - FRONT, FRONT]], (x, z) => A.y - S * (z - A.hip), [0, 1]);
  const meet = C.z - (MID - C.x), last = C.z - (C.x - l); plane([[l + h, 0], [r - h, 0], [r, -h], [r, end(r)], [B.x, B.z], [MID, meet], [C.x, C.z], [l, last], [l, -h]], (x, z) => TOP + S * z, [0, -1]);
  plane([[B.x, B.z], [r, end(r)], [r, BACK], [B.x, BACK]], (x) => garden(B, x), [1, 0]); plane([[B.x, B.z], [B.x, BACK], [MID, BACK], [MID, meet]], (x) => garden(B, x), [-1, 0]); plane([[C.x, C.z], [MID, meet], [MID, BACK], [C.x, BACK]], (x) => garden(C, x), [1, 0]); plane([[C.x, C.z], [C.x, BACK], [l, BACK], [l, last]], (x) => garden(C, x), [-1, 0]);

  // edges: small slates over the boards of the gables, round tiles on the ridges, zinc in the valleys, gutters
  const line = (p, q, step, each) => { const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), n = Math.max(1, Math.round(d.length() / step)), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()); for (let i = 0; i < n; i++) each(a.clone().addScaledVector(d, (i + .5) / n), turn, d.length() / n, i); };
  const verge = (p, q, side) => line(p, q, .2, (m, turn, l, i) => { // side: which way it looks; along z at the ends of the house, along x on its gables
    const tone = ['#4f5966', '#5a6472', '#47505c'][(i * 7 + (i >> 2)) % 3], out = side * .02 + (i % 2) * .008;
    if (Math.abs(q[2] - p[2]) > Math.abs(q[0] - p[0])) f.k.add('render', new THREE.BoxGeometry(.05, .34, l + .03).rotateX(Math.atan2(p[1] - q[1], q[2] - p[2])).translate(m.x + out, m.y - .12, m.z), tone);
    else f.k.add('render', new THREE.BoxGeometry(l + .03, .34, .05).rotateZ(Math.atan((q[1] - p[1]) / (q[0] - p[0]))).translate(m.x, m.y - .12, m.z + out), tone);
  });
  const P = (x, z, y = roofs(x, z)) => [x, y, z], roofs = (x, z) => Math.max(main(x, z), Math.abs(x) <= A.eave && z > A.z ? street(x, z) : 0, z < B.z ? garden(B, x) : 0, z < C.z ? garden(C, x) : 0), eave = TOP - S * FRONT;
  for (const [e, s, z] of [[r, 1, end(r)], [l, -1, last]]) { verge(P(e, h), [e, eave, FRONT], s); verge(P(e, -h), P(e, z), s); verge(P(e, z), P(e, BACK), s); }
  for (const s of [-1, 1]) verge([s * (FRONT - A.hip), street(FRONT - A.hip, FRONT), FRONT], [s * A.eave, A.y - S * A.eave, FRONT], 1);
  for (const g of [B, C]) for (const x of [g === B ? r : l, MID]) verge([g.x, g.y, BACK], [x, garden(g, x), BACK], -1);
  const cap = (p, q) => line(p, q, .36, (m, turn, l, i) => f.k.add('render', new THREE.CylinderGeometry(.125, .11, l + .05, 8, 1).rotateZ(Math.PI / 2).applyQuaternion(turn).translate(m.x, m.y - .01, m.z), i % 4 ? RIDGE : '#554e4a'));
  cap([l + h, TOP, 0], [r - h, TOP, 0]); for (const [e, s] of [[r, 1], [l, -1]]) for (const t of [-1, 1]) cap([e - s * h, TOP, 0], P(e, t * h)); cap([0, A.y, A.z], [0, A.y, A.hip]); for (const s of [-1, 1]) cap([0, A.y, A.hip], [s * (FRONT - A.hip), street(FRONT - A.hip, FRONT), FRONT]); for (const g of [B, C]) cap([g.x, g.y, g.z], [g.x, g.y, BACK]);
  const valley = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d), n = [-d[1] / l * .1, d[0] / l * .1], y = (x, z) => roofs(x, z) + .02, R = [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], q, p], T = [p, q, [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]; for (const F of [R, T]) { const v = F.map(([x, z]) => [x, y(x, z), z]); f.face('render', LEAD, v); f.face('render', LEAD, [...v].reverse()); } };
  for (const s of [-1, 1]) valley([s * .05, A.z + .08], [s * (A.eave - .1), A.z + A.eave - .1]); valley([B.x + .05, B.z - .08], [r - .1, end(r) + .1]); valley([B.x - .05, B.z - .08], [MID, meet]); valley([C.x + .05, C.z - .08], [MID, meet]); valley([C.x - .05, C.z - .08], [l + .1, last + .1]); valley([MID, meet], [MID, BACK]);
  const gutter = (p, q) => f.rod(p, q, .075, ZINC), g = eave - .13; for (const [a, b] of [[3.35, r - .03], [l + .03, -3.35]]) gutter([a, g, FRONT + .07], [b, g, FRONT + .07]); { const w = FRONT - A.hip, y = street(w, FRONT) - .13; gutter([-w, y, FRONT + .07], [w, y, FRONT + .07]); } for (const s of [-1, 1]) { const x = s * (A.eave + .07), y = A.y - S * A.eave - .13; gutter([x, y, A.z + A.eave + .15], [x, y, FRONT]); } for (const [e, s] of [[r, 1], [l, -1]]) gutter([e + s * .07, TOP - S * h - .13, -h], [e + s * .07, TOP - S * h - .13, h]);
  for (const s of [-1, 1]) { const x = s * 3.62; f.rod([x, g, FRONT + .05], [x, g - .35, FRONT - .05], .045, ZINC); f.rod([x, g - .35, FRONT - .05], [x, g - .85, 6.93], .045, ZINC); f.pipe(x, 6.93, 74, g - .85, ZINC, .045); }
  // slates between the gable's eaves and the main roof
  for (const s of [-1, 1]) { const x = s * 3.8, y = street(3.8, 6) - .12, v = [[x, main(x, 6.85) - .1, 6.85], [x, y - .02, A.z + 3.75], [x, y, 6.85]]; f.face('slates', '#4d4a4c', v, 3); f.face('slates', '#4d4a4c', [...v].reverse(), 3); }

  // what stands on the roof: windows, vents, the steel flue
  const pane = (x0, x1, z0, z1, frame = .07) => { const y = (z) => TOP - S * Math.abs(z), front = z0 > 0, lay = (i, h, mat, hex) => { const v = [[x0 + i, y(z1 - i) + h, z1 - i], [x1 - i, y(z1 - i) + h, z1 - i], [x1 - i, y(z0 + i) + h, z0 + i], [x0 + i, y(z0 + i) + h, z0 + i]]; if (mat === 'panes') f.glass(front ? v : [v[2], v[3], v[0], v[1]], 2); else f.lay(v, .11, [mat, hex], [mat, hex]); }; lay(0, .1, 'render', '#5d5f61'); lay(frame, .108, 'panes'); };
  pane(6.75, 7.6, 1.5, 2.65); pane(-5.2, -4.35, 2.1, 3.25); for (let i = 0; i < 4; i++) pane(.15 + i * .86, .95 + i * .86, -2.35, -1.05); pane(-5.2, -4.4, -4.2, -3.1);
  const vent = (x, z, r, high, hex) => f.k.round('render', hex, x, z, [[r * 1.7, roofs(x, z) - .1], [r * 1.5, roofs(x, z) + .1], [r, roofs(x, z) + .14], [r, roofs(x, z) + high], [r * 1.25, roofs(x, z) + high + .01], [r * 1.25, roofs(x, z) + high + .07], [0, roofs(x, z) + high + .1]], 12);
  vent(5.9, .55, .06, 1.05, BLACK); vent(7.75, 2.75, .075, .42, '#4a4745'); vent(-1, -1.1, .14, 2, '#c3c8ca'); f.box('slates', '#4a4d52', -1.45, -.6, roofs(-1, -1.5) - .4, roofs(-1, -.8) + .35, -1.5, -.75, 3);
}

// ---- the wood under the eaves ----
function woodwork(f) {
  const under = (z) => TOP - S * Math.abs(z) - THICK, stick = (p, q, w = .1, h = .15) => { const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), g = new THREE.BoxGeometry(w, h, d.length()), z = d.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(); f.k.add('render', g.applyMatrix4(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)).translate(a.x + d.x / 2, a.y + d.y / 2, a.z + d.z / 2), BEAM); };
  for (const [x0, x1, n] of [[4.2, 9.5, 8], [-6.9, -4.2, 4]]) for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * i / (n - 1); stick([x, under(4.9) - .07, 4.9], [x, under(7.36) - .07, 7.36]); } // rafters over the front door
  stick([4.4, under(6.8) - .24, 6.8], [9.68, under(6.8) - .24, 6.8], .14, .18); stick([-7, under(6.8) - .24, 6.8], [-4.4, under(6.8) - .24, 6.8], .14, .18); for (const x of [5.75, 8.85, -5.9]) stick([x, 77.35, 5.2], [x, under(6.7) - .33, 6.7], .13, .15); // the beam they rest on, and its braces
  for (const x of [8.75, 9.4]) { stick([x, under(1.2) - .07 - Math.max(0, x - 9.05) * .1, .5], [x, under(1.9) - .07, -1.9], .09, .13); stick([x, under(-1.9) - .07, -1.9], [x, under(-7.7) - .07, -7.7], .09, .13); } // over the side: rafters, and the ends of the beams they lie on
  for (const [z, x0] of [[-1.1, 8.05], [-4.2, 8.05], [-7.1, 5]]) stick([x0, under(z) - .23 - (z > -2 ? .45 : 0), z], [9.66, under(z) - .23 - (z > -2 ? .45 : 0), z], .16, .2);
  for (const x of [8.3, 9.45]) f.box('render', BEAM, x - .07, x + .07, 74, under(-7.1) - .3, -7.17, -7.03); f.pipe(9.62, -7.3, 74, under(-7.5) - .1, ZINC, .04);
  // terrace and balcony at the corner towards the garden
  f.box('render', PLINTH, 8.0, 9.1, 73, 74.6, -7.2, .36); f.box('render', PLINTH, 5.0, 8.1, 73, 74.6, -7.2, -5.1); f.box('render', '#c9c7c0', 5.0, 8.4, 76.9, 77.08, -7.2, -5.1);
  const rail = (p, q, y, high = .95) => { const n = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / .12), on = (t, y) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t]; for (const h of [.1, high]) f.rod(on(0, y + h), on(1, y + h), .02, STEEL); for (let i = 0; i <= n; i++) { const [x, , z] = on(i / n), r = i % 10 && i !== n ? .007 : .018; f.box('render', STEEL, x - r, x + r, y + (r > .01 ? 0 : .1), y + high, z - r, z + r); } };
  rail([9.05, .3], [9.05, -7.1], 74.6); rail([8.35, -5.2], [8.35, -7.15], 77.08); rail([8.35, -7.15], [5.1, -7.15], 77.08);
}

// ---- the drive, the seat by the door, the wall to the neighbour ----
function outside(f, ground) {
  f.k.wear.age = .3; const paving = (x0, x1, z0, z1, left = () => x0) => { const n = Math.ceil((z1 - z0) / 1.2); for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n, m = Math.ceil((x1 - x0) / 1.2), p = (z, j) => { const x = left(z) + (x1 - left(z)) * j / m; return [x, ground(x, z) + .118, z]; }; for (let j = 0; j < m; j++) f.face('darkpaving', '#fff', [p(b, j), p(b, j + 1), p(a, j + 1), p(a, j)], 2.6); } };
  const curve = (z) => (z < 7.9 ? 9.1 : 9.1 + 1.35 * Math.sin(Math.min(1, (z - 7.9) / 2.9) * Math.PI / 2)); // the edge of the flower bed
  paving(9.12, 15.55, 5.17, 11.5, curve); paving(9.12, 12.1, 1.6, 5.17, () => 9.12); paving(9.12, 12.1, -8.4, 1.6); paving(3.85, 9.1, 7.25, 7.95); paving(8.9, 9.12, 5.17, 7.25);
  const stones = (n, on, w, d, h, tones) => { for (let i = 0; i < n; i++) { const [x, z, a = 0] = on((i + .5) / n), t = .9 + f.rnd() * .2, g = new THREE.BoxGeometry(w * t, h, d * (.9 + f.rnd() * .15)).rotateY(a + (f.rnd() - .5) * .12); f.k.add('render', g.translate(x, ground(x, z) + .11 + h * .3, z), tones[Math.floor(f.rnd() * tones.length)]); } };
  stones(29, (t) => [10.95 + .25 * t, 6.9 + 3.9 * t], .13, .13, .035, ['#a29d94', '#b3aea4', '#8f8b84']); stones(18, (t) => { const z = 7.95 + 2.85 * t; return [curve(z) - .12, z, Math.atan2(curve(z + .1) - curve(z - .1), .2)]; }, .24, .19, .3, ['#6c6760', '#7c766c', '#5d5954']); stones(20, (t) => [4 + 5 * t, 8.02], .26, .2, .22, ['#6c6760', '#7c766c', '#5d5954']); stones(30, (t) => [-.2 + 10.4 * t, 10.85], .33, .2, .24, ['#6c6760', '#7c766c', '#5d5954']);
  f.box('gravel', '#e9e7e0', 9.14, 9.5, 73.5, ground(9.3, 3) + .15, .5, 5.1, 1); // white pebbles along the wall
  f.box('ashlar', '#74777f', 4.3, 8.9, 73.4, 74.17, 5.1, 7.3, 3);
  // two iron chairs and a round table
  const y = 74.17, iron = '#2c2b2c', T = [7.5, 6.45]; f.k.round('render', '#6a5340', ...T, [[0, y + .7], [.32, y + .7], [.33, y + .72], [.32, y + .74], [0, y + .74]], 20); for (let i = 0; i < 3; i++) { const a = i * 2.1, p = (r) => [T[0] + Math.cos(a) * r, T[1] + Math.sin(a) * r]; f.rod([p(.27)[0], y, p(.27)[1]], [p(.05)[0], y + .38, p(.05)[1]], .011, iron); f.rod([p(.05)[0], y + .38, p(.05)[1]], [p(.22)[0], y + .7, p(.22)[1]], .011, iron); }
  for (const s of [-1, 1]) { const x = T[0] + s * .68, z = T[1] - .1, b = x + s * .2; f.k.round('render', '#3a3a3c', x, z, [[0, y + .44], [.2, y + .44], [.21, y + .46], [.19, y + .475], [0, y + .475]], 14); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.rod([x + a * .2, y, z + c * .19], [x + a * .15, y + .45, z + c * .14], .01, iron); for (const c of [-1, 1]) f.rod([b, y + .45, z + c * .16], [b + s * .07, y + .92, z + c * .13], .01, iron); f.rod([b + s * .07, y + .92, z - .13], [b + s * .09, y + 1, z], .01, iron); f.rod([b + s * .09, y + 1, z], [b + s * .07, y + .92, z + .13], .01, iron); f.k.add('render', new THREE.CylinderGeometry(.1, .1, .015, 14).rotateZ(Math.PI / 2 - s * .15).translate(b + s * .05, y + .76, z), '#8a7a63'); }
  // the bed towards the street: soil, low leaves over it
  for (let x = -6.6; x < 10.2; x += .8) for (let z = 8.05; z < 10.7; z += .7) { const P = [[x, z + .7], [x + .8, z + .7], [x + .8, z], [x, z]].map(([x, z]) => { z = Math.min(z, 10.76); return [Math.min(x, curve(z) - .1), z]; }); if (P[0][0] < P[1][0]) f.face('bedding', '#fff', P.map(([x, z]) => [x, ground(x, z) + .125, z]), 3); }
  f.cards('blooms', Array.from({ length: 1100 }, () => { const z = 8.15 + f.rnd() * 2.5, x = -6.5 + f.rnd() * (curve(z) + 6.2); return [x, ground(x, z) + .15 + f.rnd() * .16, z, .1 + f.rnd() * .08, 3, .5 + f.rnd() * .6]; }));
  // low white wall with a stone cap beside the neighbour's drive
  f.box('render', '#e2dfd6', 15.58, 15.86, 72.8, 74.6, 5.2, 10); for (let i = 0; i < 6; i++) f.box('ashlar', '#94897d', 15.52, 15.92, 74.6, 74.67, 5.2 + i * .8, 5.99 + i * .8, 2);
  // the bush with pink flowers in the bed
  const C = [8.0, 9.9], leaves = [], flowers = []; for (let i = 0; i < 900; i++) { const a = f.rnd() * 6.28, e = Math.acos(f.rnd()), r = .82 + f.rnd() * .2, x = C[0] + Math.cos(a) * Math.sin(e) * r * 1.3, z = C[1] + Math.sin(a) * Math.sin(e) * r * .7, h = ground(...C) + .15 + Math.cos(e) * r * 1.25 + .1 * Math.sin(a * 5); leaves.push([x, h, z, .1 + f.rnd() * .07, 3, .55 + f.rnd() * .5]); if (i % 2) flowers.push([x, h, z]); } f.cards('blooms', leaves);
  for (const [x, h, z] of flowers) { const r = .03 + f.rnd() * .03, d = [x - C[0], (h - 74) * .8, z - C[1]], l = Math.hypot(...d); f.k.add('render', new THREE.IcosahedronGeometry(r, 0).scale(1, .6, 1).translate(x + d[0] / l * .07, h + d[1] / l * .07, z + d[2] / l * .07), ['#c98aa2', '#b86f8c', '#d9a9b8', '#a9607c'][Math.floor(f.rnd() * 4)]); }
}

function garage(f, ground) {
  f.k.wear.age = .3; const x0 = 12.1, x1 = 15.6, z = 5.17, top = 76.42, wall = '#d9d4c2', y0 = ground(15.2, z) + .12, high = 75.98, a = x0 + .34, b = x1 - .34;
  f.box('render', wall, x0, x1, 72.8, top, -3.87, z - .32); f.box('render', wall, x0, a, 72.8, top, z - .33, z); f.box('render', wall, b, x1, 72.8, top, z - .33, z); f.box('render', wall, a, b, high, top, z - .33, z);
  for (const [p, q] of [[x0 - .012, a + .005], [b - .005, x1 + .012]]) f.box('render', PLINTH, p, q, 72.8, y0 + .5, z - .3, z + .012); f.box('render', PLINTH, x0 - .014, x0 + .1, 72.8, 74.45, -3.88, z);
  f.box('render', '#6a7683', x0 - .05, x1 + .05, top, top + .07, -3.92, z + .05); f.box('gravel', '#9c9a94', x0 + .1, x1 - .1, top + .07, top + .08, -3.77, z - .1, 4);
  const d = z - .3, n = 14, step = (high - .05 - y0 - .03) / n; f.box('render', '#3a3a3a', a, b, y0 - .1, high, d - .01, d + .005); f.box('render', WHITE, a, a + .07, y0, high, d, d + .05); f.box('render', WHITE, b - .07, b, y0, high, d, d + .05); f.box('render', WHITE, a, b, high - .08, high, d, d + .05);
  for (let i = 0; i < n; i++) f.box('render', i % 3 ? '#ecedee' : '#e4e6e8', a + .08, b - .08, y0 + .03 + i * step, y0 + .03 + (i + 1) * step - .012, d, d + .035);
  f.box('render', '#1e1e20', 13.18, 13.32, y0 + .88, y0 + .92, d + .03, d + .09); f.box('render', '#1e1e20', 13.23, 13.27, y0 + .8, y0 + .96, d + .03, d + .06); f.box('render', '#24427c', 13.77, 13.93, y0 + 1.42, y0 + 1.64, d + .034, d + .04); f.box('render', '#dfe4ea', 13.8, 13.9, y0 + 1.5, y0 + 1.59, d + .038, d + .043);
}
