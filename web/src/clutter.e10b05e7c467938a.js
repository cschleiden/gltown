// The things that stand in the street, built from their usual German measures, and one batch that draws them all.
// Every thing stands on y = 0 and faces +z. Parts go a little into the ground, for slopes.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { cell, sheet, SIGNS, NAME, nameCell, nameSheets } from './signs.js';
import { fine } from './settings.js';

const FIN = { dull: [.85, 0], paint: [.5, .05], shine: [.28, .1], metal: [.42, .75], cloth: [.95, 0], sign: [.42, 0], light: [.3, .02] }; // light: shines in the evening (skinOf)
const C = new THREE.Color();
export function part(g, hex, fin = 'paint', at) { // at(u, v): where in the sheet of pictures; plain parts use its white field
  if (g.index) g = g.toNonIndexed(); C.set(hex); const n = g.attributes.position.count, col = new Float32Array(n * 3), f = new Float32Array(n * 2), uv = g.attributes.uv;
  for (let i = 0; i < n; i++) { col.set([C.r, C.g, C.b], i * 3); f.set(FIN[fin], i * 2); uv.setXY(i, ...(at ? at(uv.getX(i), uv.getY(i)) : cell('white', .5, .5))); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('finish', new THREE.BufferAttribute(f, 2)); return g;
}
export const box = (w, h, d, x, y, z, hex, fin) => part(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex, fin); // y is the underside
export const rod = (r0, r1, h, x, y, z, hex, fin, n = 10) => part(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), hex, fin);
export const bar = (a, b, r, hex, fin, n = 6) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A); return part(new THREE.CylinderGeometry(r, r, D.length(), n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize())).translate(A.x + D.x / 2, A.y + D.y / 2, A.z + D.z / 2), hex, fin); };
export const bars = (l, r, hex, fin, n) => l.slice(1).map((p, i) => bar(l[i], p, r, hex, fin, n));
export const pic = (name, w, h, x, y, z, turn = 0, lean = 0) => part(new THREE.PlaneGeometry(w, h).rotateX(-lean).rotateY(turn).translate(x, y, z), '#fff', 'sign', (u, v) => cell(name, u, v));
export const ball = (r, x, y, z, hex, fin, sy = 1, a = 12, b = 8) => part(new THREE.SphereGeometry(r, a, b).scale(1, sy, 1).translate(x, y, z), hex, fin);
export const hoop = (r, t, x, y, z, hex, fin, n = 18) => part(new THREE.TorusGeometry(r, t, 4, n).rotateY(Math.PI / 2).translate(x, y, z), hex, fin);
const slab = (outline, w, h, z, hex, fin, at, back) => { // a flat sheet with any outline
  const g = new THREE.BufferGeometry(), p = [], u = [], n = []; for (let i = 1; i < outline.length - 1; i++) for (const k of back ? [0, i + 1, i] : [0, i, i + 1]) { p.push(outline[k][0] * w, outline[k][1] * h, z); u.push(outline[k][0] + .5, outline[k][1] + .5); n.push(0, 0, back ? -1 : 1); }
  for (const [k, v, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return part(g, hex, fin, at);
};

const GREY = '#7f8587', ZINC = '#a3a8a9', DARK = '#3a3f41', WOOD = '#9a7148', STEEL = '#b4b8b9';
const head = (x, y, z, n) => { // the box of a signal and the shades of its lamps; what is lit is in signals.js
  const h = n * .3 + .04; return [box(.3, h, .16, x, y, z, '#191c1d'), ...Array.from({ length: n }, (_, i) => part(new THREE.CylinderGeometry(.115, .115, .13, 12, 1, true, Math.PI * 1.5, Math.PI).rotateX(-Math.PI / 2).translate(x, y + h - .17 - i * .3, z + .14), '#191c1d'))];
};
const post = (h) => () => [rod(.03, .03, h + .3, 0, -.3, 0, ZINC, 'metal', 8), rod(.034, .034, .03, 0, h, 0, DARK, 'dull', 8)];
export const table = (cloth) => () => [part(new THREE.CylinderGeometry(.36, .36, .03, 18).translate(0, .73, 0), cloth, 'paint'), rod(.025, .025, .72, 0, 0, 0, DARK, 'metal', 6), rod(.21, .19, .03, 0, 0, 0, DARK, 'metal', 12), rod(.04, .03, .09, .1, .745, .05, '#f4f1ea', 'shine', 8), rod(.035, .035, .07, -.12, .745, -.04, '#c56a3a', 'shine', 8)];
export const chair = (hex) => () => [box(.42, .03, .42, 0, .44, 0, hex), box(.42, .2, .025, 0, .68, -.21, hex), ...[-.19, .19].flatMap((x) => [bar([x, 0, .19], [x, .45, .19], .012, STEEL, 'metal', 5), bar([x, 0, -.23], [x, .88, -.21], .012, STEEL, 'metal', 5), bar([x, .64, -.21], [x, .64, .16], .012, STEEL, 'metal', 5)])];
export const parasol = (a, b) => () => { // eight fields
  const out = [rod(.022, .022, 2.5, 0, 0, 0, '#d8d4c8', 'paint', 6), box(.5, .08, .5, 0, 0, 0, '#8d8b86', 'dull')], R = 1.45;
  for (let i = 0; i < 8; i++) { const [s, t] = [i, i + 1].map((k) => k * Math.PI / 4), g = new THREE.BufferGeometry(), P = (r, q, y) => [Math.sin(q) * r, y, Math.cos(q) * r], v = [...P(0, 0, 2.62), ...P(R, s, 2.18), ...P(R, t, 2.18), ...P(R, s, 2.18), ...P(R, s, 2.02), ...P(R, t, 2.02), ...P(R, s, 2.18), ...P(R, t, 2.02), ...P(R, t, 2.18)]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(18), 2)); g.computeVertexNormals(); out.push(part(g, i % 2 ? a : b, 'cloth')); }
  return out;
};
const crate = (what, x, y, z, w = .56, d = .38) => [box(w, .16, d, x, y, z, '#a8834f', 'dull'), part(new THREE.PlaneGeometry(w - .05, d - .05).rotateX(-Math.PI / 2 + .12).translate(x, y + .185, z), '#fff', 'dull', (u, v) => cell(what, u, v))];
const stall = (a, b, goods) => () => { // 3 by 2 m, the striped roof leans toward the customers
  const out = [], W = 3, back = -1, front = 1; for (const x of [-1.45, 1.45]) { out.push(bar([x, -.3, back], [x, 2.75, back], .025, STEEL, 'metal'), bar([x, -.3, front - .35], [x, 2.45, front - .35], .025, STEEL, 'metal')); }
  for (let i = 0; i < 10; i++) { const x = -W / 2 - .1 + (i + .5) * .32, hex = i % 2 ? a : b; out.push(part(new THREE.BoxGeometry(.32, .02, 2.62).rotateX(.17).translate(x, 2.52, .12), hex, 'cloth'), box(.32, .22, .015, x, 2.08, 1.41, hex, 'cloth')); }
  out.push(box(3, 1.75, .02, 0, .7, back, a, 'cloth'), box(2.9, .06, .95, 0, .74, .3, '#b08d5c', 'dull'), box(2.9, .72, .02, 0, .02, .76, b, 'cloth'), box(.02, .72, .95, -1.44, .02, .3, b, 'cloth'), box(.02, .72, .95, 1.44, .02, .3, b, 'cloth'));
  for (let i = 0; i < 5; i++) for (const r of [0, 1]) out.push(...crate(goods[(i + r * 2) % goods.length], -1.16 + i * .58, .8 + r * .12, .56 - r * .42));
  for (let i = 0; i < 3; i++) out.push(...crate(goods[(i + 1) % goods.length], -1 + i * .95, 0, 1.12)); out.push(box(.3, .3, .3, 1.1, .92, .1, '#e8e9e8')); return out;
};
const igloo = (hex, label) => () => [part(new THREE.CylinderGeometry(.72, .82, 1.15, 14).translate(0, .57, 0), hex, 'paint'), ball(.72, 0, 1.15, 0, hex, 'paint', .72, 14, 6), rod(.13, .13, .04, 0, 1.68, 0, STEEL, 'metal', 8), part(new THREE.CylinderGeometry(.13, .13, .06, 12).rotateX(Math.PI / 2 - .3).translate(0, 1.27, .72), '#17191a', 'dull'), pic(label, .56, .36, 0, .72, .83, 0, .09)];
const bike = (hex) => () => { const y = .34, f = .52, r = -.52; return [hoop(.325, .017, 0, y, f, '#1b1c1d', 'dull', 20), hoop(.325, .017, 0, y, r, '#1b1c1d', 'dull', 20), ...[0, 1, 2].flatMap((i) => { const a = i * Math.PI / 3, s = Math.sin(a) * .31, c = Math.cos(a) * .31; return [f, r].map((z) => bar([0, y - s, z - c], [0, y + s, z + c], .003, STEEL, 'metal', 3)); }), // frame, fork, bars, saddle, rack, mudguards
  ...bars([[0, .3, .02], [0, .62, .36], [0, .82, .33], [0, .66, -.13], [0, .3, .02], [0, y, r], [0, .66, -.13]], .015, hex, 'shine', 5), bar([0, .84, .33], [0, y, f], .013, hex, 'shine', 5), bar([0, .3, .02], [0, .95, -.2], .014, hex, 'shine', 5), bar([0, .82, .33], [0, 1.02, .28], .012, STEEL, 'metal', 5), ...bars([[-.29, 1.04, .14], [-.2, 1.04, .28], [.2, 1.04, .28], [.29, 1.04, .14]], .012, '#26292a', 'dull', 5), box(.15, .06, .26, 0, .94, -.22, '#26201c', 'dull'), box(.13, .015, .4, 0, .72, -.52, DARK, 'metal'), box(.03, .16, .008, 0, .28, .04, STEEL, 'metal'), box(.09, .06, .05, 0, .8, .42, '#e9e9e4', 'shine')]; };
const lowBike = (hex) => () => [hoop(.325, .02, 0, .34, .52, '#1b1c1d', 'dull', 8), hoop(.325, .02, 0, .34, -.52, '#1b1c1d', 'dull', 8), ...bars([[0, .3, .02], [0, .62, .36], [0, .66, -.13], [0, .3, .02]], .02, hex, 'shine', 3), box(.5, .02, .03, 0, 1.03, .25, '#26292a'), box(.15, .06, .26, 0, .94, -.22, '#26201c')];

const weed = (k) => () => { // what grows in the joint of a kerb: a rosette of blades, k: how it grows
  let s = k * 7.3; const chance = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647, out = [], n = [16, 22, 12][k - 1], tall = [.11, .2, .07][k - 1], wide = [.016, .009, .03][k - 1]; chance(); chance();
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + chance(), r = .04 + chance() * .12, h = tall * (.5 + chance() * .8), x = (chance() - .5) * .3, z = (chance() - .5) * .03, c = Math.cos(a), q = Math.sin(a), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x - q * wide, -.01, z + c * wide, x + q * wide, -.01, z - c * wide, x + c * r, h, z + q * r], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2)); out.push(part(g, ['#5d7a35', '#7f8d4a', '#4b6a2f'][(i + k) % 3], 'dull')); }
  return out;
};

// name: [parts, how far it is drawn in metres, what stops the walker: radius of a post, or [width, depth, height] of a block, simpler parts for farther away and from where]
const FRUIT = ['apples', 'oranges', 'greens', 'tomatoes', 'potatoes'];
export const THINGS = {
  lamp: [() => [rod(.085, .045, 7.6, 0, -.3, 0, ZINC, 'metal'), rod(.1, .1, .75, 0, 0, 0, ZINC, 'metal'), bar([0, 7.2, 0], [0, 7.55, .85], .03, ZINC, 'metal'), box(.24, .07, .62, 0, 7.52, 1.05, '#8c9294', 'metal'), box(.17, .012, .46, 0, 7.51, 1.05, '#fff8df', 'light')], 260, .1],
  homelamp: [() => [rod(.06, .038, 4.3, 0, -.3, 0, '#5d6a62', 'paint'), rod(.075, .075, .6, 0, 0, 0, '#5d6a62', 'paint'), rod(.1, .17, .3, 0, 4, 0, '#e9e8df', 'light', 14), part(new THREE.CylinderGeometry(.06, .34, .13, 16).translate(0, 4.36, 0), '#5d6a62', 'paint')], 240, .08],
  globe: [() => [rod(.09, .06, 3.4, 0, -.3, 0, '#2c3234', 'paint'), rod(.12, .1, .5, 0, 0, 0, '#2c3234', 'paint'), ...[0, 1, 2, 3].flatMap((i) => { const x = Math.cos(i * Math.PI / 2) * .55, z = Math.sin(i * Math.PI / 2) * .55; return [bar([0, 3.02, 0], [x, 3.02, z], .022, '#2c3234'), bar([x, 3, z], [x, 3.3, z], .025, '#2c3234'), ball(.24, x, 3.5, z, '#efeee8', 'light', 1, 14, 10)]; }), rod(.03, .03, .7, 0, 3.05, 0, '#2c3234', 'paint', 6), ball(.24, 0, 3.95, 0, '#efeee8', 'light', 1, 14, 10)], 260, .12],
  signal: [() => [rod(.06, .06, 3.75, 0, -.3, 0, GREY, 'paint'), box(.46, 1.1, .02, 0, 2.38, .12, '#f2f2ee', 'sign'), box(.42, 1.06, .025, 0, 2.4, .122, '#191c1d'), ...head(0, 2.46, .19, 3)], 220, .09],
  walklight: [() => [rod(.05, .05, 3.2, 0, -.3, 0, GREY, 'paint'), ...head(0, 2.15, .13, 2), box(.13, .22, .09, .09, 1, 0, '#f0c419'), pic('request', .11, .18, .09, 1.11, .047)], 180, .08],
  post26: [post(2.65), 160, .06], post30: [post(3.15), 160, .06], post34: [post(3.65), 160, .06],
  busstop: [() => [rod(.04, .04, 3.25, 0, -.3, 0, ZINC, 'metal'), box(.42, .6, .05, 0, 1.15, .06, '#d7dada', 'metal'), pic('times', .38, .56, 0, 1.45, .087)], 170, .07],
  shelter: [() => [...[-1.9, 1.9].flatMap((x) => [box(.08, 2.65, .08, x, -.3, -.7, DARK, 'metal'), box(.08, 2.65, .08, x, -.3, .45, DARK, 'metal'), box(.05, .05, 1.1, x, 1.0, -.12, DARK, 'metal')]), box(4.2, .1, 1.7, 0, 2.35, 0, '#4b5254', 'metal'), box(4.1, .02, 1.6, 0, 2.335, 0, '#c9cdcd'), box(3.8, .06, .05, 0, .25, -.7, DARK, 'metal'), box(3.8, .06, .05, 0, 1.35, -.7, DARK, 'metal'), box(.05, 2.1, .05, 0, .25, -.7, DARK, 'metal'),
    box(2, .05, .36, -.5, .45, -.42, WOOD, 'dull'), box(.06, .45, .3, -1.3, 0, -.42, DARK, 'metal'), box(.06, .45, .3, .3, 0, -.42, DARK, 'metal'), box(.12, 1.75, 1.2, 1.9, .3, -.12, '#33393b', 'metal'), pic('poster1', 1.08, 1.6, 1.835, 1.18, -.12, -Math.PI / 2), pic('poster2', 1.08, 1.6, 1.965, 1.18, -.12, Math.PI / 2), pic('times', .5, .7, .95, 1.5, -.665)], 260],
  bin: [() => [rod(.03, .03, 1.35, 0, -.3, -.2, ZINC, 'metal', 6), part(new THREE.CylinderGeometry(.2, .17, .52, 14).translate(0, .72, 0), '#4c5b52', 'paint'), rod(.21, .21, .03, 0, .97, 0, '#39443e', 'paint', 14), rod(.17, .17, .004, 0, 1, 0, '#101212', 'dull', 14), part(new THREE.CylinderGeometry(.02, .22, .08, 14).translate(0, 1.2, 0), '#39443e', 'paint'), ...[-.18, .18].map((x) => bar([x, .98, 0], [x, 1.18, 0], .01, '#39443e', 'paint', 4)), box(.16, .1, .01, 0, .72, .19, '#e07b1e')], 120, .22],
  bench: [() => [...[.12, 0, -.12].map((z) => box(1.8, .04, .1, 0, .43, z + .02, WOOD, 'dull')), ...[.58, .72, .86].map((y, i) => box(1.8, .1, .035, 0, y - .04, -.2 - i * .035, WOOD, 'dull')), ...[-.7, .7].flatMap((x) => [box(.05, .73, .05, x, -.3, .12, DARK, 'metal'), box(.05, .73, .05, x, -.3, -.16, DARK, 'metal'), bar([x, .42, -.16], [x, .95, -.27], .025, DARK, 'metal', 5), box(.05, .04, .4, x, .39, -.02, DARK, 'metal')])], 150, [1.8, .5, .9]],
  rack: [() => [...bars([[0, -.2, -.38], [0, .68, -.38], [0, .8, -.27], [0, .8, .27], [0, .68, .38], [0, -.2, .38]], .024, STEEL, 'metal', 7), bar([0, .4, -.38], [0, .4, .38], .018, STEEL, 'metal', 6)], 110],
  ...Object.fromEntries([['bike1', '#24282b'], ['bike2', '#7c1f22'], ['bike3', '#2c5a7d'], ['bike4', '#d9dad5']].map(([n, c]) => [n, [bike(c), 130, null, lowBike(c), 28]])),
  cabinet: [() => [box(1.28, .4, .34, 0, -.3, 0, '#77796f', 'dull'), box(1.26, 1.2, .32, 0, .1, 0, '#969d92'), box(1.32, .05, .38, 0, 1.3, 0, '#858c82'), box(.012, 1.12, .01, 0, .14, .162, '#5c6159'), box(.03, .14, .03, .07, .72, .165, '#33373a'), ...[-.42, .42].flatMap((x) => [0, 1, 2, 3].map((i) => box(.26, .012, .008, x, 1.08 + i * .04, .162, '#6a7067')))], 190, [1.28, .36, 1.35]],
  switchbox: [() => [box(.74, .4, .3, 0, -.3, 0, '#74766f', 'dull'), box(.72, .85, .28, 0, .1, 0, '#a5a9a3'), box(.78, .04, .34, 0, .95, 0, '#8e928c'), box(.03, .12, .03, .27, .52, .145, '#33373a')], 150, [.76, .32, 1]],
  postbox: [() => [box(.1, 1.2, .1, 0, -.3, -.02, '#6b6d6b', 'metal'), box(.5, .72, .34, 0, .82, 0, '#f7bf0a', 'shine'), part(new THREE.CylinderGeometry(.17, .17, .5, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 1.54, 0), '#f7bf0a', 'shine'), box(.38, .035, .02, 0, 1.4, .166, '#15181a'), pic('horn', .36, .4, 0, 1.12, .172)], 170, .3],
  smokes: [() => [box(.72, .95, .3, 0, .75, .15, '#8f9496', 'metal'), pic('smokes', .68, .9, 0, 1.225, .302)], 90],
  meter: [() => [box(.36, 1.95, .28, 0, -.3, 0, '#44505a'), pic('meter', .32, .9, 0, 1.14, .142), box(.4, .04, .32, 0, 1.65, 0, '#26303a'), box(.05, .5, .02, 0, 1.69, 0, ZINC, 'metal'), box(.42, .42, .02, 0, 2.1, 0, '#1f4e9b', 'sign'), pic('parking', .4, .4, 0, 2.31, .012), pic('parking', .4, .4, 0, 2.31, -.012, Math.PI)], 130, .24],
  charger: [() => [box(.42, 1.95, .24, 0, -.3, 0, '#eceeee', 'shine'), pic('plug', .38, 1.2, 0, 1, .122), box(.1, .1, .06, 0, .62, .13, DARK, 'dull'), ...bars([[.2, 1.1, .05], [.33, .5, .12], [.27, .25, .15], [.2, .8, .1]], .016, '#17191a', 'dull', 5)], 130, .28],
  igloow: [igloo('#d8dbd6', 'glassw'), 190, .86], igloog: [igloo('#2f6b45', 'glassg'), 190, .86], igloob: [igloo('#7a4a28', 'glassb'), 190, .86],
  clothes: [() => [box(1.15, 1.95, 1.1, 0, -.12, 0, '#e8e4d6'), box(1.18, .05, 1.13, 0, 1.83, 0, '#26406f'), box(.7, .3, .04, 0, 1.38, .56, '#26406f', 'metal'), pic('clothes', .8, .6, 0, .85, .552)], 190, [1.15, 1.1, 1.85]],
  bollard: [() => [rod(.045, .045, 1.2, 0, -.3, 0, '#f1f1ed', 'shine', 10), ...[.3, .66].map((y) => rod(.0465, .0465, .16, 0, y, 0, '#c8201f', 'shine', 10)), rod(.047, .04, .03, 0, .9, 0, DARK, 'dull', 10)], 110, .07],
  steelpost: [() => [rod(.055, .055, 1.2, 0, -.3, 0, '#4a5052', 'metal', 10), ball(.055, 0, .9, 0, '#4a5052', 'metal', 1, 10, 6), rod(.057, .057, .03, 0, .75, 0, '#d8dbdb', 'metal', 10)], 110, .08],
  board: [() => [...[-.46, .46].map((x) => box(.07, 2.2, .07, x, -.3, 0, DARK, 'metal')), box(.98, 1.02, .05, 0, .88, 0, DARK, 'metal'), pic('info', .9, .94, 0, 1.39, .028), pic('info', .9, .94, 0, 1.39, -.028, Math.PI)], 110, .4],
  guide: [() => [rod(.04, .04, 3.1, 0, -.3, 0, ZINC, 'metal', 8), box(.85, .19, .02, .44, 2.5, 0, '#c8102e', 'sign'), pic('way', .83, .17, .44, 2.595, .012), pic('way', .83, .17, .44, 2.595, -.012, Math.PI), box(.02, .19, .85, 0, 2.26, -.44, '#c8102e', 'sign'), pic('way', .83, .17, .012, 2.355, -.44, Math.PI / 2), pic('way', .83, .17, -.012, 2.355, -.44, -Math.PI / 2)], 130, .06],
  table1: [table('#d9d3c6'), 90, .38], table2: [table('#6b4a35'), 90, .38], chair1: [chair('#8a6a48'), 80, .2], chair2: [chair('#3b4a42'), 80, .2],
  parasol1: [parasol('#efe8d6', '#efe8d6'), 200, .1], parasol2: [parasol('#8c2f2b', '#a03b34'), 200, .1], parasol3: [parasol('#2f5a4a', '#f0ead9'), 200, .1], parasol4: [parasol('#d8b36a', '#efe3c4'), 200, .1],
  ...Object.fromEntries([1, 2, 3].map((i) => [`aboard${i}`, [() => [-1, 1].flatMap((s) => [part(new THREE.BoxGeometry(.62, 1, .025).rotateX(-s * .2).translate(0, .49, s * .19), '#7a5636', 'dull'), pic(`menu${i}`, .58, .95, 0, .492, s * .206, s < 0 ? Math.PI : 0, .2)]), 100, .3]])),
  buckets: [() => [0, 1, 2, 3, 4, 5].flatMap((i) => { const x = (i % 3 - 1) * .36, z = i < 3 ? .18 : -.18, y = i < 3 ? 0 : .3; return [...(y ? [box(.36, .3, .34, x, 0, z, '#8f6f4d', 'dull')] : []), part(new THREE.CylinderGeometry(.14, .1, .28, 10).translate(x, y + .14, z), '#8b949a', 'metal'), part(new THREE.SphereGeometry(.19, 10, 6).scale(1, .8, 1).translate(x, y + .38, z), '#fff', 'dull', (u, v) => cell('blooms', u, v))]; }), 100, .5],
  crates: [() => [...[0, 1, 2].flatMap((i) => [...crate(FRUIT[i], (i - 1) * .6, .5, -.2), ...crate(FRUIT[(i + 3) % 5], (i - 1) * .6, .28, .2)]), box(1.75, .5, .36, 0, 0, -.2, '#7d6a4f', 'dull'), box(1.75, .28, .36, 0, 0, .2, '#7d6a4f', 'dull')], 110, [1.75, .8, .7]],
  tub: [() => [part(new THREE.CylinderGeometry(.52, .4, .6, 16).translate(0, .25, 0), '#a7a296', 'dull'), part(new THREE.SphereGeometry(.5, 14, 7, 0, 7, 0, 1.6).scale(1, .75, 1).translate(0, .5, 0), '#fff', 'dull', (u, v) => cell('blooms', u, v))], 170, .52],
  stall1: [stall('#c8433d', '#f3eee2', FRUIT), 260, [3.1, 1.9, 2]], stall2: [stall('#4d8a5b', '#f3eee2', ['greens', 'potatoes', 'tomatoes', 'apples']), 260, [3.1, 1.9, 2]], stall3: [stall('#4a76ad', '#f3eee2', ['cheese', 'bread']), 260, [3.1, 1.9, 2]], stall4: [stall('#e2b14a', '#f3eee2', ['blooms']), 260, [3.1, 1.9, 2]],
  // flat, in the ground
  cover: [() => [part(new THREE.CircleGeometry(.43, 24).rotateX(-Math.PI / 2), '#fff', 'dull', (u, v) => cell('cover', u, v))], 70, null], drain: [() => [part(new THREE.PlaneGeometry(.5, .32).rotateX(-Math.PI / 2), '#fff', 'dull', (u, v) => cell('drain', u, v))], 60, null], hatch: [() => [part(new THREE.PlaneGeometry(.8, .5).rotateX(-Math.PI / 2), '#fff', 'dull', (u, v) => cell('hatch', u, v))], 60, null], cap: [() => [part(new THREE.CircleGeometry(.1, 10).rotateX(-Math.PI / 2), '#fff', 'dull', (u, v) => cell('cap', u, v))], 35, null],
  ...Object.fromEntries([1, 2, 3].map((k) => [`weed${k}`, [weed(k), 38, null]])),
};
export const bicycle = (hex) => ({ geometry: built(`ridden ${hex}`, bike(hex)), material: paint() }); // for riders.js
export const FLAT = new Set(['cover', 'drain', 'hatch', 'cap']);
const plate = ({ outline, w, h }, name) => [slab(outline, w, h, .05, '#fff', 'sign', (u, v) => cell(name, u, v)), slab(outline, w, h, .036, '#9ba0a1', 'metal', null, true), box(.05, .04, .05, 0, h * .2, .012, ZINC, 'metal'), box(.05, .04, .05, 0, -h * .2 - .04, .012, ZINC, 'metal')];

const skinOf = (map) => {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFinish;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (abs(vFinish.y - .02) < .005) totalEmissiveRadiance += mood.x * vec3(5.5, 3.7, 1.9);');
  }; return m;
};

// Draws many copies of many things in one go, each up to its own distance.
class Batch extends THREE.BatchedMesh {
  constructor(shapes, places, skin) { // shapes: name -> { geo, far, low, from }; places: [name, matrix]
    let points = 0; for (const s of shapes.values()) points += s.geo.attributes.position.count + (s.low?.attributes.position.count ?? 0);
    super(places.length, points, 0, skin); Object.assign(this, { sortObjects: false, frustumCulled: false, castShadow: true, receiveShadow: true });
    for (const s of shapes.values()) { s.id = this.addGeometry(s.geo); if (s.low) s.lowId = this.addGeometry(s.low); }
    this.places = places.map(([n, m], i) => { const s = shapes.get(n), k = this.addInstance(s.id); this.setMatrixAt(k, m); this.setVisibleAt(k, false); return { k: i, what: n, x: m.elements[12], z: m.elements[14], s, now: -1 }; });
  }
  look(x, z) { for (const p of this.places) { const d = Math.hypot(p.x - x, p.z - z), want = d > p.s.far * fine.k ? -1 : p.s.low && d > p.s.from * fine.k ? p.s.lowId : p.s.id; if (want === p.now) continue; if (want < 0 || p.now < 0) this.setVisibleAt(p.k, want >= 0); if (want >= 0) this.setGeometryIdAt(p.k, want); p.now = want; } }
}

// Shapes and the sheet of pictures are made once and serve every part of the city.
const kept = new Map(); export const built = (name, parts) => kept.get(name) ?? kept.set(name, mergeGeometries(parts())).get(name);
let common, clear; export const paint = () => (common ??= Object.assign(skinOf(sheet()), { userData: { shared: true } })); const pane = () => (clear ??= Object.assign(new THREE.MeshStandardMaterial({ color: '#cfe0dd', roughness: .05, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }), { userData: { shared: true } }));

// items: [name, x, y, z, heading, tilt]; signs: [picture, ...]; names: [number, ...]. few: a phone, which sees half as far
export function clutter(items, signs, names, list, few) {
  const group = new THREE.Group(), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), lean = new THREE.Quaternion(), k = few ? .55 : 1, batches = [];
  const at = ([n, x, y, z, a, tilt]) => { o.position.set(x, y, z); o.quaternion.setFromAxisAngle(up, a); if (tilt) o.quaternion.premultiply(lean.setFromUnitVectors(up, tilt)); o.updateMatrix(); return [n, o.matrix.clone()]; };
  const make = (l, shape, skin) => { if (!l.length) return; const shapes = new Map(); for (const [n] of l) if (!shapes.has(n)) shapes.set(n, shape(n)); const b = new Batch(shapes, l.map(at), skin); batches.push(b); group.add(b); };
  make([...items, ...signs.map(([n, ...r]) => [`sign ${n}`, ...r])], (n) => { if (n.startsWith('sign ')) { const p = n.slice(5); return { geo: built(n, () => plate(SIGNS[p], p)), far: 150 * k }; } const [parts, far, , low, from] = THINGS[n]; return { geo: built(n, parts), far: far * k, low: low && built(`${n} low`, low), from: from * k }; }, paint());
  const { w, h, cols, rows } = NAME; nameSheets(list).forEach((map, s) => make(names.filter(([i]) => Math.floor(i / cols / rows) === s), (i) => { // both sides read the same; it hangs beside its post
    const face = (turn) => part(new THREE.PlaneGeometry(w, h).rotateY(turn).translate(w / 2 + .05, 0, turn ? -.011 : .011), '#fff', 'sign', (u, v) => nameCell(i, u, v, map.size?.[1] ?? map.image.height)); return { geo: mergeGeometries([face(0), face(Math.PI)]), far: 120 * k }; }, Object.assign(skinOf(map), { userData: { own: true } })));
  const huts = items.filter(([n]) => n === 'shelter').map(at); // the glass of the bus shelters is the one thing here that is not opaque
  if (huts.length) {
    const sheetOf = (w, h, x, y, z, turn) => new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z), glass = new THREE.InstancedMesh(mergeGeometries([sheetOf(3.7, 1.95, 0, 1.3, -.7, 0), sheetOf(1.05, 1.95, -1.9, 1.3, -.12, Math.PI / 2)]), pane(), huts.length);
    huts.forEach(([, q], i) => glass.setMatrixAt(i, q)); glass.computeBoundingSphere(); group.add(glass);
  }
  let X = 1e9, Z = 1e9, stamp = -1; group.userData.look = (p) => { if (Math.hypot(p.x - X, p.z - Z) < 2 && stamp === fine.stamp) return; stamp = fine.stamp; X = p.x; Z = p.z; for (const b of batches) b.look(X, Z); };
  return group;
}
