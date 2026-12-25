// The old town hall on Konrad-Adenauer-Platz (Ludwig Bopp, 1906), after Frank Vincentz' photographs on Wikimedia Commons (Bergisch Gladbach - Altes Rathaus 01 to 12).
// The survey gives its body. In front of the surveyed walls stand walls with real openings, so that windows lie in shade as they do in the thick stone.
// Frame: x along the front from the corner of the stone middle part (0) to 18.7, left wing below 0, right wing from 18.9; y up from the pavement; z out of the front.
import * as THREE from 'three';
import { CELL, ORNAMENT } from './materials/townhall.js';
import { kit, shapes } from './shapes.js';

const GREY = '#d2cec6', DRESSED = '#9f998b', PALE = '#dbd7cd', CAST = '#dedad0', WHITE = '#f1efe8', TILE = '#65453a', OAK = '#2b2622', LEAD = '#55585a', COPPER = '#5f8573', PATINA = '#454a42', IRON = '#1d2022', GREEN = '#1f5648';
const ORIGIN = [-35.4, -33.6], FRONT = [5, 17.9], UNIT = Math.hypot(...FRONT), LEFT = -2.72, MID = .66, RIGHT = 2.66; // how far out the three fronts stand

const local = (X, Z) => [((X - ORIGIN[0]) * FRONT[1] - (Z - ORIGIN[1]) * FRONT[0]) / UNIT, ((X - ORIGIN[0]) * FRONT[0] + (Z - ORIGIN[1]) * FRONT[1]) / UNIT];
const near = (x, z, X, Z) => Math.hypot(x - X, z - Z) < 1.5;
export const RATHAUS = (x, z) => ({ roof: TILE, scale: near(x, z, -35, -51.9) ? 3 : 4, ...(near(x, z, -35, -51.9) ? { cloth: 'rubble', wall: GREY, lower: (X, Z) => { const [a, c] = local(X, Z); return c > -.6 ? 12.2 : a > 6 && a < 14 && c > -10 && c < -7 ? 22.4 : 99; } } : { cloth: 'roughcast', wall: CAST, lower: near(x, z, -35.6, -34.1) ? (X, Z) => { const [a, c] = local(X, Z); return a > -3.05 && c > -2.3 ? 7.4 : 99; } : undefined }) });

// One stretch of front: a kit with its own frame, into which walls, windows and flowers are set.
export function builder(world, origin, front, foot = 86) { const base = kit(world, origin, front, foot); return tools(base, base.add); }
const AGED = new Set(['rubble', 'roughcast', 'render', 'tiles', 'slates', 'ashlar']);
const CUT = new Set([DRESSED, '#a5a093', '#a19c90', '#a7a296', '#aaa497', '#a6a093', '#a39d90', '#88826f', '#77726a', '#726d62', '#564f45', '#aca698', '#a19c90', '#959082', '#c8bfa9']); // colours of cut stone // these surfaces know how the weather treated them (materials/weather.js)
function tools(base, put) {
  const wear = base.wear ??= { age: .75, under: 99 }, add = (mat, g, hex, scale = 4) => { if (mat === 'render' && CUT.has(hex)) mat = 'ashlar'; // under: the height of the ledge above, from which rain runs down
    g = g.index ? g.toNonIndexed() : g; if (AGED.has(mat)) { const p = g.attributes.position, l = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { l[i * 2] = 1 + wear.age; l[i * 2 + 1] = wear.under < 99 ? Math.max(0, wear.under - p.getY(i)) : 99; } g.setAttribute('old', new THREE.BufferAttribute(l, 2)); } put(mat, g, hex, scale);
  }, k = { ...base, ...shapes(add), add }; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, tile = (name) => { const n = ORNAMENT[name]; return [n % CELL, Math.floor(n / CELL)]; };
  const outline = ({ x, y, w, h, rise = 0 }, less = 0, S = THREE.Shape) => { // an opening: straight, or with an arch that rises so far; less: smaller by that on every side
    const s = new S(), r = w / 2 - less, up = rise && Math.max(.05, rise - less); y += less; h -= 2 * less; const foot = y + h - up; s.moveTo(x - r, y); s.lineTo(x + r, y); s.lineTo(x + r, foot);
    if (up) for (let i = 1; i < 14; i++) { const a = i * Math.PI / 14; s.lineTo(x + Math.cos(a) * r, foot + Math.sin(a) * up); } s.lineTo(x - r, foot); s.closePath(); return s;
  };
  const oval = (x, y, a, b, S = THREE.Path) => { const s = new S(); for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; s[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * a, y + Math.sin(t) * b); } s.closePath(); return s; };
  const slab = (mat, hex, shape, z0, z1, scale = 4) => k.add(mat, new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, steps: 1 }).translate(0, 0, z0), hex, scale);
  const plate = (points) => { const s = new THREE.Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const wall = (mat, hex, points, holes, z0, z1, scale) => { const s = plate(points); for (const h of holes) s.holes.push(h.oval ? oval(h.x, h.y, h.w / 2, h.h / 2) : outline(h, 0, THREE.Path)); slab(mat, hex, s, z0, z1, scale); };
  const lay = (g, [u0, v0, u1, v1], x0, y0, w, h) => { const p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, u0 + (p.getX(i) - x0) / w * (u1 - u0), v0 + (p.getY(i) - y0) / h * (v1 - v0)); return g; };
  const picture = (name, x, y, w, h, z, { turn = 0, part = [0, 0, 1, 1], hex = '#fff', shape, tilt = 0 } = {}) => { // an ornament, y: its lower edge; part: which share of the picture
    const [c, r] = tile(name), e = .002, box = [(c + part[0]) / CELL + e, 1 - (r + 1 - part[1]) / CELL + e, (c + part[2]) / CELL - e, 1 - (r + 1 - part[3]) / CELL - e], g = shape ? new THREE.ShapeGeometry(shape) : new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
    k.add('ornaments', shape ? lay(g, box, x - w / 2, y, w, h).translate(0, 0, z) : lay(g, box, -w / 2, 0, w, h).rotateX(tilt).rotateY(turn).translate(x, y, z), hex, 0);
  };
  const bar = (x0, x1, y0, y1, z, hex = WHITE, thick = .05) => k.box('render', hex, x0, x1, y0, y1, z, z + thick);
  // A window in an opening of wall(): lights: number of casements side by side; panes: [columns, rows] in each; transom: height of the crossbar as a share; kind: which glass.
  const glaze = (o, z, { lights = 2, panes = [1, 3], transom, kind, hex = WHITE, frame = .07 } = {}) => {
    const { x, y, w, h, rise = 0 } = o, r = w / 2, foot = y + h - rise, top = (X) => (rise ? foot + rise * Math.sqrt(Math.max(0, 1 - ((X - x) / r) ** 2)) : y + h), half = (Y) => (Y > foot && rise ? r * Math.sqrt(Math.max(0, 1 - ((Y - foot) / rise) ** 2)) : r), g = kind ?? [0, 0, 1, 1, 3, 0, 1][Math.floor(rnd() * 7)];
    const shape = o.oval ? oval(x, y, w / 2, h / 2, THREE.Shape) : outline(o), t = .97 + rnd() * .06; k.add('panes', lay(new THREE.ShapeGeometry(shape), [g / 4 + .004, .01, g / 4 + .246, .99], x - r, o.oval ? y - h / 2 : y, w, h).translate(0, 0, z), new THREE.Color(t, t, t), 0);
    const ring = o.oval ? oval(x, y, w / 2, h / 2, THREE.Shape) : outline(o); ring.holes.push(o.oval ? oval(x, y, w / 2 - frame, h / 2 - frame) : outline(o, frame, THREE.Path)); slab('render', hex, ring, z, z + .08);
    if (o.oval) { bar(x - .035, x + .035, y - h / 2, y + h / 2, z, hex); return; }
    for (let i = 1; i < lights; i++) { const X = x - r + w * i / lights; bar(X - .05, X + .05, y, top(X), z, hex, .09); }
    if (transom) { const Y = y + h * transom, a = half(Y); bar(x - a, x + a, Y - .05, Y + .05, z, hex, .1); }
    for (let i = 0; i < lights; i++) for (let c = 1; c < panes[0]; c++) { const X = x - r + w * (i + c / panes[0]) / lights; bar(X - .014, X + .014, y, top(X), z, hex, .035); }
    for (let j = 1; j < panes[1]; j++) { const Y = y + h * j / panes[1], a = half(Y); if (transom && Math.abs(Y - y - h * transom) < .09) continue; bar(x - a, x + a, Y - .014, Y + .014, z, hex, .035); }
  };
  // Geraniums in a box under a window: cards all round a long bolster, that hang down unevenly in front.
  const flowers = (x, y, w, z, { deep = .3, fall = .62 } = {}) => {
    k.box('render', '#2f3a22', x - w / 2 + .08, x + w / 2 - .08, y - .24, y + .02, z, z + .24); const n = Math.round(w * 58), p = [], q = [], N = [], c = [], sway = rnd() * 9;
    for (let i = 0; i < n; i++) {
      const t = (i + rnd()) / n, a = -.5 + rnd() * 2.7, end = Math.min(1, Math.min(t, 1 - t) * 7 + .45), hang = fall * (.72 + .28 * Math.sin(t * w * 3.1 + sway) + .1 * Math.sin(t * w * 8.3)), r = (.72 + .32 * rnd()) * end, cx = x - w / 2 + t * w, dz = Math.cos(a - .4) * r, dy = Math.sin(a - .4) * r, C = [cx, y - .1 + dy * (dy > 0 ? .3 : hang), z + .1 + Math.max(0, dz) * deep];
      const m = new THREE.Vector3((rnd() - .5) * .9, .35 + dy * .6, .9).normalize(), s = .13 + rnd() * .1, turn = rnd() * 6.3, side = new THREE.Vector3(Math.cos(turn), Math.sin(turn), 0).cross(m).normalize(), up = new THREE.Vector3().crossVectors(m, side), leaf = dy < -.2 ? rnd() < .26 : rnd() < .13, f = leaf ? 3 : Math.floor(rnd() * 3), u = f % 2 / 2 + .004, v = 1 - (f >> 1) / 2 - .496, light = (.62 + .38 * Math.min(1, .55 + dy * .3 + dz * .5)) * (.82 + rnd() * .3);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(C[0] + (side.x * i + up.x * j) * s, C[1] + (side.y * i + up.y * j) * s, C[2] + (side.z * i + up.z * j) * s + rnd() * .004); q.push(u + (i + 1) / 2 * .492, v + (j + 1) / 2 * .492); N.push(m.x * .5, .45, .85); c.push(light, light, light); }
    }
    const g = new THREE.BufferGeometry(); for (const [name, l, d] of [['position', p, 3], ['normal', N, 3], ['uv', q, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(l, d)); g.normalizeNormals(); k.add('blooms', g, '#fff', 0); g.attributes.color.array.set(c);
  };
  const pipe = (x, z, y0, y1, hex = '#2e2f2d', r = .055) => { k.round('render', hex, x, z, [[r, y0], [r, y1]], 8); for (let y = y0 + 1.2; y < y1; y += 2.6) k.round('render', hex, x, z, [[r + .018, y], [r + .018, y + .07]], 8); };
  return { ...k, k, within: (add) => tools(base, add), rnd, outline, slab, plate, wall, picture, bar, glaze, flowers, pipe };
}

const rect = (x, y, w, h) => ({ x, y, w, h }), arch = (x, y, w, h, rise = w / 2) => ({ x, y, w, h, rise });

export function rathaus(world) {
  const b = builder(world, ORIGIN, FRONT); middle(b); gables(b); left(b); bay(b); right(b); passage(b); roofs(b);
  for (const x of [1.3, 14.2, 20.9, 27.9]) { b.k.round('render', '#a9adae', x, 3.7, [[.06, -.2], [.05, 5], [.035, 10.4], [.07, 10.42], [.07, 10.52], [0, 10.56]], 8); b.k.post(x, 3.7, .1); } // flagpoles
  const west = builder(world, [ORIGIN[0] - (13.74 * FRONT[1] + 16.4 * FRONT[0]) / UNIT, ORIGIN[1] + (13.74 * FRONT[0] - 16.4 * FRONT[1]) / UNIT], [-FRONT[1], FRONT[0]]); // the side towards the hill; no photograph shows it
  west.box('rubble', PALE, 0, 13.3, -.4, 1.2, -.05, .1, 3); for (const x of [2, 5, 8, 11]) for (const [y, h] of [[2, 1.5], [5.2, 1.9], [8.8, 1.9]]) { const o = rect(x, y, 1.35, h); west.glaze(o, .02, { panes: [2, 3], transom: .68 }); west.box('render', DRESSED, x - .82, x + .82, y - .14, y, .02, .16); }
  return [b.k, west.k];
}

function middle(b) { // the stone front
  const { box, wall, glaze, flowers, picture, k } = b, Z = MID, G = .3, tall = [2.7, 7.1, 11.5, 15.9].map((x) => arch(x, 7.55, 2.1, 3.6, .95)), twins = [2.07, 3.33, 15.27, 16.53].map((x) => arch(x, 3.45, 1.04, 1.6)), beside = [5.75, 12.85].map((x) => rect(x, 2.95, 1.7, 1.5)), ovals = [5.75, 12.85].map((x) => ({ ...rect(x, 5.15, 1.02, .56), oval: true })), low = [2.03, 3.37, 15.23, 16.57].map((x) => rect(x, .42, 1, 1.15)), door = arch(9.3, 1.2, 2.1, 3.25), vents = [5.2, 13.4];
  k.wear.under = 7.05; wall('rubble', GREY, [[-.05, -.6], [18.95, -.6], [18.95, 7.05], [-.05, 7.05]], [...twins, ...beside, ...ovals, ...low, door], .05, Z, 3); k.wear.under = 11.7; wall('rubble', GREY, [[-.05, 7.05], [18.95, 7.05], [18.95, 12], [-.05, 12]], tall, .05, Z, 3); k.wear.under = 99;
  box('rubble', PALE, -.05, 6.9, -.5, .36, Z, Z + .07, 3); box('rubble', PALE, 11.7, 18.95, -.5, .36, Z, Z + .07, 3);
  for (const o of tall) { glaze(o, G - .06, { lights: 3, panes: [1, 1], transom: .24, kind: 2, frame: .09 }); flowers(o.x, 7.62, 2.35, Z - .08); }
  for (const o of twins) { glaze(o, G, { panes: [2, 4], transom: .62, frame: .06 }); flowers(o.x, 3.5, 1.24, Z - .06); }
  for (const o of beside) { glaze(o, G, { lights: 3, panes: [1, 1], kind: 2 }); picture('lattice', o.x, 2.92, 1.86, 1.95, Z + .17); for (const s of [-1, 1]) picture('lattice', o.x + s * .93, 2.92, .3, 1.95, Z + .02, { turn: Math.PI / 2, part: [0, 0, .2, 1] });
    box('render', DRESSED, o.x - 1.08, o.x + 1.08, 2.72, 2.9, Z - .05, Z + .26); box('render', DRESSED, o.x - 1.02, o.x + 1.02, 2.62, 2.72, Z - .05, Z + .2); for (const s of [-1, 1]) { box('render', DRESSED, o.x + s * .86 - .1, o.x + s * .86 + .1, 2.05, 2.64, Z - .05, Z + .15); box('render', DRESSED, o.x + s * .86 - .08, o.x + s * .86 + .08, 1.2, 2.07, Z - .05, Z + .08); } box('render', DRESSED, o.x - .9, o.x + .9, 1.2, 2.64, Z - .1, Z + .03); picture('rosette', o.x, 2, .42, .42, Z + .045); }
  for (const o of ovals) glaze(o, G + .05, { kind: 2 });
  for (const o of low) { glaze(o, G, { lights: 1, panes: [1, 1], kind: 0 }); picture('cellar', o.x, o.y, o.w, o.h, G + .03); picture('bars', o.x, o.y, o.w, o.h, Z - .04); }
  for (const x of vents) { box('render', DRESSED, x - .42, x + .42, 6.42, 6.66, Z - .02, Z + .02); box('render', IRON, x - .37, x + .37, 6.46, 6.62, Z, Z + .025); }
  box('render', DRESSED, -.05, 18.95, 7.12, 7.24, Z - .1, Z + .2); box('render', DRESSED, -.05, 18.95, 7.0, 7.12, Z - .1, Z + .1); // the ledge below the hall
  box('render', DRESSED, -.1, 19, 11.62, 11.84, Z - .1, Z + .16); box('render', '#726d62', -.15, 19.05, 11.84, 12.02, Z - .1, Z + .32); box('render', '#564f45', -.2, 19.1, 12.02, 12.2, -.2, Z + .46);
  // the portal
  const P = Z + .14, C = 9.3; wall('render', DRESSED, [[C - 2.08, -.2], [C + 2.08, -.2], [C + 2.08, 4.96], [C - 2.08, 4.96]], [door], .1, P); picture('door', C, 1.2, 2.1, 3.25, G, { shape: b.outline(door) });
  for (let i = 0; i < 11; i++) { const a = (i + .5) * Math.PI / 11; if (i % 2 === 0) picture('rosette', C + Math.cos(a) * 1.22, 3.4 + Math.sin(a) * 1.22 - .12, .24, .24, P + .012); }
  for (let i = 0; i < 2; i++) { const s = new THREE.Shape(), r = [1.05, 1.36][i]; for (let j = 0; j <= 18; j++) { const a = j * Math.PI / 18; s[j ? 'lineTo' : 'moveTo'](C + Math.cos(a) * (r + .06), 3.4 + Math.sin(a) * (r + .06)); } for (let j = 18; j >= 0; j--) { const a = j * Math.PI / 18; s.lineTo(C + Math.cos(a) * r, 3.4 + Math.sin(a) * r); } s.closePath(); b.slab('render', '#aaa497', s, P - .02, P + .07); }
  for (const s of [-1, 1]) { const x = C + s * 1.72; box('render', DRESSED, x - .24, x + .24, .4, 3.35, P, P + .24); box('render', '#aaa497', x - .3, x + .3, 3.35, 3.5, P, P + .32); box('render', '#aaa497', x - .29, x + .29, .4, 1.3, P, P + .3); k.round('render', '#a6a093', x, P + .16, [[.13, 3.5], [.1, 3.58], [.095, 4.6], [.12, 4.64], [.1, 4.68], [.16, 4.86], [.16, 4.9]], 12); box('render', DRESSED, x - .2, x + .2, 4.88, 4.98, P, P + .33); picture('rosette', x, 2, .34, .34, P + .245); box('render', DRESSED, C + s * 1.3 - .16, C + s * 1.3 + .16, 3.3, 3.42, P - .1, P + .1); }
  box('render', '#a39d90', C - 2.12, C + 2.12, 4.96, 5.12, .4, P + .26); box('render', '#88826f', C - 2.3, C + 2.3, 5.12, 5.24, .4, P + .5); box('render', '#a39d90', C - 2.22, C + 2.22, 5.05, 5.12, .4, P + .38);
  box('render', DRESSED, C - .74, C + .74, 5.24, 6.3, .5, P + .06); picture('tablet', C, 5.3, .96, .94, P + .075); for (const s of [-1, 1]) { box('render', '#aaa497', C + s * .62 - .12, C + s * .62 + .12, 5.24, 6.3, P, P + .14); picture('lion', C + s * 1.28, 5.22, 1.12, 1.16, P + .13, { part: s > 0 ? [1, 0, 0, 1] : [0, 0, 1, 1] }); k.round('render', DRESSED, C + s * 2, P + .12, [[.13, 5.24], [.07, 5.32], [.17, 5.48], [.19, 5.62], [.09, 5.74], [.06, 5.86], [0, 5.92]], 12); }
  box('render', '#88826f', C - .82, C + .82, 6.3, 6.4, .5, P + .24); picture('shell', C, 6.4, 1.5, .6, P + .15, { shape: b.plate([[C - .75, 6.4], [C + .75, 6.4], [C, 6.98]]) }); k.gable('render', DRESSED, C - .8, C + .8, 6.4, 7, .55, P + .12); for (const s of [-1, 1]) k.round('render', DRESSED, C + s * .72, P + .06, [[.09, 6.4], [.11, 6.52], [.06, 6.62], [.09, 6.72], [0, 6.82]], 8);
  k.round('render', '#3a3c3b', C, P + .75, [[.03, 6.3], [.03, 5.3], [.09, 5.26], [.17, 5.02], [.19, 4.98]], 6); k.round('render', '#8b8a78', C, P + .75, [[.17, 4.98], [.14, 4.5], [.05, 4.42], [0, 4.4]], 6); box('render', '#3a3c3b', C - .02, C + .02, 6.24, 6.29, P, P + .77); // the lantern
  // stairs up from both sides to the landing, with their railing
  const F = Z + 1.75; box('render', '#a19c90', C - 2.2, C + 2.2, -.4, 1.2, Z, F); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const a = C + s * (2.2 + i * .3), c = C + s * (2.5 + i * .3); box('render', i % 2 ? '#a19c90' : '#a7a296', Math.min(a, c), Math.max(a, c), -.4, 1.03 - i * .16, Z, F); }
  const rail = (x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; box('render', IRON, x - .011, x + .011, y + .06, y + 1, F - .07, F - .048); } for (const h of [.1, 1]) { const g = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + .02, .035, .045).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2 + h, F - .06); k.add('render', g, IRON); } };
  rail(C - 2.2, 1.2, C - .5, 1.2, 12); rail(C + .5, 1.2, C + 2.2, 1.2, 12); picture('gate', C, 1.26, 1, .98, F - .06, { part: [0, .1, 1, 1] }); for (const s of [-1, 1]) { rail(C + s * 2.2, 1.2, C + s * 4.3, .06, 12); picture('gate', C + s * 1.9, 1.26, .5, .95, F - .055, { part: [.5, .1, 1, 1] }); for (const [x, y] of [[.5, 1.2], [2.2, 1.2], [4.3, 0]]) { k.round('render', IRON, C + s * x, F - .06, [[.028, y], [.028, y + 1.08], [.055, y + 1.12], [.05, y + 1.18], [0, y + 1.21]], 8); } }
  for (let x = -4.2; x < 4.3; x += .4) for (const z of [Z + .5, F - .25]) k.post(C + x, z, .26);
}

function gables(b) { // two stepped gables with blind arcades, the turrets at the corners and the niche between
  const { box, wall, picture, k, plate, slab } = b, Z = MID, y0 = 12.2;
  for (const [a, c, sign] of [[.35, 9.05, 'clock'], [9.65, 18.35, 'arms']]) {
    const m = (a + c) / 2, half = (c - a) / 2, top = 19.1, at = (x) => top - Math.abs(x - m) / half * (top - y0); // the slope over x
    slab('rubble', GREY, plate([[a, y0], [c, y0], [m, top]]), Z - .42, Z - .06, 3);
    // dressed stone in front of it, open where the arcades are
    const holes = [], arc = (x, w, foot, h) => holes.push(arch(x, foot, w, h)); for (const s of [-1, 1]) { for (const [d, w, h] of [[.62, .62, 3.3], [1.28, .62, 3.3], [1.94, .62, 3.3]]) arc(m + s * d, w, y0 + .02, h); for (const [d, h] of [[2.92, 1.95], [3.48, 1.15]]) arc(m + s * d, .5, y0 + .02, h); for (const [d, w, h] of [[.5, .5, 1.62], [1.05, .46, .8]]) arc(m + s * d, w, 16.42, h); }
    wall('render', DRESSED, [[a, y0], [c, y0], [m, top]], holes, Z - .1, Z);
    for (const s of [-1, 1]) { box('render', '#a5a093', m + s * 2.42 - .2, m + s * 2.42 + .2, y0, 17.1, Z - .1, Z + .12); k.round('render', '#a5a093', m + s * 2.42, Z - .02, [[.26, 17.1], [.24, 17.2], [.16, 17.3], [.16, 17.46], [.2, 17.52], [0, 17.75]], 8);
      const l = Math.hypot(half, top - y0), g = new THREE.BoxGeometry(l + .1, .16, .7).translate(0, .08, 0).rotateZ(-s * Math.atan2(top - y0, half)).translate(m + s * half / 2, (y0 + top) / 2, Z - .22); k.add('render', g, '#77726a');
      const x = m + s * 3.3; box('render', DRESSED, x - .17, x + .17, 12.72, 13.1, Z - .1, Z - .02); box('render', '#101213', x - .1, x + .1, 12.78, 13.04, Z - .05, Z - .01); }
    box('render', '#a5a093', m - .15, m + .15, y0, 18.6, Z - .1, Z + .06); box('render', '#77726a', m - 2.62, m + 2.62, 16.1, 16.32, Z - .1, Z + .2); k.round('render', '#a5a093', m, Z - .1, [[.2, 18.95], [.2, 19.3], [.28, 19.36], [.2, 19.44], [.1, 19.7], [0, 19.85]], 8);
    box('render', '#22261f', m - 1.24, m + 1.24, 12.34, 14.82, Z, Z + .22); picture(sign, m, 12.38, 2.4, 2.4, Z + .235); k.face('render', LEAD, [[m - 1.36, 14.8, Z + .5], [m + 1.36, 14.8, Z + .5], [m + 1.36, 15.02, Z], [m - 1.36, 15.02, Z]]); k.face('render', '#1b1c1a', [[m + 1.36, 14.79, Z + .5], [m - 1.36, 14.79, Z + .5], [m - 1.36, 14.82, Z], [m + 1.36, 14.82, Z]]);
  }
  const C = 9.35; wall('render', DRESSED, [[C - .95, y0], [C + .95, y0], [C + .95, 14.5], [C - .95, 14.5]], [arch(C, 12.75, .78, 1.15)], Z - .4, Z + .06); box('rubble', '#8f8979', C - .5, C + .5, 12.6, 14, Z - .5, Z - .3, 3); box('render', '#77726a', C - 1.08, C + 1.08, 14.5, 14.66, Z - .5, Z + .2); for (const s of [-1, 1]) box('render', '#a5a093', C + s * .78 - .15, C + s * .78 + .15, y0, 14.5, Z, Z + .14); k.round('render', DRESSED, C, Z + .1, [[0, 12.4], [.16, 12.6], [.18, 12.72]], 8);
  const hood = new THREE.Shape(); hood.moveTo(C - 1.25, 14.66); hood.quadraticCurveTo(C, 15.95, C + 1.25, 14.66); hood.closePath(); slab('render', '#cfcabd', hood, Z - 1.2, Z - .5); const cap = new THREE.Shape(); cap.moveTo(C - 1.45, 14.62); cap.quadraticCurveTo(C, 16.2, C + 1.45, 14.62); cap.lineTo(C + 1.25, 14.62); cap.quadraticCurveTo(C, 15.95, C - 1.25, 14.62); cap.closePath(); slab('render', '#5b4a3c', cap, Z - 3.4, Z - .3);
  for (const x of [-.02, 18.92]) { const S = '#aca698', R = (l, hex = S, m = 'render') => k.round(m, hex, x, Z - .05, l, 8); R([[0, 9.7], [.14, 9.82], [.3, 10.1], [.34, 10.2], [.34, 10.28], [.62, 10.75], [.68, 10.84], [.68, 10.92], [.96, 11.35], [1.02, 11.44], [1.02, 11.6]]); R([[.97, 11.6], [.97, 13.55]]); R([[1.02, 13.55], [1.1, 13.62], [1.1, 13.74], [.97, 13.8], [.97, 15.4]]); R([[1.02, 15.4], [1.12, 15.48], [1.12, 15.56]]); R([[1, 11.84], [1.24, 11.9], [1.26, 12.12], [1, 12.2]], '#726d62');
    R([[1.3, 15.5], [1.32, 15.58], [1.1, 15.86], [.82, 16.06], [.5, 16.25], [.27, 16.6], [.13, 17.1], [.06, 17.55], [.05, 17.7]], '#4b4a47'); k.round('render', '#33352f', x, Z - .05, [[0, 17.66], [.11, 17.74], [.13, 17.84], [.09, 17.95], [0, 18]], 10);
    for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; if (Math.cos(a) < -.2) continue; const p = (d, r = .925) => [x + Math.sin(a) * r + Math.cos(a) * d, Z - .05 + Math.cos(a) * r - Math.sin(a) * d], put = (mat, w, h, y, r, hex) => { const g = new THREE.BoxGeometry(w, h, .05).translate(0, y + h / 2, r).rotateY(a).translate(x, 0, Z - .05); k.add(mat, g, hex); }; put('render', .5, 1.06, 14.06, .9, WHITE); put('render', .4, .94, 14.12, .905, '#22292c'); put('render', .035, 1, 14.08, .915, WHITE); for (const y of [14.42, 14.72]) put('render', .44, .03, y, .915, WHITE); put('render', .62, .08, 13.96, .92, S); } }
}

function left(b) { // the white wing with the sundial
  const { box, wall, glaze, flowers, picture, k } = b, Z = LEFT, G = Z - .24, X = -8.4, x0 = -13.95, x1 = -3.12, top = [[-11.62, 1.02], [-10.32, 1.02], [-6.48, 1.02], [-5.18, 1.02], [-3.95, 1.02]].map(([x, w]) => rect(x, 11.35, w, 1.45)), mid = [-11.85, -10.2, -6.6, -4.55].map((x) => rect(x, 7.8, 1.42, 2.15)), low = [-11.05, -5.55].map((x) => rect(x, 4, 3, 1.6));
  const well = low.map((o) => rect(o.x, 1.25, 3, 2.75)); // under each wide window the wall steps back, down to the cellar windows
  k.wear.under = 13.15; wall('roughcast', CAST, [[x0, 1.2], [x1, 1.2], [x1, 13.15], [x0, 13.15]], [...top, ...mid, ...low.map((o) => rect(o.x, 1.25, 3, o.y + o.h - 1.25))], Z - .38, Z); k.wear.under = 99;
  box('rubble', PALE, x0 - .06, x1, -.6, 1.22, Z - .4, Z + .07, 3); box('render', '#b7ae9b', x0 - .04, x1, 1.2, 1.26, Z - .3, Z + .05);
  for (const o of top) { glaze(o, G, { panes: [2, 3], frame: .055 }); if (o.x !== top[1].x) flowers(o.x, 11.4, 1.2, Z - .06, { fall: .5 }); } flowers(top[1].x, 11.4, 1.1, Z - .06, { fall: .5 });
  for (const o of mid) { glaze(o, G, { panes: [2, 4], transom: .7 }); flowers(o.x, 7.85, 1.62, Z - .06); }
  low.forEach((o, i) => { glaze(o, G, { lights: 4, panes: [2, 3], frame: .06 }); flowers(o.x, 4.08, 3.2, Z - .05, { fall: .75, deep: .36 });
    const w = well[i]; wall('roughcast', '#dfdcd3', [[w.x - 1.5, 1.25], [w.x + 1.5, 1.25], [w.x + 1.5, 4], [w.x - 1.5, 4]], [-.72, .72].map((d) => rect(w.x + d, 1.35, .95, 1.05)), Z - .36, Z - .2); box('render', '#cfcabf', w.x - 1.5, w.x + 1.5, 3.9, 4.02, Z - .3, Z + .04); for (const d of [-.72, .72]) picture('cellar', w.x + d, 1.35, .95, 1.05, Z - .3);
    picture('scrolls', w.x, 1.26, 2.96, 1.35, Z - .03); for (const s of [-1, 1]) box('render', '#dcd9d0', w.x + s * 1.58 - .07, w.x + s * 1.58 + .07, 1.26, 5.7, Z - .1, Z + .045); });
  picture('shield', -8.3, 2.55, .98, 1.16, Z + .075); b.slab('render', DRESSED, b.plate([[-8.79, 2.98], [-8.68, 2.76], [-8.3, 2.57], [-7.92, 2.76], [-7.81, 2.98], [-7.81, 3.69], [-8.79, 3.69]]), Z - .05, Z + .07);
  // the sundial: wide and arched above, narrow between the windows below, under a curved hood
  const s = new THREE.Shape(); s.moveTo(X - .98, 7.7); s.lineTo(X + .98, 7.7); s.lineTo(X + .98, 10.05); s.lineTo(X + 1.28, 10.05); s.lineTo(X + 1.28, 12); s.quadraticCurveTo(X + 1.1, 12.8, X, 12.88); s.quadraticCurveTo(X - 1.1, 12.8, X - 1.28, 12); s.lineTo(X - 1.28, 10.05); s.lineTo(X - .98, 10.05); s.closePath(); picture('sundial', X, 7.7, 2.56, 5.2, Z + .03, { shape: s }); k.add('render', new THREE.CylinderGeometry(.02, .02, .8, 6).rotateX(1.1).translate(X, 9.9, Z + .36), IRON);
  const cap = new THREE.Shape(); cap.moveTo(X - 1.62, 11.9); cap.lineTo(X - 1.5, 12.35); cap.quadraticCurveTo(X - .95, 13.12, X, 13.14); cap.quadraticCurveTo(X + .95, 13.12, X + 1.5, 12.35); cap.lineTo(X + 1.62, 11.9); cap.lineTo(X + 1.42, 11.95); cap.quadraticCurveTo(X + 1.2, 12.86, X, 12.92); cap.quadraticCurveTo(X - 1.2, 12.86, X - 1.42, 11.95); cap.closePath(); b.slab('render', '#3a332d', cap, Z - .1, Z + .62);
  b.pipe(-3.32, Z + .12, .1, 13); box('render', '#d9d6cc', x0, x1, 13.02, 13.16, Z - .3, Z + .12);
}

function bay(b) { // the bay of the Ratskeller in the corner between the wing and the stone front, with a balcony on top
  const { k } = b, P = [[-3.2, -2.75], [-3.05, -.55], [-1.55, 1.35], [.62, 1.35], [.95, .6]], H = 7.55;
  P.slice(1).forEach((q, i) => { // each side is a small front of its own
    const p = P[i], w = Math.hypot(q[0] - p[0], q[1] - p[1]), t = -Math.atan2(q[1] - p[1], q[0] - p[0]), a = new THREE.Matrix4().makeRotationY(t).setPosition(p[0], 0, p[1]), l = sub(b, a), c = w / 2, on = i === 1 || i === 2, win = rect(c, 4.6, i === 1 ? 1.15 : 1.25, 1.75), down = i === 1 ? arch(c + .1, -.1, 1.12, 2.55, .75) : i === 2 ? arch(c, 1.35, .85, .95, .42) : null;
    k.wear.under = 7.25; l.wall('rubble', GREY, [[0, -.5], [w, -.5], [w, H], [0, H]], [...(on ? [win] : []), ...(down ? [down] : [])], -.4, 0, 3); k.wear.under = 99;
    if (on) { l.glaze(win, -.24, { panes: [2, 4], transom: .7 }); l.flowers(c, 4.62, win.w + .22, -.08); }
    if (i === 1) { l.picture('door', c + .1, -.1, 1.12, 2.55, -.22, { shape: l.outline(down), part: [.04, 0, .46, .6], hex: '#9a9a96' }); for (const y of [.4, 1.05, 1.6]) l.box('render', IRON, c - .36, c + .5, y, y + .06, -.22, -.19); }
    if (i === 2) { l.glaze(down, -.24, { panes: [2, 3], kind: 0 }); l.picture('letters', c - .3, 2.98, 1.7, 1.7, .34, { part: [0, 0, 1, 1] }); }
    // the copper skirt over the door, the slab of the balcony, and its balusters
    if (i) { l.face('render', PATINA, [[-.32, 3, .62], [w + .32, 3, .62], [w, 3.62, 0], [0, 3.62, 0]]); for (let x = -.2; x < w + .3; x += .42) l.face('render', '#555c50', [[x - .012, 3.01, .632], [x + .012, 3.01, .632], [x + .012, 3.63, .012], [x - .012, 3.63, .012]]); l.box('render', '#2f3631', -.3, w + .3, 2.9, 3.01, .5, .64); l.face('render', '#3a332c', [[w + .3, 2.92, .6], [-.3, 2.92, .6], [0, 2.92, 0], [w, 2.92, 0]]); }
    l.box('render', '#959082', -.08, w + .08, 7.2, 7.4, -.3, .1); l.box('render', '#88826f', -.16, w + .16, 7.4, 7.6, -.4, .24); l.box('render', '#aca698', -.1, w + .1, 8.5, 8.68, -.12, .2); l.box('render', '#aca698', -.06, w + .06, 7.6, 7.72, -.06, .16);
    const n = Math.round(w / .27); for (let j = 0; j < n; j++) l.round('render', '#aaa497', (j + .5) * w / n, .05, [[.075, 7.7], [.05, 7.78], [.085, 7.98], [.075, 8.1], [.04, 8.3], [.07, 8.46], [.07, 8.52]], 7); for (const x of [0, w]) l.box('render', '#aaa497', x - .11, x + .11, 7.6, 8.6, -.08, .18);
    if (on) l.flowers(c, 8.62, w - .1, .02, { fall: .5 });
  });
  k.add('render', new THREE.ShapeGeometry(b.plate(P.concat([[-.1, -.6]]))).rotateX(Math.PI / 2).translate(0, 7.58, 0), '#8f8a7c');
  const D = arch(-1.55, 7.6, 1.05, 2.45, .5), O = rect(-1.55, 11.1, 1.1, 1.2), Z = -1.78; k.wear.under = 13.15; b.wall('roughcast', CAST, [[-3.15, 7.4], [.1, 7.4], [.1, 13.15], [-3.15, 13.15]], [D, O], -2.08, Z); k.wear.under = 99; // the wall behind the balcony
  b.glaze(D, Z - .24, { panes: [2, 5], transom: .72 }); b.glaze(O, Z - .24, { panes: [2, 3] }); b.flowers(-1.55, 11.15, 1.25, Z - .06, { fall: .45 }); k.box('render', '#c9c6bc', -2.25, -.85, 10.12, 10.24, Z - .05, Z + .14); k.box('render', '#d0cdc3', -3.15, .1, 13.02, 13.16, Z - .3, Z + .1);
  b.pipe(1.05, MID + .1, .1, 11.6); for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]]; for (let t = .1; t < 1; t += .2) k.post(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, .3); }
}

// The same tools in a turned frame: x along one side of the bay, z out of it.
function sub(b, matrix) {
  const add = (mat, g, hex, scale = 4) => { // the pattern follows the side before it is turned
    if (scale) { const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, q = n.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(q.getX(i)), ay = Math.abs(q.getY(i)); u[i * 2] = (ax > .7 ? p.getZ(i) : p.getX(i)) / scale; u[i * 2 + 1] = (ay > .7 ? p.getZ(i) : p.getY(i)) / scale; } n.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g = n; }
    b.k.add(mat, g.applyMatrix4(matrix), hex, 0);
  };
  return b.within(add);
}

function right(b) { // the timbered wing
  const { box, wall, glaze, flowers, picture, k } = b, Z = RIGHT, G = Z - .24, x0 = 18.95, x1 = 28.25, big = [21.55, 25.95].map((x) => arch(x, 2.15, 2.25, 2.15, 1.12));
  k.wear.under = 5.05; wall('roughcast', CAST, [[x0, 1.45], [x1, 1.45], [x1, 5.05], [x0, 5.05]], big, Z - .36, Z); k.wear.under = 99; wall('rubble', PALE, [[x0, -.6], [x1, -.6], [x1, 1.5], [x0, 1.5]], [20.95, 22.05, 25.4, 26.5].map((x) => rect(x, .45, .76, .85)), Z - .36, Z + .05, 3);
  for (const x of [20.95, 22.05, 25.4, 26.5]) { box('render', '#111415', x - .4, x + .4, .42, 1.33, Z - .32, Z - .2); picture('bars', x, .45, .76, .85, Z - .02); }
  for (const o of big) { glaze(o, G, { lights: 4, panes: [2, 4], transom: .52, frame: .08 }); flowers(o.x, 2.3, 2.6, Z - .06, { fall: .8, deep: .4 }); box('render', '#e4e1d8', o.x - 1.12, o.x + 1.12, 1.5, 2.15, Z - .06, Z + .015); }
  // timber: white fields, black beams that stand out by four centimetres
  const T = Z + .05, U = T + .045, beam = (a, c, y0, y1, out = U) => box('render', OAK, a, c, y0, y1, T - .1, out), wins = [20.85, 26.35].map((x) => rect(x, 6.2, 1.05, 1.42)); wall('render', '#efede6', [[x0, 5.05], [x1, 5.05], [x1, 8.1], [x0, 8.1]], wins, Z - .3, T);
  beam(x0 - .02, x1 + .02, 5, 5.2, U + .05); beam(x0, x1, 5.24, 5.42); box('render', '#4a433c', x0, x1, 5.18, 5.25, T, U + .02); beam(x0, x1, 6.02, 6.18); beam(x0, x1, 7.72, 8.1); for (const x of [18.95, 20.05, 21.5, 22.2, 24.95, 25.55, 27, 28.03]) beam(x, x + .22, 5.4, 7.75); for (const [a, c] of [[19.17, 20.05], [27.22, 28.03], [21.72, 22.2], [25.17, 25.55]]) beam(a, c, 6.86, 7);
  for (let x = x0 + .1; x < x1; x += .23) box('render', OAK, x, x + .12, 5.1, 5.18, U, U + .09); for (let x = x0 + .4; x < x1; x += .92) box('render', '#8b8376', x, x + .12, 7.9, 8.02, U, U + .16);
  for (const o of wins) { glaze(o, Z - .12, { panes: [2, 3], transom: .68 }); flowers(o.x, 6.24, 1.35, U - .04, { fall: .6 }); for (const s of [-1, 1]) { const x = o.x + s * .82; box('render', GREEN, x - .27, x + .27, 6.15, 7.68, U - .02, U + .035); for (const [a, c] of [[6.24, 6.7], [6.78, 7.12], [7.2, 7.6]]) { box('render', '#174338', x - .2, x + .2, a, c, U + .03, U + .038); if (a > 6.7 && a < 7) for (let y = a + .03; y < c; y += .055) box('render', GREEN, x - .17, x + .17, y, y + .03, U + .035, U + .052); } } }
  // the oriel: five sides of an octagon on brackets and a stone column
  const C = 23.58, O = [[C - 1.42, T - .05], [C - .86, T + .92], [C + .86, T + .92], [C + 1.42, T - .05]];
  O.slice(1).forEach((q, i) => { const p = O[i], w = Math.hypot(q[0] - p[0], q[1] - p[1]), l = sub(b, new THREE.Matrix4().makeRotationY(-Math.atan2(q[1] - p[1], q[0] - p[0])).setPosition(p[0], 0, p[1])), o = rect(w / 2, 6.5, w - .34, 1.28), n = i === 1 ? 3 : 2;
    l.wall('render', OAK, [[0, 5.3], [w, 5.3], [w, 8.08], [0, 8.08]], [o], -.12, 0); l.glaze(o, -.09, { lights: i === 1 ? 3 : 2, panes: [1, 2], transom: .66, frame: .05 }); if (i === 1) for (let j = 0; j < 2; j++) l.picture('oriel', w / 4 + j * w / 2, 5.52, w / 2 - .1, .86, .012); else l.picture('oriel', w / 2, 5.52, w - .22, .86, .012);
    l.box('render', '#3a332c', -.06, w + .06, 5.24, 5.42, -.1, .1); l.box('render', '#3a332c', -.04, w + .04, 5.42, 5.5, -.1, .05); l.box('render', '#3a332c', -.05, w + .05, 6.4, 6.5, -.1, .08); l.box('render', '#3a332c', -.05, w + .05, 7.86, 8.1, -.1, .1); for (let x = .05; x < w; x += .14) l.box('render', '#9a927f', x, x + .06, 7.78, 7.86, 0, .06); for (const x of [0, w]) { l.box('render', '#3f4a40', x - .07, x + .07, 6.5, 7.8, -.05, .06); l.box('render', '#a88a52', x - .045, x + .045, 7.1, 7.32, .05, .085); }
    l.flowers(w / 2, 6.52, w + .1, .03, { fall: .62 }); });
  k.add('render', new THREE.ShapeGeometry(b.plate(O)).rotateX(Math.PI / 2).translate(0, 5.25, 0), '#1d1916'); for (const [dx, dz] of [[-1.15, 0], [-.7, .72], [0, .86], [.7, .72], [1.15, 0]]) { const c = new THREE.CatmullRomCurve3([[0, 4.05, .16], [dx * .25, 4.4, .16 + dz * .22], [dx * .62, 4.92, .14 + dz * .6], [dx, 5.24, .1 + dz]].map(([x, y, z]) => new THREE.Vector3(C + x, y, Z + z))); k.add('render', new THREE.TubeGeometry(c, 7, .1, 6), OAK); }
  k.round('render', OAK, C, Z + .16, [[.2, 4.1], [.32, 4.5], [.72, 5], [1.05, 5.24]], 10); k.round('render', '#c8bfa9', C, Z + .14, [[.31, 1.2], [.31, 1.5], [.24, 1.58], [.225, 3.72], [.27, 3.76], [.25, 3.82], [.33, 4.02], [.33, 4.12]], 14); k.round('rubble', PALE, C, Z + .1, [[.4, -.4], [.4, 1.22]], 10); k.post(C, Z + .2, .4);
  const e = 8.12, tip = [C, 9.45, T - .1], eave = [[C - 1.75, e, T - .1], [C - 1.05, e, T + 1.22], [C + 1.05, e, T + 1.22], [C + 1.75, e, T - .1]]; for (let i = 0; i < 3; i++) k.face('tiles', TILE, [eave[i], eave[i + 1], tip], 3.4); k.face('render', '#1d1916', [...eave].reverse()); for (const c of eave.slice(1, 3)) { const v = new THREE.LineCurve3(new THREE.Vector3(...c), new THREE.Vector3(...tip)); k.add('tiles', new THREE.TubeGeometry(v, 1, .09, 6), '#8a5440', 3.4); }
  b.pipe(28.05, Z + .16, .1, 8);
}

function passage(b) { // the side towards the inn and the gate with the Madonna
  const { k } = b, l = sub(b, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(30.1, 0, -1.7)), up = (x) => (x < 5.4 ? 12.2 + x * .926 : 17.2 - (x - 5.4) * 1.14), Z = .3; // x: into the lane, 0 to 6.8
  const row = [.95, 1.85, 2.75, 3.65].map((x) => rect(x + .9, 7.5, .8, 1.5)), pair = [2.6, 3.7].map((x) => rect(x, 11.2, .85, 1.35)), eye = { ...rect(5.1, 14.6, .7, .9), oval: true }, base = [1.5, 3.9].map((x) => arch(x, 1.5, 1.25, 2.1));
  k.wear.under = 13; l.wall('roughcast', CAST, [[-.05, 3.9], [6.8, 3.9], [6.8, up(6.8)], [5.4, up(5.4)], [-.05, 12.1]], [...row, ...pair, eye], 0, Z); k.wear.under = 3.9; l.wall('rubble', PALE, [[-.05, -.5], [6.8, -.5], [6.8, 3.95], [-.05, 3.95]], base, 0, Z + .06, 3); k.wear.under = 99;
  for (const o of [...row, ...pair]) l.glaze(o, Z - .22, { panes: [1, 3], transom: .68 }); for (const o of base) { l.glaze(o, Z - .2, { panes: [2, 4], transom: .6 }); l.box('render', DRESSED, o.x - .72, o.x + .72, 1.38, 1.5, Z - .1, Z + .16); } l.glaze(eye, Z - .2, { kind: 0 });
  for (const [a, c, y] of [[1.35, 5.05, 9.05], [2.05, 4.25, 12.6]]) { l.box('render', OAK, a, c, y, y + .1, Z - .05, Z + .5); l.face('slates', '#4b4f55', [[a - .1, y + .1, Z + .6], [c + .1, y + .1, Z + .6], [c + .1, y + .4, Z], [a - .1, y + .4, Z]], 3.4); l.box('render', OAK, a, c, y - 1.68 * (y < 10) - 1.5 * (y > 10), y - 1.6 * (y < 10) - 1.42 * (y > 10), Z - .02, Z + .1); for (const x of [a + .05, c - .15]) l.box('render', OAK, x, x + .1, y - 1.6, y, Z - .02, Z + .06); }
  // the gate: a wide round arch, two windows with green shutters and the Madonna in her niche between them
  const G = -8.18, C = 33, way = arch(C, -.4, 4.3, 4.1, 2.05), wins = [31.25, 34.75].map((x) => rect(x, 5.05, 1.05, 1.15)), niche = arch(C, 4.85, 1, 1.75); k.wear.under = 6.95; b.wall('roughcast', CAST, [[30.1, -.5], [35.95, -.5], [35.95, 6.95], [C + .85, 6.95], [C, 7.7], [C - .85, 6.95], [30.1, 6.95]], [way, ...wins, niche], G - .3, G); k.wear.under = 99;
  k.add('render', new THREE.ShapeGeometry(b.outline(way)).translate(0, 0, G - .29), '#26241f'); k.add('render', new THREE.ShapeGeometry(b.outline(niche)).translate(0, 0, G - .28), '#8f8a5c'); k.box('render', '#c9c6bc', 30.1, 35.95, 4.62, 4.78, G - .05, G + .1); k.box('render', '#c9c6bc', 30.1, C - .8, 6.8, 6.98, G - .1, G + .22); k.box('render', '#c9c6bc', C + .8, 35.95, 6.8, 6.98, G - .1, G + .22);
  for (const o of wins) { b.glaze(o, G - .22, { panes: [1, 3] }); for (const s of [-1, 1]) if ((o.x > C) === (s < 0) || o.x > C) b.box('render', '#3d6b69', o.x + s * .8 - .25, o.x + s * .8 + .25, 5.05, 6.2, G, G + .05); }
  k.round('render', '#6b3a30', C, G + .02, [[.05, 4.3], [.18, 4.42], [.16, 4.55], [.42, 4.78], [.44, 4.88], [0, 4.9]], 12); k.round('render', '#2f4a86', C, G - .02, [[.32, 4.9], [.3, 5.3], [.2, 5.62], [.08, 5.75]], 12); k.round('render', '#a03a34', C, G + .05, [[.27, 4.95], [.3, 5.2], [.12, 5.55]], 12); k.round('render', '#d3a283', C, G + .04, [[0, 5.72], [.1, 5.8], [.1, 5.92], [0, 6]], 10); k.round('render', '#c9a045', C, G + .04, [[.1, 5.97], [.14, 6.1]], 8); k.round('render', '#d3a283', C + .16, G + .2, [[0, 5.3], [.09, 5.36], [.08, 5.55], [.03, 5.6], [.07, 5.66], [.07, 5.74], [0, 5.8]], 8);
}

function roofs(b) { // what goes over the surveyed roofs: eaves that sweep out, dormers, the bell tower
  const { box, glaze, k } = b, sweep = (x0, x1, y0, z0, y1, z1) => { k.face('tiles', TILE, [[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]], 3.4); k.face('render', '#3a332d', [[x1, y1 - .06, z1 - .02], [x0, y1 - .06, z1 - .02], [x0, y1 - .02, z0], [x1, y1 - .02, z0]]); box('render', '#5a4a40', x0, x1, y1 - .12, y1 - .01, z1, z1 + .13); };
  sweep(-14.3, -3.2, 13.62, -3.05, 13.2, -2.3); sweep(-3.25, .1, 21.5, -9.72, 13.2, -1.4); sweep(18.85, 28.5, 8.78, 1.95, 8.1, RIGHT + .62);
  const dormer = (x, w, y, z, h, n, back) => { // a low window with a flat tiled roof
    for (const s of [-1, 1]) k.face('slates', '#4b4f55', s < 0 ? [[x - w / 2, y, z], [x - w / 2, y + h, z], [x - w / 2, y + h + .2, z - back]] : [[x + w / 2, y, z], [x + w / 2, y + h + .2, z - back], [x + w / 2, y + h, z]], 3.4); box('render', '#4b4a48', x - w / 2, x + w / 2, y, y + h, z - .12, z);
    const step = (w - .16) / n.reduce((a, c) => a + c, 0); let at = x - w / 2 + .08; for (const c of n) { glaze(rect(at + step * c / 2, y + .1, step * c - .12, h - .2), z + .01, { lights: c > 1 ? 2 : 1, panes: [1, 3], kind: 1, frame: .05 }); at += step * c; }
    k.face('tiles', TILE, [[x - w / 2 - .18, y + h + .02, z + .3], [x + w / 2 + .18, y + h + .02, z + .3], [x + w / 2 + .18, y + h + .34, z - back], [x - w / 2 - .18, y + h + .34, z - back]], 3.4); box('render', '#3a332d', x - w / 2 - .18, x + w / 2 + .18, y + h - .08, y + h + .02, z + .22, z + .3);
  };
  dormer(-8.9, 1.5, 14.75, -4.1, .72, [2], 1); dormer(-4.6, 1.5, 14.75, -4.1, .72, [2], 1); dormer(-6.8, .85, 17.3, -6.1, .5, [1], .8); dormer(23.6, 5.5, 9.75, .75, 1.15, [2, 1, 2, 1, 2], 2.4);
  k.round('render', COPPER, -13.6, -9.7, [[.06, 21.3], [.06, 22.1], [.16, 22.2], [.05, 22.5], [0, 23]], 8);
  const x = 10.1, z = -8.7, w = 1.95, y = 21.3; box('render', '#4c5a4c', x - w, x + w, y, y + 2.1, z - w, z + w); for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) { const a = -w + i * w / 4; box('render', i % 2 ? '#5f7f6c' : '#4a4338', x + a - .05, x + a + .05, y, y + 2.1, z + s * w - .04, z + s * w + .04); box('render', i % 2 ? '#5f7f6c' : '#4a4338', x + s * w - .04, x + s * w + .04, y, y + 2.1, z + a - .05, z + a + .05); }
  box('render', '#2f2e28', x - w - .3, x + w + .3, y + 2.1, y + 2.38, z - w - .3, z + w + .3); for (const s of [-1, 1]) for (const h of [.5, .95]) { box('render', IRON, x - w - .2, x + w + .2, y + 2.38 + h, y + 2.41 + h, z + s * (w + .2) - .015, z + s * (w + .2) + .015); box('render', IRON, x + s * (w + .2) - .015, x + s * (w + .2) + .015, y + 2.38 + h, y + 2.41 + h, z - w - .2, z + w + .2); } for (let i = 0; i <= 14; i++) { const a = -w - .2 + i * (2 * w + .4) / 14; for (const s of [-1, 1]) { box('render', IRON, x + a - .012, x + a + .012, y + 2.38, y + 3.34, z + s * (w + .2) - .012, z + s * (w + .2) + .012); } }
  for (const [d, r] of [[-1.05, .2], [0, .3], [1.05, .2]]) k.round('render', '#4a5247', x + d, z + w + .34, [[r, y + 1.25], [r * .72, y + 1.45], [r * .55, y + 1.72], [0, y + 1.82]], 10); // the bells
  k.round('render', '#e8e9e1', x, z, [[1.2, y + 2.38], [1.2, y + 4.5]], 8); for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, g = (d, h, u, out, hex) => k.add('render', new THREE.BoxGeometry(d, h, .06).translate(0, u + h / 2, out).rotateY(a).translate(x, 0, z), hex); g(.62, 1.3, y + 2.85, 1.09, '#9ea49b'); for (let j = 0; j < 7; j++) g(.56, .09, y + 2.93 + j * .17, 1.12, '#dfe1d8'); }
  k.round('render', COPPER, x, z, [[1.5, y + 4.42], [1.5, y + 4.55], [1.36, y + 4.9], [1.08, y + 5.3], [.66, y + 5.62], [.32, y + 5.8], [.3, y + 6.1], [.36, y + 6.16], [.12, y + 6.5], [.05, y + 7.3], [0, y + 7.6]], 16); k.round('render', '#c79f45', x, z, [[0, y + 7.1], [.13, y + 7.2], [0, y + 7.33]], 8);
}
