// Villa Zanders (Hermann Otto Pflaume, 1874), after photographs on Wikimedia Commons (Bergisch Gladbach - Konrad-Adenauer-Platz - Villa Zanders 01 to 09 by Frank Vincentz; Villa Zanders.jpg, VillaZanders132 to 162).
// The survey gives the outline only: its flat roof hides the court with the entrance, which the height map of 2025 shows. So the house is built here as a whole.
// Frame: x along the side towards the market square (0 to 26.9), z out of it, the park behind it below -22.5; the entrance is on the left side, at x = 0. No photograph shows the right side.
import * as THREE from 'three';
import { arch, builder, rect, side } from './masonry.js';

const BRICK = '#dab48c', BAND = '#f8e8cf', STONE = '#f3e2c8', LIGHT = '#fff3dd', DARK = '#cfbfa5', SLATE = '#b4b7bc', LEAD = '#a3a7ab', WHITE = '#f1efe9', GUTTER = '#3b3f42', IRON = '#23272a';
const CUT = new Set([BAND, STONE, LIGHT, DARK]), FIRST = 5.55, TOP = 10.35, EAVE = 13.05, RIDGE = 16.9; // heights of the storeys: cornices, eaves, top of the roof

export function villa(world) {
  const b = builder(world, [23.9, 74.7], [-4.2, -8.8], 86.1, CUT); b.k.wear.age = .45; b.k.sky = 4;
  square(b); entrance(b); park(b); west(b); roofs(b); return b.k;
}

// ---- what all sides share ----
const clear = (x0, x1, holes) => { // what is left of a line between the holes
  let parts = [[x0, x1]]; for (const [a, c] of holes) parts = parts.flatMap(([p, q]) => (c <= p || a >= q ? [[p, q]] : [[p, a], [c, q]].filter(([m, n]) => n - m > .06))); return parts;
};
// A stretch of brick wall with its openings, the bands of stone and the cornices between the storeys. from, to: heights it covers.
function brick(l, x0, x1, openings, { from = 0, to = EAVE, z = 0, plinth = true } = {}) {
  const { box, wall, k } = l, stops = [[from, FIRST], [FIRST, TOP], [TOP, to]].filter(([a, c]) => c - a > .1 && a >= from - .01 && a < to);
  for (const [a, c] of stops) { k.wear.under = Math.min(c, to); wall('brickwall', BRICK, [[x0, a], [x1, a], [x1, Math.min(c, to)], [x0, Math.min(c, to)]], openings.filter((o) => o.y >= a && o.y < c), z - .34, z, 5); } k.wear.under = 99;
  if (plinth && from === 0) for (const [p, q] of clear(x0, x1, openings.filter((o) => o.y < .9).map((o) => [o.x - o.w / 2 - .05, o.x + o.w / 2 + .05]))) { box('render', DARK, p, q, -.6, .85, z - .3, z + .1); box('render', LIGHT, p, q, .85, .95, z - .3, z + .13); }
  for (const [y, h] of [[1.55, .26], [2.75, .28], [3.95, .28], [6.75, .26], [7.75, .26], [8.75, .26], [9.95, .2]]) { if (y < from || y + h > to) continue;
    for (const [p, q] of clear(x0, x1, openings.filter((o) => o.y - .5 < y + h && o.y + o.h + .5 > y).map((o) => [o.x - o.w / 2 - .3, o.x + o.w / 2 + .3]))) box('render', BAND, p, q, y, y + h, z - .1, z + .025); }
}
function cornices(l, x0, x1, z = 0, { first = true, top = true, eave = true } = {}) {
  const { box } = l;
  if (first) { box('render', STONE, x0, x1, FIRST - .02, FIRST + .14, z - .1, z + .12); box('render', LIGHT, x0, x1, FIRST + .14, FIRST + .27, z - .1, z + .26); box('render', DARK, x0, x1, FIRST + .27, FIRST + .32, z - .1, z + .32); for (let x = x0 + .1; x < x1 - .1; x += .24) box('brickwall', '#c99a62', x, x + .12, FIRST - .22, FIRST - .02, z - .05, z + .1, 5); }
  if (top) { box('render', STONE, x0, x1, TOP, TOP + .12, z - .1, z + .09); box('render', LIGHT, x0, x1, TOP + .12, TOP + .26, z - .1, z + .2); box('render', DARK, x0, x1, TOP + .26, TOP + .3, z - .1, z + .25); }
  if (eave) { box('render', LIGHT, x0, x1, 12.55, 12.8, z - .1, z + .1); for (let x = x0 + .12; x < x1 - .1; x += .42) box('render', STONE, x, x + .2, 12.8, 12.97, z - .1, z + .26); box('render', STONE, x0, x1, 12.97, 13.08, z - .1, z + .42); }
}
function corner(l, x, z = 0, w = .98, { from = .95, to = 12.55 } = {}) { // the corner pillars of panelled blocks
  const { box } = l, stack = (a, c, n) => { const h = (c - a) / n; for (let i = 0; i < n; i++) { const y = a + i * h; box('render', DARK, x - w / 2 + .04, x + w / 2 - .04, y, y + .05, z - .2, z + .06); box('render', LIGHT, x - w / 2, x + w / 2, y + .05, y + h, z - .2, z + .13); box('render', STONE, x - w / 2 + .12, x + w / 2 - .12, y + .15, y + h - .1, z, z + .165); } };
  if (from < 5) stack(from, FIRST - .6, 4); if (from < FIRST) { box('render', LIGHT, x - w / 2, x + w / 2, FIRST - .6, FIRST, z - .2, z + .13); l.picture('fluting', x, FIRST - .5, w - .3, .38, z + .14, { part: [0, 0, 1, .4] }); }
  if (to > TOP) { stack(FIRST + .32, TOP, 5); box('render', LIGHT, x - w / 2, x + w / 2, TOP + .3, 12.55, z - .2, z + .13); box('render', DARK, x - w / 2 + .14, x + w / 2 - .14, TOP + .5, 12.35, z, z + .135); box('render', STONE, x - w / 2 + .19, x + w / 2 - .19, TOP + .55, 12.3, z, z + .15); box('render', LIGHT, x - w / 2 - .06, x + w / 2 + .06, 12.4, 12.55, z - .2, z + .2); }
}
const pane = (l, o, z, how) => l.glaze(o, z - .24, { panes: [1, 1], frame: .075, hex: WHITE, ...how });
const around = (l, o, m, z, hex = LIGHT, deep = .07) => { // a frame of cut stone round an opening
  const s = l.outline({ ...o, x: o.x, y: o.y - .001, w: o.w + 2 * m, h: o.h + m, rise: o.rise ? o.rise + m * .6 : 0 }); s.holes.push(l.outline(o, 0, THREE.Path)); l.slab('render', hex, s, z - .32, z + deep);
};
function low(l, x, z = 0, { w = 1.3, y = 1.5, h = 2.65, french = false } = {}) { // ground floor: a flat arch with a keystone
  const o = french ? arch(x, .55, w, 3.6, .3) : arch(x, y, w, h, .28), t = o.y + o.h; around(l, o, .26, z); pane(l, o, z, { transom: french ? .7 : .68 }); l.box('render', STONE, x - .16, x + .16, t - .1, t + .42, z, z + .15); l.picture('rosette', x, t + .02, .24, .24, z + .16);
  if (french) l.picture('railing', x, .6, w, .95, z - .02); else { l.box('render', LIGHT, x - w / 2 - .34, x + w / 2 + .34, y - .16, y, z - .3, z + .16); l.box('render', STONE, x - w / 2 - .26, x + w / 2 + .26, y - .55, y - .16, z - .1, z + .05); }
  return o;
}
function tall(l, x, z = 0, { hood = 'flat', w = 1.25, blind = false } = {}) { // first floor: a frame with consoles under a straight or a round hood
  const o = rect(x, 6.7, w, 2.4), { box } = l; around(l, o, .28, z); if (blind) box('brickwall', BRICK, x - w / 2, x + w / 2, o.y, o.y + o.h, z - .2, z - .12, 5); else pane(l, o, z, { transom: .7 });
  box('render', STONE, x - w / 2 - .28, x + w / 2 + .28, 6.02, 6.56, z - .1, z + .06); box('render', LIGHT, x - w / 2 - .12, x + w / 2 + .12, 6.12, 6.44, z, z + .085); box('render', LIGHT, x - w / 2 - .4, x + w / 2 + .4, 6.56, 6.7, z - .3, z + .17);
  for (const s of [-1, 1]) { const c = x + s * (w / 2 + .24); box('render', STONE, c - .1, c + .1, 8.75, 9.4, z, z + .13); box('render', LIGHT, c - .12, c + .12, 9.2, 9.42, z, z + .26); }
  box('render', LIGHT, x - w / 2 - .46, x + w / 2 + .46, 9.42, 9.54, z - .1, z + .33); box('render', DARK, x - w / 2 - .52, x + w / 2 + .52, 9.54, 9.6, z - .1, z + .39);
  if (hood === 'round') { const r = w / 2 + .5, s = new THREE.Shape(); s.moveTo(x - r, 9.6); s.quadraticCurveTo(x, 10.35, x + r, 9.6); l.slab('render', DARK, s, z - .1, z + .34); const q = new THREE.Shape(); q.moveTo(x - r + .22, 9.62); q.quadraticCurveTo(x, 10.16, x + r - .22, 9.62); l.slab('render', LIGHT, q, z, z + .36); l.picture('shell', x, 9.72, .62, .5, z + .38); }
  return o;
}
function twin(l, x, z = 0) { // top floor: two narrow windows and the stone between them
  const os = [-.48, .48].map((d) => rect(x + d, 10.95, .72, 1.5)), { box } = l; for (const o of os) pane(l, o, z, { lights: 1 });
  box('render', LIGHT, x - 1.12, x + 1.12, 12.45, 12.56, z - .3, z + .05); box('render', LIGHT, x - 1.12, x + 1.12, 10.65, 10.95, z - .3, z + .05); for (const s of [-1, 1]) box('render', LIGHT, x + s * .98 - .14, x + s * .98 + .14, 10.95, 12.45, z - .3, z + .05); box('render', STONE, x - .12, x + .12, 10.95, 12.45, z - .3, z + .07); l.picture('rosette', x, 12.02, .2, .2, z + .08);
  return os;
}
const pillar = (l, x, z, y0, y1, w = .5) => { l.box('render', LIGHT, x - w / 2, x + w / 2, y0, y1, z - .1, z + .1); l.picture('fluting', x, y0 + 1.2, w - .08, y1 - y0 - 1.75, z + .11); l.picture('capital', x, y1 - .6, w + .2, .6, z + .12); l.box('render', STONE, x - w / 2 - .06, x + w / 2 + .06, y0, y0 + 1.1, z - .1, z + .16); };

// A mansard roof over a rectangle: the slates start wide over the eaves and get steep. sides: which of front, right, back, left are drawn.
const PROFILE = [[.72, 13.1], [.2, 13.62], [-.32, 14.55], [-1.3, RIDGE]];
function mansard(k, x0, x1, z0, z1) {
  const ring = ([d, y]) => [[x0 - d, y, z1 + d], [x1 + d, y, z1 + d], [x1 + d, y, z0 - d], [x0 - d, y, z0 - d]];
  for (let i = 0; i < PROFILE.length - 1; i++) { const a = ring(PROFILE[i]), c = ring(PROFILE[i + 1]); for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; k.face('slates', SLATE, [a[j], a[m], c[m], c[j]], 3.4); const v = new THREE.Vector3(...a[j]), w = new THREE.Vector3(...c[j]), g = new THREE.CylinderGeometry(.06, .06, v.distanceTo(w), 5, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), w.clone().sub(v).normalize())).translate((v.x + w.x) / 2, (v.y + w.y) / 2, (v.z + w.z) / 2); k.add('render', g, LEAD); } }
  k.face('render', LEAD, ring(PROFILE.at(-1))); const [d] = PROFILE.at(-1), X0 = x0 - d, X1 = x1 + d, Z0 = z0 - d, Z1 = z1 + d; // the rim, with a knob on every corner
  for (const [a, c, p, q] of [[X0, X1, Z1, Z1], [X0, X1, Z0, Z0], [X0, X0, Z0, Z1], [X1, X1, Z0, Z1]]) k.box('render', LEAD, a - .1, c + .1, RIDGE - .14, RIDGE + .1, p - .1, q + .1); for (const x of [X0, X1]) for (const z of [Z0, Z1]) k.box('render', LEAD, x - .2, x + .2, RIDGE + .1, RIDGE + .24, z - .2, z + .2);
  for (const [a, c, p, q] of [[x0 - .76, x1 + .76, z1 + .6, z1 + .78], [x0 - .76, x1 + .76, z0 - .78, z0 - .6], [x0 - .78, x0 - .6, z0 - .76, z1 + .76], [x1 + .6, x1 + .78, z0 - .76, z1 + .76]]) k.box('render', GUTTER, a, c, 13.0, 13.15, p, q); // gutters
  k.face('render', DARK, [[x0 - .7, 13.06, z0 - .7], [x1 + .7, 13.06, z0 - .7], [x1 + .7, 13.06, z1 + .7], [x0 - .7, 13.06, z1 + .7]]);
}
function dormer(l, x, z = 0) { // a window in the slates, like a little temple
  const { box, k } = l, Z = z + .12, o = rect(x, 14.15, .82, 1.15); l.wall('render', '#9da1a2', [[x - .62, 13.95], [x + .62, 13.95], [x + .62, 15.5], [x - .62, 15.5]], [o], Z - .2, Z); l.glaze(o, Z - .16, { panes: [1, 3], frame: .06 });
  box('slates', SLATE, x - .6, x + .6, 13.95, 15.5, Z - 1.8, Z - .2, 3.4); for (const s of [-1, 1]) box('render', '#adb1b1', x + s * .55 - .07, x + s * .55 + .07, 14, 15.45, Z, Z + .07); box('render', LEAD, x - .82, x + .82, 15.45, 15.58, Z - 1.9, Z + .24); k.gable('render', '#9da1a2', x - .7, x + .7, 15.58, 16.06, Z - 1.9, Z + .1); k.ridge(LEAD, x - .86, x + .86, 15.56, 16.18, Z - 1.9, Z + .28, 'render');
}

// ---- the sides ----
function square(b) { // towards the market square: two pavilions, and between them the garden door
  const l = side(b, 0, 0), { box, k } = l, A = [[0, 10.1], [16.8, 26.9]], C = 13.45, Z = -.5, at = [[2.75, 7.35], [19.55, 24.15]];
  A.forEach(([x0, x1], i) => { const os = at[i].flatMap((x) => [low(l, x), tall(l, x, 0, { hood: 'round' }), ...twin(l, x)]); brick(l, x0, x1, os); cornices(l, x0 - .02, x1 + .02); corner(l, x0 + .49); corner(l, x1 - .49); });
  const big = [rect(C, 5.95, 1.6, 3.25), rect(C - 2.12, 5.95, 1.05, 3.1), rect(C + 2.12, 5.95, 1.05, 3.1)], up = [C - .75, C + .75].map((x) => rect(x, 10.95, 1.05, 1.5)), door = rect(C, .85, 1.75, 2.5), sides = [-1, 1].map((s) => rect(C + s * 2.2, 1.45, .95, 1.75));
  brick(l, 10.1, 16.8, [...big, ...up], { from: FIRST, z: Z }); cornices(l, 10.1, 16.8, Z, { first: false }); big.forEach((o, i) => { around(l, o, .24, Z); pane(l, o, Z, { lights: i ? 1 : 2, transom: .74 }); l.bar(o.x - o.w / 2, o.x + o.w / 2, o.y + .75, o.y + .85, Z - .24, WHITE, .1); });
  box('render', LIGHT, C - 1.25, C + 1.25, 9.5, 9.62, Z, Z + .34); for (const s of [-1, 1]) { box('render', STONE, C + s * .98 - .09, C + s * .98 + .09, 8.8, 9.5, Z, Z + .22); pillar(l, C + s * 1.4, Z + .02, 5.95, 10.3, .42); box('render', LIGHT, C + s * 1.5 - .16, C + s * 1.5 + .16, 10.65, 12.55, Z, Z + .09); } for (const o of up) pane(l, o, Z, {}); box('render', LIGHT, C - .2, C + .2, 10.65, 12.55, Z - .3, Z + .08); box('render', LIGHT, C - 1.66, C + 1.66, 10.65, 10.95, Z - .3, Z + .06);
  const P = -.12; k.wear.under = 5.2; l.wall('ashlar', STONE, [[10.1, -.4], [16.8, -.4], [16.8, 5.3], [10.1, 5.3]], [door, ...sides, arch(C, 3.6, 2, 1.05, 1)], P - .7, P); k.wear.under = 99; box('render', LIGHT, 10.1, 16.8, 5.3, 5.55, P - .8, P + .12); box('render', DARK, 10.1, 16.8, 5.55, 5.72, P - .8, P + .3);
  box('render', LIGHT, C - 1.1, C + 1.1, 3.6, 4.7, P - .3, P - .16); l.picture('crest', C, 3.62, 2.06, 1.1, P - .14); l.picture('whitedoor', C, .85, 1.75, 2.5, P - .3); box('render', LIGHT, C - 1.12, C + 1.12, 3.4, 3.58, P - .2, P + .12);
  for (const s of [-1, 1]) { l.box('render', LIGHT, C + s * 1.38 - .24, C + s * 1.38 + .24, .85, 5.25, P, P + .16); box('render', STONE, C + s * 1.38 - .14, C + s * 1.38 + .14, 1.6, 4.2, P + .1, P + .185); k.wear.under = 99; l.picture('cartouche', C + s * 2.2, 3.55, 1.05, 1.4, P + .03); const o = sides[(s + 1) / 2]; around(l, o, .16, P); pane(l, o, P, { lights: 1 }); box('render', LIGHT, o.x - .7, o.x + .7, 1.3, 1.45, P, P + .14); k.round('render', '#e8e6dd', C + s * 1.38, P + .42, [[0, 3.02], [.13, 3.08], [.17, 3.22], [.13, 3.36], [0, 3.42]], 10); box('render', IRON, C + s * 1.38 - .03, C + s * 1.38 + .03, 3.38, 3.44, P, P + .42); }
  box('render', '#77736a', 9.3, 17.6, -.5, .85, P, 1.1); for (let i = 1; i < 5; i++) box('render', i % 2 ? '#7d796f' : '#77736a', 9.3 - i * .02, 17.6 + i * .02, -.5, .85 - i * .17, 1.1, 1.1 + i * .32);
  l.pipe(10.25, Z + .18, .9, 13, '#7a8288', .06); l.pipe(16.65, Z + .18, .9, 13, '#7a8288', .06);
}

function entrance(b) { // the court between two pavilions, narrow wings beside a deep recess, and the porch that fills it; x: from the park (0) to the square (22.5)
  const l = side(b, 0, -22.5, -90), { box, k } = l, C = 11.25;
  for (const [x0, x1] of [[0, 7.45], [15.05, 22.5]]) { const xs = [x0 + 2.35, x1 - 2.35], os = xs.flatMap((x) => [low(l, x), tall(l, x), ...twin(l, x)]); brick(l, x0, x1, os); cornices(l, x0 - .02, x1 + .02); corner(l, x0 + .49); corner(l, x1 - .49); }
  const Z = -.85, wings = [[7.45, 9.8], [12.7, 15.05]], bars = [8.45, 14.05].map((x) => arch(x, 2, .95, 1.85, .22)), cellar = [8.45, 14.05].map((x) => rect(x, .3, 1, .5)); brick(l, 7.45, 15.05, [...bars, ...cellar], { to: FIRST, z: Z, plinth: false }); box('render', DARK, 7.45, 15.05, -.5, .3, Z - .2, Z + .08); box('render', LIGHT, 7.45, 15.05, .8, .95, Z - .2, Z + .1); cornices(l, 7.45, 9.8, Z, { top: false, eave: false }); cornices(l, 12.7, 15.05, Z, { top: false, eave: false });
  for (const o of bars) { around(l, o, .24, Z); pane(l, o, Z, { lights: 1, kind: 0 }); l.picture('bars', o.x, o.y, o.w, o.h, Z - .08); box('render', STONE, o.x - .12, o.x + .12, o.y + o.h - .05, o.y + o.h + .32, Z, Z + .13); box('render', LIGHT, o.x - .8, o.x + .8, 1.84, 2, Z - .2, Z + .14); } for (const o of cellar) l.picture('cellar', o.x, o.y, o.w, o.h, Z - .1);
  wings.forEach(([x0, x1], i) => { // the wings: stone, a small window under an arched one, between flat pillars
    const x = i ? 13.8 : 8.7, small = rect(x, 6.45, .95, 1.15), round = arch(x, 8.35, 1, 1.75), inner = i ? x0 + .3 : x1 - .3, outer = i ? x1 - .22 : x0 + .22; k.wear.under = TOP; l.wall('ashlar', STONE, [[x0, FIRST], [x1, FIRST], [x1, TOP + .3], [x0, TOP + .3]], [small, round], Z - .3, Z); k.wear.under = 99; pane(l, small, Z, {}); around(l, small, .16, Z, LIGHT, .06); pane(l, round, Z, { transom: .56 }); around(l, round, .22, Z, LIGHT, .08); box('render', LIGHT, x - .7, x + .7, 6.3, 6.45, Z, Z + .14); box('render', LIGHT, x - .72, x + .72, 8.2, 8.35, Z, Z + .16);
    pillar(l, inner, Z + .02, 5.9, TOP, .46); pillar(l, outer, Z + .02, 5.9, TOP, .4); box('render', LIGHT, x0, x1, TOP, TOP + .22, Z - 6.4, Z + .2); box('render', DARK, x0 - (i ? .15 : 0), x1 + (i ? 0 : .15), TOP + .22, TOP + .32, Z - 6.4, Z + .34); const e = i ? x0 - .2 : x1 + .2, a = i ? x1 : x0;
    k.face('slates', SLATE, i ? [[e, TOP + .3, Z + .4], [a, TOP + .3, Z + .4], [a, 12.4, Z - 1.1], [x0 + .7, 12.4, Z - 1.1]] : [[a, TOP + .3, Z + .4], [e, TOP + .3, Z + .4], [x1 - .7, 12.4, Z - 1.1], [a, 12.4, Z - 1.1]], 3.4); k.face('slates', SLATE, i ? [[e, TOP + .3, Z - 6.4], [e, TOP + .3, Z + .4], [x0 + .7, 12.4, Z - 1.1], [x0 + .7, 12.4, Z - 6.4]] : [[e, TOP + .3, Z + .4], [e, TOP + .3, Z - 6.4], [x1 - .7, 12.4, Z - 6.4], [x1 - .7, 12.4, Z - 1.1]], 3.4); k.face('render', LEAD, [[Math.min(a, i ? x0 + .7 : x1 - .7), 12.4, Z - 1.1], [Math.max(a, i ? x0 + .7 : x1 - .7), 12.4, Z - 1.1], [Math.max(a, i ? x0 + .7 : x1 - .7), 12.4, Z - 6.4], [Math.min(a, i ? x0 + .7 : x1 - .7), 12.4, Z - 6.4]]);
    const f = i ? x0 : x1; box('brickwall', BRICK, f - (i ? 0 : .3), f + (i ? .3 : 0), FIRST, TOP, Z - 6.4, Z - .3, 5); for (const y of [6.75, 7.75, 8.75]) box('render', BAND, f - .025, f + .025, y, y + .26, Z - 6.4, Z - .3); l.pipe(i ? x0 - .12 : x1 + .12, Z + .1, 5.9, TOP + .2, '#7a8288', .05); });
  // the end of the recess: a window under a pediment, and above it a round one in the slates
  const R = -6.7, w = rect(C, 7.25, 1.25, 1.6); brick(l, 9.7, 12.8, [w], { from: FIRST, to: 9.9, z: R }); around(l, w, .22, R); pane(l, w, R, { transom: .68 }); box('render', LIGHT, C - 1.05, C + 1.05, 9.05, 9.2, R, R + .3); k.gable('render', LIGHT, C - 1.1, C + 1.1, 9.2, 9.62, R, R + .26); k.ridge(DARK, C - 1.18, C + 1.18, 9.18, 9.72, R, R + .32, 'render'); box('render', LIGHT, 9.7, 12.8, 9.72, 9.9, R - .2, R + .36); for (const [y0, z0, y1, z1] of [[9.9, R + .32, 11.7, R + .12], [11.7, R + .12, 13.25, R], [13.25, R, 14.6, R - 1.2]]) k.face('slates', SLATE, [[y0 < 12 ? 9.6 : 7.45, y0, z0], [y0 < 12 ? 12.9 : 15.05, y0, z0], [y0 < 12 ? 12.9 : 15.05, y1, z1], [y0 < 12 ? 9.6 : 7.45, y1, z1]], 3.4); l.picture('oculus', C, 9.95, 1.4, 1.6, R + .35, { tilt: -.11 });
  // the porch
  const P = .25, door = arch(C, .15, 2.3, 4.6); k.wear.under = 5; l.wall('ashlar', STONE, [[8.95, -.5], [13.55, -.5], [13.55, 5.05], [8.95, 5.05]], [door], P - .9, P); k.wear.under = 99; box('render', STONE, 8.95, 13.55, 4.9, 5.05, Z - 5.6, P); l.picture('portal', C, .15, 2.3, 4.6, P - .75, { shape: l.outline(door) }); box('render', DARK, C - 1.5, C + 1.5, -.4, .15, P - .8, P + .35);
  for (let i = 0; i < 2; i++) { const s = new THREE.Shape(), r = [1.18, 1.42][i], y = 3.6; for (let j = 0; j <= 18; j++) { const a = j * Math.PI / 18; s[j ? 'lineTo' : 'moveTo'](C + Math.cos(a) * (r + .07), y + Math.sin(a) * (r + .07)); } for (let j = 18; j >= 0; j--) { const a = j * Math.PI / 18; s.lineTo(C + Math.cos(a) * r, y + Math.sin(a) * r); } s.closePath(); l.slab('render', LIGHT, s, P - .05, P + .09); }
  box('render', LIGHT, C - .17, C + .17, 4.65, 5.12, P, P + .22); for (const s of [-1, 1]) { const x = C + s * 1.92; box('render', LIGHT, x - .32, x + .32, .3, 4.55, P, P + .14); box('render', STONE, x - .2, x + .2, 1.5, 4.2, P, P + .165); box('render', LIGHT, x - .38, x + .38, -.5, .95, P - .05, P + .22); box('render', LIGHT, x - .4, x + .4, 4.55, 4.72, P, P + .24); box('render', LIGHT, C + s * 1.2 - .16, C + s * 1.2 + .16, 3.45, 3.6, P - .1, P + .14);
    k.round('render', IRON, x, P + .42, [[0, 2.95], [.05, 3.02], [.15, 3.2], [.17, 3.55], [.2, 3.58], [.05, 3.75], [0, 3.85]], 6); k.round('render', '#d9d2bb', x, P + .42, [[.155, 3.22], [.172, 3.52]], 6); box('render', IRON, x - .02, x + .02, 3.1, 3.14, P, P + .4); }
  box('render', LIGHT, 8.85, 13.65, 5.05, 5.3, P - 1, P + .1); for (let x = 8.95; x < 13.5; x += .3) box('render', STONE, x, x + .15, 5.3, 5.42, P - .1, P + .2); box('render', LIGHT, 8.7, 13.8, 5.42, 5.56, P - 1, P + .42); k.gable('render', STONE, 9, 13.5, 5.56, 6.5, P - 1, P + .12); k.ridge(LIGHT, 8.6, 13.9, 5.54, 6.68, P - 1.1, P + .44, 'render'); k.ridge(LEAD, 8.56, 13.94, 5.6, 6.76, P - 1.1, P + .4, 'render'); l.picture('shell', C, 6.35, .75, .75, P + .47);
  k.face('render', LEAD, [[9, 5.7, P - 1], [13.5, 5.7, P - 1], [13.5, 5.8, R], [9, 5.8, R]]); for (const x of [7.62, 14.88]) l.pipe(x, Z + .14, .1, TOP, '#7a8288', .055); for (const x of [8.8, 13.7]) l.pipe(x, .02, .1, 5.5, '#7a8288', .055);
}

function park(b) { // towards the lawn: the sun room with its columns, a pavilion, and a low wing; x: from the right side of the house (0)
  const l = side(b, 26.9, -22.5, 180), { box, k } = l, T = 5.5, F = 4.4;
  // the walls behind the terraces
  const back = [tall(l, 2.9, 0, { blind: true }), tall(l, 7, 0, {}), ...twin(l, 2.9), ...twin(l, 7)]; brick(l, 0, 9.4, back, { from: FIRST }); cornices(l, 0, 9.4, 0, { first: false }); corner(l, .49, 0, .98, { from: FIRST });
  const more = [tall(l, 19.4), tall(l, 23.6), ...twin(l, 19.4), rect(23.6, 10.95, .85, 1.5)]; brick(l, 17.3, 26.9, more, { from: FIRST }); pane(l, more.at(-1), 0, { lights: 1 }); cornices(l, 17.3, 26.9, 0, { first: false }); corner(l, 26.41, 0, .98, { from: FIRST });
  // the pavilion
  const p = side(b, 17.6, -22.5 - F, 180), xs = [2.55, 5.55], os = xs.flatMap((x) => [low(p, x, 0, { french: true }), tall(p, x), ...twin(p, x)]); brick(p, 0, 8.1, os); cornices(p, -.02, 8.12); corner(p, .49); corner(p, 7.61); p.pipe(-.12, -.3, .1, 13, '#7a8288', .06);
  for (const [x, turn, from] of [[17.6, 90, -22.5 - F], [9.5, -90, -22.5 - F]]) { const q = side(b, x, turn > 0 ? -22.5 : from, turn); brick(q, 0, F, [], { from: 0 }); cornices(q, 0, F); corner(q, turn > 0 ? F - .49 : .49); }
  // the sun room
  const S = 3.9, n = 4, step = 8.6 / n; box('render', DARK, .5, 9.3, -.6, .7, 0, S + .1); box('render', LIGHT, .5, 9.3, .7, .82, 0, S + .16);
  const lights = (q, c, w) => { const o = rect(c, .85, w, 3.85); q.glaze(o, -.35, { lights: 3, panes: [1, 1], transom: .68, frame: .1, kind: 0 }); }, column = (x, z) => { k.round('ashlar', LIGHT, x, z, [[.3, .82], [.3, .95], [.25, 1.02], [.24, 2.4], [.21, 4.4], [.26, 4.46]], 14); box('render', LIGHT, x - .33, x + .33, 4.46, 4.7, z - .28, z + .28); for (const s of [-1, 1]) k.add('render', new THREE.CylinderGeometry(.13, .13, .5, 10).rotateX(Math.PI / 2).translate(x + s * .27, 4.44, z), LIGHT); };
  const f = side(b, 26.9, -22.5 - S, 180); for (let i = 0; i < n; i++) lights(f, .7 + step * (i + .5), step - .5); for (let i = 0; i <= n; i++) column(.75 + step * i, S - .2); const e = side(b, 26.4, -22.5, 90); lights(e, 1.9, 2.9);
  const terrace = (x0, x1, d) => { box('render', LIGHT, x0, x1, 4.7, 5, 0, d); box('render', STONE, x0, x1, 5, 5.3, 0, d - .04); box('render', LIGHT, x0 - .12, x1 + .12, 5.3, T, 0, d + .2); box('render', DARK, x0 - .16, x1 + .16, T, T + .06, 0, d + .25); const m = Math.round((x1 - x0) / 2.1); for (let i = 0; i <= m; i++) { const x = x0 + .2 + (x1 - x0 - .4) * i / m; box('render', LIGHT, x - .22, x + .22, T, 6.25, d - .4, d + .04); box('render', STONE, x - .27, x + .27, 6.25, 6.36, d - .45, d + .09); if (i) { const w = (x1 - x0 - .4) / m - .44; l.picture('railing', x - .22 - w / 2, T, w, .75, d - .18); box('render', LIGHT, x - .22 - w, x - .22, T, 5.72, d - .3, d - .06); } } };
  terrace(.5, 9.3, S); for (let i = 0; i < 3; i++) box('render', '#8a8578', 4.2, 6, -.5, .7 - i * .22, S, S + .4 + i * .3);
  // the low wing on the other side
  const D = 3.8, a = side(b, 9.5, -22.5 - D, 180), wins = [1.6, 4.35, 7.1].map((x) => rect(x, 1.35, 1.2, 2.5)); brick(a, 0, 8.7, wins, { to: 4.75 }); for (const o of wins) { around(a, o, .24, 0); pane(a, o, 0, { transom: .68 }); a.box('render', LIGHT, o.x - .9, o.x + .9, 1.2, 1.35, 0, .15); } corner(a, 8.21, 0, .98, { to: 5 }); const h = side(b, .8, -22.5 - D, -90), win = rect(1.9, 1.35, 1.2, 2.5); brick(h, 0, D, [win], { to: 4.75 }); around(h, win, .24, 0); pane(h, win, 0, { transom: .68 }); terrace(17.4, 26.1, D); h.box('render', LIGHT, 0, D, 4.7, 5.3, -.1, .04); h.box('render', LIGHT, -.1, D, 5.3, T, -.1, .2); h.box('render', LIGHT, .4, D - .1, T, 5.75, -.3, 0); h.picture('railing', D / 2, 5.6, D - .5, .7, -.12);
}

function west(b) { // the side towards Laurentiusstraße; only its outline is known, so it follows the others
  const l = side(b, 26.9, 0, 90), { k } = l, xs = [2.75, 6, 16.2, 19.8], os = xs.flatMap((x) => [low(l, x), tall(l, x), ...twin(l, x)]); brick(l, 0, 22.5, os); cornices(l, -.02, 22.52); corner(l, .49); corner(l, 22.01);
  for (const [x, z, w, turn] of [[8.3, 0, 1.95, 45], [9.7, 1.4, 2.8, 0], [12.5, 1.4, 1.95, -45]]) { const q = side(l, x, z, -turn), c = w / 2, holes = [rect(c, 1.5, w > 2 ? 1.5 : .95, 2.6), rect(c, 6.7, w > 2 ? 1.5 : .95, 2.4), rect(c, 10.95, w > 2 ? 1.3 : .85, 1.5)]; q.k.wear.under = 12.5; q.wall('ashlar', STONE, [[0, -.5], [w, -.5], [w, 12.6], [0, 12.6]], holes, -.3, 0); q.k.wear.under = 99; holes.forEach((o, i) => { pane(q, o, 0, { lights: w > 2 ? 2 : 1, transom: i < 2 ? .7 : undefined }); q.box('render', LIGHT, o.x - o.w / 2 - .15, o.x + o.w / 2 + .15, o.y - .15, o.y, -.1, .12); }); cornices(q, -.05, w + .05); }
  k.face('render', LEAD, [[8.3, 13.12, 0], [9.6, 13.12, 1.6], [12.6, 13.12, 1.6], [13.9, 13.12, 0]]);
}

function roofs(b) {
  const { k } = b; mansard(k, 7.6, 26.9, -22.5, -.5); mansard(k, 0, 10.1, -7.45, 0); mansard(k, 16.8, 26.9, -7.45, 0); mansard(k, 0, 10.1, -22.5, -15.05); mansard(k, 9.5, 17.6, -26.9, -18);
  const n = side(b, 0, 0), e = side(b, 0, -22.5, -90), s = side(b, 26.9, -22.5, 180), p = side(b, 17.6, -26.9, 180), w = side(b, 26.9, 0, 90); for (const x of [5.05, 21.85]) dormer(n, x); dormer(n, 13.45, -.5); for (const x of [3.72, 18.78]) dormer(e, x); dormer(p, 4.05); for (const x of [4.4, 18.2]) dormer(w, x);
  for (const x of [5.1, 21.6]) { s.box('render', '#4d5257', x - 1.75, x + 1.75, 15.35, 15.5, -2.4, .3); s.box('slates', SLATE, x - 1.6, x + 1.6, 14, 15.35, -2.4, -.06, 3.4); for (const d of [-1, 0, 1]) s.glaze(rect(x + d, 14.2, .85, .95), -.05, { panes: [1, 2], frame: .06 }); }
  k.box('render', '#6b6a66', 10.6, 11.9, 16, 18.1, -14.6, -13.8); k.box('render', LEAD, 10.5, 12, 18.1, 18.25, -14.7, -13.7); k.box('render', LEAD, 11, 24, RIDGE, RIDGE + .12, -14, -6);
}
