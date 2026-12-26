// The inside of an S-Bahn car, seen by whoever rides in it and through open doors. Lies along z like the shell in trains.js, with the floor at FLOOR.
// Modelled on photos of the class 423 that runs as S 11 (Wikimedia Commons: "Baureihe 423 Fahrgastraum" by Stefan Flöper, "Interior detail of a S-Bahn München train"): open from one end of a unit
// to the other, three doors on each side, seats in groups of four with a blue check, glass screens behind bent steel poles at the doors, racks above the windows, one long lamp in the middle of
// the ceiling. No free photo of the trains in Köln from within was found, so what differs there, the texts on the signs and the small parts are made up.
import * as THREE from 'three';
import { Shape } from './shape.js';

const at = (x, y, z) => [x, y, z], SIDE = 1.4, TOP = 3.28, LOW = 1.76, HIGH = 2.86, HEAD = 3.02, WIDE = 1.3, LINTEL = 3, SEATS = .5; // SEATS: where they begin beside the aisle
const SKIN = [[1, 1.51], [2.1, 1.51], [2.6, 1.485], [LINTEL, 1.441]]; // the shell's outer side at the doors, as in PROFILE (trains.js): height, half width
const WALL = '#e4e5e1', FRAME = '#2b3032', SHELL = '#7d8b8a', PALE = '#c3c8c8', STEEL = '#858b8d', RED = '#c8191f', WHITE = '#ffffff';
export const CAB = 5.85; // where the driver's cab begins in an end car

// One picture for all: [x, y, width, height] in pixels, and how many metres wide it is where it repeats a pattern
const SIZE = 1024, TILES = { plain: [8, 8, 16, 16], cloth: [40, 8, 240, 336, .5], floor: [296, 8, 336, 336, 1.7], ribs: [648, 8, 160, 160, .5], grille: [648, 184, 160, 160, .4], leather: [824, 8, 160, 160, .5], map: [8, 360, 1008, 120], rules: [8, 496, 240, 150], trip: [264, 496, 240, 150], city: [520, 496, 240, 150], alarm: [776, 496, 60, 120], button: [852, 496, 64, 64], one: [932, 496, 64, 64], quiet: [852, 576, 64, 64], bikes: [932, 576, 64, 64], hammer: [776, 632, 60, 60], arrows: [824, 184, 160, 40], vent: [824, 240, 160, 60, .6] };
const STOPS = ['Bergisch Gladbach', 'Duckterath', 'Dellbrück', 'Holweide', 'Mülheim', 'Messe/Deutz', 'Köln Hbf', 'Hansaring', 'Nippes', 'Longerich', 'Chorweiler', 'Worringen', 'Dormagen', 'Neuss Hbf', 'Düsseldorf Hbf', 'Flughafen'];
function picture(anisotropy) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d'); g.fillStyle = WHITE; g.fillRect(0, 0, SIZE, SIZE); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const draw = (k, f) => { const [x, y, w, h] = TILES[k]; g.save(); g.beginPath(); g.rect(x - 6, y - 6, w + 12, h + 12); g.clip(); g.translate(x, y); f(w, h); g.restore(); }, fill = (f, x = -6, y = -6, w = 400, h = 400) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const text = (t, x, y, size, f, align = 'left', weight = 700) => { g.font = `${weight} ${size}px Barlow, Arial, sans-serif`; g.fillStyle = f; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); }, ring = (x, y, r, f, o) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (o) { g.strokeStyle = o; g.lineWidth = r * .2; g.stroke(); } };
  draw('cloth', (w, h) => { fill('#2a41b4'); for (let i = 0; i < 9000; i++) fill(rnd() < .5 ? 'rgba(20,30,110,.35)' : 'rgba(90,115,225,.3)', rnd() * (w + 12) - 6, rnd() * (h + 12) - 6, 1.5, 1.5); for (let y = -1; y < 15; y++) for (let x = -1; x < 11; x++) { fill('#141b4e', x * 24 + 5, y * 24 + 5, 13, 13); fill('rgba(58,84,190,.5)', x * 24 + 5, y * 24 + 11, 13, 1); } });
  draw('leather', (w, h) => { fill('#1d2442'); for (let i = 0; i < 2600; i++) fill(rnd() < .5 ? 'rgba(10,12,30,.3)' : 'rgba(80,92,140,.1)', rnd() * w, rnd() * h, 2, 2); });
  draw('floor', () => { fill('#b9bcba'); for (let i = 0; i < 7000; i++) fill(['rgba(60,66,68,.5)', 'rgba(245,247,245,.6)', 'rgba(120,128,130,.5)'][i % 3], rnd() * 348 - 6, rnd() * 348 - 6, 1 + rnd() * 1.6, 1 + rnd() * 1.6); });
  draw('ribs', (w) => { fill('#eceeec'); for (let x = -6; x < w + 6; x += 8) { fill('#a7acac', x, -6, 3, 200); fill(WHITE, x + 3, -6, 1, 200); } });
  draw('grille', (w, h) => { fill('#e6e8e6'); for (let y = 0; y < h; y += 14) for (let x = 0; x < w; x += 14) { g.fillStyle = '#394044'; g.beginPath(); g.roundRect(x + (y / 14 % 2) * 7, y, 5, 9, 2); g.fill(); } });
  draw('vent', (w, h) => { fill('#c9cdcc'); for (let y = 2; y < h; y += 9) fill('#4a5154', -6, y, w + 12, 4); });
  draw('map', (w, h) => { // the line above the doors
    fill('#f6f6f2', -6, -6, 1020, 140); g.fillStyle = '#d3232b'; g.beginPath(); g.roundRect(10, 36, 64, 38, 19); g.fill(); text('S 11', 42, 56, 23, WHITE, 'center'); fill('#d3232b', 100, 83, 850, 7); STOPS.forEach((t, i) => { const x = 104 + i * 56, big = /Hbf|Bergisch|Flug|Deutz/.test(t); ring(x, 86.5, big ? 8 : 6, WHITE, '#d3232b'); g.save(); g.translate(x + 2, 72); g.rotate(-.52); text(t, 0, 0, big ? 15 : 13.5, '#22282b', 'left', big ? 700 : 500); g.restore(); }); text('Wichtige Halte der Linie', w - 10, h - 8, 12, '#5b6366', 'right', 500);
  });
  draw('rules', (w, h) => { fill('#f4f4ef'); fill('#1d6e4a', -6, -6, 400, 38); text('Bitte beachten', 10, 15, 21, WHITE); ['Rauchen verboten', 'Füße nicht auf die Sitze', 'Türen freihalten', 'Musik nur mit Kopfhörern'].forEach((t, i) => { ring(20, 52 + i * 26, 8, WHITE, RED); text(t, 40, 53 + i * 26, 15, '#2a3033', 'left', 600); }); });
  draw('trip', (w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8fc3e8'); s.addColorStop(.6, '#e9efe2'); s.addColorStop(.61, '#6f9a52'); s.addColorStop(1, '#3d6b35'); fill(s); g.fillStyle = '#4f7f45'; g.beginPath(); g.moveTo(-6, 96); g.quadraticCurveTo(70, 50, 140, 92); g.quadraticCurveTo(200, 62, 250, 88); g.lineTo(250, 110); g.lineTo(-6, 110); g.fill(); text('Raus ins Bergische', 12, 26, 23, '#12303a'); text('Mit der S 11 ins Grüne', 12, 134, 16, WHITE, 'left', 600); });
  draw('city', (w, h) => { fill('#22356f'); for (const [x, b, t] of [[22, 20, 52], [50, 26, 34], [84, 18, 60], [112, 30, 42], [150, 22, 70], [180, 34, 46]]) fill('#3b55a4', x, h - 26 - t, b, t + 40); fill('#f2c230', -6, h - 28, 400, 40); text('Bus & Bahn', 12, 28, 26, WHITE); text('Ein Ticket für alles', 12, h - 10, 17, '#1c2748'); });
  draw('alarm', (w, h) => { fill(RED); text('Notruf', w / 2, 14, 15, WHITE, 'center'); fill('#f3f3ee', 12, 30, w - 24, 50); g.fillStyle = RED; g.beginPath(); g.roundRect(18, 44, w - 36, 22, 6); g.fill(); text('SOS', w / 2, 100, 20, WHITE, 'center'); });
  draw('button', () => { fill('#33393b'); ring(32, 32, 22, '#3fae5a', '#d8dcda'); g.fillStyle = WHITE; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(32 + s * 15, 32); g.lineTo(32 + s * 5, 24); g.lineTo(32 + s * 5, 40); g.fill(); } });
  draw('one', () => { fill('#f2c230'); text('1', 32, 35, 54, '#1b1f22', 'center'); }); draw('quiet', () => { fill(WHITE); ring(32, 32, 24, WHITE, RED); fill('#222', 16, 30, 28, 6); g.strokeStyle = RED; g.lineWidth = 5; g.beginPath(); g.moveTo(16, 16); g.lineTo(48, 48); g.stroke(); });
  draw('bikes', () => { fill('#1d4f9c'); for (const x of [19, 45]) { g.beginPath(); g.arc(x, 40, 10, 0, 7); g.strokeStyle = WHITE; g.lineWidth = 3; g.stroke(); } g.beginPath(); g.moveTo(19, 40); g.lineTo(27, 24); g.lineTo(41, 24); g.lineTo(32, 40); g.lineTo(27, 24); g.moveTo(45, 40); g.lineTo(39, 19); g.lineTo(45, 19); g.stroke(); });
  draw('hammer', () => { fill(RED); fill(WHITE, 12, 14, 34, 12); fill(WHITE, 26, 20, 7, 32); }); draw('arrows', (w) => { fill('#f2c230'); text('Bitte zurücktreten', w / 2, 21, 17, '#1b1f22', 'center'); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t;
}

export class Room extends Shape { // like Shape, with a tile of the picture on every face
  tile = 'plain';
  quad(a, b, c, d, hex, uv) {
    const [x, y, w, h, wide] = TILES[this.tile]; if (this.tile === 'plain') uv = PLAIN; else if (uv) uv = uv.map(([u, v]) => [(x + u * w) / SIZE, 1 - (y + h - v * h) / SIZE]);
    else { // a pattern: laid on in metres, from the lower corner
      const P = [a, b, c, d], n = [0, 1, 2].map((i) => Math.abs((b[(i + 1) % 3] - a[(i + 1) % 3]) * (d[(i + 2) % 3] - a[(i + 2) % 3]) - (b[(i + 2) % 3] - a[(i + 2) % 3]) * (d[(i + 1) % 3] - a[(i + 1) % 3]))), k = n.indexOf(Math.max(...n)), [I, J] = [[2, 1], [0, 2], [0, 1]][k], lo = [I, J].map((i) => Math.min(...P.map((p) => p[i]))), m = w / wide;
      uv = P.map((p) => [(x + Math.min(w, (p[I] - lo[0]) * m)) / SIZE, 1 - (y + h - Math.min(h, (p[J] - lo[1]) * m)) / SIZE]);
    }
    super.quad(a, b, c, d, hex, uv);
  }
  with(tile, f) { const was = this.tile; this.tile = tile; f(); this.tile = was; }
  out(s, a, b, c, d, hex, uv) { s > 0 ? this.quad(a, b, c, d, hex, uv) : this.quad(d, c, b, a, hex, uv && [...uv].reverse()); } // on the other side of the car the other way round
  sign(tile, a, b, c, d) { this.with(tile, () => this.quad(a, b, c, d, WHITE, [[0, 0], [1, 0], [1, 1], [0, 1]])); } // lower left, lower right, upper right, upper left
  soften(from, normal) { for (let i = from; i < this.p.length; i += 3) { const n = normal(this.p[i], this.p[i + 1], this.p[i + 2]), l = Math.hypot(...n) || 1; for (const k of [0, 1, 2]) this.n[i + k] = n[k] / l; } }
  tube(points, r, hex, n = 6) { // a bent rod, round to the light
    let last = null; const V = points.map((p) => new THREE.Vector3(...p)), rings = V.map((p, i) => { const d = V[Math.min(i + 1, V.length - 1)].clone().sub(V[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3(0, 0, 1).cross(d); if (s.lengthSq() < .02) s.set(1, 0, 0); s.normalize(); if (last?.dot(s) < 0) s.negate(); last = s; const t = d.clone().cross(s); return Array.from({ length: n + 1 }, (_, k) => { const a = k / n * Math.PI * 2; return p.clone().addScaledVector(s, Math.cos(a) * r).addScaledVector(t, Math.sin(a) * r).toArray(); }); });
    for (let i = 1; i < V.length; i++) for (let k = 0; k < n; k++) { const from = this.p.length, [A, B] = [V[i - 1], V[i]], P = [rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k]]; this.quad(...P, hex); for (const [j, q] of [0, 1, 2, 0, 2, 3].entries()) { const o = q < 2 ? A : B, p = P[q]; this.n.splice(from + j * 3, 3, (p[0] - o.x) / r, (p[1] - o.y) / r, (p[2] - o.z) / r); } }
  }
}
const PLAIN = [0, 1, 2, 3].map(() => [16 / SIZE, 1 - 16 / SIZE]);

// The ceiling from the middle to the wall: half width, height, and the light that falls on it
const VAULT = [[.2, TOP - .015, .95], [.3, TOP - .01, 1], [.86, 3.2, .97], [1.08, 3.165, .93], [1.24, 3.12, .9], [1.34, 3.07, .86], [SIDE, HEAD - .04, .82]];
const dim = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

// long: the car; doors: where they are; cab: it has one, at the end where z is greatest. floor: height of the floor over the rail; plain: only what is seen from some way off
export function carriage(long, doors, floor, cab, plain = false) {
  const o = new Room(), glow = new Shape(), glass = new Shape(), a = -long / 2, b = cab ? CAB : long / 2, pane = (p, q, r, s, hex = '#c9dcd6') => glass.quad(p, q, r, s, hex);
  const inner = (x, y0, y1, z0, z1, hex) => o.out(Math.sign(x), at(x, y0, z0), at(x, y0, z1), at(x, y1, z1), at(x, y1, z0), hex), zones = [[a, doors[0] - WIDE / 2 - .12], ...doors.flatMap((d, i) => [[d - WIDE / 2 - .12, d + WIDE / 2 + .12], [d + WIDE / 2 + .12, (doors[i + 1] ?? b + WIDE / 2 + .12) - WIDE / 2 - .12]])];
  zones.forEach(([z0, z1], i) => { // the floor: a lighter way through the middle and at the doors, darker below the seats
    const open = i % 2, n = plain ? 1 : Math.max(1, Math.round((z1 - z0) / 1.6)), w = (z1 - z0) / n; if (w <= 0) return; o.tile = plain ? 'plain' : 'floor';
    for (let k = 0; k < n; k++) { const p = z0 + k * w, q = p + w, strip = (x0, x1, hex) => o.quad(at(x0, floor, q), at(x1, floor, q), at(x1, floor, p), at(x0, floor, p), hex); if (open) { strip(-SIDE, 0, '#6b7274'); strip(0, SIDE, '#6b7274'); } else { strip(-SEATS, SEATS, '#6b7274'); strip(-SIDE, -SEATS, '#363d40'); strip(SEATS, SIDE, '#363d40'); } } o.tile = 'plain';
  });
  // The ceiling: a lamp in a dark channel, panels with ribs beside it, and a round edge down to the wall
  o.quad(at(-.2, TOP - .015, a), at(.2, TOP - .015, a), at(.2, TOP - .015, b), at(-.2, TOP - .015, b), '#4b5254'); glow.quad(at(-.145, TOP - .02, a + .5), at(.145, TOP - .02, a + .5), at(.145, TOP - .02, b - .12), at(-.145, TOP - .02, b - .12), '#fffaf0');
  if (!plain) { for (let z = a + 1.1; z < b - .2; z += .62) o.box(at, -.16, .16, TOP - .034, TOP - .02, z - .008, z + .008, '#9a9d98'); for (const x of [-.06, .06]) o.box(at, x - .003, x + .003, TOP - .03, TOP - .02, a + .5, b - .12, '#c9c9c0'); }
  for (const s of [-1, 1]) {
    for (let i = 1; i < VAULT.length; i++) {
      const [x0, y0, l0] = VAULT[i - 1], [x1, y1, l1] = VAULT[i], ribs = i === 2 && !plain, n = ribs ? Math.ceil((b - a) / .92) : 1, w = (b - a) / n, from = o.p.length;
      for (let k = 0; k < n; k++) { const p = a + k * w, q = p + w, face = (z0, z1, hex = WALL) => o.out(-s, at(s * x0, y0, z0), at(s * x0, y0, z1), at(s * x1, y1, z1), at(s * x1, y1, z0), [dim(hex, l0), dim(hex, l0), dim(hex, l1), dim(hex, l1)]); if (ribs) { const m = p + w * .5; o.with('ribs', () => face(p, m, '#eceeec')); face(m, q); } else face(p, q); }
      if (i > 2) o.soften(from, (x, y) => { const k = VAULT.findIndex((v) => Math.abs(v[1] - y) < 1e-4), [u, v] = [VAULT[Math.max(1, k - 1)], VAULT[Math.min(VAULT.length - 1, k + 1)]]; return [-s * (u[1] - v[1]), -(v[0] - u[0]), 0]; });
    }
    const cuts = [a + .4, ...doors.flatMap((d) => [d - WIDE / 2, d + WIDE / 2]), b];
    for (let i = 0; i < cuts.length; i += 2) { // between two doors: windows
      const z0 = cuts[i], z1 = cuts[i + 1], l = z1 - z0, n = Math.max(0, Math.round((l - .3) / 1.75)), w = n ? (l - .16) / n : 0, x = s * SIDE; if (l < .02) continue; inner(x, floor, LOW, z0, z1, [dim(WALL, .62), dim(WALL, .62), dim(WALL, .9), dim(WALL, .9)]); inner(x, HIGH, HEAD - .04, z0, z1, dim(WALL, .82)); if (!n) { inner(x, LOW, HIGH, z0, z1, WALL); continue; }
      for (let k = 0; k <= n; k++) inner(x, LOW, HIGH, k ? z0 + .08 + k * w - .07 : z0, k < n ? z0 + .08 + k * w + .07 : z1, dim(WALL, .93));
      for (let k = 0; k < n; k++) {
        const p = z0 + .15 + k * w, q = p + w - .14, x0 = s > 0 ? SIDE - .015 : -SIDE - .07, x1 = x0 + (s > 0 ? .07 : .085); o.box(at, x0, x1, LOW - .02, LOW + .025, p, q, FRAME); o.box(at, x0, x1, HIGH - .025, HIGH + .02, p, q, FRAME); for (const e of [p, q - .035]) o.box(at, x0, x1, LOW, HIGH, e, e + .035, FRAME); if (plain) continue;
        o.box(at, x0, x1, 2.52, 2.55, p, q, FRAME); pane(at(x, LOW, p), at(x, LOW, q), at(x, HIGH, q), at(x, HIGH, p), '#8fa39c'); o.box(at, Math.min(x, x - s * .035), Math.max(x, x - s * .035), 2.6, 2.63, (p + q) / 2 - .09, (p + q) / 2 + .09, STEEL); // the upper part tips in
      }
      if (plain) continue; o.with('vent', () => { for (let p = z0; p < z1 - .1; p += .58) { const q = Math.min(z1, p + .58); inner(s * (SIDE - .07), floor + .03, floor + .13, p, q, PALE); } }); o.box(at, s > 0 ? SIDE - .07 : -SIDE, s > 0 ? SIDE : -SIDE + .07, floor + .13, floor + .15, z0, z1, PALE); // heating
      if (l < 1) continue; const r0 = z0 + .2, r1 = z1 - (i === cuts.length - 2 && !cab ? .5 : .2), X = SIDE - .02, Y = 2.965; // the rack: slats on two arms, a round edge in front
      for (let k = 0; k < 6; k++) { const u = X - k * .052; o.box(at, s > 0 ? u - .034 : -u, s > 0 ? u : -u + .034, Y - .008, Y + .006, r0, r1, dim(PALE, .78)); }
      o.tube([[X, 0], [X - .3, .02], [X - .36, .1]].map(([u, v]) => at(s * u, Y, r0 + v)).concat([[X - .36, .1], [X - .3, .02], [X, 0]].map(([u, v]) => at(s * u, Y, r1 - v))), .017, WALL, 6);
    }
    for (const d of doors) { // the entrance
      const way = [d - WIDE / 2, d + WIDE / 2]; for (const e of [-1, 1]) {
        const z = d + e * WIDE / 2; for (let i = 1; i < SKIN.length; i++) { const [y0, x0] = SKIN[i - 1], [y1, x1] = SKIN[i]; o.out(-s * e, at(s * (SIDE - .03), y0, z), at(s * x0, y0, z), at(s * x1, y1, z), at(s * (SIDE - .03), y1, z), '#4a5053'); }
        o.box(at, s > 0 ? SIDE - .03 : -SIDE, s > 0 ? SIDE : -SIDE + .03, floor, HEAD, Math.min(z, z + e * .05), Math.max(z, z + e * .05), '#5b6265');
      }
      { const x = SKIN.at(-1)[1]; o.out(s, at(s * (SIDE - .03), LINTEL, way[0]), at(s * x, LINTEL, way[0]), at(s * x, LINTEL, way[1]), at(s * (SIDE - .03), LINTEL, way[1]), FRAME); }
      inner(s * (SIDE - .03), HEAD - .05, HEAD + .015, ...way, '#5b6265'); o.box(at, s > 0 ? SIDE - .1 : -SIDE - .11, s > 0 ? SIDE + .11 : -SIDE + .1, floor - .02, floor + .012, ...way, '#d9b21f');
      if (!plain) { // the line above the door, a lamp that warns
        const flat = (y0, x0, y1, x1, z0, z1, tile) => { const A = at(s * x0, y0, z0), B = at(s * x0, y0, z1), C = at(s * x1, y1, z1), D = at(s * x1, y1, z0); s > 0 ? o.sign(tile, A, B, C, D) : o.sign(tile, B, A, D, C); };
        flat(3.055, 1.335, 3.158, 1.075, d - .62, d + .62, 'map'); o.box(at, s > 0 ? SIDE - .05 : -SIDE, s > 0 ? SIDE : -SIDE + .05, HEAD - .045, HEAD - .015, d - .05, d + .05, '#e0453a');
        for (const e of [-1, 1]) if (d + e * (WIDE / 2 + .13) < b - .1) { const z = d + e * (WIDE / 2 + .075), x = SIDE - .012; o.with('plain', () => o.box(at, s > 0 ? x - .02 : -SIDE, s > 0 ? SIDE : -x + .02, 2.02, 2.16, z - .035, z + .035, FRAME)); const m = e * s > 0; if (m) flat(2.36, x - .012, 2.5, x - .012, z - .035, z + .035, 'alarm'); flat(2.05, x - .021, 2.12, x - .021, z - .034, z + .034, 'button'); }
      }
      for (const e of [-1, 1]) {
        const z = d + e * (WIDE / 2 + .13); if (z > b - .1 || z < a + .5) continue; const h = floor + 1.02, S = SEATS + .05; o.box(at, s > 0 ? S : -SIDE, s > 0 ? SIDE : -S, floor + .02, h, z - .02, z + .02, PALE); if (plain) { o.bar(at(s * S, h, z), at(s * .95, TOP - .1, z), .018, STEEL, 4); continue; }
        // A steel pole stands beside the aisle and bends over to the wall; glass fills what is behind it
        const bend = [[S, floor], [S, h], [S + .005, h + .3], [S + .035, h + .55], [S + .1, h + .77], [S + .2, h + .95], [S + .32, h + 1.08], [S + .46, 3.17]]; o.tube(bend.map(([x, y]) => at(s * x, y, z)), .019, STEEL, 8); o.box(at, s > 0 ? S : -SIDE, s > 0 ? SIDE : -S, h - .012, h + .012, z - .027, z + .027, STEEL);
        const top = (x) => { for (let i = 1; i < VAULT.length; i++) if (x <= VAULT[i][0]) { const [p, q] = [VAULT[i - 1], VAULT[i]]; return q[1] + (p[1] - q[1]) * (q[0] - x) / (q[0] - p[0]); } return HEAD; };
        for (let i = 2; i < bend.length; i++) { const [x0, y0] = bend[i - 1], [x1, y1] = bend[i]; pane(at(s * x0, y0, z), at(s * SIDE, y0, z), at(s * SIDE, Math.min(y1, 3), z), at(s * x1, Math.min(y1, 3), z)); if (i === bend.length - 1) pane(at(s * x1, 3, z), at(s * SIDE, 3, z), at(s * 1.34, top(1.34), z), at(s * x1, 3.17, z)); }
        for (const [x, y] of [[SIDE - .07, h + .2], [SIDE - .07, h + .8], [1.04, 3.02]]) o.box(at, s * x - .016, s * x + .016, y - .016, y + .016, z - .012, z + .012, STEEL);
        const g = z - e * .022, q = [at(s * (S + .09), floor + .12, g), at(s * (S + .42), floor + .12, g), at(s * (S + .42), floor + .4, g), at(s * (S + .09), floor + .4, g)]; o.with('grille', () => o.out(-s * e, ...q, PALE)); // hides the air outlet
        const G = SIDE - .06; o.tube([[G, floor + 1.1], [G - .04, floor + 1.14], [G - .04, floor + 1.72], [G, floor + 1.76]].map(([x, y]) => at(s * x, y, z - e * .06)), .013, STEEL, 6);
      }
    }
    // Seats: a pair on each side of the aisle, looking at each other
    const spans = [[a + .55, doors[0] - WIDE / 2 - .16], ...doors.slice(1).map((d, i) => [doors[i] + WIDE / 2 + .16, d - WIDE / 2 - .16]), [doors.at(-1) + WIDE / 2 + .16, b - .05]];
    spans.forEach(([z0, z1], i) => {
      const l = z1 - z0, bays = Math.max(0, Math.floor(l / 1.6)); if (!bays) { if (l > .75) pair(o, s, z0 + .05, 1, floor, plain); return; } const w = l / bays;
      for (let k = 0; k < bays; k++) {
        const p = z0 + k * w, q = p + w, m = (p + q) / 2, first = cab && i === spans.length - 2 && k === bays - 1; pair(o, s, p + .05, 1, floor, plain, first); pair(o, s, q - .05, -1, floor, plain, first); if (plain) continue;
        o.box(at, s > 0 ? SIDE - .17 : -SIDE, s > 0 ? SIDE : -SIDE + .17, floor + .5, floor + .7, m - .14, m + .14, SHELL); o.box(at, s > 0 ? SIDE - .18 : -SIDE, s > 0 ? SIDE : -SIDE + .18, floor + .69, floor + .72, m - .15, m + .15, PALE); // a bin below the window, with a lid
        const board = (tile, z, W2, y0, x0, y1, x1) => { const A = at(s * x0, y0, z - W2), B = at(s * x0, y0, z + W2), C = at(s * x1, y1, z + W2), D = at(s * x1, y1, z - W2); s > 0 ? o.sign(tile, A, B, C, D) : o.sign(tile, B, A, D, C); };
        board(['trip', 'rules', 'city'][(i + k + (s > 0 ? 1 : 0)) % 3], m, .27, 3.06, 1.32, 3.16, 1.075); const x = SIDE - .004; if (k < bays - 1 || first) board(first ? 'one' : 'hammer', q + (first ? .07 : 0), .045, 2.3, x, 2.39, x); if (!k) board('quiet', p + .02, .04, 2.42, x, 2.5, x);
      }
    });
    if (cab && !plain) { const x = SIDE - .004, z = b - .28, A = at(s * x, 2.2, z - .1), B = at(s * x, 2.2, z + .1), C = at(s * x, 2.4, z + .1), D = at(s * x, 2.4, z - .1); s > 0 ? o.sign('bikes', A, B, C, D) : o.sign('bikes', B, A, D, C); }
  }
  const wall = (z, half, top) => { for (const [x0, x1, y0, y1] of [[-SIDE, -half, floor, TOP - .01], [half, SIDE, floor, TOP - .01], [-half, half, top, TOP]]) o.box(at, x0, x1, y0, y1, z - .03, z + .03, dim(WALL, .94)); };
  const joint = (z, e) => { // the bellows to the next car: folds of dark rubber
    wall(z, .72, 3.03); const n = plain ? 1 : 6, w = .42 / n; for (let k = 0; k < n; k++) { const p = z + e * w * k, q = p + e * w, m = (p + q) / 2, hex = ['#3a4043', '#565d60']; for (const [u, v, c] of [[p, m, 0], [m, q, 1]]) { const X = c ? [.72, .77] : [.77, .72]; for (const s of [-1, 1]) { const Q = [at(s * X[0], floor, u), at(s * X[1], floor, v), at(s * X[1], 3.06, v), at(s * X[0], 3.06, u)]; o.quad(...Q, hex[c]); o.quad(...Q.reverse(), hex[c]); } const Q = [at(-.77, 3.06, u), at(.77, 3.06, u), at(.77, 3.06, v), at(-.77, 3.06, v)]; o.quad(...Q, hex[c]); o.quad(...Q.reverse(), hex[c]); } }
    if (!plain) { for (const s of [-1, 1]) { o.tube([at(s * .8, floor + .75, z - e * .07), at(s * .8, floor + 1.7, z - e * .07)], .014, STEEL, 6); o.sign(s > 0 ? 'rules' : 'city', ...(e > 0 ? [1, -1] : [-1, 1]).map((k) => at(s * 1.1 + k * .2, 2.05, z - e * .034)), ...(e > 0 ? [-1, 1] : [1, -1]).map((k) => at(s * 1.1 + k * .2, 2.3, z - e * .034))); } o.box(at, -.5, .5, 3.06, 3.235, z - .07, z + .07, FRAME); }
  };
  joint(a + .4, -1);
  if (!cab) joint(b - .4, 1);
  else { // dark glass between the passengers and the driver: from the first car you see the line ahead
    for (const [x0, x1, y0, y1] of [[-SIDE, SIDE, floor, 1.95], [-SIDE, SIDE, 2.95, TOP - .01], [-SIDE, -1.22, 1.95, 2.95], [1.22, SIDE, 1.95, 2.95], [-.05, .05, 1.95, 2.95]]) o.box(at, x0, x1, y0, y1, b - .03, b + .03, dim(WALL, .92));
    if (!plain) { for (const [x0, x1] of [[-1.22, -.05], [.05, 1.22]]) { pane(at(x0, 1.95, b), at(x1, 1.95, b), at(x1, 2.95, b), at(x0, 2.95, b), '#22302f'); for (const y of [1.94, 2.94]) o.box(at, x0, x1, y, y + .02, b - .036, b + .036, FRAME); for (const x of [x0, x1 - .02]) o.box(at, x, x + .02, 1.95, 2.95, b - .036, b + .036, FRAME); } o.box(at, -.062, -.055, floor, 1.95, b - .034, b - .03, '#5b6265'); o.box(at, .1, .22, floor + 1, floor + 1.03, b - .08, b - .03, STEEL); o.sign('rules', at(1.0, 1.55, b - .032), at(.6, 1.55, b - .032), at(.6, 1.8, b - .032), at(1.0, 1.8, b - .032)); o.box(at, -.5, .5, 3.02, 3.195, b - .09, b - .02, FRAME); }
    o.quad(at(-SIDE, floor, long / 2 - .7), at(SIDE, floor, long / 2 - .7), at(SIDE, floor, b), at(-SIDE, floor, b), '#2b2f31'); o.box(at, -1.15, 1.15, floor, 1.72, long / 2 - 1.55, long / 2 - 1, '#26292b'); o.box(at, .1, .6, floor + .4, 1.9, b + .7, b + .82, '#1d2022'); o.box(at, .1, .6, floor + .4, floor + .52, b + .8, b + 1.2, '#1d2022');
  }
  const geometry = { body: o.geometry(true), light: glow.geometry(true) }; if (plain) return geometry;
  const text = new Shape(), show = (z, e, y) => { const k = e > 0 ? 1 : -1; text.quad(at(-k * .46, y, z), at(k * .46, y, z), at(k * .46, y + .115, z), at(-k * .46, y + .115, z), WHITE, [[0, 0], [1, 0], [1, 1], [0, 1]]); }; show(a + .4 + .072, 1, 3.09); cab ? show(b - .092, -1, 3.05) : show(b - .4 - .072, -1, 3.09); // the next stop, at both ends of the car
  return { ...geometry, glass: glass.geometry(true), text: text.geometry(true) };
}

// Two seats side by side, their backs at z, looking along way. first: first class
const FORM = [[.44, .385, 0], [.5, .4, 1], [.515, .435, 1], [.49, .465, 1], [.36, .462, 1], [.2, .445, 1], [.125, .46, 1], [.1, .52, 1], [.085, .68, 1], [.055, .9, 1], [.03, 1.02, 2], [.02, 1.17, 2], [.005, 1.195, 2], [-.025, 1.19, 2], [-.035, 1.13, 1], [-.015, .84, 3], [.01, .42, 3], [.06, .385, 3], [.44, .385, 3]]; // from under the front edge over the seat and round the back: ahead, up, what it is made of
function pair(o, s, z, way, floor, plain, first) {
  const form = plain ? [FORM[0], FORM[2], FORM[6], FORM[12], FORM[13], FORM[16], FORM[0]] : FORM, near = SEATS + .015, far = SIDE - .035, w = (far - near) / 2;
  for (const k of [0, 1]) {
    const x0 = near + k * w + .008, x1 = near + (k + 1) * w - .008, P = (x, [u, v]) => at(s * x, floor + v, z + way * u); for (let i = 1; i < form.length; i++) { const p = form[i - 1], q = form[i], m = plain ? (i < 4 ? 1 : 3) : q[2], hex = m === 3 ? SHELL : plain ? '#26338a' : first ? (m === 2 ? '#41454c' : '#747b88') : WHITE, l = plain ? 1 : i < 4 ? .8 : i > 5 && i < 9 ? .78 : 1; o.tile = plain || m === 3 ? 'plain' : first ? (m === 2 ? 'plain' : 'floor') : m === 2 ? 'leather' : 'cloth'; o.out(-s * way, P(x0, p), P(x0, q), P(x1, q), P(x1, p), dim(hex, l)); }
    o.tile = 'plain'; for (const [x, e] of [[x0, -1], [x1, 1]]) { const side = (l) => { for (let i = 0; i + 3 < l.length; i += 2) o.out(s * way * e, ...[l[i], l[i + 1], l[i + 3], l[i + 2]].map((j) => P(x, form[j])), i < 4 ? '#1c2458' : '#5e6b6a'); }; if (!plain) side([2, 0, 3, 0, 5, 17, 7, 16, 8, 15, 10, 14, 12, 13]); else side([1, 0, 2, 5, 3, 4]); }
    if (plain) continue; const arm = k ? null : x0 - .012; if (arm) o.tube([[.0, .98], [.06, 1.0], [.14, .95], [.18, .86], [.17, .74], [.16, .62], [.2, .52], [.34, .44], [.46, .4]].map(([u, v]) => at(s * arm, floor + v, z + way * u)), .015, '#b4b9b9', 6); // the armrest swings down to the seat's edge
  }
  o.box(at, s > 0 ? near + .12 : -SIDE, s > 0 ? SIDE : -near - .12, floor + .3, floor + .39, Math.min(z + way * .08, z + way * .36), Math.max(z + way * .08, z + way * .36), '#565e60'); if (!plain) o.box(at, s > 0 ? near + .3 : -near - .42, s > 0 ? near + .42 : -near - .3, floor, floor + .3, z + way * .22 - .03, z + way * .22 + .03, '#565e60');
}

// One half of a door with its pane, x = 0 on the outside
export function leaf(floor) {
  const o = new Room(), w = WIDE / 4 + .005, box = (y0, y1, z0, z1, hex) => o.box(at, -.02, .02, y0, y1, z0, z1, hex); box(floor, 1.55, -w, w, dim(WALL, .85)); box(2.82, 3.03, -w, w, WALL); for (const e of [-1, 1]) box(1.55, 2.82, e > 0 ? w - .07 : -w, e > 0 ? w : -w + .07, dim(WALL, .93)); for (const y of [1.54, 2.81]) o.box(at, -.024, .024, y, y + .02, -w + .06, w - .06, FRAME); for (const e of [-1, 1]) { o.box(at, -.024, .024, 1.55, 2.82, e * (w - .07) - .008, e * (w - .07) + .008, FRAME); o.box(at, -.026, .026, floor, 3.03, e * w - .008, e * w + .008, '#1f2325'); }
  o.sign('arrows', at(-.023, 1.42, -.13), at(-.023, 1.42, .13), at(-.023, 1.48, .13), at(-.023, 1.48, -.13)); o.sign('arrows', at(.023, 1.42, .13), at(.023, 1.42, -.13), at(.023, 1.48, -.13), at(.023, 1.48, .13)); return o.geometry(true);
}

export function lining(anisotropy) { // what it is all made of: { body, light, glass }
  const body = new THREE.MeshStandardMaterial({ map: picture(anisotropy), vertexColors: true, roughness: .62 }); // lit by its own lamps, whatever the time of day
  body.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .985, .95) * GLOW;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.directSpecular *= .12; reflectedLight.indirectSpecular *= .5;').replace('#include <common>', '#include <common>\n#define GLOW .42'); }; body.customProgramCacheKey = () => 'carriage';
  return { body, light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .1, roughness: .08, side: THREE.DoubleSide, depthWrite: false }) };
}

export class Display { // the board with the next stop
  constructor() { const c = document.createElement('canvas'); c.width = 512; c.height = 64; this.g = c.getContext('2d'); this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.material = new THREE.MeshBasicMaterial({ map: this.map, toneMapped: false }); this.text = null; }
  say(text) { if (text === this.text) return; this.text = text; const { g } = this; g.fillStyle = '#0d0f10'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#ffae2b'; g.font = '600 38px Barlow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 34, 490); this.map.needsUpdate = true; }
}
