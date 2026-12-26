// The landmarks round the market square. Their walls and roofs are surveyed (houses.js); stone, colours, windows and
// ornaments are ours, made after photographs. Each has its own frame: x to the right along the front, y up, z out of the front.
import * as THREE from 'three';
import { kit, pictures } from './shapes.js';
import { RATHAUS, rathaus } from './rathaus.js';
import { loewe } from './loewe.js';
import { HOME, station } from './station.js';
import { villa } from './villa.js';

const WHITE = '#f0ece3', STONE = '#b9b8b8', SAND = '#dccfb4', SLATE = '#3d4148', COPPER = '#7fa893', OXIDE = '#813d35', YELLOW = '#dfb35c', GREY = '#54565b', INN = '#77393a';

// A picture from the sheet of openings on a wall that houses.js has just built.
function opening(ctx, side, tile, s, y, w, h, out = .06) {
  const o = ctx.bin.at(ctx.hx, ctx.hz, 'openings'), [u, v] = pictures(tile), n = side.n;
  for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = side.at(s + (i - .5) * w, ctx.base + y + j * h); ctx.bin.put(o, [p[0] + n[0] * out, p[1], p[2] + n[2] * out], n, u + i * .248, v + j * .248, ctx.white); }
}
const rows = (list, every) => (ctx) => { // the same windows all along each wall
  for (const side of ctx.sides) { const n = Math.floor((side.w - .5) / every); if (n < 1) continue; const step = side.w / n; for (let i = 0; i < n; i++) for (const [tile, y, w, h] of list) if (side.y0 < ctx.base + 2 && ctx.base + y + h < side.eave - .2) opening(ctx, side, tile, side.s0 + step * (i + .5), y, w, h); }
};

const near = (x, z, X, Z) => Math.hypot(x - X, z - Z) < 1.5;
export const LOOKS = {
  'Altes Rathaus': RATHAUS,
  'St. Laurentius': (x, z, h) => ({ bald: h > 30, roof: SLATE, cloth: 'stone', wall: '#d6d5d2', scale: 4 }),
  'Bergischer Löwe': (x, z) => ({ hidden: !near(x, z, 70.2, 10.4) && !near(x, z, 87.2, 17.6), roof: '#a5806c', cloth: 'render', wall: INN }), // loewe.js and inn() build it; the survey keeps two small parts at the back
  'Villa Zanders': () => ({ hidden: true, cloth: 'brickwall', wall: '#dcae74' }), // villa.js builds it whole
  Gnadenkirche: (x, z, h) => ({ hidden: near(x, z, 333.7, 48), roof: '#5a5c60', cloth: 'render', wall: YELLOW, scale: 5, bald: h > 20, details: h > 20 ? rows([[14, 11.6, 1, 1.4]], 3) : rows([[5, 2.4, 1.9, 3.6]], 4.2) }),
  'Alter Wasserturm': () => ({ roof: '#77726a', cloth: 'stone', wall: '#8d877b', scale: 4 }),
};

function laurentius(world) {
  const k = kit(world, [31.6, -27.7], [1.4, 4.9], 85.9), c = [3.38, -3.55], H = Math.PI / 2;
  for (let i = 0; i < 4; i++) { // the four sides of the tower
    const a = i * H, s = Math.sin(a), q = Math.cos(a), at = (x, z) => [c[0] + x * q + z * s, c[1] - x * s + z * q], op = (t, x, y, w, h) => { const p = at(x, 3.47); k.open(t, p[0], y, w, h, p[1], a); }, P = (x, y, z) => { const p = at(x, z); return [p[0], y, p[1]]; };
    for (const x of [-1.45, 1.45]) { op(4, x, 20.6, 1.9, 2.9); op(5, x, 15.6, .9, 1.9); } op(4, 0, 26.6, 1.7, 2); op(5, 0, 7.6, 1.8, 4.6); if (i !== 1) op(5, 0, 2, 1, 2);
    k.face('stone', '#d6d5d2', [P(-3.45, 25.4, 3.5), P(3.45, 25.4, 3.5), P(0, 31.2, 3.5)]); k.face('slates', SLATE, [P(-3.7, 25.2, 3.7), P(0, 31.5, 3.7), P(0, 37.4, 0)], 3.4); k.face('slates', SLATE, [P(0, 31.5, 3.7), P(3.7, 25.2, 3.7), P(0, 37.4, 0)], 3.4);
    for (const x of [-3.2, 0, 3.2]) { const e = [at(x - .28, 3.4), at(x + .28, 3.62)]; if (x || i % 2 === 0) k.box('render', SAND, Math.min(e[0][0], e[1][0]), Math.max(e[0][0], e[1][0]), 14.9, 25.2, Math.min(e[0][1], e[1][1]), Math.max(e[0][1], e[1][1])); }
  }
  for (const y of [14.6, 19.6, 25.2]) k.box('render', SAND, c[0] - 3.72, c[0] + 3.72, y, y + .32, c[1] - 3.75, c[1] + 3.75);
  k.round('render', '#c9a24a', c[0], c[1], [[.1, 37], [.1, 38.2], [.3, 38.4], [.1, 38.7], [.05, 40], [0, 40]], 8);
  k.open(3, -.05, .1, 2.8, 4, c[1], -H);
  for (const x of [15.2, 18.6, 22, 25.4]) { k.open(5, x, 8.4, 1.5, 3.4, 4.3); k.open(5, x, 8.4, 1.5, 3.4, -11.5, Math.PI); k.open(5, x - 1, 1.1, 1, 2, 7.95); k.open(5, x - 1, 1.1, 1, 2, -15.4, Math.PI); }
  for (const x of [35.4, 40]) { k.open(5, x, 5.6, 1.5, 4, 7.45); k.open(5, x, 5.6, 1.5, 4, -15.5, Math.PI); } k.open(5, 37.7, 6.2, 2, 6, 7.45); k.open(5, 37.6, 6.2, 2, 6, -15.5, Math.PI);
  for (const t of [-1, -.35, .35, 1]) k.open(5, 47.6 + Math.cos(t) * 3.75, 5, 1.2, 3.4, -3.85 + Math.sin(t) * 3.95, H - t);
  k.box('stone', '#d6d5d2', 5, 5.2, -.4, 6, 3.4, 8.7); k.open(3, 5, .1, 2.2, 3.4, 6, -H); // the survey leaves this porch open
  k.box('render', '#b57a66', 28.6, 31.3, .1, 3.4, 10.35, 10.5); for (const x of [29.25, 30.65]) k.open(3, x, .1, 1.2, 2.9, 10.5);
  return k;
}

// The old inn at the corner of the square: arcade, first floor behind a terrace, steep tiled roof between curved gables.
function inn(world) {
  const k = kit(world, [45.03, 11.81], [-.955, .295], 86.1), H = Math.PI / 2, TILE = '#8a4a33', half = [[5, 0], [5, .9], [4.5, 1.2], [4, 1.9], [3.75, 2.8], [3.7, 3.3], [3.1, 3.45], [2.6, 4.1], [2.25, 5], [2.15, 5.9], [1.7, 6.1], [1.3, 6.7], [.95, 7.4], [.8, 7.6], [.75, 8], [.4, 8.4], [0, 8.55]];
  const gable = (x, y, z, turn, size, windows) => { // a curved gable with a white edge; windows: [x, y, width, height]
    const outline = (grow) => new THREE.Shape([...half.map(([a, b]) => [a * size + grow, b * size + (b ? grow : 0)]), ...half.slice(0, -1).reverse().map(([a, b]) => [-a * size - grow, b * size + (b ? grow : 0)])].map((p) => new THREE.Vector2(...p)));
    const put = (mat, g, hex) => k.add(mat, g.rotateY(turn).translate(x, y, z), hex); put('render', new THREE.ExtrudeGeometry(outline(.2), { depth: .4, bevelEnabled: false }).translate(0, 0, -.42), WHITE); put('render', new THREE.ExtrudeGeometry(outline(0), { depth: .4, bevelEnabled: false }).translate(0, 0, -.34), INN);
    for (const [b, w] of [[0, 5.1], [3.3, 3.75], [5.95, 2.2]]) put('render', new THREE.BoxGeometry(w * 2 * size, .22, .3).translate(0, b * size + .05, .05), WHITE);
    for (const [a, b, w, h] of windows) k.open(2, x + Math.cos(turn) * a + Math.sin(turn) * .08, y + b, w, h, z - Math.sin(turn) * a + Math.cos(turn) * .08, turn);
  };
  const three = [[-2.6, .75, 1.5, 2.1], [0, .75, 1.5, 2.1], [2.6, .75, 1.5, 2.1], [-1.2, 3.75, 1.2, 1.7], [1.2, 3.75, 1.2, 1.7]];
  k.box('render', INN, 1.2, 10.6, 0, 9.9, -24, -2.2); k.box('render', WHITE, .85, 10.7, 9.6, 9.95, -24.1, -1.85);
  for (const [x, z] of [[1.2, -2.2], [1.2, -24], [1.2, -13]]) k.box('render', WHITE, x - .07, x + .75, 4.6, 9.6, z - .4, z + .07);
  k.ridge(TILE, .7, 11.1, 9.75, 17.3, -24, -2.5); for (const [z0, z1, e] of [[-24, -18.6, 0], [-13.2, -18.6, 1]]) k.face('tiles', TILE, e ? [[1, 9.75, z0], [5.9, 9.75, z0], [5.9, 17.2, z1], [1, 17.2, z1]] : [[5.9, 9.75, z0], [1, 9.75, z0], [1, 17.2, z1], [5.9, 17.2, z1]], 3.4);
  gable(5.9, 9.9, -2.2, 0, .95, three); gable(1.2, 9.9, -18.6, -H, 1, three);
  for (const x of [3, 5.9, 8.4]) k.open(2, x, 5.5, 1.7, 3.2, -2.2); for (let i = 0; i < 8; i++) k.open(i % 2 ? 8 : 2, 1.2, 5.6, 1.6, 2.9, -4 - i * 2.6, -H);
  for (const x of [1.7, 4.7, 7.6]) k.open(1, x, .4, 2.5, 3.3, .14); for (let i = 0; i < 7; i++) k.open(1, -.04, .4, 2.5, 3.3, -2 - i * 3.3, -H);
  k.box('render', WHITE, -.3, 9.3, 4.4, 4.75, -.4, .35); k.box('render', WHITE, -.35, .3, 4.4, 4.75, -24, 0); k.box('render', WHITE, -.05, 9.2, 5.45, 5.6, -.35, -.1); for (let i = 0; i < 21; i++) k.box('render', WHITE, i * .45, i * .45 + (i % 5 ? .14 : .3), 4.7, 5.5, -.32, -.14);
  k.box('render', INN, 9, 12.7, 0, 10, -3.5, 2.1); for (const x of [9, 12.15]) k.box('render', WHITE, x - .06, x + .6, 4.7, 10, -.5, 2.17); k.box('render', WHITE, 8.8, 12.9, 9.7, 10.05, -3.5, 2.35); gable(10.85, 10.05, 2, 0, .33, []); k.open(2, 10.85, 5.4, 1.9, 3.6, 2.1); k.open(1, 10.85, .4, 2.4, 3.3, 2.1); k.box('render', WHITE, 8.9, 12.8, 4.4, 4.75, -3, 2.3);
  for (const z of [-6, -9.5]) { k.box('render', WHITE, .9, 3, 10.3, 12.2, z - .8, z + .8); k.open(0, .9, 10.6, 1.2, 1.4, z, -H); k.face('render', COPPER, [[.7, 12.2, z - 1], [.7, 12.2, z + 1], [3.4, 12.7, z + 1], [3.4, 12.7, z - 1]]); }
  return k;
}

function gnadenkirche(world) {
  const k = kit(world, [336.7, 50.4], [-.04, -1], 90.1);
  k.round('render', GREY, -.2, -21.8, [[3.7, 14.5], [2.7, 15.5], [1.9, 16], [2.35, 16.9], [2.45, 17.6], [1.9, 18.5], [1, 19.1], [.95, 19.3]], 16); k.round('render', '#efece4', -.2, -21.8, [[.8, 19.3], [.8, 20.6]], 8); k.round('render', GREY, -.2, -21.8, [[1.05, 20.6], [1.3, 21.1], [1, 21.7], [.5, 22], [.3, 23], [.08, 25.8], [0, 27]], 14);
  k.box('render', '#c9c6be', -3.2, 3.2, -.8, .3, -.4, 3.2); for (const x of [-2.6, -.95, .95, 2.6]) { k.round('render', '#f1eee6', x, 2.35, [[.36, .25], [.28, .5], [.24, 4.9], [.38, 5.2]], 14); k.post(x, 2.35, .3); } k.box('render', '#f1eee6', -3, 3, 5.2, 5.8, -.5, 2.8); k.gable('render', '#f1eee6', -3.1, 3.1, 5.8, 7.5, -2, 2.75); k.ridge(GREY, -3.4, 3.4, 5.7, 7.65, -3, 3.1); k.open(3, 0, .3, 1.8, 3.6, -.3); for (const x of [-5, 5]) k.open(5, x, 2.4, 1.7, 3.6, -.4);
  k.round('render', '#e9e6de', -.1, -7.6, [[.9, 13.2], [.9, 15.4]], 8); k.round('render', GREY, -.1, -7.6, [[1.15, 15.4], [.9, 16], [.3, 16.6], [0, 18]], 12); k.open(6, -.1, 14.1, 1.1, 1.1, -6.75);
  return k;
}

function turm(world) {
  const k = kit(world, [212, 165.8], [-1, -.6], world.height(212, 165.8) + 80);
  k.round('stone', '#8d877b', 0, 0, [[4.3, 11.8], [4.85, 12.8], [4.85, 15.3], [4.4, 15.3], [4.4, 14]], 28); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; k.add('stone', new THREE.BoxGeometry(1, .9, .45).translate(0, 15.7, 4.62).rotateY(a), '#8d877b'); k.add('stone', new THREE.BoxGeometry(.35, 1.2, .5).translate(0, 12.3, 4.6).rotateY(a), '#7c766b'); }
  k.round('render', '#a39c8e', 0, 0, [[4.4, 3.6], [4.62, 3.7], [4.62, 3.95], [4.4, 4.1]], 28); for (const [a, y] of [[0, 1.6], [.7, 5], [-.5, 7.6], [.35, 9.6], [-1, 4.8], [2.2, 6], [3.3, 8.6]]) k.open(14, Math.sin(a) * 4.42, y, .8, 1.1, Math.cos(a) * 4.42, a);
  return k;
}

// Each belongs to the tile it stands on.
const PLACES = [[rathaus, -35.4, -33.6], [laurentius, 31.6, -27.7], [loewe, 47, 24.8], [inn, 45, 11.8], [villa, 23.9, 74.7], [gnadenkirche, 336.7, 50.4], [turm, 212, 165.8], [station, ...HOME]];
export function landmarks(world, mats) {
  const group = new THREE.Group();
  for (const [make, x, z] of PLACES) {
    if (!world.has(x, z)) continue;
    const k = make(world);
    for (const part of [k].flat()) group.add(part.done(mats));
  }
  return group;
}
