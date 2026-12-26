// The S-Bahn station of Bergisch Gladbach with the bus stands beside it, after photographs on Wikimedia Commons (Bf-bergisch-gladbach.jpg by A.Savin, BF Bergisch-Gladbach.jpg by Marku1988, Bahnhof Bergisch Gladbach.JPG, LEV-WU 29 Bergisch Gladbach S.JPG).
// Where each roof lies and how high it is comes from the aerial photo and the height map of 2025. Tracks, platform and lamps are drawn by rails.js.
// Frame: x along the platform's edge towards the end of the line, y up from the platform, z from the edge towards the buses.
import * as THREE from 'three';
import { PRINT } from './materials/station.js';
import { builder } from './masonry.js';
import { SEA } from './pieces.js';

export const LEVEL = 88.47; // of the platform, above the sea
const AT = [-521.03, 132.43], K = .7634, S = .6459, STEP = 4.05; // STEP: from one steel frame to the next
const local = (x, z) => [(x - AT[0]) * K - (z - AT[1]) * S, (x - AT[0]) * S + (z - AT[1]) * K], place = (x, z) => [AT[0] + x * K + z * S, AT[1] - x * S + z * K];
export const HOME = place(90, 10);
const within = (x0, x1, z0, z1) => (x, z) => { const [a, b] = local(x, z); return a > x0 && a < x1 && b > z0 && b < z1; };
export const atStation = within(-4, 172, -4, 31), covered = within(90, 138.5, -2, 4.2); // covered: under the white roof
// The bus station: each bay's kerb from the bay's front, where the bus's nose stands, to its back (map; the aerial photo of 2025 shows the same teeth). 7 is where buses arrive.
const BAYS = { 1: [53.8, 6.1, 67.4, 8.6], 2: [71.6, 5.6, 83.8, 7.8], 3: [88.2, 5.8, 100.2, 7.8], 4: [104.4, 5.9, 116.3, 7.9], 5: [121, 5.6, 132.7, 7.8], 6: [136.4, 5.4, 149.2, 8.4], 7: [157.8, 7.4, 168.7, 7.5], 8: [69.3, 23.7, 53.3, 21.8], 9: [85.5, 23.3, 72.9, 21.2], 10: [101.6, 23.3, 88.8, 21.2], 11: [117.8, 23, 105.1, 20.7], 12: [133.9, 23.3, 121.3, 21], 13: [149.9, 23.1, 137.6, 21], 14: [165.8, 23, 153.2, 20.7] };
const frame = (i) => 52.4 + (i ? i * 4 + 1 : 0) * STEP, wide = (i) => (i ? 3 : 4) * STEP; // the glass roof of bay 1 + i begins here, that of bay 8 + i the same; its width
export const BOARDS = [...Array.from({ length: 6 }, (_, i) => [i + 1, frame(i), 5.42, 2.72]), [7, 158.6, 5.6, 2.45], ...Array.from({ length: 7 }, (_, i) => [i + 8, frame(i) + .15 + wide(i), 25.6, 2.72])]; // signs across the walkway, printed by bays.js: number, x, z of the middle, height of the lower edge
export const BOARD = [1.66, .54]; // their size
export const boardAt = (x, z) => { const [a, b] = place(x, z); return [a, b, Math.atan2(K, -S)]; }; // where in the game, and which way one face looks: along x
export const gone = within(136, 172, -4, 9); // the survey still has a building here that the photo of 2025 no longer shows

const STEEL = '#4a4d57', SOFT = '#5b5f69', ZINC = '#a9adad', WHITE = '#f4f4f1', RED = '#b02c44', GLASS = '#e4f0ec', CONCRETE = '#b3afa6';

export function station(world) {
  const b = builder(world, AT, [S, K], LEVEL), k = b.k; k.wear.age = .7;
  const ground = (x, z) => world.height(...place(x, z)) + SEA - LEVEL + .1;
  const print = (name, x, y, w, h, z, turn = 0, [u0, v0, u1, v1] = [0, 0, 1, 1]) => { // y: its middle
    const n = PRINT[name], c = n % 4, r = Math.floor(n / 4), g = new THREE.PlaneGeometry(w, h), q = g.attributes.uv; for (let i = 0; i < 4; i++) q.setXY(i, (c + .01 + (u0 + q.getX(i) * (u1 - u0)) * .98) / 4, 1 - (r + 1 - .01 - (v0 + q.getY(i) * (v1 - v0)) * .98) / 4);
    k.add('prints', g.rotateY(turn).translate(x, y, z), '#ffffff', 0);
  };
  const steel = (x0, x1, y0, y1, z0, z1, hex = STEEL) => k.box('steelwork', hex, x0, x1, y0, y1, z0, z1, 2), o = { k, ground, print, steel };
  white(o); stands(o); island(o); things(o); BOARDS.forEach((b) => board(o, b)); yard(world, k);
  for (const [z, x0, x1] of [[4.4, 56, 150], [24.8, 56, 150], [1, 94, 138]]) for (let x = x0; x < x1; x += 11) { const [X, Z] = place(x, z); (world.lanterns ??= []).push({ x: X, y: LEVEL - SEA + 3.05, z: Z, e: -170 }); } // lamps under the roofs (night.js)
  return { done(mats) { const g = k.done(mats); for (const m of g.children) { m.castShadow = [mats.steelwork, mats.cladding, mats.frosted].includes(m.material); if (m.material.transparent) m.renderOrder = 2; } return g; } };
}

function white({ k, print, steel }) { // the long white roof over the platform's end: sheet metal round steel beams on dark posts
  const x0 = 91.5, x1 = 137, z0 = -.55, z1 = 3.25, low = 3.5, high = 4.3, mid = 1.7, clad = (a, b, c, d, e, f) => k.box('cladding', WHITE, a, b, c, d, e, f, 2.5);
  k.wear.age = .3; k.wear.under = high; clad(x0, x1, low, high, z1 - .06, z1); clad(x0, x1, low, high, z0, z0 + .06); clad(x0, x0 + .06, low, high, z0, z1); clad(x1 - .06, x1, low, high, z0, z1); k.wear.under = 99;
  steel(x0 - .03, x1 + .03, high, high + .05, z1 - .1, z1 + .03, '#d6d6d2'); steel(x0 - .03, x1 + .03, high, high + .05, z0 - .03, z0 + .1, '#d6d6d2'); // the coping and the drip below it
  k.face('cladding', '#d2d2cb', [[x0, high - .02, z1 - .05], [x1, high - .02, z1 - .05], [x1, high - .2, mid + .12], [x0, high - .2, mid + .12]], 3); k.face('cladding', '#d2d2cb', [[x0, high - .2, mid - .12], [x1, high - .2, mid - .12], [x1, high - .02, z0 + .05], [x0, high - .02, z0 + .05]], 3); k.face('steelwork', '#3b3c3a', [[x0, high - .26, mid + .14], [x1, high - .26, mid + .14], [x1, high - .26, mid - .14], [x0, high - .26, mid - .14]], 2);
  k.face('cladding', '#dcdcd6', [[x0, low + .1, z0], [x1, low + .1, z0], [x1, low + .1, z1], [x0, low + .1, z1]], 2.5); k.wear.age = .7;
  for (let i = 0; i < 7; i++) { // a post, its foot, its beam, a downpipe on every other one
    const x = 94.6 + i * 6.55, z = 2.3; k.wear.under = low; steel(x - .11, x + .11, 0, low + .1, z - .16, z + .16); k.wear.under = 99; steel(x - .2, x + .2, 0, .025, z - .25, z + .25, SOFT); for (const [a, c] of [[-.15, -.2], [.15, -.2], [-.15, .2], [.15, .2]]) k.round('steelwork', ZINC, x + a, z + c, [[.02, .025], [.02, .06], [0, .065]], 6);
    steel(x - .07, x + .07, low - .12, low + .1, z0 + .1, z1 - .1, SOFT); if (i % 2) k.round('steelwork', ZINC, x + .17, z, [[.045, .1], [.045, low]], 8); k.post(x, z, .25);
  }
  for (let x = x0 + 2; x < x1 - 2; x += 3.27) { steel(x - .62, x + .62, low + .03, low + .1, .6, .78, '#c9cbc8'); k.box('prints', '#ffffff', x - .58, x + .58, low + .015, low + .03, .62, .76, 40); }
  steel(x0 - .1, x0 - .02, 3.62, 4.2, .3, 2.9, '#14357e'); print('way', x0 - .11, 3.91, 2.5, .5, 1.6, -Math.PI / 2, [0, .4, 1, .6]); steel(x1 + .02, x1 + .1, 3.62, 4.2, .3, 2.9, '#14357e'); print('way', x1 + .11, 3.91, 2.5, .5, 1.6, Math.PI / 2, [0, .4, 1, .6]);
}

// A roof of frosted glass on steel ribs: x0 to x1 along the frames, near: the side it hangs on, far0 and far1: how far out it reaches at both ends.
function wing({ k, steel }, x0, x1, near, far0, far1, y) {
  const n = Math.round((x1 - x0) / 1.02), out = Math.sign(far0 - near), far = (x) => far0 + (far1 - far0) * (x - x0) / (x1 - x0), Y = (z) => y + .035 * Math.abs(z - near), rib = (x, w, h) => { const f = far(x), a = Y(near), c = Y(f); k.face('steelwork', STEEL, [[x - w, a, near], [x - w, c, f], [x - w, c - h, f], [x - w, a - h * 1.6, near]], 2); k.face('steelwork', STEEL, [[x + w, a - h * 1.6, near], [x + w, c - h, f], [x + w, c, f], [x + w, a, near]], 2); k.face('steelwork', SOFT, [[x - w, a - h * 1.6, near], [x - w, c - h, f], [x + w, c - h, f], [x + w, a - h * 1.6, near]], 2); };
  k.face('frosted', GLASS, [[x0, Y(near) + .02, near], [x1, Y(near) + .02, near], [x1, Y(far1) + .02, far1], [x0, Y(far0) + .02, far0]], 3);
  for (let i = 0; i <= n; i++) rib(x0 + (x1 - x0) * i / n, i % 4 ? .025 : .05, i % 4 ? .07 : .13);
  const edge = (x) => far(x) + .03 * out; k.face('steelwork', SOFT, [[x0, Y(far0) - .1, edge(x0)], [x1, Y(far1) - .1, edge(x1)], [x1, Y(far1) + .05, edge(x1)], [x0, Y(far0) + .05, edge(x0)]], 2);
}

function stands(o) { // between platform and buses: tall dark posts, beams from one to the next, glass roofs that reach out over the kerb, some glass walls
  const { k, print, steel, ground } = o, z = 4.35, y = 4.1, X = (i) => 52.4 + i * STEP;
  for (let i = -1; i < 25; i++) { const x = X(i); k.wear.under = 5.3; steel(x - .1, x + .1, Math.min(-.3, ground(x, z) - .3), 5.3, z - .18, z + .18); k.wear.under = 99; k.post(x, z, .24); }
  steel(X(0), X(24), y - .1, y + .1, z - .06, z + .06);
  for (let i = 0; i < 6; i++) { const a = frame(i), c = a + wide(i); wing(o, a, c, z + .18, 7.2, 8.6, y); screen(o, a + STEP + .1, a + 2 * STEP - .1, z); }
  for (const x of [158.52, 158.68]) for (const e of [4.72, 6.48]) steel(x - .03, x + .03, -.3, 3.05, e - .03, e + .03); for (const e of [4.72, 6.48]) k.post(158.6, e, .1);
}
function board({ steel, ground }, [n, x, z, y]) { // the sign of a bay, hung from the roof: a flat box in a frame
  const g = n > 7 ? ground(x, 26) : 0, w = BOARD[0] / 2, h = BOARD[1]; steel(x - .05, x + .05, g + y, g + y + h, z - w, z + w, '#e4e4de'); for (const [a, b] of [[y - .02, y], [y + h, y + h + .02]]) steel(x - .06, x + .06, g + a, g + b, z - w - .02, z + w + .02, SOFT);
  if (n !== 7) for (const d of [-w * .7, w * .7]) steel(x - .015, x + .015, g + y + h, g + 4.12, z + d - .015, z + d + .015, SOFT);
}
function screen({ k, steel, ground }, x0, x1, z, low = 0, top = 3.2) { // a wall of glass between two posts
  k.face('clearglass', '#ffffff', [[x0, low + .15, z], [x1, low + .15, z], [x1, low + top, z], [x0, low + top, z]], 2.4); const n = Math.round((x1 - x0) / .95); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; steel(x - .03, x + .03, low, low + top, z - .04, z + .04); } for (const y of [.12, 1.05, top - .04]) steel(x0, x1, low + y - .02, low + y + .02, z - .025, z + .025); for (const x of [x0 + .5, (x0 + x1) / 2, x1 - .5]) k.post(x, z, .3);
}

function island(o) { // the bus stands on the other side: steel frames in a row, red roofs between them, glass wings over the kerb
  const { k, print, steel, ground } = o, z0 = 24.6, z1 = 28, X = (i) => 40.4 + i * STEP, low = (x) => ground(x, 26);
  for (let i = 0; i < 32; i++) {
    const x = X(i), g = low(x); k.wear.under = g + 5.1; for (const z of [z0, z1]) { steel(x - .09, x + .09, g - .3, g + 5.1, z - .09, z + .09); k.post(x, z, .16); } k.wear.under = 99; steel(x - .07, x + .07, g + 4.94, g + 5.1, z0, z1); steel(x - .05, x + .05, g + 4.05, g + 4.2, z0, z1);
    if (i === 31) continue; const h = low(X(i + 1)); for (const z of [z0, z1]) { const y = Math.max(g, h); steel(x, X(i + 1), y + 4.02, y + 4.16, z - .05, z + .05); }
    if (i === 6) continue; for (const [d, hex] of [[4.22, RED], [4.16, '#b8304a']]) k.face('steelwork', hex, d === 4.22 ? [[x + .06, g + d, z1], [X(i + 1) - .06, h + d, z1], [X(i + 1) - .06, h + d + .1, z0], [x + .06, g + d + .1, z0]] : [[x + .06, g + d, z0], [X(i + 1) - .06, h + d, z0], [X(i + 1) - .06, h + d, z1], [x + .06, g + d, z1]], 2);
    for (let j = 1; j < 4; j++) steel(x + j * STEP / 4 - .02, x + j * STEP / 4 + .02, g + 4.1, g + 4.17, z0, z1, SOFT);
  }
  for (let i = 0; i < 7; i++) { const x = frame(i) + .15, g = low(x); wing(o, x, x + wide(i), z0 - .1, 20.6, 22.3, g + 4); screen(o, x + STEP + .1, x + 2 * STEP - .1, z1, g, 2.4); bench(o, x + 1.5 * STEP, z1 - .5, g, Math.PI); print('times', x + .55, g + 1.55, .7, 1, z0 - .02, Math.PI); print('map', x + .55, g + 1.55, .7, 1, z0 + .02); steel(x + .1, x + 1, g + 1, g + 2.1, z0 - .015, z0 + .015, SOFT); bin(o, x + 2.9 * STEP, z1 - .4, g); }
}

function bench({ k, print, steel }, x, z, y, turn) { // perforated steel, as in the photo; turn: 0 looks along +z
  const s = turn ? -1 : 1; for (const d of [-.8, .8]) { steel(x + d - .03, x + d + .03, y, y + .44, z - .2, z + .2); steel(x + d - .02, x + d + .02, y + .4, y + .85, z - s * .24 - .02, z - s * .24 + .02); }
  const lay = (w, h) => { const g = new THREE.PlaneGeometry(w, h), n = PRINT.perf, q = g.attributes.uv; for (let i = 0; i < 4; i++) q.setXY(i, (n % 4 + .02 + q.getX(i) * .96) / 4, 1 - (Math.floor(n / 4) + .98 - q.getY(i) * .24) / 4); return g; };
  for (let i = -1; i < 2; i++) { const g = lay(.58, .42).rotateX(-Math.PI / 2).translate(x + i * .62, y + .46, z); k.add('prints', g, '#ffffff', 0); for (const a of [0, Math.PI]) k.add('prints', lay(.58, .34).rotateY(a).translate(x + i * .62, y + .72, z - s * (.24 + (a === (s > 0 ? 0 : Math.PI) ? -.025 : .025))), '#ffffff', 0); } steel(x - .95, x + .95, y + .42, y + .45, z - .21, z + .21); k.post(x - .5, z, .3); k.post(x + .5, z, .3);
}
function bin({ k, print, steel }, x, z, y) { steel(x - .2, x + .2, y + .25, y + .95, z - .16, z + .16, SOFT); steel(x - .03, x + .03, y, y + .3, z - .03, z + .03); steel(x - .22, x + .22, y + .95, y + .99, z - .18, z + .18, STEEL); print('bin', x, y + .72, .34, .34, z + .165); print('bin', x, y + .72, .34, .34, z - .165, Math.PI); k.post(x, z, .28); }

function things(o) { // on the platform
  const { k, print, steel } = o, H = Math.PI, box = (x, z, w, d, h, hex) => { steel(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, hex); k.post(x - w / 4, z, d * .7); k.post(x + w / 4, z, d * .7); };
  for (const x of [97.9, 111, 124.1]) bench(o, x, 2.45, 0, H); for (const x of [58, 74.6, 86, 102.6, 117.4, 131]) bin(o, x, x > 91 && x < 137 ? 2.6 : 3.85, 0);
  for (const x of [106.6, 107.7]) { box(x, 2.75, .85, .6, 1.95, '#a9afb2'); print('machine', x, 1.2, .8, 1.35, 2.44, H); steel(x - .45, x + .45, 1.95, 2.1, 2.42, 3.06, '#b8261f'); }
  for (const x of [120.3, 128.6]) { box(x, 2.7, 1.32, .2, 2.4, STEEL); print('lightbox', x, 1.45, 1.16, 1.7, 2.59, H); print('poster', x, 1.45, 1.16, 1.7, 2.81); }
  for (const x of [66.6, 100.8, 114.4]) { for (const d of [-.72, .72]) steel(x + d - .03, x + d + .03, 0, 2.1, 3.02, 3.08); steel(x - .75, x + .75, .85, 2.02, 3, 3.1, SOFT); for (const [n, d] of [['times', -.36], ['map', .36]]) { print(n, x + d, 1.44, .66, 1.05, 2.99, H); print(n, x - d, 1.44, .66, 1.05, 3.11); } k.post(x, 3.05, .4); }
  const X = 83.4, Z = 3.4; k.round('steelwork', ZINC, X, Z, [[.07, 0], [.06, 3.05], [0, 3.06]], 10); k.round('steelwork', CONCRETE, X, Z, [[.16, 0], [.15, .22], [.08, .26]], 12); k.post(X, Z, .2); // the clock
  k.add('steelwork', new THREE.CylinderGeometry(.42, .42, .2, 28).rotateZ(H / 2).translate(X, 3.42, Z), '#1d3a86', 2); for (const s of [-1, 1]) { const g = new THREE.CircleGeometry(.41, 28), n = PRINT.clock, q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, (n % 4 + .03 + q.getX(i) * .94) / 4, 1 - (Math.floor(n / 4) + .97 - q.getY(i) * .94) / 4); k.add('prints', g.rotateY(s * H / 2).translate(X + s * .105, 3.42, Z), '#ffffff', 0); }
  for (const [x, n] of [[62.8, 'warn'], [89, 'nosmoke']]) { k.round('steelwork', ZINC, x, 3.7, [[.035, 0], [.035, 2.9], [0, 2.9]], 8); for (const s of [-1, 1]) print(n, x + s * .045, 2.6, .5, .5, 3.7, s * H / 2); steel(x - .035, x + .035, 2.34, 2.86, 3.44, 3.96, '#8d9192'); }
  for (const [x, z] of [[56, 2.4], [79.5, 2.1], [140.6, 2.3]]) { k.box('steelwork', '#6e6a64', x - .42, x + .42, .003, .012, z - .3, z + .3, 2); k.box('steelwork', '#8d877d', x - .36, x + .36, .012, .016, z - .24, z + .24, 2); } // covers in the paving
}

function yard(world, k) { // the asphalt between both rows, where the game's map only knows a paved square: its kerbs step back and forth like the teeth of a saw, so that each bus can leave on its own
  const row = (from, to, end) => Array.from({ length: to - from + 1 }, (_, i) => BAYS[from + i]).flatMap(([fx, fz, bx, bz], i, l) => { const n = l[i + 1]; return end > 0 ? [[fx, fz], [bx, bz], ...(n ? [[bx + .6, n[1] - .1]] : [])] : [[bx, bz], [fx, fz], ...(n ? [[n[2] - .5, fz]] : [])]; });
  const near = [[-4, 14], [8, 14], [22, 11.6], [30, 9.6], [42, 7.5], [43.4, 7.6], [43.9, 5.7], ...row(1, 6, 1), [149.4, 7.4], ...row(7, 7, 1), [178, 8.4], [186, 9]];
  const far = [[-4, 24], [12, 23], [20, 22.7], [34, 22.7], [36, 25], [38.5, 22.6], [42, 21.9], ...row(8, 14, -1), [168, 23.3], [170, 24.4], [171.3, 26.1], [171.7, 28.3], [172.4, 32], [186, 32]];
  const at = (l, x) => { for (let i = 1; i < l.length; i++) if (x <= l[i][0]) return l[i - 1][1] + (l[i][1] - l[i - 1][1]) * (x - l[i - 1][0]) / (l[i][0] - l[i - 1][0]); return l.at(-1)[1]; };
  const y = (x, z, up = .13) => { const p = place(x, z); return world.lie(...p) + SEA - LEVEL + up + .05 * Math.min(1, Math.max(0, (x - 160) / 8)); }, xs = [...new Set([...near, ...far].map((p) => p[0]).concat(Array.from({ length: 191 }, (_, i) => i - 4)))].sort((a, b) => a - b);
  const strip = (mat, hex, z0, z1, from, to, cell, scale, up) => { for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], c = xs[i + 1]; if (a < from || c > to) continue; const n = Math.max(1, Math.ceil(Math.max(z1(a) - z0(a), z1(c) - z0(c)) / cell)), p = (x, j) => { const l = z0(x), z = l + Math.max(0, z1(x) - l) * j / n; return [x, y(x, z, up), z]; }; for (let j = 0; j < n; j++) k.face(mat, hex, [p(a, j), p(a, j + 1), p(c, j + 1), p(c, j)], scale); } };
  const N = (x) => at(near, x), F = (x) => at(far, x), to = (v) => () => v, LIGHT = '#cfccc2', SLAB = '#a19e97';
  strip('yard', '#ffffff', N, F, -4, 186, 1.2, 2.6); strip('stand', '#ffffff', to(4.15), (x) => Math.min(5.25, N(x)), 24, 186, 1.6, 3.2); strip('stand', '#ffffff', to(5.25), N, 24, 53.8, 1.6, 3.2); strip('stand', '#ffffff', to(5.25), N, 149.2, 186, 1.6, 3.2);
  strip('slab', SLAB, to(5.4), N, 53.8, 149.2, 1.6, 2); strip('slab', LIGHT, to(5.25), to(5.4), 53.8, 149.2, 2, 2); // up to a straight line of light stone the walkway is paved, from there to the teeth it is concrete
  strip('stand', '#ffffff', F, to(28.7), 36, 53.3, 1.6, 3.2); strip('slab', SLAB, F, to(23.85), 53.3, 165.8, 1.6, 2); strip('slab', LIGHT, to(23.85), to(24), 53.3, 165.8, 2, 2); strip('stand', '#ffffff', to(24), to(28.7), 53.3, 165.8, 1.6, 3.2); strip('stand', '#ffffff', F, to(28.7), 165.8, 171.3, 1.6, 3.2);
  strip('slab', '#d8d8d2', to(14.72), to(14.84), 44, 166, 2, 2, .14); // the line between the two directions
  for (const [l, s] of [[near, 1], [far, -1]]) for (let i = 0; i + 1 < l.length; i++) { // the kerb: light stone, a hand above the asphalt
    const [a, b] = [l[i], l[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / d, ez = (b[1] - a[1]) / d, w = .28, n = Math.ceil(d / 2); if (s < 0 && (b[0] <= 36 && b[0] > 20 || a[0] >= 171.7)) continue; // open towards the street
    for (let j = 0; j < n; j++) { const p = (t, out, up) => { const x = a[0] + ex * t + ez * out * s, z = a[1] + ez * t - ex * out * s; return [x, y(x, z) + up, z]; }, t = d * j / n, u = d * (j + 1) / n + (j + 1 === n ? .1 : 0), q = [p(t, 0, .09), p(u, 0, .09), p(u, w, .09), p(t, w, .09)], v = [p(t, 0, 0), p(u, 0, 0), p(u, 0, .09), p(t, 0, .09)]; k.face('steelwork', LIGHT, s > 0 ? q : q.reverse(), 2); k.face('steelwork', '#b4b1a8', s > 0 ? v : v.reverse(), 2); }
  }
}
