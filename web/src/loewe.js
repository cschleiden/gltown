// Bürgerhaus Bergischer Löwe (Gottfried Böhm, 1980), after photographs on Wikimedia Commons (Bergisch Gladbach - Bürgerhaus Bergischer Löwe 01 to 04 ies and Konrad-Adenauer-Platz 02, 06 ies by Frank Vincentz; BuergerhausGL.jpg; the three of "Bürgerhaus Bergischer Löwe (Gottfried Böhm) - 2").
// The survey has one flat roof over all of it. The heights here come from the height map of 2025, the outline from the survey, everything on the walls from the photographs.
// Frame: x along the front from the old inn (0) to the end of the café (73.3), y up from the pavement, z out towards the square; the front wall of the hall stands at -3.1.
import * as THREE from 'three';
import { arch, builder, rect, side } from './masonry.js';

const RED = '#7f4748', DEEP = '#5c3132', SHADE = '#402221', TILE = '#b96a50', TEAL = '#1c413d', BLACK = '#232324', RAIL = '#7a3532', COPPER = '#7fa893', PALE = '#d8cfc0', OCHRE = '#c08a52';
const PITCH = 4.17, COLS = [0, 1, 2, 3, 4].map((i) => 17.05 + i * PITCH), F = -3.1, DECK = 10.3; // the five bays of the hall, its wall, its roof terrace

export function loewe(world) {
  const b = builder(world, [47, 24.8], [-.9, .45], 86.1); b.k.wear.age = .5;
  bodies(b); hall(b); middle(b); cafe(b); back(b); tower(b); terrace(b); rotunda(b);
  return b.k;
}

const block = (k, x0, x1, z0, z1, h, hex = RED, from = -.4) => { k.box('enamel', hex, x0, x1, from, h, z0, z1); k.box('gravel', '#a39d94', x0 + .3, x1 - .3, h - .1, h + .02, z0 + .3, z1 - .3, 6); };
function bodies(b) {
  const { k } = b; k.wear.under = 13;
  block(k, 14, 36.5, -10.2, F - .5, DECK - .02, SHADE); block(k, 4.8, 43.2, -23, -10.2, 13.3); block(k, 15.6, 43.2, -39.9, -23, 13.3); block(k, 20, 43.2, -33.5, -26, 15.8); block(k, 43.2, 55.4, -38.5, -22.4, 19.3); block(k, 36.5, 73.2, -17, -8.1, 13.1, RED, 2.9); block(k, 36.5, 73, -17, -9.2, 2.95, SHADE); block(k, 36.5, 72.6, -21.2, -17, 9.9, DEEP); block(k, 43.2, 73, -40.6, -21.2, 13.2); block(k, 56, 65.4, -36, -24, 15);
  block(k, 58.3, 73, -8.1, 3.7, 11.1, RED, 2.9); block(k, 59.2, 72.6, -8.1, 2.9, 2.95, SHADE); k.wear.under = 99;
}

// A box that hangs out of the wall under its sloping metal awning: the element all fronts are made of. x: its middle, y: its lower edge, d: how far it stands out.
function pod(l, x, y, d = 1.1, { w = 2.6, h = 3.9, z = 0, sill = 1.5 } = {}) {
  const { box, glaze, k } = l, r = w / 2, s = y + sill, t = y + h - 1.15, e = z + d, dark = { hex: DEEP, frame: .055, kind: 0, sky: 7 }; k.wear.under = t;
  box('enamel', RED, x - r, x + r, y, s, z, e); box('enamel', DEEP, x - r - .03, x + r + .03, y - .04, y + .14, z, e + .04); for (const a of [-.62, .62]) box('render', SHADE, x + a - .015, x + a + .015, y + .15, s, e, e + .012); box('render', SHADE, x - r, x + r, s, t, z, e - .16);
  const main = rect(x, s + .3, 1.2, t - s - .3), small = rect(x, s, 1.2, .3); glaze(main, e - .07, { lights: 1, panes: [1, 1], ...dark }); glaze(small, e - .07, { lights: 2, panes: [1, 1], ...dark }); for (const q of [-1, 1]) { glaze(rect(x + q * (r - .33), s + .3, .62, t - s - .3), e - .07, { lights: 1, panes: [1, 1], ...dark }); box('enamel', RED, x + q * (r - .33) - .35, x + q * (r - .33) + .35, s, s + .3, e - .2, e); box('enamel', RED, x + q * r - (q > 0 ? .1 : 0), x + q * r + (q > 0 ? 0 : .1), s, t, z, z + Math.max(.05, d - .75)); }
  if (d > .7) for (const q of [-1, 1]) { const m = side(l, x + q * r, e - (q > 0 ? .02 : .72), q * 90); m.glaze(rect(.35, s, .7, t - s), -.02, { lights: 1, panes: [1, 2], ...dark }); }
  // the awning, folded once, with dark lines along it
  const o = r + .14, out = e + .95, T = y + h, m = e + .1, lip = t - .06; for (const [a, c, p, q] of [[lip, T - .32, out, m + .12], [T - .32, T, m + .12, z + Math.max(.02, d - .45)]]) { k.face('enamel', RED, [[x - o, a, p], [x + o, a, p], [x + o, c, q], [x - o, c, q]]); for (let i = 1; i < 5; i++) { const u = i / 5, Y = a + (c - a) * u, Z = p + (q - p) * u; box('render', DEEP, x - o, x + o, Y - .012, Y + .012, Z - .01, Z + .02); } }
  k.face('render', SHADE, [[x + o, lip, out], [x - o, lip, out], [x - o, t + .02, z], [x + o, t + .02, z]]); for (const q of [-1, 1]) { const X = x + q * o, P = [[X, lip, out], [X, T - .32, m + .12], [X, T, z + Math.max(.02, d - .45)], [X, T, z], [X, t, z]]; k.face('enamel', DEEP, q > 0 ? P.map((p) => [p[0], p[1], p[2]]).reverse() : P); }
  box('render', DEEP, x - o, x + o, lip - .05, lip + .03, out - .03, out + .02); k.wear.under = 99;
}
const strip = (l, x, y, h, w = .42, z = .03) => l.glaze(rect(x, y, w, h), z, { lights: 1, panes: [1, Math.max(2, Math.round(h / 1.1))], hex: DEEP, frame: .05, kind: 0, sky: 7 }); // the tall narrow panes between the boxes
const lintel = (l, x0, x1, z = 0) => { l.box('enamel', RED, x0, x1, 2.88, 3.45, z - .3, z + .06); l.box('render', SHADE, x0, x1, 2.84, 2.89, z - .3, z + .05); };
function shopfront(l, x, w, z, { y = .75, posters = 0, h = 2 } = {}) { // a wide pane in petrol-green frames
  const o = rect(x, y, w, h); l.box('render', '#17191a', x - w / 2, x + w / 2, y, y + h, z - .5, z - .02); l.glaze(o, z, { lights: Math.max(1, Math.round(w / 1.3)), panes: [1, 1], transom: .84, hex: TEAL, frame: .09, kind: 0, sky: 3 }); for (let i = 0; i < posters; i++) l.picture(['poster', 'poster2', 'poster3'][(i + Math.round(x)) % 3], x + (i - (posters - 1) / 2) * .82, y + .28, .68, .98, z + .05);
}
const fence = (l, x0, x1, y, z, h = 1.05) => { l.box('render', RAIL, x0, x1, y + h - .05, y + h, z - .025, z + .025); l.box('render', RAIL, x0, x1, y + .08, y + .12, z - .02, z + .02); const n = Math.max(1, Math.round((x1 - x0) / .16)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; l.box('render', RAIL, x - .011, x + .011, y + .1, y + h, z - .011, z + .011); } };

function hall(b) { // the front of the hall: tiles and doors below, boxes above, a row of lookouts on the terrace
  const l = side(b, 0, F), { box, k } = l, c = COLS, mid = (c[2] + c[3]) / 2;
  k.wear.under = 10; box('enamel', RED, 14, 36.5, 3.4, DECK, -.55, 0); lintel(l, 14, 36.5); k.wear.under = 2.9; box('ceramic', TILE, 14.2, 36.3, -.4, 2.9, -.55, -.3); k.wear.under = 99;
  for (const x of [14.35, c[1] - 2.05, mid, 36.15]) box('render', BLACK, x - .22, x + .22, -.4, 2.88, -.45, x === mid ? .02 : -.02);
  for (const x of [mid - 1.2, mid + 1.2]) l.picture('greendoor', x, -.02, 1.9, 2.42, -.27); for (const x of [mid - 3.15, mid + 3.15]) { box('ceramic', '#a9502f', x - .55, x + .55, .4, 2.45, -.32, -.27); box('render', TEAL, x - .24, x + .24, 1.05, 1.65, -.3, -.22); box('render', '#121617', x - .17, x + .17, 1.12, 1.58, -.24, -.21); }
  shopfront(l, c[1] - .1, 3, -.27, { posters: 3 }); shopfront(l, c[4] + .1, 3.2, -.27, { posters: 3 }); shopfront(l, c[0] + .2, 2.6, -.27, { posters: 1 }); for (const x of [c[1], c[4]]) for (const d of [-.55, .5]) { box('render', TEAL, x + d - .24, x + d + .24, .28, .72, -.3, -.2); box('render', '#121617', x + d - .16, x + d + .16, .36, .64, -.22, -.19); }
  for (const x of [c[1], c[4]]) { const q = x === c[1] ? 1 : -1; shopfront(l, x - q * .35, 3.1, .02, { y: 3.55, h: 2.65 }); box('ceramic', TILE, x + q * 1.65 - .42, x + q * 1.65 + .42, 3.5, 5.4, -.1, .02); l.glaze(rect(x + q * 1.65, 5.45, .8, .75), .03, { lights: 1, panes: [1, 1], hex: TEAL, kind: 0 }); }
  l.glaze(rect(c[0], 3.7, 2.3, 2.3), .03, { lights: 2, panes: [1, 2], hex: DEEP, kind: 0 }); l.glaze(rect(c[0], 6.7, 2.3, 2.5), .03, { lights: 2, panes: [1, 2], hex: DEEP, kind: 0 });
  for (const i of [2, 3]) pod(l, c[i], 3.05, .95); for (const i of [1, 2, 3, 4]) pod(l, c[i], 6.35, 1.3); for (const x of [mid - .45, mid + .45]) strip(l, x, 4.3, 1.75); for (let i = 1; i < 4; i++) strip(l, c[i] + PITCH / 2 + .55, 7.2, 2.4, .3);
  box('render', DEEP, c[2] - 1.35, c[3] + 1.35, 2.98, 3.52, 0, 1.02); l.picture('title', mid, .06, 6.4, 6.4, 1.04); // the lettering over the doors
  c.forEach((x, i) => { // the lookouts: glazed boxes with a red lid
    const z = -.05, w = 2.65, r = w / 2, back = 2.5; k.wear.under = 11.4; box('enamel', RED, x - r, x + r, DECK - .1, 11.35, z - back, z); k.wear.under = 99; for (const a of [-.62, .62]) box('render', SHADE, x + a - .015, x + a + .015, DECK, 11.35, z, z + .012); box('render', SHADE, x - r + .1, x + r - .1, 11.35, 12.7, z - back, z - .7); const how = { panes: [1, 1], hex: DEEP, frame: .06, kind: 0, sky: 14 };
    l.glaze(rect(x, 11.35, w, .3), z - .07, { lights: 4, ...how }); l.glaze(rect(x, 11.65, w, .62), z - .07, { lights: 3, ...how }); l.glaze(rect(x, 12.27, w, .43), z - .07, { lights: 3, ...how }); for (const q of [-1, 1]) side(l, x + q * r, z - (q > 0 ? 0 : 1.5), q * 90).glaze(rect(.75, 11.35, 1.5, 1.35), -.05, { lights: 2, panes: [1, 2], hex: DEEP, kind: 0, sky: 14 });
    box('enamel', RED, x - r - .06, x + r + .06, 12.68, 13.15, z - back - .05, z + .06); k.face('enamel', RED, [[x - r - .06, 13.15, z + .06], [x + r + .06, 13.15, z + .06], [x + r - .1, 13.35, z - .2], [x - r + .1, 13.35, z - .2]]); box('enamel', DEEP, x - r + .1, x + r - .1, 13.1, 13.34, z - back, z - .2);
    const next = c[i + 1] ? c[i + 1] - r : 36.45; fence(l, x + r, next, DECK, -.06); box('enamel', DEEP, x + r, next, DECK - .16, DECK + .06, -.2, .05); for (let a = x + r + .06; a < next - .1; a += .24) box('render', RAIL, a, a + .13, DECK - .34, DECK - .16, -.02, .07); });
  const e = side(b, 36.5, F, 90); e.k.wear.under = 10; e.box('enamel', RED, 0, 4.5, 2.9, DECK, -.4, 0); e.k.wear.under = 99; fence(e, 0, 4.5, DECK, -.05); e.box('render', BLACK, .05, .5, -.4, 2.9, -.45, 0); shopfront(e, 2.6, 3.4, -.1, { y: .1, h: 2.7 }); shopfront(e, 2.2, 3.2, .02, { y: 3.55, h: 2.65 }); for (const x of [.9, 2.2, 3.5]) strip(e, x, 7, 2.6, .6);
}

function grid(l, xs, floors, d, W, H, { from = 2.9 } = {}) { // a wall W wide and H high with boxes in rows
  const { box, k } = l; k.wear.under = H - .2; box('enamel', RED, 0, W, from, H, -.5, 0); k.wear.under = 99; box('enamel', DEEP, 0, W, H, H + .1, -.55, .05); lintel(l, 0, W);
  floors.forEach((y, f) => xs.forEach((x, i) => { pod(l, x, y, typeof d === 'number' ? d : d[f], { h: y > 9 ? 3.5 : 3.55, sill: 1.35 }); const next = xs[i + 1]; if (next && next - x > 3.4) strip(l, (x + next) / 2, y + .5, 2.5, .5); }));
}
const ground = (l, W, gap = 3.6, back = -.75) => { const { box } = l; box('ceramic', TILE, 0, W, -.4, .45, back - .1, back + .02); for (let x = gap / 2; x < W - .8; x += gap) shopfront(l, x, gap - .7, back, { y: .4, h: 2.4, posters: Math.round(x) % 3 ? 2 : 0 }); for (let x = .3; x < W; x += gap * 2) box('render', BLACK, x - .2, x + .2, -.4, 2.9, back + .1, back + .5); };

function middle(b) { const l = side(b, 36.5, -7.6); grid(l, [1.9, 5.5, 9.1, 12.7, 16.3, 19.8], [2.95, 6.2, 9.45], .7, 21.5, 13.1); ground(l, 21.5); }

function cafe(b) { // the block that stands out into the square, with its carillon
  const f = side(b, 58, 4.2), { box, k } = f, xs = [2, 5.75, 9.5, 13.2]; grid(f, xs, [2.95, 6.2], [.6, 1.3], 15.3, 11.1); ground(f, 15.3, 3.8, -.5); box('enamel', OCHRE, 3.8, 12.2, 10.05, 11, 0, .03); f.picture('cafe', .5, 3.3, 3.1, 3.1, .05);
  for (let i = 0; i < 40; i++) { const x = 1.2 + i * .33; f.k.face('render', i % 2 ? '#e9e4d8' : '#6d3a34', [[x, 2.45, .72], [x + .33, 2.45, .72], [x + .33, 2.8, .08], [x, 2.8, .08]]); } // the striped awning
  for (const x of [4.05, 5.65]) box('render', DEEP, x - .07, x + .07, 9.8, 14.2, .03, .17); k.ridge('#5b463c', 3.75, 5.95, 14.1, 14.75, -.4, .6, 'render'); k.face('render', SHADE, [[3.75, 14.1, -.4], [5.95, 14.1, -.4], [5.95, 14.1, .6], [3.75, 14.1, .6]]); for (let j = 0; j < 3; j++) { box('render', BLACK, 4.1, 5.6, 13.85 - j * .85, 13.9 - j * .85, .08, .12); for (let i = 0; i < 3 + j % 2; i++) f.picture('bell', 4.4 + i * (j % 2 ? .3 : .45), 13.3 - j * .85, .34 + j * .05, .5, .12); }
  const w = side(b, 58, -7.6, -90); grid(w, [2.2, 5.9, 9.6], [2.95, 6.2], [.6, 1.3], 11.8, 11.1); ground(w, 11.8, 3.8, -.6);
  const e = side(b, 73.3, 4.2, 90); grid(e, [2.6, 7], [2.95, 6.2], [.6, 1.1], 10.2, 11.1); ground(e, 10.2, 3.6, -.3); const m = side(b, 73.3, -6.6, 90); grid(m, [2, 5.4, 8.8], [2.95, 6.2, 9.45], .7, 10.4, 13.1); ground(m, 10.4, 3.5, -.3);
  const duct = new THREE.CatmullRomCurve3([[10.75, 3.2, 1.5], [10.75, 3.9, 1], [10.75, 4.6, .62], [10.75, 8, .6], [10.75, 11, .6], [10.75, 12, .45], [10.75, 12.2, -.4], [10.75, 12.2, -1.5]].map((p) => new THREE.Vector3(...p))); e.k.add('render', new THREE.TubeGeometry(duct, 28, .42, 12), '#b0665f', 0);
  // the stairs in the gap, up to the first floor and on to the second
  const g = side(b, 73.3, -17, 90), flight = (x0, y0, x1, y1, z) => { const n = 12; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * (i + 1) / n; g.box('render', '#6b6660', Math.min(x, x + (x1 - x0) / n), Math.max(x, x + (x1 - x0) / n), y - .2, y, z - 1.3, z); } for (const q of [z, z - 1.3]) for (let i = 0; i <= 12; i++) { const x = x0 + (x1 - x0) * i / 12, y = y0 + (y1 - y0) * i / 12; g.box('render', RAIL, x - .012, x + .012, y, y + 1, q - .012, q + .012); } const r = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), .05, .05).rotateZ(Math.atan2(y1 - y0, x1 - x0)); for (const q of [z, z - 1.3]) g.k.add('render', r.clone().translate((x0 + x1) / 2, (y0 + y1) / 2 + 1, q), RAIL); };
  flight(6.4, 0, 1.2, 3.2, 2.2); g.box('render', '#6b6660', -.4, 1.2, 3, 3.2, -.2, 2.3); flight(1.2, 3.2, 5.2, 6.4, .8); g.box('render', '#6b6660', 4.8, 6.6, 6.2, 6.4, -.6, 1); g.box('enamel', DEEP, 0, 4.2, -.4, 9.9, -1.2, -.7); strip(g, 2, 3.4, 2.4, 1.1, -.68); strip(g, 2, 6.6, 2.4, 1.1, -.68);
}

function plain(l, W, H, { skip = 0 } = {}) { // the sides away from the square: small windows in rows
  const { box, k } = l; k.wear.under = H; box('enamel', RED, 0, W, 2.9, H, -.3, 0); k.wear.under = 2.9; box('ceramic', TILE, 0, W, -.4, 2.9, -.3, -.02); k.wear.under = 99; box('enamel', DEEP, 0, W, H, H + .1, -.35, .05);
  for (let x = 1.8; x < W - 1.2; x += 3.4) for (const y of [.9, 4.3, 7.4, 10.4]) if (y + 1.4 < H && y >= skip) { l.glaze(rect(x, y, 1.7, 1.15), .02, { lights: 2, panes: [1, 1], hex: DEEP, kind: 0 }); if (y > 9 && Math.round(x) % 2) { k.face('enamel', RED, [[x - 1.1, y + 1.15, .7], [x + 1.1, y + 1.15, .7], [x + 1.1, y + 1.9, 0], [x - 1.1, y + 1.9, 0]]); k.face('render', SHADE, [[x + 1.1, y + 1.14, .7], [x - 1.1, y + 1.14, .7], [x - 1.1, y + 1.16, 0], [x + 1.1, y + 1.16, 0]]); } }
}
function back(b) {
  plain(side(b, 73.1, -21.2, 90), 19.4, 13.2); plain(side(b, 73, -40.7, 180), 57.4, 13.2); plain(side(b, 15.5, -39.9, -90), 16.9, 13.3); plain(side(b, 15.6, -23.1, 180), 10.8, 13.3); const h = side(b, 4.7, -10.1); plain(h, 9.3, 13.3, { skip: 3 });
}

function tower(b) { // the round stair tower and the gallery that winds past it to the roof terrace
  const { k } = b, X = 18, Z = .2, R = 1.65, ring = (y, h, r, hex = DEEP) => k.round('render', hex, X, Z, [[r, y], [r, y + h]], 28);
  k.wear.under = 13.6; k.round('enamel', RED, X, Z, [[R, 1], [R, 13.9]], 32); k.wear.under = 1.1; k.round('ceramic', TILE, X, Z, [[R + .1, -.4], [R + .1, 1], [R, 1.08]], 32); k.wear.under = 99; k.round('enamel', RED, X, Z, [[R, 13.9], [R + .08, 13.95], [R + .08, 14.1], [R - .1, 14.2]], 32); k.round('render', '#b9a99b', X, Z, [[R - .1, 14.2], [.2, 14.75], [.18, 14.85]], 28); k.round('render', DEEP, X, Z, [[0, 14.8], [.18, 14.88], [.22, 15.05], [.14, 15.22], [0, 15.27]], 12);
  for (let f = 0; f < 5; f++) { const y = 1.35 + f * 2.56; ring(y - .18, .05, R + .015); ring(y + 2.12, .04, R + .012); for (const a of [-.72, .62, 2.1, -2.2]) { const o = side(b, X + Math.sin(a) * (R + .03), Z + Math.cos(a) * (R + .03), a * 180 / Math.PI); o.box('render', SHADE, -.6, .6, y - .06, y + 2.1, -.3, -.02); o.glaze(rect(0, y, 1.1, 2.04), 0, { lights: 2, panes: [1, 4], hex: DEEP, frame: .06, kind: 0, sky: 6 }); } }
  // the gallery: from the terrace round the front of the tower, going down to the landing on the other side
  const r0 = R, r1 = 3.25, n = 26, P = (i, r, dy) => { const a = 1.9 - i / n * 3.5; return [X + Math.sin(a) * r, 9.95 - 2 * Math.min(1, i / n) + dy, Z + Math.cos(a) * r]; };
  for (let i = 0; i < n; i++) { k.face('render', '#8d8377', [P(i, r1, 0), P(i, r0, 0), P(i + 1, r0, 0), P(i + 1, r1, 0)]); k.face('enamel', DEEP, [P(i, r0, -.55), P(i, r1, -.55), P(i + 1, r1, -.55), P(i + 1, r0, -.55)]); k.face('enamel', RED, [P(i, r1, -.55), P(i, r1, .14), P(i + 1, r1, .14), P(i + 1, r1, -.55)]); const [p, q] = [P(i, r1, 1.1), P(i + 1, r1, 1.1)], bar = new THREE.BoxGeometry(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) + .03, .05, .05).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize())).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); k.add('render', bar, RAIL); for (const u of [0, .33, .66]) { const m = P(i + u, r1, 0); k.box('render', RAIL, m[0] - .012, m[0] + .012, m[1] + .1, m[1] + 1.1, m[2] - .012, m[2] + .012); } }
  k.box('enamel', RED, X + 1.5, X + 3.3, 9.45, 10.1, F, Z - .9); for (const [x, z] of [[X - 3.2, .7], [X + 3.1, -.6]]) lamp(k, x, z, x < X ? 8.05 : 10.1);
}
const lamp = (k, x, z, y) => { k.round('render', RAIL, x, z, [[.035, y], [.03, y + 2.1], [.08, y + 2.14], [.08, y + 2.2]], 6); k.round('render', '#efece0', x, z, [[0, y + 2.2], [.13, y + 2.25], [.18, y + 2.4], [.13, y + 2.54], [0, y + 2.6]], 10); };

function terrace(b) { // between tower and inn: a terrace over a tiled wall, its stairs, and the landing above
  const l = side(b, 0, -4.8), { box, k } = l; k.wear.under = 4.8; box('ceramic', TILE, 6, 14.1, -.4, 4.75, -5.6, 0); k.wear.under = 99; box('render', '#8d8377', 6, 14.1, 4.75, 4.85, -5.6, .05); fence(l, 6.9, 14.1, 4.85, -.05); for (const x of [8.6, 12.4]) shopfront(l, x, 2.2, .03, { y: .1, h: 2.3 });
  const n = 26, x0 = 6.2, x1 = 13.4; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = 4.85 * (i + 1) / n; box('ceramic', '#b35c3d', x, x + (x1 - x0) / n, Math.max(-.4, y - 1.1), y - .05, .02, 1.4); box('render', '#5c5650', x, x + (x1 - x0) / n + .03, y - .06, y, .02, 1.42); if (i % 1 === 0) box('render', RAIL, x + .1, x + .124, y, y + 1, 1.38, 1.4); } const rail = new THREE.BoxGeometry(Math.hypot(x1 - x0, 4.7), .05, .05).rotateZ(Math.atan2(4.66, x1 - x0)).translate((x0 + x1) / 2, 2.52 + 1, 1.39); k.add('render', rail, RAIL);
  box('enamel', RED, 9, 15.4, 7.15, 7.95, -4.4, .9); box('render', '#8d8377', 9.05, 15.35, 7.94, 7.98, -4.35, .85); fence(l, 9, 12.2, 7.95, .85); for (const x of [9.4, 13.6]) for (const z of [.4, -4]) box('enamel', DEEP, x - .22, x + .22, 4.8, 7.2, z - .22, z + .22); const w = side(b, 9, -9.2, -90); fence(w, 0, 5.3, 7.95, -.05);
  box('enamel', RED, 10.4, 12.6, 7.95, 9.05, -2.9, -.9); box('render', SHADE, 10.6, 12.4, 9.05, 10.3, -2.7, -1.1); l.glaze(rect(11.5, 9.05, 2.2, 1.25), -.96, { lights: 2, panes: [1, 1], hex: DEEP, kind: 1 }); box('render', PALE, 10.25, 12.75, 10.3, 11, -3.05, -.75); lamp(k, 9.2, .7, 7.95); lamp(k, 13.9, 1.3, 4.6);
}

function rotunda(b) { // the round pavilion of the inn under its copper dome
  const { k } = b, X = 2.4, Z = -3.9, R = 4.7, INN = '#77393a', at = (a, r) => side(b, X + Math.sin(a) * r, Z + Math.cos(a) * r, a * 180 / Math.PI);
  k.wear.under = 4.6; k.round('render', INN, X, Z, [[R, -.5], [R, 4.5]], 40); k.wear.under = 8; k.round('render', INN, X, Z, [[R, 4.5], [R, 8.3]], 40); k.wear.under = 99; k.round('render', '#84433f', X, Z, [[R, 4.45], [R + .16, 4.5], [R + .2, 4.72], [R, 4.85]], 40); k.round('render', '#84433f', X, Z, [[R, 8], [R + .12, 8.08], [R + .12, 8.3], [R + .34, 8.46], [R + .36, 8.66], [R - .1, 8.72]], 40);
  k.round('render', COPPER, X, Z, [[R, 8.68], [R - .35, 9.35], [R - 1.2, 10.1], [R - 2.5, 10.72], [.55, 11.02], [.5, 11.1]], 32); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; for (const [r, y, q, h] of [[R, 8.7, R - .35, 9.37], [R - .35, 9.37, R - 1.2, 10.12], [R - 1.2, 10.12, R - 2.5, 10.74]]) { const o = at(a, 0); o.k.face('render', '#6b937f', [[-.03, y, r + .015], [.03, y, r + .015], [.03, h, q + .015], [-.03, h, q + .015]]); } } k.round('render', '#5f8573', X, Z, [[.5, 11.02], [.42, 11.3], [.22, 11.5], [.34, 11.75], [.3, 11.95], [.08, 12.2], [.05, 12.7], [0, 12.75]], 12);
  for (let i = 0; i < 7; i++) { const a = -1.35 + i * .45, o = at(a, R + .04); o.box('render', '#1d1412', -.72, .72, 5.35, 7.55, -.3, -.04); o.glaze(rect(0, 5.35, 1.44, 2.2), -.01, { lights: 2, panes: [1, 1], hex: DEEP, frame: .08, kind: i % 3 ? 0 : 1 }); o.box('render', '#84433f', -.82, .82, 5.2, 5.35, -.2, .06); if (i % 2 === 0) { o.box('render', '#1d1412', -.95, .95, .7, 3.9, -.35, -.06); o.glaze(arch(0, .7, 1.8, 3.2, .7), -.01, { lights: 2, panes: [1, 2], transom: .66, hex: '#2f4a44', frame: .08, kind: 0 }); } }
}
