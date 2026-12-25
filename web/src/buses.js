// The city bus: a low-floor bus of twelve metres, made up, with doors that open, wheels that turn, and signs that say where it goes. traffic.js drives it.
import * as THREE from 'three';

const LONG = 12, HALF = 1.275, LOW = .3, HIGH = 3.02, FRONT = 3.32, REAR = -2.58, WHEEL = .48, DOORS = [4.72, -.35], WIDE = 1.24, FLOOR = .38, W = 2048, H = 1024, ROW = 400; // metres; z is forward and x to the left; each side is ROW pixels high in the picture
// Lines and destinations of the signs. The places are real, which number goes where is not.
const LINES = [['227', 'Bergisch Gladbach S'], ['400', 'Bensberg'], ['426', 'Odenthal'], ['427', 'Kürten'], ['430', 'Schildgen'], ['434', 'Paffrath'], ['451', 'Refrath'], ['455', 'Hand']];
const PAINT = '#e9e7e0', BAND = '#b3202a', GLASS = '#232d33';

function pictures(anisotropy) {
  const [col, rou] = [PAINT, 'rgb(0,80,0)'].map((f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, W, H); return g; }), k = W / LONG, v = ROW / (HIGH - LOW);
  const box = (x, y, w, h, f, rough = 80, r = 0) => { for (const [g, s] of [[col, f], [rou, `rgb(0,${rough},0)`]]) { g.fillStyle = s; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); } };
  const pane = (x, y, w, h, seats) => { box(x, y, w, h, GLASS, 14, 7); col.save(); col.beginPath(); col.roundRect(x, y, w, h, 7); col.clip(); const g = col.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(170,185,190,.35)'); g.addColorStop(.35, 'rgba(90,105,112,.2)'); g.addColorStop(1, 'rgba(5,8,10,.5)'); col.fillStyle = g; col.fillRect(x, y, w, h);
    if (seats) for (let i = x + 16; i < x + w - 30; i += 66) { col.fillStyle = 'rgba(120,30,40,.55)'; col.beginPath(); col.roundRect(i, y + h * .66, 40, h * .5, 8); col.fill(); if ((i * 7 | 0) % 5 < 2) { col.fillStyle = ['rgba(35,38,44,.8)', 'rgba(70,58,50,.8)', 'rgba(48,60,78,.8)'][(i | 0) % 3]; col.beginPath(); col.arc(i + 20, y + h * .45, 13, 0, 7); col.fill(); col.beginPath(); col.roundRect(i + 2, y + h * .56, 38, h * .5, 12); col.fill(); } } col.restore(); }; // people on some seats
  for (const right of [0, 1]) { // the left side, then the right one with the doors. The picture runs from the back to the front on both.
    const X = (z) => (z / LONG + .5) * W, Y = (y) => right * ROW + (HIGH - y) * v; box(0, right * ROW, W, ROW, PAINT); box(0, Y(1.02), W, .16 * v, BAND); box(0, Y(.5), W, .2 * v, '#33383a', 170); box(X(-6), Y(2.62), 11.72 * k, 1.36 * v, '#171b1d', 40); // the dark band of the windows
    const cuts = right ? [[-5.8, -4.3], [-4.22, -2.6], [-2.52, -1.1], [.4, 2.1], [2.18, 3.98]] : [[-5.8, -4.3], [-4.22, -2.6], [-2.52, -.9], [-.82, .8], [.88, 2.5], [2.58, 4.2], [4.35, 5.55]]; for (const [a, b] of cuts) pane(X(a), Y(2.55), (b - a) * k, 1.22 * v, a < 4);
    for (const z of [FRONT, REAR]) for (const [g, f] of [[col, '#0b0c0d'], [rou, 'rgb(0,230,0)']]) { g.fillStyle = f; g.beginPath(); g.ellipse(X(z), Y(WHEEL), .6 * k, .6 * v, 0, Math.PI, 0); g.lineTo(X(z) + .6 * k, Y(LOW)); g.lineTo(X(z) - .6 * k, Y(LOW)); g.fill(); }
    for (const z of [-5.4, -4.4, .9, 1.9]) box(X(z), Y(.96), 2, .42 * v, '#b9b7b0'); box(X(-5.2), Y(.88), .7 * k, .26 * v, '#8d8c87', 170);
    if (right) for (const z of DOORS) { box(X(z - WIDE / 2 - .05), Y(2.66), (WIDE + .1) * k, 2.3 * v, '#15181a', 150); box(X(z - WIDE / 2), Y(2.58), WIDE * k, 1.5 * v, '#a9ada6', 200); box(X(z - WIDE / 2), Y(1.3), WIDE * k, .9 * v, '#565c5e', 200); box(X(z - .35), Y(2.4), .7 * k, 1 * v, '#57646b', 60); box(X(z - .03), Y(2.55), .06 * k, 2.1 * v, '#e3b51c', 90); box(X(z - WIDE / 2), Y(FLOOR + .05), WIDE * k, .05 * v, '#e3b51c', 160); }
  }
  const at = (n, x) => 20 + n * 420 + (x / 2.55 + .5) * 380, Y = (y) => 810 + (HIGH - y) * 74; // front and back, 380 pixels wide and 200 high
  for (const n of [0, 1]) { box(at(n, -1.275), 806, 380, 214, PAINT); box(at(n, -1.275), Y(.56), 380, 26, '#33383a', 170); box(at(n, -1.275), Y(1.02), 380, 12, BAND); }
  box(at(0, -1.2), Y(2.95), at(0, 1.2) - at(0, -1.2), Y(1.12) - Y(2.95), '#0f1214', 20, 14); { const g = col.createLinearGradient(0, Y(2.5), 0, Y(1.1)); g.addColorStop(0, 'rgba(150,170,180,.45)'); g.addColorStop(1, 'rgba(20,26,30,.1)'); col.fillStyle = g; col.beginPath(); col.roundRect(at(0, -1.12), Y(2.5), at(0, 1.12) - at(0, -1.12), Y(1.2) - Y(2.5), 10); col.fill(); }
  col.fillStyle = 'rgba(40,46,56,.9)'; col.beginPath(); col.arc(at(0, .62), Y(1.72), 11, 0, 7); col.fill(); col.fillRect(at(0, .62) - 20, Y(1.55), 40, 30); // the driver
  for (const s of [-1, 1]) { box(at(0, s * .98) - 32, Y(.86), 64, 22, '#e9edee', 20, 8); box(at(1, s * 1.13) - 12, Y(1.7), 24, 60, '#8e1218', 40, 5); } box(at(1, -.95), Y(2.6), at(1, .95) - at(1, -.95), Y(1.75) - Y(2.6), '#14181a', 20, 8); for (let i = 0; i < 6; i++) box(at(1, -.7), Y(1.3) + i * 6, at(1, .7) - at(1, -.7), 3, '#7d7c77', 170);
  ['#cfd0cb', '#1a1d1f', '#8d9290', '#0f1011'].forEach((f, i) => box(900 + i * 60, 820, 60, 60, f, i === 2 ? 90 : 190));
  const door = (x) => { box(x, 820, 80, 190, '#22282b', 110); box(x + 7, 827, 66, 176, GLASS, 12, 4); const g = col.createLinearGradient(x, 827, x + 60, 1000); g.addColorStop(0, 'rgba(170,190,200,.4)'); g.addColorStop(1, 'rgba(10,14,16,.3)'); col.fillStyle = g; col.fillRect(x + 7, 827, 66, 176); }; door(1200);
  const make = (g, colour) => { const t = new THREE.CanvasTexture(g.canvas); t.anisotropy = anisotropy; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial({ map: make(col, true), roughnessMap: make(rou), roughness: 1, metalness: .04 });
}

const tone = (i) => [(930 + i * 60) / W, 1 - 850 / H], DARK = 1, METAL = 2;
class Mould { // corners, their place in the picture, and triangles
  p = []; u = []; i = [];
  quad(a, b, c, d, ...uv) { const n = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); this.u.push(...(uv.length === 4 ? uv.flat() : [uv[0], uv[0], uv[0], uv[0]].flat())); this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  box(x0, x1, y0, y1, z0, z1, t) { const q = (...l) => this.quad(...l, tone(t)); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
function body() {
  const o = new Mould(), L = LONG / 2, side = (z, y, right) => [z / LONG + .5, 1 - (right * ROW + (HIGH - Math.min(HIGH, y)) / (HIGH - LOW) * ROW) / H], end = (n, x, y) => [(20 + n * 420 + (x / 2.55 + .5) * 380) / W, 1 - (810 + (HIGH - Math.min(HIGH, y)) * 74) / H];
  const rim = [[HALF, LOW], [HALF, 1.1], [HALF - .02, 2.7], [HALF - .07, 2.92], [HALF - .22, 3.06]], c = .16; // a little narrower towards the roof, with bevelled corners
  for (let k = 0; k + 1 < rim.length; k++) {
    const [[x0, y0], [x1, y1]] = [rim[k], rim[k + 1]], Z = L - c, bow = (y) => (y > 1.1 ? (y - 1.1) * .09 : 0); // the windscreen leans back
    o.quad([x0, y0, Z], [x0, y0, -Z], [x1, y1, -Z], [x1, y1, Z], side(Z, y0, 0), side(-Z, y0, 0), side(-Z, y1, 0), side(Z, y1, 0)); o.quad([-x0, y0, -Z], [-x0, y0, Z], [-x1, y1, Z], [-x1, y1, -Z], side(-Z, y0, 1), side(Z, y0, 1), side(Z, y1, 1), side(-Z, y1, 1));
    for (const [n, w] of [[0, 1], [1, -1]]) { const f = (x, y, z) => [x, y, w * (z - (n ? 0 : bow(y)))], E = L, a = x0 - c, b = x1 - c, t = (x, y) => end(n, x * (n ? -1 : 1), y); o.quad(f(-w * a, y0, E), f(w * a, y0, E), f(w * b, y1, E), f(-w * b, y1, E), t(-w * a, y0), t(w * a, y0), t(w * b, y1), t(-w * b, y1)); for (const s of [-1, 1]) { const q = [f(s * a, y0, E), f(s * x0, y0, Z + bow(y0)), f(s * x1, y1, Z + bow(y1)), f(s * b, y1, E)], uv = [t(s * a, y0), t(s * x0, y0), t(s * x1, y1), t(s * b, y1)]; if (s * w < 0) { q.reverse(); uv.reverse(); } o.quad(...q, ...uv); } }
  }
  const R = HALF - .22; o.quad([-R, 3.06, L - .18], [R, 3.06, L - .18], [R, 3.06, -L], [-R, 3.06, -L], tone(0)); o.box(-.8, .8, 3.05, 3.26, -4.6, -1.8, 0); o.box(-.7, .7, 3.05, 3.2, .8, 2.6, 0); o.quad([-HALF, LOW, -L + .2], [HALF, LOW, -L + .2], [HALF, LOW, L - .2], [-HALF, LOW, L - .2], tone(DARK));
  for (const s of [-1, 1]) { o.box(s > 0 ? HALF - .05 : -HALF - .24, s > 0 ? HALF + .24 : -HALF + .05, 2.62, 2.68, L - .12, L + .2, DARK); o.box(s > 0 ? HALF + .08 : -HALF - .3, s > 0 ? HALF + .3 : -HALF - .08, 2.02, 2.62, L + .12, L + .2, DARK); } return o.done(); // mirrors
}
function wheel() { // lies in x, its outside at x = 0
  const l = [new THREE.CylinderGeometry(WHEEL, WHEEL, .3, 24, 1).rotateZ(Math.PI / 2).translate(-.15, 0, 0), new THREE.CylinderGeometry(.29, .24, .05, 16).rotateZ(-Math.PI / 2).translate(.012, 0, 0), ...Array.from({ length: 8 }, (_, i) => new THREE.BoxGeometry(.03, .05, .05).translate(.045, Math.cos(i * Math.PI / 4) * .17, Math.sin(i * Math.PI / 4) * .17))], o = new THREE.BufferGeometry(), all = l.map((g) => g.toNonIndexed());
  all.forEach((g, i) => { const u = g.attributes.uv, t = tone([3, METAL, DARK][Math.min(i, 2)]); for (let k = 0; k < u.count; k++) u.setXY(k, ...t); }); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) o.setAttribute(k, new THREE.Float32BufferAttribute(all.flatMap((g) => [...g.attributes[k].array]), n)); return o;
}
function signs() { // one row for each line
  const c = document.createElement('canvas'); c.width = 512; c.height = 64 * LINES.length; const g = c.getContext('2d'); g.fillStyle = '#0a0a09'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#ffb033'; g.textBaseline = 'middle'; LINES.forEach(([n, to], i) => { g.font = '700 50px Barlow, Arial, sans-serif'; g.fillText(n, 14, i * 64 + 34); g.font = '600 42px Barlow, Arial, sans-serif'; g.fillText(to, 122, i * 64 + 34, 376); });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float row;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.y = (uv.y + row) / ${LINES.length}.;`); }; return m;
}

export class Buses { // draws them; the same questions as `movers` in cars.js
  constructor(most, anisotropy) {
    const mat = pictures(anisotropy), set = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, most * n); o.frustumCulled = false; o.receiveShadow = true; for (let i = 0; i < most * n; i++) o.setMatrixAt(i, NONE); this.group.add(o); return o; }; this.group = new THREE.Group(); this.group.visible = false;
    this.bodies = set(body(), mat, 1); this.wheels = set(wheel(), mat, 4); this.bodies.castShadow = this.wheels.castShadow = true; const leaf = new THREE.BoxGeometry(.045, 2.24, WIDE / 2 - .01), u = leaf.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (1202 + u.getX(i) * 76) / W, 1 - (822 + (1 - u.getY(i)) * 186) / H); this.leaves = set(leaf, mat, 4);
    const plane = new THREE.PlaneGeometry(1, 1); this.rows = new Float32Array(most * 3); plane.setAttribute('row', new THREE.InstancedBufferAttribute(this.rows, 1)); this.signs = set(plane, signs(), 3); this.lamps = set(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 6); for (let i = 0; i < most * 6; i++) this.lamps.setColorAt(i, OFF);
    this.shape = { bus: true, long: LONG, wide: HALF, high: 3.1, front: FRONT, rear: REAR, radius: WHEEL, track: 2.1 }; this.open = Array.from({ length: most }, (_, i) => i); this.used = new Set(); this.lit = false;
  }
  take() { const i = this.open.shift(), line = Math.floor(Math.random() * LINES.length); for (const k of [0, 1, 2]) this.rows[i * 3 + k] = LINES.length - 1 - line; this.signs.geometry.attributes.row.needsUpdate = true; this.used.add(i); return i; }
  free(i) { this.used.delete(i); this.open.push(i); for (const [o, n] of this.#all()) for (let k = 0; k < n; k++) o.setMatrixAt(i * n + k, NONE); }
  #all() { return [[this.bodies, 1], [this.wheels, 4], [this.leaves, 4], [this.signs, 3], [this.lamps, 6]]; }
  put({ i, spin, steer, brake, blink, doors = 0 }, x, y, z, heading, pitch, roll) {
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, heading, roll + doors * .02, 'YXZ')).setPosition(x, y, z), L = new THREE.Matrix4(), at = (o, k, l) => o.setMatrixAt(k, L.copy(l).premultiply(M)), T = new THREE.Matrix4(), R = new THREE.Matrix4(); this.bodies.setMatrixAt(i, M);
    [[FRONT, 1], [FRONT, -1], [REAR, 1], [REAR, -1]].forEach(([f, s], k) => { T.makeRotationY((s > 0 ? 0 : Math.PI) + (k < 2 ? steer : 0)).multiply(R.makeRotationX(spin * s % (Math.PI * 2))).setPosition(s * (HALF + .004 - (k < 2 ? .05 : 0)), WHEEL, f); at(this.wheels, i * 4 + k, T); });
    DOORS.forEach((d, n) => [-1, 1].forEach((s, k) => at(this.leaves, i * 4 + n * 2 + k, T.makeRotationY(s * doors * 1.35).setPosition(-HALF - .012 - doors * .27, 1.5, d + s * (WIDE / 4 + doors * WIDE * .3))))); // they swing out and to the side
    at(this.signs, i * 3, T.makeRotationX(-.09).scale(S.set(1.9, .24, 1)).setPosition(0, 2.76, LONG / 2 - .138)); at(this.signs, i * 3 + 1, T.makeRotationY(-Math.PI / 2).scale(S.set(1.3, .163, 1)).setPosition(-HALF - .004, 2.46, 3.1)); at(this.signs, i * 3 + 2, T.makeRotationY(Math.PI).scale(S.set(.9, .15, 1)).setPosition(0, 2.75, -LONG / 2 - .004));
    const lamp = (k, X, Y, Z, w, h, back, c) => { at(this.lamps, i * 6 + k, T.makeRotationY(back ? Math.PI : 0).scale(S.set(w, h, 1)).setPosition(X, Y, Z)); this.lamps.setColorAt(i * 6 + k, c); }, e = LONG / 2; for (const [k, s] of [[0, 1], [1, -1]]) { const on = this.lit && blink * s > .5; lamp(k, s * 1.13, 1.36, -e - .006, .14, .3, true, brake > .4 ? RED : DIM); lamp(k + 2, s * 1.13, 1.7, -e - .006, .14, .14, true, on ? AMBER : OFF); lamp(k + 4, s * .98, .86, e + .006, .34, .08, false, on ? AMBER : WHITE); }
  }
  step(eye, now) { this.lit = now * 1.4 % 1 < .5; this.group.visible = this.used.size > 0; for (const [o] of this.#all()) o.instanceMatrix.needsUpdate = true; this.lamps.instanceColor.needsUpdate = true; }
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), S = new THREE.Vector3(), RED = new THREE.Color(3, .1, .05), DIM = new THREE.Color(.25, .02, .02), OFF = new THREE.Color(.28, .12, .02), AMBER = new THREE.Color(3, 1.2, .08), WHITE = new THREE.Color(1.5, 1.5, 1.4);
export const DOOR = DOORS[0]; // how far before the middle of the bus the front door is
