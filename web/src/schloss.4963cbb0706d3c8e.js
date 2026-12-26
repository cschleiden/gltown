// Schloss Bensberg (Matteo Alberti, 1703 to 1711): a court open to the west between two towers, five domes, and long wings with arcades.
// The outline is that of the land register, the ground that of the state's 1 m survey. Storeys, windows, domes and colours follow photographs on Wikimedia Commons:
// "Bergisch Gladbach Bensberg - Schloss 01 to 21 ies.jpg" (Frank Vincentz), "Schloss Bensberg, Bergisch Gladbach-40085, 40088.jpg" (Raimond Spekking), "Neues Schloss Bensberg, June 2021.jpg", "Aerial image of the Bensberg Castle (view from the southeast).jpg" (Carsten Steger).
// Frame: x to the right (south) along the front from the middle of the court, z out of the front (towards Köln), y up from the paving of the court. Both halves are alike, so most is drawn once and mirrored.
import * as THREE from 'three';
import { fountain } from './fountain.js';
import { arch, builder, rect, side } from './masonry.js';

const WALL = '#fbfaf5', TRIM = '#c9c5b9', LIGHT = '#d6d3c8', DARK = '#aeaa9f', LEAD = '#8d9396', SEAM = '#c2c8ca', SLATE = '#5c5f65', SLATED = '#747d88', GUTTER = '#35373a', WHITE = '#f3f2ee', IRON = '#25282b', STONE = '#b3aea2', RUBBLE = '#a8968a', GLASS = '#dfe3e4';
const CUT = new Set([STONE]);
const G = 6.05, F = 12.3, S = 18.35, E = 22.5; // the main house: cornice over the ground floor, bands over the first and the second, eaves
const M = 11.9, W = 16.35; // the wings: band under the low top storey, eaves
const YARD = -4.6; // the yards beside the house lie lower; walls reach down to there in rubble

export function schloss(world, site) {
  const [X, Z, a] = site.at, c = Math.cos(a), s = Math.sin(a), at = (x, z) => [X + x * c + z * s, Z - x * s + z * c], b = builder(world, [X, Z], [s, c], site.base, CUT); b.k.wear.age = .16; b.k.sky = 2; b.k.lantern = (x, y, z, e) => { const [u, w] = at(x, z); (world.lanterns ??= []).push({ x: u, y: y + site.base - 80, z: w, e }); }; // lit in the evening (night.js)
  const ground = (x, z) => world.lie(...at(x, z)) + 80 - site.base;
  house(b); wings(b); domes(b); roofs(b); annexes(b); barracks(b); entrance(b, ground); court(b, ground); gardens(b, ground);
  // where nobody can walk
  const block = (P, top) => { const q = P.map((p) => at(...p)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % q.length], top + site.base - 80)); }, flip = (P) => P.map(([x, z]) => [-x, z]).reverse();
  block([[-10.9, 0], [10.9, 0], [10.9, 9.5], [20.4, 9.5], [20.4, 19.6], [19.9, 19.6], [19.9, 30.4], [30.9, 30.4], [30.9, -10.6], [12.6, -10.6], [12.6, -17.3], [4.8, -17.3], [4.8, -21.7], [-4.8, -21.7], [-4.8, -17.3], [-12.6, -17.3], [-12.6, -10.6], [-30.9, -10.6], [-30.9, 30.4], [-19.9, 30.4], [-19.9, 19.6], [-20.4, 19.6], [-20.4, 9.5], [-10.9, 9.5]], E);
  for (const P of [[[36, 19.6], [50, 19.6], [50, 66.4], [55, 66.4], [55, 81.4], [37.4, 81.4], [37.4, 30.4], [36, 30.4]], [[50, 22], [75, 22], [75, 36], [50, 36]], [[55.4, 93], [67, 93], [67, 126.4], [55.4, 126.4]], [[6.4, 124.4], [16.8, 124.4], [16.8, 134], [6.4, 134]]]) { block(P, W); block(flip(P), W); }
  const well = ground(0, 30.3); block([...Array(16).keys()].map((i) => [3.75 * Math.sin(i * Math.PI / 8), 30.3 + 3.75 * Math.cos(i * Math.PI / 8)]), well + .5);
  const g = new THREE.Group(); g.add(...b.k.done(world.mats).children, fountain(world, { at: at(0, 30.3), y: well + .43 + site.base - 80, r: 3.3, jets: [[0, 0, 2.6], ...[...Array(8).keys()].map((i) => [Math.cos(i * Math.PI / 4) * 1.1, Math.sin(i * Math.PI / 4) * 1.1, 1.4])] })); return g;
}

// ---- tools of this house ----
const run = (b, p, q) => { const dx = q[0] - p[0], dz = q[1] - p[1], w = Math.hypot(dx, dz); return Object.assign(side(b, p[0], p[1], Math.atan2(-dz, dx) * 180 / Math.PI), { w }); }; // a front from p to q, left to right as seen from outside
const both = (b, p, q, draw) => { draw(run(b, p, q), (u) => u, 1); const l = run(b, [-q[0], q[1]], [-p[0], p[1]]); draw(l, (u) => l.w - u, -1); }; // the same front on both halves
const ring = (l, o, m, hex, z0, z1) => { const s = l.outline({ ...o, y: o.y - m, w: o.w + 2 * m, h: o.h + 2 * m, rise: o.rise ? o.rise + m : 0 }); s.holes.push(l.outline(o, 0, THREE.Path)); l.slab('render', hex, s, z0, z1); };

// A window with its frame of grey stone. floor: 0 ground, 1 first, 2 second, 3 the low one under the eaves; hood: 'tri' or 'round' on the first floor.
function win(l, x, floor, { hood = 'tri', w = 1.4, blind = false, wing = false, base = 0 } = {}) {
  const o = [rect(x, 1.25, w, 3), rect(x, G + 1.05, w, 2.95), rect(x, F + 1.1, w, 2.8), wing ? rect(x, M + 1.1, w, 1.55) : rect(x, S + .95, w, 1.4)][floor], { box } = l, r = w / 2, m = .3, top = o.y + o.h; o.y += base;
  ring(l, o, m, TRIM, -.3, .08); if (blind) box('render', WALL, x - r, x + r, o.y, top, -.2, -.05); else l.glaze(o, -.24, { panes: [2, floor === 3 ? 3 : 5], transom: floor === 3 ? undefined : .6, frame: .08, hex: WHITE });
  box('render', LIGHT, x - .15, x + .15, top - .02, top + m + .06, 0, .13); // keystone
  if (floor === 3) return o;
  box('render', DARK, x - r - .42, x + r + .42, o.y - .16, o.y, -.1, .2);
  if (floor === 1) { box('render', TRIM, x - r - .3, x + r + .3, G + .1, o.y - .16, 0, .06); box('render', WALL, x - r - .12, x + r + .12, G + .3, o.y - .28, 0, .075); }
  else for (const s of [-1, 1]) { const c = x + s * (r + .16); box('render', TRIM, c - .12, c + .12, o.y - .5, o.y - .16, 0, .15); box('render', TRIM, c - .08, c + .08, o.y - .62, o.y - .5, 0, .09); }
  const y = top + m, e = r + .5; box('render', TRIM, x - e + .1, x + e - .1, y, y + .12, 0, .16); box('render', DARK, x - e, x + e, y + .12, y + .24, 0, .32);
  if (floor === 0) for (const s of [-1, 1]) box('render', TRIM, x + s * (r + .2) - .11, x + s * (r + .2) + .11, y - .32, y + .1, 0, .18);
  if (floor === 1) { const h = .56, P = (k, up) => { const g = new THREE.Shape(), q = e - k; g.moveTo(x - q, y + .24); if (hood === 'round') g.quadraticCurveTo(x, y + .24 + 2 * up, x + q, y + .24); else { g.lineTo(x, y + .24 + up); g.lineTo(x + q, y + .24); } g.closePath(); return g; }; const out = P(0, h), inn = P(.24, h - .16); out.holes.push(inn); l.slab('render', DARK, out, 0, .32); l.slab('render', LIGHT, inn, 0, .08); }
  if (floor === 2) { const g = new THREE.Shape(); g.moveTo(x - e + .1, y + .24); g.quadraticCurveTo(x - e * .62, y + .62, x - .42, y + .42); g.quadraticCurveTo(x - .3, y + .95, x, y + .97); g.quadraticCurveTo(x + .3, y + .95, x + .42, y + .42); g.quadraticCurveTo(x + e * .62, y + .62, x + e - .1, y + .24); g.closePath(); l.slab('render', TRIM, g, 0, .1); // the shell between two scrolls
    for (let i = -2; i <= 2; i++) { const a = i * .5, R = .4; l.add('render', new THREE.BoxGeometry(.07, .42, .08).translate(0, .25, 0).rotateZ(-a).translate(x, y + .3, .12), LIGHT); } for (const s of [-1, 1]) l.add('render', new THREE.TorusGeometry(.13, .05, 5, 10).translate(x + s * .66, y + .42, .1), LIGHT); }
  return o;
}

// The wall of a front with its openings, bands, cornices, corner stones and the row of brackets under the eaves.
function face(l, holes, { wing = false, from = 0, foot = -1, cornice = true, corners = [true, true], less } = {}) {
  const { box, k } = l, w = l.w, top = wing ? W : E, bands = (wing ? [M] : [F, S]).filter((y) => y > from + .2), stops = [Math.max(foot, from ? from : foot), ...[G, ...bands].filter((y) => y > from + .2), top];
  for (let i = 0; i < stops.length - 1; i++) { k.wear.under = stops[i + 1]; const a = stops[i], c = stops[i + 1]; l.wall('render', WALL, [[0, a], [w, a], [w, c], [0, c]], holes.filter((o) => o.y >= a - .01 && o.y < c), -.34, 0); } k.wear.under = 99;
  const strip = (hex, y0, y1, out, z0 = -.1) => box('render', hex, -out, w + out, y0, y1, z0, out);
  if (from === 0) { const doors = holes.filter((o) => o.y < .9).sort((a, b) => a.x - b.x); let x = -.1; for (const o of [...doors, { x: w + 1.1, w: 2 }]) { const e = o.x - o.w / 2 - .02; if (e > x) box('render', TRIM, x, e, foot, .5, -.2, .1); x = o.x + o.w / 2 + .02; } if (cornice) { strip(TRIM, G - .9, G - .72, .06); strip(TRIM, G - .3, G - .12, .14); strip(LIGHT, G - .12, G + .02, .26); strip(DARK, G + .02, G + .1, .34); } }
  for (const y of bands) { strip(TRIM, y - .02, y + .26, .06); strip(DARK, y + .26, y + .32, .12); }
  strip(TRIM, top - 1.25, top - 1.08, .08); strip(TRIM, top - .42, top - .24, .3); strip(LIGHT, top - .24, top - .04, .72); strip(GUTTER, top - .04, top + .12, .92, .7);
  for (let i = 0, n = Math.max(2, Math.round(w / .78)); i < n; i++) { const x = (i + .5) * w / n; box('render', TRIM, x - .19, x + .19, top - 1.02, top - .42, 0, .3); box('render', TRIM, x - .15, x + .15, top - 1.12, top - 1.02, 0, .16); }
  corners.forEach((on, i) => { if (!on) return; const d = i ? -1 : 1, x0 = i ? w : 0; for (let y = Math.max(from, .5), j = 0; y < top - 1.3; y += .42, j++) { if ([G, ...bands].some((b) => y + .42 > b - .3 && y < b + .3)) continue; const e = j % 2 ? .46 : .78, x = [x0 - d * .05, x0 + d * e].sort((a, b) => a - b); box('render', j % 2 ? TRIM : LIGHT, x[0], x[1], y + .015, y + .405, -.1, .05); } });
}
// All windows above one another at the same places. hoods: the first floor's; floors: which storeys have them.
const rows = (l, xs, { hoods = ['tri'], floors = [0, 1, 2, 3], blind = false, wing = false, ...o } = {}) => xs.flatMap((x, i) => floors.map((f) => win(l, x, f, { hood: hoods[i % hoods.length], blind, wing, ...o })));

const WAVE = ['round', 'tri'], TILT = ['tri', 'round'];

// ---- the main house ----
function house(b) {
  { const l = run(b, [-10.9, 0], [10.9, 0]), xs = [2.9, 6.85, 10.9, 14.95, 18.9], door = rect(10.9, .1, 2.6, 3.6), low = xs.filter((x) => x !== 10.9).map((x) => win(l, x, 0, { w: 1.7 })); face(l, [...rows(l, xs, { hoods: WAVE, floors: [1, 2, 3] }), ...low, door], { corners: [false, false] }); l.glaze(door, -.25, { lights: 4, panes: [1, 2], transom: .72 }); }
  both(b, [10.9, 0], [10.9, 9.5], (l, u) => face(l, [...rows(l, [3.4, 6.9].map(u), { hoods: ['round'], floors: [1, 2, 3], w: 1.25 }), win(l, u(6.9), 0, { w: 1.25 })], { corners: [false, true] }));
  both(b, [10.9, 9.5], [20.4, 9.5], (l, u) => face(l, rows(l, [2.6, 6.8].map(u), { hoods: ['round'] }), { corners: u(0) ? [false, true] : [true, false] }));
  both(b, [20.4, 9.5], [20.4, 19.6], (l, u) => face(l, [...rows(l, [2.7, 5.05, 7.4].map(u), { hoods: TILT, floors: [0, 1], w: 1.25 }), ...rows(l, [3.3, 7].map(u), { floors: [2, 3] })], { corners: [false, false] }));
  both(b, [19.9, 19.6], [19.9, 30.4], (l, u) => face(l, [...rows(l, [3, 5.4, 7.8].map(u), { hoods: WAVE, floors: [0, 1], w: 1.25 }), ...rows(l, [3.4, 7.6].map(u), { floors: [2, 3] })], { corners: u(0) ? [true, true] : [true, true] }));
  both(b, [19.9, 30.4], [30.9, 30.4], (l, u) => face(l, rows(l, [2.55, 8.35].map(u))));
  both(b, [30.9, 30.4], [30.9, 19.6], (l, u) => face(l, rows(l, [3, 7.8].map(u), { floors: [3] }), { from: 15.2, corners: u(0) ? [false, true] : [true, false] }));
  both(b, [30.9, 19.6], [30.9, -10.6], (l, u) => { face(l, rows(l, [1.9, 7.7, 12.9, 17.7, 21.7, 27.2].map(u), { hoods: WAVE }), { corners: u(0) ? [true, false] : [false, true] }); for (const x of [.35, 24.4]) l.pipe(u(x), .22, 0, E - .2, GUTTER, .07); });
  both(b, [30.9, -10.6], [12.6, -10.6], (l, u) => { face(l, rows(l, [3.1, 7.3, 12.1, 16].map(u), { hoods: TILT }), { corners: u(0) ? [false, true] : [true, false] }); l.pipe(u(18), .22, 0, E - .2, GUTTER, .07); });
  both(b, [12.6, -10.6], [12.6, -17.3], (l, u) => face(l, rows(l, [3.6].map(u), { blind: true }), { corners: u(0) ? [true, false] : [false, true] }));
  both(b, [12.6, -17.3], [4.8, -17.3], (l, u) => { const door = rect(u(4), .15, 1.7, 3.6); face(l, [...rows(l, [2.1, 5.7].map(u), { hoods: ['round'], floors: [1, 2, 3] }), door], { corners: u(0) ? [false, true] : [true, false] }); l.glaze(door, -.25, { transom: .75 }); });
  both(b, [4.8, -17.3], [4.8, -21.7], (l, u) => face(l, rows(l, [2.3].map(u), { floors: [1, 2, 3], w: 1.2 }), { corners: u(0) ? [true, false] : [false, true] }));
  { const l = run(b, [4.8, -21.7], [-4.8, -21.7]); face(l, [...rows(l, [2.1, 7.5], { hoods: ['round'] })]); for (const [y, h] of [[F + 1.1, 2.8], [S + .95, 1.4], [1.25, 3]]) ring(l, rect(4.8, y, 1.5, h), .14, TRIM, 0, .06); }
  // the balcony on columns across the end of the court, and those in the corners at the back
  porch(b, -10.9, 10.9, 0, 3.8, [-9.7, -7, -5.7, -3.1, 3.1, 5.7, 7, 9.7]); b.box('render', TRIM, -3.2, 3.2, 5, G, 3.7, 5); b.box('render', DARK, -3.3, 3.3, G, G + .12, 3.7, 5.15); parapet(b, [[-3.1, 4.95], [3.1, 4.95]], G + .12); for (const x of [-2.8, 2.8]) column(b, x, 4.55);
  for (const s of [-1, 1]) { const [p, q] = [4.8 * s, 12.6 * s].sort((a, c) => a - c); porch(b, p, q, -21.2, -17.3, [p + .6, p + 2.6, q - 2.6, q - .6], -1); for (const x of [12 * s]) column(b, x, -18.3); }
}
function column(b, x, z, h = 5, y = 0) { b.round('render', LIGHT, x, z, [[.42, y], [.42, y + .18], [.36, y + .26], [.35, y + 1.2], [.37, y + 1.22], [.37, y + 1.5], [.34, y + 1.52], [.33, y + 2.5], [.35, y + 2.52], [.35, y + 2.8], [.31, y + 2.82], [.29, y + h - .4], [.33, y + h - .36], [.4, y + h - .16], [.42, y + h - .14], [.42, y + h]], 12); }
function porch(b, x0, x1, z0, z1, xs, way = 1) {
  const z = way > 0 ? z1 - .5 : z0 + .5; for (const x of xs) column(b, x, z); b.box('render', TRIM, x0, x1, 5, G - .1, z0, z1); b.box('render', DARK, x0 - .1, x1 + .1, G - .1, G + .12, z0 - (way < 0 ? .25 : 0), z1 + (way > 0 ? .25 : 0)); b.box('render', DARK, x0, x1, -.6, .12, z0, z1);
  const e = way > 0 ? z1 - .18 : z0 + .18; parapet(b, [[x0 + .2, e], [x1 - .2, e]], G + .12); for (const x of way < 0 ? [x0 < 0 ? x0 + .2 : x1 - .2] : []) parapet(b, [[x, z0 + .2], [x, z1]], G + .12);
}
// A balustrade along a line at one height, or following `lie`: posts, turned balusters, a rail.
function parapet(b, P, y = 0, { h = .95, lie, post = 3, hex = TRIM, wide = .16 } = {}) {
  for (let i = 0; i < P.length - 1; i++) { const [p, q] = [P[i], P[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < .3) continue; const n = Math.max(1, Math.round(L / post)), turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (let j = 0; j < n; j++) { const at = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], a = at(j / n), c = at((j + 1) / n), y0 = lie ? Math.max(lie(...a), lie(...c)) : y, m = L / n, l = side(b, a[0], a[1], turn * 180 / Math.PI);
      l.box('render', hex, -.2, m + .2, y0 - (lie ? 1.2 : 0), y0 + .16, -wide, wide); l.box('render', DARK, -.2, m + .2, y0 + h - .16, y0 + h, -wide - .03, wide + .03); for (const x of j ? [m] : [0, m]) { l.box('render', hex, x - .2, x + .2, y0, y0 + h, -wide - .02, wide + .02); }
      const k = Math.max(1, Math.round((m - .4) / .3)); for (let e = 0; e < k; e++) l.round('render', LIGHT, .2 + (m - .4) * (e + .5) / k, 0, [[.06, y0 + .14], [.05, y0 + .2], [.1, y0 + .34], [.045, y0 + h - .28], [.07, y0 + h - .16]], 6); } }
}

// ---- the wings ----
function wings(b) {
  both(b, [37.4, 30.4], [37.4, 81.4], (l, u) => { // the arcade towards the court
    const n = 11, d = l.w / n, xs = [...Array(n).keys()].map((i) => u((i + .5) * d)), arcs = xs.map((x, i) => arch(x, i === 9 || i === 5 ? 1.35 : .3, 1.95, i === 9 || i === 5 ? 3.3 : 4.35)); face(l, [...rows(l, xs, { hoods: TILT, floors: [1, 3], wing: true }), ...arcs], { wing: true, corners: u(0) ? [true, false] : [false, true] });
    xs.forEach((x, i) => { const o = arcs[i], hub = 3.68; l.glaze(o, -.32, { panes: [2, 6], transom: (hub - o.y) / o.h, frame: .1 }); if (o.y > 1) l.box('render', TRIM, x - .98, x + .98, .1, o.y, -.32, -.06); const s = l.outline({ ...o, y: 0, w: o.w + .7, h: o.y + o.h + .35, rise: (o.w + .7) / 2 }); s.holes.push(l.outline({ ...o, y: .001, h: o.h + o.y }, 0, THREE.Path)); l.slab('render', TRIM, s, -.34, .1);
      l.box('render', LIGHT, x - .17, x + .17, 4.55, 5.12, 0, .24); for (const s of [-1, 1]) { l.box('render', LIGHT, x + s * 1.17 - .2, x + s * 1.17 + .2, hub - .16, hub + .02, 0, .2); pier(l, x + s * 1.72); } });
    l.box('render', '#8f8c84', 0, l.w, -.6, .16, 0, .55); l.box('render', '#8f8c84', 0, l.w, -.6, .02, .55, .95); for (const i of [2, 6, 9]) l.pipe(u(i * d - .01), .2, .2, W - .2, GUTTER, .06); });
  both(b, [37.4, 81.4], [55, 81.4], (l, u) => face(l, rows(l, [2, 5.4, 8.8, 12.2, 15.6].map(u), { hoods: TILT, floors: [0, 1, 3], wing: true }), { wing: true }));
  const low = (l) => l.wall('rubble', RUBBLE, [[-.05, YARD], [l.w + .05, YARD], [l.w + .05, .06], [-.05, .06]], [], -.4, .06, 3), o = { floors: [0, 1, 3], wing: true };
  both(b, [55, 81.4], [55, 66.4], (l, u) => { face(l, rows(l, [2.8, 7.5, 12.2].map(u), { hoods: TILT, ...o }), { wing: true, foot: 0 }); low(l); });
  both(b, [55, 66.4], [50, 66.4], (l, u) => { face(l, rows(l, [2.5].map(u), o), { wing: true, foot: 0, corners: u(0) ? [false, true] : [true, false] }); low(l); });
  both(b, [50, 66.4], [50, 36], (l, u) => { face(l, rows(l, [...Array(8).keys()].map((i) => u(1.9 + i * 3.8)), { hoods: WAVE, ...o }), { wing: true, foot: 0, corners: [false, false] }); low(l); for (const x of [.4, 15.2]) l.pipe(u(x), .2, YARD, W - .2, GUTTER, .06); });
  both(b, [50, 36], [50, 19.6], (l, u) => face(l, rows(l, [2.6, 7.6, 13.4].map(u), { floors: [3], wing: true }), { wing: true, corners: u(0) ? [true, false] : [false, true] }));
  both(b, [50, 19.6], [30.9, 19.6], (l, u) => { // towards the garden, with the gateway into the court
    const x = u(16.2), gate = arch(x, -.4, 2.9, 5.3); face(l, [...rows(l, [2.6, 6, 9.4].map(u), { floors: [0] }), ...rows(l, [2.6, 6, 9.4, 12.9, 16.2].map(u), { hoods: TILT, floors: [1], wing: true }), ...rows(l, [2.6, 9.4, 12.9, 16.2].map(u), { floors: [3], wing: true }), gate], { wing: true, foot: -.5, corners: u(0) ? [false, true] : [true, false] }); portal(l, x, gate); });
  both(b, [30.9, 30.4], [37.4, 30.4], (l, u) => { const x = u(2.9), gate = arch(x, -.4, 2.9, 5.3); face(l, [...rows(l, [3.4].map(u), { hoods: ['round'], floors: [1, 3], wing: true }), gate], { wing: true, foot: -.5, corners: [false, false] }); portal(l, x, gate); });
  for (const s of [-1, 1]) { const c = 33.8 * s; for (const e of [-1, 1]) b.box('render', '#d9d6cc', c + e * 1.6 - .14, c + e * 1.6 + .14, -.4, 5, 19.9, 30.1); b.box('render', '#d9d6cc', c - 1.7, c + 1.7, 4.9, 5.1, 19.9, 30.1); }
}
const pier = (l, x) => { for (let i = 0; i < 8; i++) { const e = i % 2 ? .29 : .33; l.box('render', i % 2 ? TRIM : LIGHT, x - e, x + e, .5 + i * .49, .5 + (i + 1) * .49 - .025, -.05, i % 2 ? .22 : .27); } l.box('render', LIGHT, x - .4, x + .4, .1, .5, -.05, .34); l.box('render', LIGHT, x - .36, x + .36, 4.42, 4.6, -.05, .3); l.box('render', TRIM, x - .42, x + .42, 4.6, 4.8, -.05, .36); };
function portal(l, x, o) { ring(l, { ...o, y: .4, h: o.h - .8 }, .001, TRIM, 0, .01); const s = l.outline({ ...o, y: 0, w: o.w + .7, h: o.y + o.h + .35, rise: (o.w + .7) / 2 }); s.holes.push(l.outline({ ...o, y: .001, h: o.h + o.y }, 0, THREE.Path)); l.slab('render', LIGHT, s, 0, .12); for (const d of [-1, 1]) pier(l, x + d * 2.15); l.box('render', DARK, x - .2, x + .2, 4.75, 5.3, 0, .28); l.box('render', TRIM, x - 2.6, x + 2.6, G - .05, G + .1, 0, .5); const g = side(l, 0, .3); parapet(g, [[x - 2.4, 0], [x + 2.4, 0]], G + .1, { post: 5 }); }

// ---- roofs ----
// A hipped roof over a rectangle, with a strip of sheet metal along the eaves as the house has it.
function hip(b, x0, x1, z0, z1, y, { slope = .68, strip = 1.1, over = .9 } = {}) {
  b.box('render', LEAD, x0 - over, x1 + over, y - .05, y + .1, z0 - over, z1 + over); const a = [x0 + strip - over, x1 - strip + over], c = [z0 + strip - over, z1 - strip + over], w = a[1] - a[0], d = c[1] - c[0], r = Math.min(w, d) / 2, h = y + .1 + r * slope, A = [a[0], y + .1, c[1]], B = [a[1], y + .1, c[1]], C = [a[1], y + .1, c[0]], D = [a[0], y + .1, c[0]], P = w > d ? [a[0] + r, h, c[0] + r] : [a[0] + r, h, c[1] - r], Q = w > d ? [a[1] - r, h, c[0] + r] : [a[0] + r, h, c[0] + r];
  if (w > d) { b.face('slates', SLATE, [A, B, Q, P], 3.4); b.face('slates', SLATE, [C, D, P, Q], 3.4); b.face('slates', SLATE, [B, C, Q], 3.4); b.face('slates', SLATE, [D, A, P], 3.4); } else { b.face('slates', SLATE, [A, B, P], 3.4); b.face('slates', SLATE, [B, C, Q, P], 3.4); b.face('slates', SLATE, [C, D, Q], 3.4); b.face('slates', SLATE, [D, A, P, Q], 3.4); }
  rib(b, P, Q, .1); for (const [p, q] of w > d ? [[A, P], [D, P], [B, Q], [C, Q]] : [[A, P], [B, P], [C, Q], [D, Q]]) rib(b, p, q, .05, GUTTER); return h;
}
const rib = (b, p, q, r, hex = LEAD) => { const v = new THREE.Vector3(...p), w = new THREE.Vector3(...q), d = v.distanceTo(w); if (d > .05) b.add('render', new THREE.CylinderGeometry(r, r, d, 5, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), w.clone().sub(v).normalize())).translate((v.x + w.x) / 2, (v.y + w.y) / 2, (v.z + w.z) / 2), hex); };
function dormer(l, x, y) { // a small window in the slates behind the eaves
  const z = -.9, o = rect(x, y + .55, .56, .6); l.box('render', LEAD, x - .5, x + .5, y + .2, y + 1.3, z - 1.4, z - .06); l.box('render', '#c9ccca', x - .5, x + .5, y + .4, y + .55, z - .06, z); l.box('render', '#c9ccca', x - .5, x + .5, y + 1.15, y + 1.3, z - .06, z); for (const s of [-1, 1]) l.box('render', '#c9ccca', x + s * .39 - .11, x + s * .39 + .11, y + .55, y + 1.15, z - .06, z); l.glaze(o, z - .05, { panes: [1, 2], frame: .04, kind: 0 });
  l.ridge(SLATE, x - .72, x + .72, y + 1.26, y + 1.72, z - 2.4, z + .16, 'slates'); l.gable('render', LEAD, x - .6, x + .6, y + 1.28, y + 1.66, z - .1, z + .02);
}
function roofs(b) {
  const h = hip(b, -30.9, 30.9, -10.6, 0, E); // across; its ends disappear in the side ranges
  for (const s of [-1, 1]) { const [p, q] = [19.9 * s, 30.9 * s].sort((a, c) => a - c); hip(b, p, q, -10.6, 20.2, E); b.box('render', LEAD, p - .9, q + .9, E - .05, E + .1, 18, 31.3); const [u, v] = [10.9 * s, 20.4 * s].sort((a, c) => a - c); b.box('render', LEAD, u - .9, v + .9, E - .05, E + .1, -2, 10.4);
    const [m, n] = [37.4 * s, 50 * s].sort((a, c) => a - c), [g, t] = [37.4 * s, 55 * s].sort((a, c) => a - c), [e, f] = [28 * s, 50 * s].sort((a, c) => a - c); hip(b, m, n, 19.6, 81.4, W); hip(b, e, f, 19.6, 30.4, W); hip(b, g, t, 66.4, 81.4, W, { slope: .56 });
    b.box('slates', SLATE, s * 40.8 - .75, s * 40.8 + .75, W + 1, W + 5.2, 36, 39, 3.4); b.box('render', LEAD, s * 40.8 - .85, s * 40.8 + .85, W + 5.2, W + 5.35, 35.9, 39.1); }
  // the tent under the middle tower
  b.box('render', LEAD, -13.5, 13.5, E - .05, E + .1, -18.2, 0); hip(b, -4.8, 4.8, -21.7, -8, E, { slope: .9 }); const y = E + .1, t = h + .55, A = [-13.1, y, -.3], B = [13.1, y, -.3], C = [13.1, y, -17.6], D = [-13.1, y, -17.6], z = -8.6, r = 4.5, P = [[-r, t, z + r], [r, t, z + r], [r, t, z - r], [-r, t, z - r]];
  [[A, B, P[1], P[0]], [B, C, P[2], P[1]], [C, D, P[3], P[2]], [D, A, P[0], P[3]]].forEach((q) => { b.face('slates', SLATE, q, 3.4); rib(b, q[0], q[3], .06); }); b.face('render', LEAD, P);
  // dormers behind every other window
  const f = run(b, [-10.9, 0], [10.9, 0]); for (const x of [2.9, 10.9, 18.9]) dormer(f, x, E);
  both(b, [30.9, 19.6], [30.9, -10.6], (l, u) => { for (const x of [3, 9, 14, 19, 24]) dormer(l, u(x), E); }); both(b, [30.9, -10.6], [12.6, -10.6], (l, u) => { for (const x of [3.5, 7, 11.5, 14.5]) dormer(l, u(x), E); }); both(b, [12.6, -17.3], [4.8, -17.3], (l, u) => { for (const x of [2.6, 5.6]) dormer(l, u(x), E); });
  both(b, [37.4, 30.4], [37.4, 81.4], (l, u) => { for (let i = 1; i < 11; i++) dormer(l, u((i + .5) * l.w / 11), W); }); both(b, [50, 66.4], [50, 36], (l, u) => { for (let i = 0; i < 8; i++) dormer(l, u(1.9 + i * 3.8), W); });
  both(b, [50, 19.6], [30.9, 19.6], (l, u) => { for (const x of [4, 9.4, 15.4]) dormer(l, u(x), W); }); both(b, [30.9, 30.4], [37.4, 30.4], (l, u) => dormer(l, u(3.4), W));
}

// ---- the domes ----
// A dome over a square or an eight-sided plan: slates between ribs of lead. profile: [half width, height].
function dome(b, x, z, sides, profile, { hex = SLATE, width = .13 } = {}) {
  const turn = Math.PI / sides, k = 1 / Math.cos(Math.PI / sides), pt = (i, [r, y]) => { const a = turn + i * 2 * Math.PI / sides; return [x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k]; };
  for (let i = 0; i < sides; i++) for (let j = 0; j < profile.length - 1; j++) { b.face('slates', hex, [pt(i + 1, profile[j]), pt(i, profile[j]), pt(i, profile[j + 1]), pt(i + 1, profile[j + 1])], 3.4); rib(b, pt(i, profile[j]), pt(i, profile[j + 1]), width, SEAM); }
}
const prism = (b, mat, hex, x, z, r, y0, y1, sides = 8) => { const k = 1 / Math.cos(Math.PI / sides); b.add(mat, new THREE.CylinderGeometry(r * k, r * k, y1 - y0, sides, 1).rotateY(Math.PI / sides).translate(x, (y0 + y1) / 2, z).toNonIndexed(), hex); };
const curve = (r, y, h, end, n = 8) => [...Array(n + 1).keys()].map((i) => { const a = i / n * Math.acos(end / r); return [Math.cos(a) * r, y + h * Math.sin(a) / Math.sin(Math.acos(end / r))]; });
function lantern(b, x, z, y, r, { h, windows, eyes, pedestal = .9 }) { // eight sides: a foot, windows between flat pillars, a cornice
  prism(b, 'render', SEAM, x, z, r + .32, y - .6, y + pedestal * .55); prism(b, 'render', LEAD, x, z, r + .42, y + pedestal * .55, y + pedestal * .7); prism(b, 'render', SLATED, x, z, r + .2, y + pedestal * .7, y + pedestal); prism(b, 'render', LEAD, x, z, r + .36, y + pedestal, y + pedestal + .14);
  const y0 = y + pedestal + .14, y1 = y0 + h, wide = 2 * r * Math.tan(Math.PI / 8); prism(b, 'slates', SLATED, x, z, r - .3, y0, y1);
  for (let i = 0; i < 8; i++) { const a = i * 45, l = side(b, x + Math.sin(a * Math.PI / 180) * r - Math.cos(a * Math.PI / 180) * wide / 2, z + Math.cos(a * Math.PI / 180) * r + Math.sin(a * Math.PI / 180) * wide / 2, a), c = wide / 2, o = arch(c, y0 + .12, wide * windows[0], windows[1]);
    const holes = [o]; let eye; if (eyes) { eye = { x: c, y: y1 - h * .2, w: wide * .44, h: wide * .34, oval: true }; holes.push(eye); } l.wall('slates', SLATED, [[0, y0], [wide, y0], [wide, y1], [0, y1]], holes, -.2, 0, 3.4); l.glaze(o, -.16, { panes: [2, 5], transom: .66, frame: .07, sky: 3 }); ring(l, o, .09, LEAD, -.05, .06);
    if (eye) for (let j = 0; j < 5; j++) l.box('render', '#3b4046', c - eye.w / 2, c + eye.w / 2, eye.y - eye.h / 2 + j * eye.h / 5, eye.y - eye.h / 2 + (j + .55) * eye.h / 5, -.16, -.08);
    const e = wide * .12; l.box('slates', '#9aa3ae', -e, e, y0, y1 - .1, -.1, .1, 3.4); l.box('render', LEAD, -e - .05, e + .05, y1 - h * .1, y1 - .02, -.1, .17); }
  prism(b, 'render', LEAD, x, z, r + .16, y1, y1 + .2); prism(b, 'render', SLATED, x, z, r + .3, y1 + .2, y1 + .42); prism(b, 'render', LEAD, x, z, r + .55, y1 + .42, y1 + .6); return y1 + .6;
}
function domes(b) {
  for (const s of [-1, 1]) for (const [x, z, r] of [[25.4 * s, 24.9, 5.35], [15.65 * s, 4.75, 4.65]]) {
    const y = E + .1; b.box('render', SEAM, x - r - .15, x + r + .15, y, y + .3, z - r - .15, z + r + .15); dome(b, x, z, 4, curve(r, y + .3, 4.6, 1.75), { width: .26 });
    for (const [dx, dz, a] of [[0, 1, 0], [1, 0, 90], [0, -1, 180], [-1, 0, -90]]) { const l = side(b, x + dx * (r - .52), z + dz * (r - .52), a); l.add('render', new THREE.CylinderGeometry(.78, .78, .7, 20).rotateX(Math.PI / 2).translate(0, y + 1.75, .12), '#c7cbca'); l.add('render', new THREE.CylinderGeometry(.56, .56, .06, 16).rotateX(Math.PI / 2).translate(0, y + 1.75, .46), '#4b5157'); for (let i = 0; i < 6; i++) l.add('render', new THREE.BoxGeometry(1.1, .06, .05).rotateZ(i * Math.PI / 6).translate(0, y + 1.75, .5), WHITE); l.add('render', new THREE.TorusGeometry(.64, .1, 6, 20).translate(0, y + 1.75, .47), WHITE); }
    const t = lantern(b, x, z, y + 4.75, 1.5, { h: 2.75, windows: [.6, 1.75], pedestal: .75 }); prism(b, 'render', SLATED, x, z, 1.35, t, t + .35); dome(b, x, z, 8, [[1.72, t + .3], ...curve(1.55, t + .4, 1.35, .3, 6)], { width: .05 }); b.round('render', IRON, x, z, [[.3, t + 1.7], [.16, t + 1.9], [.1, t + 2.25], [.24, t + 2.35], [.3, t + 2.55], [.2, t + 2.78], [0, t + 2.85]], 10);
  }
  const z = -8.6, y = 25.6, t = lantern(b, 0, z, y, 3.75, { h: 5.6, windows: [.42, 2.9], eyes: true, pedestal: 1.7 }); dome(b, 0, z, 8, [[4.25, t], [3.95, t + .35], ...curve(3.85, t + .5, 4.1, 1, 9)], { width: .1 });
  const p = t + 4.55; prism(b, 'render', SEAM, 0, z, .95, p, p + .25); prism(b, 'render', LEAD, 0, z, .55, p + .25, p + 1.25); prism(b, 'render', SEAM, 0, z, .95, p + 1.25, p + 1.45); b.round('render', LEAD, 0, z, [[.6, p + 1.45], [.4, p + 1.9], [.16, p + 2.9], [.1, p + 3.1]], 8); b.round('render', IRON, 0, z, [[0, p + 3], [.34, p + 3.12], [.5, p + 3.5], [.34, p + 3.88], [0, p + 4]], 14);
}

// ---- the lower houses round it ----
// Two storeys of rubble with white windows; from x0 to x1 and z0 to z1.
function stonehouse(b, x0, x1, z0, z1, { y = 0, foot = -5, eave = 7.4, slope = .75, wins, w = 1.05, storey = 3.6, white = false, over = .45 }) {
  [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]].forEach(([p, q], i) => { const l = run(b, p, q), n = wins[i], xs = [...Array(n).keys()].map((j) => (j + .5) * l.w / n), os = xs.flatMap((x) => [rect(x, y + 1, w, 1.9), rect(x, y + 1 + storey, w, 1.6)]);
    l.wall('rubble', white ? '#a39589' : RUBBLE, [[0, foot], [l.w, foot], [l.w, y + eave], [0, y + eave]], os, -.36, 0, 3); for (const o of os) { ring(l, o, .16, '#dedbd0', -.3, .05); l.glaze(o, -.22, { panes: [2, 3], frame: .07 }); l.box('render', '#dedbd0', o.x - w / 2 - .26, o.x + w / 2 + .26, o.y - .2, o.y - .05, 0, .12); }
    l.box('render', '#dedbd0', -.1, l.w + .1, y + eave - .25, y + eave, -.1, .12); if (white) { for (const x of [0, l.w]) l.box('render', '#eeece4', x - (x ? .7 : 0), x + (x ? 0 : .7), y - 1, y + eave, -.1, .05); l.box('render', '#e2dfd5', 0, l.w, y + storey + .1, y + storey + .3, -.1, .06); } });
  hip(b, x0, x1, z0, z1, y + eave + .04, { slope, over, strip: .15 + over * .6 });
}
function annexes(b) { for (const s of [-1, 1]) { const far = s > 0 ? 75 : 80.5, [p, q] = [58 * s, far * s].sort((a, c) => a - c), [m, n] = [50 * s, 58.5 * s].sort((a, c) => a - c); stonehouse(b, p, q, 22, 36.4, { eave: 6.9, slope: .44, storey: 3.2, wins: s > 0 ? [5, 3, 5, 0] : [6, 0, 6, 3] }); stonehouse(b, m, n, 22.8, 31.5, { eave: 8.4, slope: .5, wins: [2, 0, 2, 0], storey: 3.7 }); } }
function barracks(b) { // two long houses beside the gardens in front, their ends towards the castle white with a pediment
  for (const s of [-1, 1]) { const [p, q] = [55.6 * s, 67 * s].sort((a, c) => a - c); stonehouse(b, p, q, 96.7, 126.3, { y: -.3, eave: 9, wins: [3, 9, 0, 9], white: true, w: 1.1, slope: .62, foot: -6 });
    const l = run(b, [q - 1.9, 93], [p + 1.9, 93]), c = l.w / 2, os = [rect(c, .9, 1.1, 1.9), rect(c, 4.7, 1.1, 1.8)]; b.box('render', '#f1efe8', p + 1.9, q - 1.9, -6, 7.9, 93.36, 98); l.wall('render', '#f1efe8', [[0, -6], [l.w, -6], [l.w, 7.9], [0, 7.9]], os, -.36, 0); for (const o of os) { ring(l, o, .14, TRIM, -.2, .05); l.glaze(o, -.22, { panes: [2, 4] }); } for (const y of [3.7, 7.6]) l.box('render', TRIM, -.1, l.w + .1, y, y + .22, -.1, .1); l.gable('render', '#f1efe8', 0, l.w, 7.9, 10.4, -6, 0); l.ridge(SLATE, -.5, l.w + .5, 7.75, 10.8, -8, .35, 'slates');
    for (let i = 0; i < 4; i++) dormer(run(b, s > 0 ? [p, 96.7] : [q, 126.3], s > 0 ? [p, 126.3] : [q, 96.7]), 4 + i * 7, 8.75); }
}

// ---- the gate towards the town ----
function entrance(b, ground) {
  for (const s of [-1, 1]) { const [p, q] = [6.9 * s, 16.7 * s].sort((a, c) => a - c); stonehouse(b, p, q, 124.4, 134, { y: -2.2, foot: -5.5, eave: 6.9, storey: 3.3, wins: [2, 2, 2, 2], slope: .27, over: .7 });
    const pillar = (x, z, w, h, y) => { b.box('render', STONE, x - w / 2 - .2, x + w / 2 + .2, y - 1, y + 1.5, z - w / 2 - .2, z + w / 2 + .2); b.box('render', DARK, x - w / 2 - .28, x + w / 2 + .28, y + 1.5, y + 1.72, z - w / 2 - .28, z + w / 2 + .28); const n = Math.round((h - 1.9) / .44); for (let i = 0; i < n; i++) { const e = w / 2 - (i % 2 ? .05 : 0), y0 = y + 1.72 + i * .44; b.box('render', i % 2 ? '#a59f92' : STONE, x - e, x + e, y0, y0 + .42, z - e, z + e); } const t = y + 1.72 + n * .44; b.box('render', STONE, x - w / 2 - .12, x + w / 2 + .12, t, t + .3, z - w / 2 - .12, z + w / 2 + .12); b.box('render', DARK, x - w / 2 - .38, x + w / 2 + .38, t + .3, t + .62, z - w / 2 - .38, z + w / 2 + .38); return t + .62; };
    const y = ground(3.2 * s, 146), g = y + .1, top = pillar(3.2 * s, 143.9, 1.5, 5.4, g); b.box('render', STONE, 3.2 * s - .6, 3.2 * s + .6, top, top + .5, 143.3, 144.5); eagle(b, 3.2 * s, top + .5, 143.9); pillar(7.4 * s, 142.8, 1.15, 4.4, g);
    const fence = (p, q) => { const l = run(b, p, q); l.box('render', STONE, 0, l.w, g - 1.5, g + 1.45, -.35, .35); l.box('render', DARK, 0, l.w, g + 1.45, g + 1.6, -.42, .42); bars(l, 0, l.w, g + 1.6, 2.1); }; if (s > 0) { fence([4, 143.8], [6.9, 143]); fence([8, 142.7], [13, 141.6]); } else { fence([-6.9, 143], [-4, 143.8]); fence([-13, 141.6], [-8, 142.7]); }
    const leaf = side(b, 2.4 * s, 143.7, s > 0 ? 78 : -78 + 180); bars(leaf, 0, 2.3, g + .1, 3.7); } // the open leaves of the gate
}
function bars(l, x0, x1, y, h) { for (const Y of [y + .1, y + h * .35, y + h - .35]) l.box('render', IRON, x0, x1, Y, Y + .06, -.03, .03); const n = Math.round((x1 - x0) / .16); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; l.box('render', IRON, x - .014, x + .014, y, y + h - (i % 2 ? .12 : 0), -.014, .014); l.add('render', new THREE.ConeGeometry(.035, .16, 4).translate(x, y + h - (i % 2 ? .12 : 0) + .07, 0), IRON); } }
function eagle(b, x, y, z) { // cast in pale metal, its wings spread and lifted
  const hex = '#b9c1c0', add = (g) => b.add('render', g, hex), ball = (r, sx, sy, sz, tilt, X, Y, Z) => add(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).rotateX(tilt).translate(x + X, y + Y, z + Z)); ball(.3, .85, 1.5, .85, .3, 0, .55, 0); ball(.17, 1, 1.5, 1, -.2, 0, 1, .13); ball(.14, .9, .9, 1.15, 0, 0, 1.22, .22); add(new THREE.ConeGeometry(.055, .2, 6).rotateX(2).translate(x, y + 1.18, z + .42)); ball(.2, 1.2, 1.7, .4, .7, 0, .2, -.32); for (const s of [-1, 1]) ball(.1, .9, 1.6, .9, 0, s * .14, .12, .05);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, a = [s * (.18 + t * 1.15), .82 + .42 * Math.sin(t * 2.2), -.05 - t * .12], L = .75 - .32 * Math.abs(t - .55), g = new THREE.SphereGeometry(1, 8, 6).scale(.105, L / 2, .035).translate(0, -L / 2 + .08, 0).rotateZ(s * (.12 + t * .85)); add(g.translate(x + a[0], y + a[1], z + a[2])); if (i) rib(b, [x + s * (.18 + (i - 1) / 8 * 1.15), y + .82 + .42 * Math.sin((i - 1) / 8 * 2.2), z - .03 - (i - 1) / 8 * .12], [x + a[0], y + a[1], z + a[2] + .02], .07 - t * .035, hex); }
}

// ---- the court ----
function court(b, ground) {
  for (const s of [-1, 1]) for (const P of [[[20.2, 134.1], [38.2, 134], [38.2, 135.9], [50.8, 135.9], [50.8, 133.9], [68.5, 133.9]], [[68.5, 133.9], [68, 96.6], [67.8, 78.7]], [[67.8, 78.7], [55.3, 78.7]]]) parapet(b, P.map(([x, z]) => [x * s, z]), 0, { lie: (x, z) => ground(x * (1 - .02), z - 1), hex: STONE, wide: .2 });
  const rail = (P, y) => parapet(b, P, y, { hex: STONE, wide: .2 }); rail([[-51.5, -13.4], [-61, -13.5], [-68, -12.7], [-74.5, -10.6], [-78.6, -8.2], [-79.8, -5.5], [-79.9, 11.5], [-49.3, 11.5]], .15); rail([[74.9, 17.7], [73.5, 15], [73.5, -16.3], [68, -30]], .15);
  for (const [x, z] of [[-20.3, 78.2], [-20.3, 38], [20.3, 78.2]]) stairs(b, x, z, ground(x, z)); // down to the garage under the court
  // the rim of the fountain in front of the steps, its water: fountain.js
  const y = ground(0, 30.3), R = 3.7, rim = [[0, -.4], [0, .39], [.03, .46], [.1, .5], [.36, .5], [.41, .49], [.44, .46], [.45, .4], [.45, .1]].map(([a, h]) => [R - a, y + h]), ring = new THREE.LatheGeometry(rim.map((p) => new THREE.Vector2(...p)), 48), uv = ring.attributes.uv; { const way = [0, .79, .87, .95, 1.21, 1.26, 1.3, 1.36, 1.66]; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, way[i % 9] / 4 + .02); } b.add('render', ring.translate(0, 0, 30.3), STONE, 0); // the stones run round it
  for (const s of [-1, 1]) for (const [x, z, two] of [[17, 30, 1], [17, 58, 1], [17, 84, 1], [36, 34, 0], [18.6, 95, 1], [5.4, 121, 0]]) lamp(b, x * s, z, ground(x * s, z), two);
  for (const s of [-1, 1]) for (const z of [44, 52, 67]) bench(b, 18.2 * s, z, ground(18.2 * s, z), s);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = s * 18.3, z = 101 + i * 1.7, y = ground(x, z); b.round('render', '#e6e6e2', x, z, [[.06, y], [.045, y + 8.4], [.09, y + 8.45], [0, y + 8.6]], 6); b.add('render', new THREE.CylinderGeometry(.16, .3, 4.4, 7, 1, true).translate(x, y + 5.9, z), '#f4f4f0'); } // flags without wind
}
function stairs(b, x, z, y) { b.box('render', '#1c1c1b', x - 1.1, x + 1.1, y + .02, y + .05, z - 2.3, z + 2.3); for (const [p, q, r, s] of [[-1.25, 1.25, -2.45, -2.3], [-1.25, -1.1, -2.45, 2.45], [1.1, 1.25, -2.45, 2.45]]) b.box('render', '#77736b', x + p, x + q, y - .3, y + .18, z + r, z + s); for (let i = 0; i < 5; i++) b.box('render', '#6d6a63', x - 1.1, x + 1.1, y + .05, y + .16 - i * .02, z + 2.3 - (i + 1) * .32, z + 2.3 - i * .32 - .04);
  for (const [p, q] of [[[-1.18, 2.4], [-1.18, -2.4]], [[-1.18, -2.4], [1.18, -2.4]], [[1.18, -2.4], [1.18, 2.4]]]) { const l = run(b, [x + p[0], z + p[1]], [x + q[0], z + q[1]]), n = Math.round(l.w / .13); for (const h of [.28, 1.05]) l.box('render', IRON, 0, l.w, y + h, y + h + .04, -.02, .02); for (let i = 0; i <= n; i++) l.box('render', IRON, i * l.w / n - .009, i * l.w / n + .009, y + .18, y + 1.05, -.009, .009); } }
// Trees or hedges cut to a block: twigs all over its faces round a dark middle. trunks: metres between the stems below it.
function clipped(b, x0, x1, z0, z1, y0, y1, { card = 1, per = 2.4, square = 0, trunks, foot = 0, light = 1 } = {}) {
  const m = card * .3, V = (x, y, z) => new THREE.Vector3(x, y, z), p = [], n = [], u = [], c = [], r = b.rnd; b.box('render', '#3a4a2a', x0 + m, x1 - m, y0 + m * .7, y1 - m, z0 + m, z1 - m);
  for (const [N, w, h, at] of [[V(0, 1, 0), x1 - x0, z1 - z0, (s, t) => V(x0 + s, y1, z0 + t)], [V(0, 0, 1), x1 - x0, y1 - y0, (s, t) => V(x0 + s, y0 + t, z1)], [V(0, 0, -1), x1 - x0, y1 - y0, (s, t) => V(x0 + s, y0 + t, z0)], [V(1, 0, 0), z1 - z0, y1 - y0, (s, t) => V(x1, y0 + t, z0 + s)], [V(-1, 0, 0), z1 - z0, y1 - y0, (s, t) => V(x0, y0 + t, z0 + s)]]) for (let i = 0; i < w * h * per; i++) {
    const deep = r() * card * .3, P = at(r() * w, r() * h).addScaledVector(N, card * .08 - deep), face = N.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.5)).normalize(), up = V(r() - .5, .8, r() - .5); up.addScaledVector(face, -up.dot(face)).normalize(); const side = up.clone().cross(face), s = card * (.35 + r() * .25), k = light * (.5 + .5 * (1 - deep / card / .3)) * (N.y ? 1 : .6 + .3 * (P.y - y0) / (y1 - y0)), u0 = square % 4 / 4, v0 = 1 - Math.floor(square / 4) / 3, lit = N.clone().addScaledVector(face, .7).add(V(0, .3, 0)).normalize();
    for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(P.x + (side.x * e + up.x * f) * s, P.y + (side.y * e + up.y * f) * s, P.z + (side.z * e + up.z * f) * s); n.push(lit.x, lit.y, lit.z); u.push(u0 + (e + 1.02) / 2.04 / 4, v0 - (1 - (f + 1.02) / 2.04) / 3); c.push(k, k, k); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, l, d] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, d)); b.k.add('leaves', g, '#fff', 0); g.attributes.color.array.set(c);
  if (trunks) for (let x = x0 + 1.4; x < x1 - .5; x += trunks) for (let z = z0 + 1.5; z < z1 - .5; z += trunks) b.round('render', '#6d6458', x, z, [[.17, foot - .2], [.13, foot + .3], [.11, y0 + 1]], 7);
}
function gardens(b, ground) {
  for (const s of [-1, 1]) { const on = (p, q) => [p * s, q * s].sort((a, c) => a - c), [p, q] = on(23.5, s > 0 ? 29.3 : 31.6), y = ground(26 * s, 60); clipped(b, p, q, 36, 82, y + 2.3, y + 5.3, { trunks: 3.3, foot: y, per: 4.5, light: 1.15 }); // lindens cut to a roof
    const f = ground(34 * s, 112), box = (x0, x1, z0, z1, h, o) => { const [a, c] = on(x0, x1); clipped(b, a, c, z0, z1, f - .1, f + h, o); }, high = { per: 1.7, light: .9 }; for (const [a, c, d, e] of [[19.8, 48.8, 122.6, 126.8], [19.8, 48.8, 96.8, 100.6], [19.8, 23.7, 100.6, 122.6], [44.9, 48.8, 100.6, 122.6]]) box(a, c, d, e, 4.9, high); // the walls of leaves round the rose garden
    for (const [a, c] of [[24.6, 32.6], [35.4, 43.7]]) for (const [d, e] of [[101.4, 110.4], [113, 121.8]]) { const low = { card: .4, per: 9, square: 3 }, w = .45; for (const [i, j, k, l] of [[a, c, d, d + w], [a, c, e - w, e], [a, a + w, d, e], [c - w, c, d, e]]) box(i, j, k, l, .55, low); box(a + 1, c - 1, d + 1, e - 1, .35, { card: .5, per: 2.5, square: 4, light: .8 }); roses(b, ...on(a + 1, c - 1), d + 1, e - 1, f + .45); }
    b.round('render', STONE, 34 * s, 111.7, [[.9, f - .2], [.9, f + .3], [.7, f + .34], [.4, f + .3], [.3, f + .9], [.5, f + 1.1], [.1, f + 1.15]], 14); }
  const y = ground(60, 87); for (const [a, c, d, e] of [[55.4, 66.3, 83, 84], [55.4, 66.3, 91.2, 92.2], [55.4, 56.4, 84, 91.2], [65.3, 66.3, 84, 91.2]]) clipped(b, a, c, d, e, y - .1, y + .9, { card: .5, per: 6, square: 3 });
  for (const [x, z] of [[42.5, 5.5], [58, 5.5], [51.5, 13], [55, 13], [59, 13], [63, 13], [63, 9], [63, 4.5], [63, 0], [63, -4]]) { const g = ground(x, z), l = b.within(b.k.add); for (let i = 0; i < 4; i++) { const e = [.45, .4, .3, .17][i]; clipped(l, x - e, x + e, z - e, z + e, g + .1 + i * .48, g + .62 + i * .48, { card: .35, per: 9, square: 8 }); } } // yews cut to cones on the terrace
  for (const [s, z] of [[-1, 86], [1, 86]]) statue(b, 20.5 * s, z, ground(20.5 * s, z), s);
}
function roses(b, x0, x1, z0, z1, y) { const p = [], n = [], u = [], c = []; for (let i = 0; i < (x1 - x0) * (z1 - z0) * 1.6; i++) { const x = x0 + b.rnd() * (x1 - x0), z = z0 + b.rnd() * (z1 - z0), h = y + b.rnd() * .3, f = Math.floor(b.rnd() * 3), a = b.rnd() * 6.3, s = .1 + b.rnd() * .07, t = .8 + b.rnd() * .4; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(x + Math.cos(a) * i * s, h + j * s * .7, z + Math.sin(a) * i * s + j * s * .6); n.push(0, 1, 0); u.push(f % 2 / 2 + .004 + (i + 1) * .246, 1 - (f >> 1) / 2 - .496 + (j + 1) * .246); c.push(t, t, t); } } const g = new THREE.BufferGeometry(); for (const [k, l, d] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, d)); b.k.add('blooms', g, '#fff', 0); g.attributes.color.array.set(c); }
function statue(b, x, z, y, s) { // a bronze on a block of stone: a figure that rises from a rock
  const hex = '#4c5a50', add = (g) => b.add('render', g, hex); b.box('render', '#c9c4b6', x - .95, x + .95, y - .3, y + .95, z - .95, z + .95); b.box('render', hex, x - .8, x + .8, y + .95, y + 1.12, z - .8, z + .8); for (const [r, X, Y, Z] of [[.72, 0, 1.5, 0], [.5, .25 * s, 2, -.1], [.42, -.3 * s, 1.9, .2], [.36, .1 * s, 2.4, 0]]) add(new THREE.DodecahedronGeometry(r, 1).rotateY(X * 9).scale(1, .95, .85).translate(x + X, y + Y, z + Z));
  for (const [p, q, r] of [[[0, 2.5, 0], [.08, 3.1, .05], .2], [[.08, 3.1, .05], [0, 3.55, 0], .17], [[.05, 3.45, 0], [-.35, 3.75, .1], .07], [[-.35, 3.75, .1], [-.3, 4.2, .1], .055], [[.05, 3.45, 0], [.42, 3.6, 0], .07], [[.42, 3.6, 0], [.5, 4.05, -.05], .055], [[-.05, 2.6, .1], [-.3, 2.9, .25], .11]]) rib(b, [x + p[0] * s, y + p[1], z + p[2]], [x + q[0] * s, y + q[1], z + q[2]], r, hex); add(new THREE.SphereGeometry(.15, 8, 7).translate(x, y + 3.75, z));
}
function lamp(b, x, z, y, two) { // cast iron, with one or two old gas lanterns
  b.round('render', IRON, x, z, [[.26, y], [.26, y + .12], [.17, y + .3], [.14, y + .9], [.09, y + 1], [.07, y + 2.9], [.12, y + 2.96], [.06, y + 3.1]], 10); const one = (X, Y) => { b.add('render', new THREE.CylinderGeometry(.27, .15, .55, 4, 1).rotateY(Math.PI / 4).translate(X, Y + .3, z), '#e7e3d2'); b.add('render', new THREE.ConeGeometry(.33, .28, 4).rotateY(Math.PI / 4).translate(X, Y + .72, z), IRON); for (let i = 0; i < 4; i++) { const sx = i % 2 ? 1 : -1, sz = i > 1 ? 1 : -1; rib(b, [X + sx * .11, Y, z + sz * .11], [X + sx * .2, Y + .58, z + sz * .2], .014, IRON); } b.round('render', IRON, X, z, [[.05, Y - .16], [.12, Y], [.1, Y + .04]], 8); b.round('render', IRON, X, z, [[.05, Y + .84], [.03, Y + 1], [0, Y + 1.05]], 6); };
  for (const X of two ? [x - .58, x + .58] : [x]) b.k.lantern(X, y + 3.5, z, two ? -90 : -170);
  if (two) { b.box('render', IRON, x - .6, x + .6, y + 3.05, y + 3.1, z - .025, z + .025); for (const s of [-1, 1]) { rib(b, [x + s * .08, y + 2.75, z], [x + s * .5, y + 3.05, z], .018, IRON); one(x + s * .58, y + 3.2); } } else one(x, y + 3.15);
}
function bench(b, x, z, y, s) { const l = side(b, x, z, s > 0 ? -90 : 90); for (let i = 0; i < 4; i++) l.box('render', '#f2f2ee', -.9, .9, y + .43, y + .46, -.24 + i * .12, -.14 + i * .12); for (let i = 0; i < 3; i++) l.box('render', '#f2f2ee', -.9, .9, y + .55 + i * .13, y + .64 + i * .13, -.3, -.27); for (const e of [-.86, .86]) { l.box('render', '#e4e4df', e - .035, e + .035, y, y + .92, -.3, -.24); l.box('render', '#e4e4df', e - .035, e + .035, y, y + .64, .18, .24); l.box('render', '#e4e4df', e - .035, e + .035, y + .6, y + .65, -.3, .24); } }
