// The S-Bahn: when it runs, how it looks (after the class 423 that drives as S 11), its doors, the boards on the platforms and the barriers at the level crossing.
// Where a train is depends on nothing but the time of day, so it is on time also after the page has slept. Only when somebody calls a train (passenger.js) does the line's clock run ahead of
// the real one, by `shift` seconds; it goes back to the timetable when nobody is there to see it.
import * as THREE from 'three';
import { fit } from './thrift.js';
import { press } from './press.js';
import { SEA } from './pieces.js';
import { Shape, placed } from './shape.js';
import { Tracks } from './track.js';
import { carriage, leaf, lining, Display } from './carriage.js';

export const UNIT = 67.4, GAP = .7, HALF = 1.51, FLOOR = 1; const END = 17.2, MID = 16.5; // metres: a unit of four cars, between two units, half the width, the floor over the rail; its cars
const LONG = UNIT * 2 + GAP, GO = .85, STOP = .75, WAIT = 30; // how a train speeds up and brakes, m/s², and how long it stands at a stop on the way, s
const LEAD = 32, SIGHT = 420; // a called train is this many seconds away; and nearer than this, m, no train vanishes
const DOORS = [-5.35, 0, 5.35], WIDE = 1.3, clamp = THREE.MathUtils.clamp, two = (n) => String(n).padStart(2, '0'), clock = (s) => { const d = new Date(s * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

// A run over d metres: from a stand (or at full speed, if it comes from far away) to a stand. Gives the way made after t seconds.
function run(d, top, flying) {
  const v = flying ? top : Math.min(top, Math.sqrt(2 * d * GO * STOP / (GO + STOP))), a = flying ? 0 : v / GO, up = flying ? 0 : v * v / 2 / GO, down = v * v / 2 / STOP, even = (d - up - down) / v, T = a + even + v / STOP;
  return { T, at: (t) => (t <= 0 ? (flying ? t * v : 0) : t < a ? GO * t * t / 2 : t < a + even ? up + (t - a) * v : t < T ? d - STOP * (T - t) ** 2 / 2 : d) };
}

export class Line { // one line: its way through the city and its timetable
  constructor(data) {
    Object.assign(this, data); const w = data.way, n = w.length / 3; this.x = new Float64Array(n); this.z = new Float64Array(n); this.y = new Float64Array(n); this.s = new Float64Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = w[i * 3] / 100; this.z[i] = w[i * 3 + 1] / 100; this.y[i] = w[i * 3 + 2] / 100 - SEA; if (i) this.s[i] = this.s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); }
    const length = this.s[n - 1], top = this.speed / 3.6, last = this.stops.at(-1); this.shift = 0; this.period = this.every * 60;
    const places = this.stops.map((f) => (f === last ? Math.min(f.b, length - 8) - LONG / 2 : (f.a + f.b) / 2)), from = LONG / 2 + 5; this.places = places; // the middle of a standing train
    const legs = [run(places[0] - from, top, true), ...places.slice(1).map((p, i) => run(p - places[i], top))], way = legs.reduce((s, l) => s + l.T, 0) + WAIT * (legs.length - 1);
    this.stand = Math.max(40, Math.min(150, this.period - 2 * way)); const all = this.plan = []; let t = 0; // what happens after a train has left the terminus: { from, to: seconds, at: way, stop }
    for (let i = legs.length - 1; i >= 0; i--) { const l = legs[i], a = i ? places[i - 1] : from, T = l.T; all.push({ from: t, to: t + T, way: -1, at: (u) => a + l.at(T - u) }); t += T; if (i) { all.push({ from: t, to: t + WAIT, stop: i - 1, way: -1, at: () => a }); t += WAIT; } }
    let u = this.period - this.stand - way; if (t < u) all.push({ from: t, to: u, away: true, at: () => from }); // out of sight
    legs.forEach((l, i) => { const a = i ? places[i - 1] : from; all.push({ from: u, to: u + l.T, way: 1, at: (q) => a + l.at(q) }); u += l.T; const wait = i === legs.length - 1 ? this.stand : WAIT; all.push({ from: u, to: u + wait, stop: i, way: i === legs.length - 1 ? 0 : 1, at: () => places[i] }); u += wait; });
  }
  #time(now) { return (((now + this.shift) % this.period) + this.period) % this.period; }
  state(now) { // now: seconds. The middle of the train, its doors, where it stands and where it goes: 1 to the terminus, -1 away
    const t = this.#time(now), p = this.plan.find((q) => t < q.to) ?? this.plan.at(-1), u = t - p.from, left = p.to - t, stop = p.stop === undefined ? null : this.stops[p.stop];
    return { s: p.at(u), way: p.way === 0 ? (left < 20 ? -1 : 1) : p.way ?? -1, away: !!p.away, stop, left, doors: stop ? clamp((u - 1.2) / 1.6, 0, 1) * clamp((left - 3) / 1.8, 0, 1) : 0 };
  }
  next(stop, now, count = 2) { // the next trains that leave a stop: [{ time, to }]
    const base = now - this.#time(now), out = [], i = this.stops.indexOf(stop); for (const p of this.plan) if (p.stop === i) for (const k of [0, 1]) { const time = base + k * this.period + p.to; if (time > now - 1) out.push({ time, way: p.way || -1, to: p.way > 0 ? this.stops.at(-1).name : this.to, via: p.way > 0 ? '' : this.via }); }
    return out.sort((a, b) => a.time - b.time).slice(0, count);
  }
  ways(stop) { return stop === this.stops.at(-1) ? [-1] : [1, -1]; } // where one can go from a stop
  after({ s, way, stop }) { const i = way > 0 && stop !== this.stops.at(-1) ? this.places.findIndex((p) => p > s + 1) : this.places.findLastIndex((p) => p < s - 1); return this.stops[i]?.name; } // the next stop
  wait(stop, way, now) { // seconds until a train that goes this way stands at a stop, 0 while it does
    const i = this.stops.indexOf(stop), t = this.#time(now), p = this.plan.find((q) => q.stop === i && (q.way || -1) === way); return t >= p.from && t < p.to ? 0 : (p.from - t + this.period) % this.period;
  }
  hurry(now, left) { this.shift += Math.max(0, this.state(now).left - left); } // whatever it is doing now ends sooner
  point(s, to = {}) {
    const S = this.s, n = S.length; let a = 0, b = n - 1; while (b - a > 1) { const c = (a + b) >> 1; if (S[c] <= s) a = c; else b = c; } const t = (s - S[a]) / (S[b] - S[a]);
    to.x = this.x[a] + (this.x[b] - this.x[a]) * t; to.z = this.z[a] + (this.z[b] - this.z[a]) * t; to.y = this.y[a] + (this.y[b] - this.y[a]) * t; to.h = Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]); return to;
  }
}

// How it looks. One picture holds the sides of both kinds of cars, the front, and plain colours.
const RED = '#c4161c', DARK = '#1b2024', PALE = '#d5d8d7', W = 2048, H = 1024, ROW = 300, LOW = .3, TALL = 3.2; // each side is ROW pixels for TALL metres
const PLAIN = { roof: 0, dark: 1, grey: 2, black: 3, red: 4, metal: 5 }, TONES = ['#8d9292', '#23272a', '#6d7376', '#101214', RED, '#9aa0a1'];
function pictures(anisotropy) {
  const [col, rou] = ['#777', 'rgb(0,120,0)'].map((f) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, W, H); return g; });
  const rect = (x, y, w, h, f, rough = 95) => { col.fillStyle = f; col.fillRect(x, y, w, h); rou.fillStyle = `rgb(0,${rough},0)`; rou.fillRect(x, y, w, h); }, round = (x, y, w, h, r, f, rough) => { for (const [g, k] of [[col, f], [rou, `rgb(0,${rough},0)`]]) { g.fillStyle = k; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); } };
  const glass = (x, y, w, h, r = 8) => { round(x - 3, y - 3, w + 6, h + 6, r + 2, '#15181a', 150); round(x, y, w, h, r, '#2c3a44', 14); col.save(); col.beginPath(); col.roundRect(x, y, w, h, r); col.clip(); const g = col.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(120,140,150,.5)'); g.addColorStop(.45, 'rgba(60,72,80,.25)'); g.addColorStop(1, 'rgba(10,14,16,.55)'); col.fillStyle = g; col.fillRect(x, y, w, h); col.fillStyle = 'rgba(40,60,120,.35)'; for (let i = x + 10; i < x + w - 20; i += 52) col.fillRect(i, y + h * .62, 34, h * .4); col.restore(); }; // seats behind it
  for (const [row, long, cab] of [[0, MID, false], [1, END, true]]) {
    const X = (z) => (z / long + .5) * W, y = (v) => row * ROW + ROW - (v - LOW) / TALL * ROW, k = W / long, bar = (z0, z1, v0, v1, f, r) => rect(X(z0), y(v1), (z1 - z0) * k, (v1 - v0) / TALL * ROW, f, r);
    rect(0, row * ROW, W, ROW, RED, 85); bar(-long / 2, long / 2, LOW, .62, '#4a4f52', 170); bar(-long / 2, long / 2, .86, .95, PALE, 90); bar(-long / 2, long / 2, 3.18, 3.5, '#a01318', 100);
    const doors = DOORS.map((d) => d - (cab ? .9 : 0)), edge = long / 2 - .5; bar(-long / 2, cab ? edge - 2.2 : long / 2, 1.72, 2.78, DARK, 45);
    let a = -edge; for (const d of [...doors, cab ? edge - 1.6 : edge + WIDE / 2 + .2]) { const b = d - WIDE / 2 - .22, n = Math.max(1, Math.round((b - a) / 1.9)); if (b - a > .8) for (let i = 0; i < n; i++) glass(X(a + (b - a) * i / n + .06), y(2.7), ((b - a) / n - .12) * k, .9 / TALL * ROW); a = d + WIDE / 2 + .22; }
    if (cab) { glass(X(edge - 1.35), y(2.72), .75 * k, .85 / TALL * ROW, 14); bar(edge - 2.05, edge - 2.03, .7, 3, '#7c0d11'); bar(edge - 1.45, edge - 1.43, .7, 3, '#7c0d11'); }
    for (const d of doors) { // behind the doors: the lit entrance
      bar(d - WIDE / 2 - .1, d + WIDE / 2 + .1, .85, 3.08, '#2a2e30', 160); bar(d - WIDE / 2, d + WIDE / 2, FLOOR, 3, '#b9bdb8', 200); const g = col.createLinearGradient(0, y(3), 0, y(FLOOR)); g.addColorStop(0, '#f4f3e6'); g.addColorStop(.75, '#a3a8a6'); g.addColorStop(.76, '#5d6468'); g.addColorStop(1, '#40464a'); col.fillStyle = g; col.fillRect(X(d - WIDE / 2), y(3), WIDE * k, 2 / TALL * ROW);
      bar(d - .32, d + .32, 1.75, 2.7, '#3a4a55', 40); for (const p of [-.5, .5]) bar(d + p - .02, d + p + .02, FLOOR, 2.95, '#e8b71a', 90); bar(d - WIDE / 2, d + WIDE / 2, FLOOR, 1.05, '#e8c51a', 160);
    }
    col.fillStyle = '#f2f2ee'; col.font = `700 ${.2 / TALL * ROW * 1.6}px Barlow, Arial, sans-serif`;
  }
  const F = (x) => 20 + (x / 3.1 + .5) * 340, G = (v) => 1010 - (v - LOW) / 3.8 * 390; // the front, 340 by 390 pixels
  rect(0, 600, 400, 424, RED, 85); rect(F(-1.6), G(.66), 360, 60, '#3c4144', 170); rect(F(-1.6), G(1), 360, 9, PALE, 90);
  for (const [g, f] of [[col, '#14181b'], [rou, 'rgb(0,18,0)']]) { g.fillStyle = f; g.beginPath(); g.moveTo(F(-1.3), G(1.78)); g.lineTo(F(1.3), G(1.78)); g.lineTo(F(1.22), G(3.45)); g.quadraticCurveTo(F(0), G(3.7), F(-1.22), G(3.45)); g.closePath(); g.fill(); }
  { const g = col.createLinearGradient(0, G(3.1), 0, G(1.8)); g.addColorStop(0, 'rgba(130,150,160,.55)'); g.addColorStop(1, 'rgba(20,26,30,.2)'); col.fillStyle = g; col.beginPath(); col.roundRect(F(-1.14), G(3.02), F(1.14) - F(-1.14), G(1.92) - G(3.02), 12); col.fill(); }
  rect(F(-.85), G(3.4), F(.85) - F(-.85), G(3.12) - G(3.4), '#0b0c0c', 60); col.fillStyle = '#ffb52e'; col.font = '700 25px Barlow, Arial, sans-serif'; col.textAlign = 'center'; col.textBaseline = 'middle'; col.fillText('S 11', F(0), G(3.255), 150);
  for (const s of [-1, 1]) round(F(s * 1.12) - 34, G(1.62), 68, 34, 10, '#0f1214', 40);
  TONES.forEach((f, i) => rect(420 + i * 60, 620, 60, 60, f, i === 5 ? 110 : 190));
  const leaf = (x, y0) => { rect(x, y0, 65, ROW, PALE, 90); const y = (v) => y0 + ROW - (v - .9) / 2.12 * ROW; for (const [g, f] of [[col, '#22292e'], [rou, 'rgb(0,16,0)']]) { g.fillStyle = f; g.beginPath(); g.roundRect(x + 10, y(2.78), 45, y(1.5) - y(2.78), 9); g.fill(); } rect(x, y0, 3, ROW, '#3a3f42', 190); rect(x + 62, y0, 3, ROW, '#3a3f42', 190); rect(x, y(1.08), 65, 6, '#c9a51b', 120); }; leaf(900, 700);
  const make = (g, colour) => { const t = new THREE.CanvasTexture(fit(g.canvas)); t.anisotropy = anisotropy; if (colour) t.colorSpace = THREE.SRGBColorSpace; return press(t); };
  const m = new THREE.MeshStandardMaterial({ map: make(col, true), roughnessMap: make(rou), roughness: 1, metalness: .05 }); m.customProgramCacheKey = () => 'train';
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (mood.x > 0. && roughnessFactor < .1 && vMapUv.y > .42) totalEmissiveRadiance += mood.x * vec3(.95, .93, .78) * .55; // the glass of its sides (night.js)'); }; return m;
}

const OPEN = 3, PROFILE = [[1.4, .32], [1.47, .55], [HALF, .95], [HALF, FLOOR], [HALF, 1.7], [HALF, 2.1], [1.485, 2.6], [1.441, OPEN], [1.43, 3.1], [1.36, 3.42], [1.2, 3.68], [.92, 3.88], [.5, 3.99], [0, 4.02]], EAVE = 9; // half the cross-section, from the skirt to the middle of the roof
const tone = (k) => [(450 + PLAIN[k] * 60) / W, 1 - 650 / H];
function shell(cab) { // one car, lying along z, its middle at 0; a car with a cab has it at the front
  const long = cab ? END : MID, back = -long / 2 + .3, nose = long / 2, front = cab ? nose - 1.35 : long / 2 - .3, pos = [], uv = [], index = [], row = cab ? 1 : 0, side = (z, y) => [z / long + .5, 1 - (row * ROW + ROW - clamp((y - LOW) / TALL, .01, .99) * ROW) / H];
  const sheet = (rows, turn) => { const n = rows[0].length, b = pos.length / 3; for (const r of rows) for (const [p, u] of r) { pos.push(...p); uv.push(...u); } for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < n; i++) { const k = b + j * n + i; turn ? index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n) : index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } };
  const cuts = [back, ...DOORS.flatMap((d) => [-1, 1].map((e) => d - (cab ? .9 : 0) + e * WIDE / 2)), front], low = PROFILE.findIndex((p) => p[1] === FLOOR), high = PROFILE.findIndex((p) => p[1] === OPEN); // the doorways are open: carriage.js has what lies behind them
  const wall = (i, j, z, s) => sheet(PROFILE.slice(i, j + 1).map(([x, y]) => z.map((c) => [[x * s, y, c], side(c, y)])), s < 0);
  for (const s of [-1, 1]) { wall(0, low, [back, front], s); for (let i = 0; i < cuts.length; i += 2) wall(low, high, cuts.slice(i, i + 2), s); wall(high, EAVE, [back, front], s); sheet(PROFILE.slice(EAVE).map(([x, y]) => [back, front].map((z) => [[x * s, y, z], tone('roof')])), s < 0); }
  if (cab) { // the rounded front: at each height a curve from one side round to the other
    const N = 16, reach = (y) => (y < 1.7 ? 1.35 - (1.7 - y) * .1 : Math.max(.04, 1.35 - (y - 1.7) ** 1.35 * .42)), fine = []; for (let i = 0; i + 1 < PROFILE.length; i++) for (const t of [0, .5]) fine.push([0, 1].map((k) => PROFILE[i][k] + (PROFILE[i + 1][k] - PROFILE[i][k]) * t)); fine.push(PROFILE.at(-1));
    sheet(fine.map(([x, y]) => Array.from({ length: N + 1 }, (_, i) => { const a = i / N * Math.PI, c = Math.cos(a), s = Math.sin(a), X = x * Math.sign(c) * Math.abs(c) ** .62, Z = front + reach(y) * s ** .5; return [[X, y, Z], [(20 + (X / 3.1 + .5) * 340) / W, 1 - (1010 - (y - LOW) / 3.8 * 390) / H]]; })), false);
  }
  const box = (x0, x1, y0, y1, z0, z1, k) => { for (const [a, b, c, d] of [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]]) { const n = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(...p); uv.push(...tone(k)); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); } };
  for (const z of cab ? [-5, .5] : [-4.6, 4.6]) box(-.95, .95, 3.86, 4.24, z - 1.5, z + 1.5, 'grey'); box(-1.3, 1.3, .3, .9, back + 2.6, front - 2.6, 'dark'); for (const s of [-1, 1]) box(s > 0 ? 1.12 : -1.24, s > 0 ? 1.24 : -1.12, 3.8, 3.86, back + .3, front - .6, 'metal');
  if (cab) { box(-.16, .16, .72, 1.02, nose - .2, nose + .28, 'black'); box(-1.25, 1.25, .18, .34, front - .4, nose - .35, 'black'); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const plain = (geo, k) => { const u = geo.attributes.uv, t = tone(k); for (let i = 0; i < u.count; i++) u.setXY(i, ...t); return geo; };
function join(list) { const l = list.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const n = l[0].attributes[k].itemSize, a = new Float32Array(l.reduce((s, g) => s + g.attributes[k].array.length, 0)); let at = 0; for (const g of l) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, n)); } return out; }
const block = (w, h, d, x, y, z, k) => plain(new THREE.BoxGeometry(w, h, d).translate(x, y, z), k);
function plate(z, way) { // the end of a car
  const l = [...PROFILE, ...PROFILE.slice(0, -1).reverse().map(([x, y]) => [-x, y])], pos = [], g = new THREE.BufferGeometry(); for (let i = 1; i + 1 < l.length; i++) for (const k of way > 0 ? [0, i, i + 1] : [0, i + 1, i]) pos.push(...l[k], z);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return plain(g, 'dark');
}
const wheels = (z) => [-1, 1].flatMap((s) => [plain(new THREE.CylinderGeometry(.42, .42, .12, 18).rotateZ(Math.PI / 2).translate(s * .75, .42, z), 'metal'), plain(new THREE.CylinderGeometry(.1, .1, .22, 8).rotateZ(Math.PI / 2).translate(s * 1.1, .42, z), 'black')]);

class Train { // everything of one train that is drawn, moved as a whole
  constructor(material, anisotropy) {
    this.anisotropy = anisotropy;
    this.group = new THREE.Group(); this.set = (geo, n, mat = material) => { const o = new THREE.InstancedMesh(geo, mat, n); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.group.add(o); return o; };
    this.ends = this.set(shell(true), 4); this.mids = this.set(shell(false), 4);
    this.bogies = this.set(join([...wheels(-1.1), ...wheels(1.1), ...[-1, 1].map((s) => block(.16, .24, 3.1, s * 1.1, .52, 0, 'dark')), block(2, .22, .5, 0, .6, 0, 'dark')]), 10);
    this.bellows = this.set(join([block(2.62, 3.1, .74, 0, 2.2, 0, 'black'), block(2.2, .1, .74, 0, 3.8, 0, 'black'), plate(-.3, 1), plate(.3, -1)]), 6);
    this.arms = this.set(join([block(1.5, .12, 1.7, 0, 4.12, 0, 'grey'), ...[-.5, .5].map((x) => plain(new THREE.BoxGeometry(.05, .05, 1.5).rotateX(-.42).translate(x * 1.1, 4.45, -.05), 'grey')), plain(new THREE.BoxGeometry(.06, .06, 1.35).rotateX(.5).translate(0, 4.98, .08), 'grey'), block(1.6, .05, .1, 0, 5.27, -.5, 'black'), block(1.6, .05, .1, 0, 5.27, -.25, 'black')]), 2); this.arms.receiveShadow = false;
    const leaf = new THREE.BoxGeometry(.045, 2.12, WIDE / 2); { const u = leaf.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (901 + u.getX(i) * 63) / W, 1 - (700 + ROW - u.getY(i) * ROW) / H); } this.leaves = this.set(leaf, 96);
    this.lamps = this.set(join([-1, 1].flatMap((s) => [0, 1].map((k) => new THREE.CircleGeometry(.085, 14).translate(s * (1 + k * .24), 1.5, k ? -.17 : -.06)))), 4, new THREE.MeshBasicMaterial({ toneMapped: false })); this.lamps.castShadow = this.lamps.receiveShadow = false; this.cars = [];
    this.joints = [-UNIT / 2, -MID, 0, MID, UNIT / 2]; this.doors = this.joints.slice(1).flatMap((b, i) => { const cab = i % 3 === 0; return DOORS.map((d) => (this.joints[i] + b) / 2 + (d - (cab ? .9 : 0)) * (i ? 1 : -1)); }); this.speed = 0; // along a unit, from its middle
    this.box = new THREE.Object3D(); this.half = new THREE.Vector3(1.75, 2.7, LONG / 2 + .4);
  }

  #inside() { // made when somebody first looks into a doorway. The cars nearest to whoever looks have everything, the others (far...) only the large parts
    const mat = lining(this.anisotropy), add = (geo, n, m = mat.body) => { const o = this.set(geo, n, m); o.castShadow = false; return o; }, ends = DOORS.map((d) => d - .9), [e, m, E, C] = [carriage(END, ends, FLOOR, true), carriage(MID, DOORS, FLOOR, false), carriage(END, ends, FLOOR, true, true), carriage(MID, DOORS, FLOOR, false, true)]; this.display = new Display();
    const kinds = { ends: e, mids: m, farEnds: E, farMids: C }; this.parts = {}; this.inner = {}; for (const k in kinds) this.parts[k] = Object.entries(kinds[k]).map(([p, geo]) => { const o = this.inner[`${k} ${p}`] = add(geo, 4, p === 'text' ? this.display.material : mat[p]); if (p !== 'body') o.receiveShadow = false; if (p === 'glass') o.renderOrder = 3; return o; });
    this.inner.leaves = add(leaf(FLOOR), 48); return this.inner;
  }

  place(line, { s, way, doors, stop }, inside = 0, near = null) { // inside: the unit that is seen from within, -1 or 1; near: who looks, if close enough to see in at an open door
    const deep = !!inside || !!near && doors > 0, inner = deep ? this.inner ?? this.#inside() : this.inner, k2 = { ends: 0, mids: 0, farEnds: 0, farMids: 0, leaves: 0 }; if (inner) for (const k in inner) inner[k].visible = deep && (k !== 'leaves' || !!inside);
    const M = new THREE.Matrix4(), L = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), a = {}, b = {}, count = { ends: 0, mids: 0, bogies: 0, bellows: 0, arms: 0, leaves: 0, lamps: 0 }, put = (k, m) => this[k].setMatrixAt(count[k]++, m); this.cars.length = 0;
    const frame = (p, q, mid) => { line.point(p, a); line.point(q, b); Z.set(b.x - a.x, b.y - a.y, b.z - a.z); const l = Z.length(); Z.divideScalar(l); X.set(0, 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X); const t = (mid - p) / (q - p) * l; return M.makeBasis(X, Y, Z).setPosition(a.x + Z.x * t, a.y + Z.y * t, a.z + Z.z * t); }; // stands on the track at p and q
    for (const u of [-1, 1]) {
      const c = s + u * (UNIT + GAP) / 2, J = [-UNIT / 2, -MID, 0, MID, UNIT / 2].map((v) => c + v), B = [J[0] + 3, J[1], J[2], J[3], J[4] - 3];
      for (let i = 0; i < 4; i++) {
        const cab = i === 0 || i === 3, turn = i === 0, mid = (J[i] + J[i + 1]) / 2; frame(B[i], B[i + 1], mid).elements; const own = M.clone(); this.cars.push({ x: own.elements[12], y: own.elements[13], z: own.elements[14], sin: Z.x, cos: Z.z, m: own, half: (cab ? END : MID) / 2 });
        if (turn) L.makeRotationY(Math.PI).premultiply(own); put(cab ? 'ends' : 'mids', turn ? L : own); if (inside === u || (deep && !inside)) { const e = own.elements, far = near && Math.hypot(e[12] - near.x, e[14] - near.z) > 26, k = far ? (cab ? 'farEnds' : 'farMids') : cab ? 'ends' : 'mids', n = k2[k]++; for (const o of this.parts[k]) o.setMatrixAt(n, turn ? L : own); } if (i === 1) put('arms', own);
        for (const d of DOORS) for (const e of [-1, 1]) { const open = stop && e === (stop.side > 0 ? -1 : 1) ? doors : 0, z = (d - (cab ? .9 : 0)) * (turn ? -1 : 1); for (const f of [-1, 1]) { const x = e * (HALF - .004 + Math.min(1, open * 6) * .045), Z1 = z + f * (WIDE / 4 + open * WIDE * .49); if (inside === u) { inner.leaves.setMatrixAt(k2.leaves++, L.makeTranslation(x - e * .02, 0, Z1).premultiply(own)); put('leaves', NONE); } else put('leaves', L.makeTranslation(x, 1.96, Z1).premultiply(own)); } }
        if (cab) { const w = i === 0 ? -1 : 1, first = u === w; L.makeRotationY(w < 0 ? Math.PI : 0).setPosition(0, 0, w * (END / 2 + .015)).premultiply(own); this.lamps.setColorAt(count.lamps, LAMP.set(!first ? '#120d0c' : w === way ? '#fff6da' : '#ff2414').multiplyScalar(first ? 2.2 : 1)); put('lamps', L); }
      }
      for (let i = 0; i < 5; i++) { put('bogies', frame(B[i] - 1, B[i] + 1, B[i])); if (i && i < 4) put('bellows', inside === u ? NONE : frame(J[i] - 1, J[i] + 1, J[i])); }
    }
    for (const k in count) this[k].instanceMatrix.needsUpdate = true; if (deep) { for (const k in inner) inner[k].instanceMatrix.needsUpdate = true; for (const k in this.parts) for (const o of this.parts[k]) { o.count = k2[k]; if (!k2[k]) o.visible = false; } const next = stop?.name ?? line.after({ s, way, stop }), to = way > 0 ? line.stops.at(-1).name : line.to; this.display.say(stop ? (way > 0 && stop === line.stops.at(-1) ? `${stop.name}. Endstation` : `${line.name}  ${to}`) : `Nächster Halt: ${next ?? to}`); } this.lamps.instanceColor.needsUpdate = true; frame(s - 30, s + 30, s); this.box.matrixAutoUpdate = false; this.box.matrix.copy(M); this.box.matrixWorld.copy(M);
  }
}
const NEAR = { x: 0, z: 0 }, LAMP = new THREE.Color(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Trains {
  #boards = new Map(); #barriers = []; #late = 9; guest = null; inside = false; called = null; // guest: who rides, see passenger.js; inside: seen from within; called: { line, stop, way, left, waits }
  constructor(world, lines) {
    this.world = world; this.group = new THREE.Group(); this.lines = lines.map((l) => new Line(l)); this.material = pictures(world.anisotropy); this.trains = this.lines.map(() => { const t = new Train(this.material, world.anisotropy); t.group.visible = false; this.group.add(t.group); return t; });
    this.time = () => Date.now() / 1000; this.crossings(); this.beyond(); this.walls = { near: (x, z, r, visit) => this.#near(x, z, r, visit) }; this.solids = { near() {} };
  }

  // Pictures for the platforms: the station's name, and the board with the next trains. Asked for when a tile with a platform is built.
  signs(name) {
    let b = this.#boards.get(name); if (b) return b.materials;
    const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return [c.getContext('2d'), t]; };
    const [g, t] = sheet(1024, 198), [d, u] = sheet(1024, 400); g.fillStyle = '#14357e'; g.fillRect(0, 0, 1024, 198); g.fillStyle = '#fff'; g.font = '600 118px Barlow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 512, 104, 940);
    const materials = [new THREE.MeshStandardMaterial({ map: t, roughness: .4, userData: { shared: true } }), new THREE.MeshBasicMaterial({ map: u, toneMapped: false, userData: { shared: true } })]; const line = this.lines.find((l) => l.stops.some((s) => s.name === name));
    b = { d, u, line, stop: line.stops.find((s) => s.name === name), materials, was: '' }; this.#boards.set(name, b); this.#late = 9; return materials;
  }
  #board(b, now) {
    const list = b.line.next(b.stop, now, 3), here = b.line.state(now).stop === b.stop, rows = list.map((n, i) => [clock(n.time), n.to, i === 0 && here ? 'steht' : `${Math.max(1, Math.ceil((n.time - now) / 60))} min`]), text = JSON.stringify([rows, clock(now)]); if (text === b.was) return; b.was = text;
    const { d } = b; d.fillStyle = '#10214f'; d.fillRect(0, 0, 1024, 400); d.textBaseline = 'middle'; const say = (t, x, y, size, f = '#fff', align = 'left', most) => { d.fillStyle = f; d.font = `600 ${size}px Barlow, Arial, sans-serif`; d.textAlign = align; d.fillText(t, x, y, most); };
    say('Gleis 1', 36, 44, 40, '#c9d3ee'); say(clock(now), 988, 44, 46, '#fff', 'right'); d.fillStyle = '#5a6ea8'; d.fillRect(30, 78, 964, 3);
    rows.forEach(([time, to, wait], i) => { const y = [142, 252, 342][i], k = i ? 46 : 62; d.fillStyle = '#d3232b'; d.beginPath(); d.roundRect(200, y - k * .52, k * 1.75, k * 1.04, k * .5); d.fill(); say(b.line.name.replace(' ', ''), 200 + k * .875, y + 2, k * .72, '#fff', 'center'); say(time, 36, y, k); say(to, 218 + k * 1.75, y, k, '#fff', 'left', i ? 480 : 440); say(wait, 988, y, k * .85, i ? '#c9d3ee' : '#ffd257', 'right'); if (!i) { d.fillStyle = '#5a6ea8'; d.fillRect(30, 200, 964, 2); } }); b.u.needsUpdate = true;
  }

  crossings() { // barriers where a street crosses the line: on each side a red light with a St Andrew's cross, and an arm over the right-hand lane
    const still = new Shape(), { mats } = this.world, stripes = (n, k, y) => { const out = []; for (let i = 0; i < k; i++) out.push([n * i / k, n * (i + 1) / k, i % 2 ? '#f4f2ec' : '#c8201c', y]); return out; };
    for (const line of this.lines) for (const c of line.crossings) for (const way of [0, 1]) {
      const h = c.way + way * Math.PI, off = c.wide / 2 + .9, back = -c.half, S = Math.sin(h), K = Math.cos(h), x = c.x + S * back - K * off, z = c.z + K * back + S * off, y = c.y - SEA, P = placed(x, y, z, h); // seen from a driver: ahead is z, left is x
      still.box(P, -.2, .2, -.3, 1.1, -.2, .2, '#d9d7d0'); still.box(P, -.045, .045, 1.1, 3.1, -.045, .045, '#8f9695'); still.box(P, -.17, .17, 2.2, 2.85, -.14, -.05, '#17191a');
      for (const d of [-1, 1]) for (const [a, b, f] of [[0, .5, '#f4f2ec'], [.5, .72, '#c8201c']]) for (const e of [-1, 1]) { const u = e * a * .82, v = e * a * .57 * d, U = e * b * .82, V = e * b * .57 * d, q = [[u, 3.35 + v - .08, -.06], [U, 3.35 + V - .08, -.06], [U, 3.35 + V + .08, -.06], [u, 3.35 + v + .08, -.06]].map((p) => P(...p)); still.quad(...q, f); still.quad(...q.reverse(), f); }
      const arm = new Shape(), long = c.wide / 2 + 1.1, at = (a, b, e) => [a, b, e]; for (const [a, b, f] of stripes(long, 7)) arm.box(at, a, b, -.06, .06, -.02, .02, f); arm.box(at, -.9, 0, -.12, .12, -.05, .05, '#8f9695'); const m = arm.mesh(mats.railway, true); m.castShadow = true; m.position.set(...P(.1, 1, -.3)); m.rotation.order = 'YXZ'; m.rotation.y = h; this.group.add(m);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(.1, 16).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: '#2a0806', toneMapped: false })); lamp.position.set(...P(0, 2.66, -.15)); lamp.rotation.y = h; this.group.add(lamp);
      const A = P(0, 0, -.3), B = P(long, 0, -.3); this.#barriers.push({ line, c, m, lamp, shut: 0, wall: { ax: A[0], az: A[2], bx: B[0], bz: B[2], top: y + 1.05 } });
    }
    if (still.p.length) { const o = still.mesh(mats.railway, true); o.castShadow = true; this.group.add(o); }
  }
  beyond() { // the track goes on outside the city, on a dam, since the land there is only roughly known
    const tracks = new Tracks(this.world);
    for (const l of this.lines) { let pts = []; const draw = () => { if (pts.length > 1) tracks.add(pts, { deep: 5, use: 2 }); pts = []; }; for (let i = 0; i < l.s.length; i++) { const out = !this.world.city.tiles[this.world.keyAt(l.x[i], l.z[i])], q = { x: l.x[i], z: l.z[i], y: l.y[i], h: l.point(Math.min(l.s[i], l.s.at(-1) - .1)).h, s: l.s[i] }; if (out) pts.push(q); else { if (pts.length) pts.push(q); draw(); } } draw(); }
    tracks.draw(this.group);
  }

  // Lets a train come to a stop. One that is near anyway comes as it is; otherwise the line's clock is put forward, once no train is in sight that would vanish.
  call(line, stop, way) { this.called = { line, stop, way, left: LEAD, waits: false }; }
  #calls(now, me) {
    const c = this.called; if (c) {
      const t = this.trains[this.lines.indexOf(c.line)], p = c.line.point(c.line.state(now).s); let left = c.line.wait(c.stop, c.way, now); c.waits = left > LEAD + 15 && t.group.visible && Math.hypot(p.x - me.x, p.z - me.z) < SIGHT + LONG / 2;
      if (left > LEAD + 15 && !c.waits) { c.line.shift += left - LEAD; left = LEAD; } c.left = left; if (!left) this.called = null;
    }
    for (const l of this.lines) if (l.shift && !this.guest && this.called?.line !== l && l.state(now).s <= LONG) { const was = l.shift; l.shift = 0; const st = l.state(now), p = l.point(st.s); if (st.s > LONG && Math.hypot(p.x - me.x, p.z - me.z) < 1500) l.shift = was; } // back to the timetable
  }

  // Once a frame. me: the player on foot, or their car; pushes them out of the train's way.
  step(dt, me, car) {
    const now = this.time(); this.at = null; NEAR.x = me.x; NEAR.z = me.z; this.#calls(now, me); this.lines.forEach((l, i) => { const t = this.trains[i], st = l.state(now), p = l.point(st.s), d = Math.hypot(p.x - me.x, p.z - me.z); st.x = p.x; st.z = p.z; t.now = st; t.speed = Math.abs(l.state(now + .05).s - st.s) / .05; t.group.visible = !st.away && st.s > LONG && d < 2200; // it turns round out of sight
      if (!t.group.visible) { t.cars.length = 0; return; } t.place(l, st, this.inside && this.guest?.train === t ? this.guest.unit : 0, d < LONG / 2 + 45 || this.inside ? NEAR : null); if (d < 260) { this.at = t; } });
    if (this.at && !this.guest) for (const c of this.at.cars) { const o = car ?? me, r = car ? 1.05 : .38, dx = o.x - c.x, dz = o.z - c.z, along = dx * c.sin + dz * c.cos, side = dx * c.cos - dz * c.sin; if (Math.abs(along) < c.half + r && Math.abs(side) < HALF + r && Math.abs(o.y - c.y) < 2.2) { const by = (Math.sign(side) || 1) * (HALF + r) - side; o.x += c.cos * by; o.z -= c.sin * by; } }
    for (const b of this.#barriers) { // they close half a minute before the train and open when it is through
      const ahead = [0, 4, 8, 12, 16, 20, 24, 28].some((k) => { const s = b.line.state(now + k); return !s.away && Math.abs(s.s - b.c.s) < LONG / 2 + 12; }), was = b.shut; b.shut = clamp(b.shut + (ahead ? 1 : -1) * dt / 7, 0, 1); if ((was > .75) !== (b.shut > .75)) this.world.version = (this.world.version ?? 0) + 1;
      const e = b.shut * b.shut * (3 - 2 * b.shut); b.m.rotation.z = (1 - e) * 1.48; b.lamp.material.color.set(b.shut > 0 ? '#ff2a12' : '#2a0806');
    }
    if ((this.#late += dt) > .5) { this.#late = 0; for (const b of this.#boards.values()) this.#board(b, now); }
  }
  #near(x, z, r, visit) {
    for (const b of this.#barriers) if (b.shut > .75 && Math.hypot(b.wall.ax - x, b.wall.az - z) < r + 6) visit(b.wall);
    for (const t of this.trains) if (t.now?.stop && this.guest?.train !== t) for (const c of t.cars) { if (Math.hypot(c.x - x, c.z - z) > c.half + r + 2) continue; const q = [[HALF, c.half], [HALF, -c.half], [-HALF, -c.half], [-HALF, c.half]].map(([a, b]) => [c.x + c.cos * a + c.sin * b, c.z - c.sin * a + c.cos * b]); q.forEach((a, i) => { if (i % 2) return; const b = q[(i + 1) % 4]; visit({ ax: a[0], az: a[1], bx: b[0], bz: b[1], top: c.y + 4 }); }); }
  }
}
