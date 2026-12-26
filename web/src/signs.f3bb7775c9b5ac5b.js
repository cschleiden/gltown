// Pictures for the street furniture, all on one sheet: German road signs, timetables, covers in the road, what lies on a market stall.
// The road signs follow the pictures of the traffic regulations (StVO), which are free to use. Street names get sheets of their own.
import * as THREE from 'three';
import { fit } from './thrift.js';
import { press } from './press.js';

const N = 8, S = 256; // cells a side, pixels a cell
const BLUE = '#1f4e9b', RED = '#c1121c', YELLOW = '#f6b60d', INK = '#16181a', PAPER = '#f4f4f0';
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = (l) => l[Math.floor(rnd() * l.length)];

// Every picture is drawn in a square from 0 to 100.
const kit = (g) => {
  const fill = (f) => { g.fillStyle = f; g.fill(); }, path = (l) => { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const k = {
    g, all: (f) => { g.fillStyle = f; g.fillRect(0, 0, 100, 100); }, rect: (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); }, shape: (l, f) => { path(l); fill(f); },
    disc: (x, y, r, f) => { g.beginPath(); g.arc(x, y, r, 0, 7); fill(f); }, ring: (x, y, r, w, f) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.strokeStyle = f; g.lineWidth = w; g.stroke(); },
    line: (l, w, f, cap = 'round') => { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = f; g.lineWidth = w; g.lineCap = cap; g.lineJoin = cap === 'round' ? 'round' : 'miter'; g.stroke(); },
    text: (t, x, y, size, f = INK, sx = 1, weight = 700, most = 92) => { g.save(); g.translate(x, y); g.fillStyle = f; g.font = `${weight} ${size}px Barlow, "DIN Alternate", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(Math.min(sx, most / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); },
    walker(x, y, h, f, child) { const u = h / 100; const at = (l) => l.map(([a, b]) => [x + a * u, y + b * u]); k.disc(x + 2 * u, y + 9 * u, 9 * u, f); k.line(at([[0, 24], [-2, 54]]), 17 * u, f); k.line(at([[-2, 56], [12, 76], [12, 96]]), 9 * u, f); k.line(at([[-3, 56], [-10, 78], [-22, 94]]), 9 * u, f); k.line(at([[2, 24], [16, 42], [24, 46]]), 7 * u, f); k.line(at([[-4, 24], [-16, 44], [-12, 54]]), 7 * u, f); if (child) k.shape(at([[-12, 40], [10, 40], [14, 62], [-16, 62]]), f); },
    bike(x, y, w, f) { const u = w / 100, at = (l) => l.map(([a, b]) => [x + a * u, y + b * u]); for (const a of [-29, 29]) k.ring(x + a * u, y + 18 * u, 19 * u, 5 * u, f); k.line(at([[-29, 18], [-13, -12], [21, -12], [0, 18], [-29, 18]]), 5 * u, f); k.line(at([[0, 18], [-15, -20]]), 5 * u, f); k.line(at([[29, 18], [18, -22], [10, -24]]), 5 * u, f); k.line(at([[-23, -21], [-8, -21]]), 6 * u, f); },
    car(x, y, w, f) { const u = w / 100, at = (l) => l.map(([a, b]) => [x + a * u, y + b * u]); k.shape(at([[-50, 0], [-44, -16], [-26, -18], [-14, -34], [20, -34], [34, -17], [48, -13], [50, 0]]), f); k.disc(x - 28 * u, y, 10 * u, f); k.disc(x + 28 * u, y, 10 * u, f); },
    arrow(l, w, f) { const [a, b] = l.slice(-2), t = Math.atan2(b[1] - a[1], b[0] - a[0]), s = Math.sin(t), c = Math.cos(t); k.line(l, w, f, 'butt'); const p = (u, v) => [b[0] + c * u - s * v, b[1] + s * u + c * v]; k.shape([p(-.2 * w, -1.45 * w), p(1.9 * w, 0), p(-.2 * w, 1.45 * w)], f); },
  };
  return k;
};
const up = (k, inner) => { k.shape([[50, 7], [98, 90], [2, 90]], RED); k.shape([[50, 27], [81, 80.5], [19, 80.5]], PAPER); inner?.(); };
const must = (k, inner) => { k.disc(50, 50, 50, PAPER); k.disc(50, 50, 47.5, BLUE); inner?.(); };
const limit = (n) => [(k) => { k.disc(50, 50, 50, PAPER); k.disc(50, 50, 48.5, RED); k.disc(50, 50, 36.5, PAPER); k.text(n, 50, 53, 50, INK, n.length > 2 ? .72 : .98); }, 'round', .6, .6];
const below = (...l) => [(k) => { k.all(INK); k.rect(2, 3, 96, 94, PAPER); l.forEach((t, i) => k.text(t, 50, 53 + (i - (l.length - 1) / 2) * 38, 34, INK, .7)); }, 'square', .42, l.length * .14 + .06]; // a plate under a sign
const board = (k, f = BLUE) => { k.all(PAPER); k.g.beginPath(); k.g.roundRect(2.5, 2.5, 95, 95, 5); k.g.fillStyle = f; k.g.fill(); };
const heap = (tones, r, back) => (k) => { k.all(back); for (let y = 0; y < 106; y += r * 1.5) for (let x = 0; x < 106; x += r * 1.8) { const X = x + rnd() * r, Y = y + rnd() * r, f = pick(tones); k.disc(X, Y + r * .15, r, 'rgba(30,20,10,.45)'); k.disc(X, Y, r * .95, f); k.disc(X - r * .3, Y - r * .3, r * .3, 'rgba(255,255,255,.28)'); } };
const poster = (a, b, big, small) => (k) => { k.all(a); k.disc(62, 40, 34, b); k.rect(0, 74, 100, 26, '#fbfaf5'); k.text(big, 50, 24, 17, '#fff', .9); k.text(small, 50, 87, 9, INK); };
const chalk = (title, lines) => (k) => { k.all('#7a5636'); k.rect(6, 5, 88, 90, '#24282a'); k.text(title, 50, 19, 14, '#f3eedd'); k.line([[22, 28], [78, 28]], 1, '#e2b95a'); lines.forEach((l, i) => k.text(l, 50, 41 + i * 13, 9.5, i % 2 ? '#e9d9a8' : '#f3eedd', 1, 500)); };

// name: [the picture, outline, width, height in metres]
const DRAW = {
  white: [(k) => k.all('#fff')],
  yield: [(k) => { k.shape([[2, 10], [98, 10], [50, 93]], RED); k.shape([[19, 19.5], [81, 19.5], [50, 73]], PAPER); }, 'down', .9, .9],
  stop: [(k) => { k.all(PAPER); const o = (r) => Array.from({ length: 8 }, (_, i) => [50 + r * Math.cos((i + .5) * Math.PI / 4), 50 + r * Math.sin((i + .5) * Math.PI / 4)]); k.shape(o(51.5), RED); k.text('STOP', 50, 53, 40, PAPER, .95, 700, 80); }, 'eight', .9, .9],
  main: [(k) => { k.all(PAPER); k.shape([[50, 3], [97, 50], [50, 97], [3, 50]], INK); k.shape([[50, 5], [95, 50], [50, 95], [5, 50]], PAPER); k.shape([[50, 19], [81, 50], [50, 81], [19, 50]], YELLOW); }, 'diamond', .84, .84],
  first: [(k) => up(k, () => { k.arrow([[50, 78], [50, 48]], 7, INK); k.line([[36, 63], [64, 63]], 3.6, INK, 'butt'); }), 'up', .9, .9],
  zebra: [(k) => { board(k); k.shape([[50, 9], [92, 88], [8, 88]], PAPER); for (let i = 0; i < 5; i++) k.shape([[22 + i * 12.5, 75], [28 + i * 11, 75], [28.5 + i * 11.5, 84], [19 + i * 13.5, 84]], INK); k.walker(50, 31, 46, INK); }, 'square', .6, .6],
  zone30: [(k) => { k.all(PAPER); k.disc(50, 40, 34, RED); k.disc(50, 40, 25.5, PAPER); k.text('30', 50, 42, 35, INK, .95); k.text('ZONE', 50, 86, 21); }, 'square', .6, .6],
  end30: [(k) => { k.all(PAPER); k.disc(50, 40, 34, '#b9bcbd'); k.disc(50, 40, 25.5, PAPER); k.text('30', 50, 42, 35, '#a4a8a9', .95); k.text('ZONE', 50, 86, 21, '#a4a8a9'); for (const d of [-9, -3, 3, 9]) k.line([[8 + d, 96], [92 + d, 4]], 2, INK, 'butt'); }, 'square', .6, .6],
  ...Object.fromEntries(['5', '10', '20', '30', '50', '60', '70', '100'].map((n) => [`limit${n}`, limit(n)])), weekdays: below('Mo - Fr', '7 - 17 h'), daily: below('7 - 17 h'),
  stop30: [(k) => { k.disc(50, 50, 50, '#b9bcbd'); k.disc(50, 50, 48, PAPER); k.text('30', 50, 53, 54, '#a4a8a9', .98); for (const d of [-10, -5, 0, 5, 10]) k.line([[19 + d, 81 + d], [81 + d, 19 + d]].map(([x, y]) => { const r = Math.hypot(x - 50, y - 50), f = Math.min(1, 47 / r); return [50 + (x - 50) * f, 50 + (y - 50) * f]; }), 2, INK, 'butt'); }, 'round', .6, .6],
  noentry: [(k) => { k.disc(50, 50, 50, PAPER); k.disc(50, 50, 48, RED); k.rect(13, 40, 74, 20, PAPER); }, 'round', .6, .6],
  oneway: [(k) => { board(k); k.shape([[6, 30], [72, 30], [72, 12], [95, 50], [72, 88], [72, 70], [6, 70]], PAPER); k.text('Einbahnstraße', 40, 52, 34, INK, .4, 600, 62); }, 'square', .8, .3],
  onewayleft: [(k) => { board(k); k.shape([[94, 30], [28, 30], [28, 12], [5, 50], [28, 88], [28, 70], [94, 70]], PAPER); k.text('Einbahnstraße', 60, 52, 34, INK, .4, 600, 62); }, 'square', .8, .3],
  nostop: [(k) => { k.disc(50, 50, 50, RED); k.disc(50, 50, 40, BLUE); k.line([[20, 20], [80, 80]], 9, RED, 'butt'); k.line([[80, 20], [20, 80]], 9, RED, 'butt'); }, 'round', .6, .6],
  parking: [(k) => { board(k); k.text('P', 50, 54, 88, PAPER, .95); }, 'square', .6, .6],
  play: [(k) => { board(k); k.shape([[60, 88], [60, 42], [75, 24], [92, 42], [92, 88]], PAPER); k.rect(72, 60, 9, 28, BLUE); k.walker(32, 34, 52, PAPER); k.walker(50, 56, 32, PAPER, true); k.car(24, 25, 32, PAPER); k.disc(60, 82, 4, PAPER); }, 'square', .9, .6],
  zonefoot: [(k) => { k.all(PAPER); k.disc(50, 40, 35, BLUE); k.walker(44, 17, 47, PAPER); k.walker(62, 35, 30, PAPER, true); k.text('ZONE', 50, 87, 20); }, 'square', .6, .6],
  ring: [(k) => must(k, () => { for (let i = 0; i < 3; i++) { const a = i * 2.094 - .6, l = Array.from({ length: 8 }, (_, j) => [50 + 27 * Math.cos(a - j * .19), 50 + 27 * Math.sin(a - j * .19)]); k.arrow(l, 9, PAPER); } }), 'round', .6, .6],
  halt: [(k) => { k.disc(50, 50, 50, '#1c7a3d'); k.disc(50, 50, 46, YELLOW); k.ring(50, 50, 38, 6, '#1c7a3d'); k.text('H', 50, 53, 62, '#1c7a3d', 1.05); }, 'round', .5, .5],
  goods: [(k) => { k.all(INK); k.rect(2, 3, 96, 94, PAPER); k.text('Lieferverkehr', 50, 24, 24, INK, .62); k.text('frei', 50, 49, 24, INK, .62); k.text('6 - 11 h', 50, 76, 24, INK, .62); }, 'square', .42, .32],
  ticket: [(k) => { k.all(INK); k.rect(2, 3, 96, 94, PAPER); k.text('mit', 50, 24, 25, INK, .6); k.text('Parkschein', 50, 52, 25, INK, .6); k.text('9 - 18 h', 50, 79, 25, INK, .6); }, 'square', .42, .32],
  // things that are not road signs
  times: [(k) => { k.all('#e9ebea'); k.rect(4, 3, 92, 13, '#0d6b46'); k.text('Fahrplan', 34, 10, 9, PAPER); for (let c = 0; c < 3; c++) { k.rect(4 + c * 31, 20, 29, 72, '#fff'); for (let r = 0; r < 17; r++) { k.rect(6 + c * 31, 23 + r * 4, 3, 2, INK); for (let i = 0; i < 4; i++) if (rnd() < .8) k.rect(11 + c * 31 + i * 5, 23 + r * 4, 3, 1.6, '#54585a'); } } }],
  info: [(k) => { k.all('#efe9da'); k.rect(0, 0, 100, 13, '#5a2f25'); k.text('Bergisch Gladbach', 50, 7, 8, '#f3e9d3'); k.rect(6, 19, 50, 36, '#a89a7c'); k.shape([[6, 55], [6, 42], [20, 30], [34, 42], [44, 34], [56, 44], [56, 55]], '#6e5f48'); for (let i = 0; i < 9; i++) k.rect(60, 20 + i * 4, 28 + rnd() * 8, 1.6, '#5c564c'); for (let i = 0; i < 9; i++) k.rect(6, 61 + i * 4, 74 + rnd() * 14, 1.6, '#5c564c'); }],
  way: [(k) => { k.all('#f6f6f2'); k.rect(0, 0, 100, 5, '#c8102e'); k.rect(0, 95, 100, 5, '#c8102e'); k.bike(18, 52, 26, '#c8102e'); k.text('Zentrum', 60, 52, 34, '#c8102e', .6); }],
  poster1: [poster('#245a7c', '#f0b24a', 'SOMMER', 'im Bergischen Land')], poster2: [poster('#7b2f4a', '#e7a4a0', 'KONZERT', 'Samstag um 20 Uhr')],
  cover: [(k) => { k.all('#83817b'); k.disc(50, 50, 50, '#8f8d87'); for (let i = 0; i < 90; i++) { const a = rnd() * 7, r = 43 + rnd() * 7; k.disc(50 + r * Math.cos(a), 50 + r * Math.sin(a), .5 + rnd() * .8, pick(['#6b6964', '#aaa7a0', '#77746e'])); } k.disc(50, 50, 41.5, '#1d1d1c'); k.disc(50, 50, 40.3, '#6a655f'); k.disc(50, 50, 37, '#37332f'); k.disc(50, 50, 35.8, '#5b554e'); // a ring of concrete, the frame, the lid with its squares and holes
    k.g.save(); k.g.beginPath(); k.g.arc(50, 50, 35, 0, 7); k.g.clip(); for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const X = 11 + x * 6.6 + (y % 2) * 3.3, Y = 12 + y * 6.6; k.rect(X, Y + .6, 4.4, 4.2, '#2f2b28'); k.rect(X, Y, 4.2, 3.8, (x * 7 + y * 3) % 5 ? '#6f6860' : '#7c746a'); } k.g.restore(); k.disc(50, 50, 13.5, '#3a3632'); k.disc(50, 50, 12.4, '#7e7972'); for (let i = 0; i < 40; i++) k.disc(50 + (rnd() - .5) * 17, 50 + (rnd() - .5) * 17, .6, '#65605a'); for (let i = 0; i < 16; i++) k.disc(50 + 25 * Math.cos(i * .3927), 50 + 25 * Math.sin(i * .3927), 2.2, '#0d0d0d'); }],
  cap: [(k) => { k.all('#2a2826'); k.disc(50, 50, 50, '#2a2826'); k.disc(50, 50, 44, '#5e5851'); k.disc(50, 50, 33, '#37332f'); k.disc(50, 50, 30, '#6d665e'); k.rect(30, 46, 40, 8, '#23201e'); }],
  drain: [(k) => { k.all('#5f5d59'); k.rect(5, 4, 90, 92, '#4a4845'); for (let i = 0; i < 7; i++) { k.rect(10, 9 + i * 12.2, 80, 7, '#0c0d0e'); k.rect(47, 9 + i * 12.2, 6, 7, '#55534f'); } }],
  hatch: [(k) => { k.all('#585652'); k.rect(3, 3, 94, 94, '#6a6762'); k.rect(7, 7, 86, 86, '#504e4a'); for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) k.line([[12 + x * 9 + 1, 12 + y * 9 + ((x + y) % 2 ? 1 : 5)], [12 + x * 9 + 5, 12 + y * 9 + ((x + y) % 2 ? 5 : 1)]], 1.8, '#77746e'); }],
  horn: [(k) => { k.all('#f7bf0a'); k.ring(47, 48, 17, 7, INK); k.line([[34, 59], [24, 66]], 7, INK); k.shape([[60, 55], [88, 66], [82, 78], [52, 64]], INK); k.text('Leerung', 50, 90, 9); }],
  smokes: [(k) => { k.all('#c9ccce'); k.rect(4, 3, 92, 14, '#8a1f24'); k.text('Zigaretten', 50, 10.5, 11, PAPER); for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { k.rect(7 + c * 14.6, 21 + r * 13, 12.5, 10, '#f3f3ef'); k.rect(7 + c * 14.6, 21 + r * 13, 12.5, 4.5, pick(['#b3262b', '#26406f', '#d9a53a', '#3b7a52', '#777'])); } k.rect(8, 78, 40, 15, '#26292b'); k.rect(60, 78, 28, 6, '#26292b'); k.disc(66, 90, 3, '#26292b'); }],
  meter: [(k) => { k.all('#44505a'); k.rect(8, 6, 84, 24, BLUE); k.text('P', 50, 19, 24, PAPER); k.rect(18, 36, 64, 18, '#a9bda0'); k.rect(18, 59, 30, 22, PAPER); k.disc(68, 66, 6, '#3f9a55'); k.disc(68, 80, 4, '#c0312b'); k.rect(18, 87, 40, 6, '#15181a'); }],
  plug: [(k) => { k.all('#eef0f0'); k.rect(0, 0, 100, 18, '#2c7a55'); k.shape([[56, 24], [36, 50], [48, 50], [42, 72], [64, 44], [52, 44]], '#2c7a55'); k.disc(50, 85, 9, '#22262a'); }],
  glassw: [(k) => { k.all('#f1f2ee'); k.text('WEISS', 50, 34, 30, INK, .9); k.text('GLAS', 50, 66, 30, INK, .9); }], glassg: [(k) => { k.all('#f1f2ee'); k.text('GRÜN', 50, 34, 30, '#1d6b3a', .9); k.text('GLAS', 50, 66, 30, '#1d6b3a', .9); }], glassb: [(k) => { k.all('#f1f2ee'); k.text('BRAUN', 50, 34, 30, '#6b3f1d', .9); k.text('GLAS', 50, 66, 30, '#6b3f1d', .9); }],
  clothes: [(k) => { k.all('#f1f2ee'); k.text('Kleider', 50, 34, 27, '#26406f', .9); k.text('Schuhe', 50, 66, 27, '#26406f', .9); }],
  menu1: [chalk('Heute', ['Reibekuchen', 'Linsensuppe', 'Salat vom Markt', 'Apfelkuchen'])], menu2: [chalk('Kaffee', ['und Kuchen', 'Waffeln mit', 'heißen Kirschen', 'Eis'])], menu3: [chalk('Angebot', ['frische Blumen', 'neu eingetroffen', '- 20 %', 'Willkommen'])],
  apples: [heap(['#b8322a', '#c94a33', '#d9a23c'], 6, '#5b3a22')], oranges: [heap(['#e07b1e', '#ea8f2c', '#d96f1a'], 6, '#5b3a22')], greens: [heap(['#4f7d33', '#6a9440', '#86a84e', '#3f6b2c'], 8, '#2c4220')], tomatoes: [heap(['#c5281f', '#d23a2a', '#b31f1a'], 4.6, '#4a1f18')], potatoes: [heap(['#b08b56', '#a27c49', '#c29c66'], 5, '#4d3a26')], bread: [heap(['#a8682f', '#bd7e3e', '#8f5526'], 10, '#d8c4a0')], cheese: [heap(['#e6b94a', '#efcf74', '#d9a03a'], 11, '#efe6d2')], blooms: [heap(['#d9476a', '#f2b73c', '#f1ede8', '#a05bb0', '#e4572e', '#5c8a4a', '#4a7a3d'], 5, '#31491f')],
  digits: [(k) => { k.all('#24427c'); [...'0123456789abcdef'].forEach((t, i) => k.text(t, i % 4 * 25 + 12.5, Math.floor(i / 4) * 25 + 13.5, 24, PAPER, 1, 600, 20)); }], // for house numbers: 4 by 4
  request: [(k) => { k.all('#f0c419'); k.disc(50, 36, 22, INK); k.disc(50, 36, 17, '#e9e6da'); k.rect(18, 68, 64, 20, INK); k.text('Bitte warten', 50, 79, 12, '#e24b36'); }],
};
const NAMES = Object.keys(DRAW); if (NAMES.length > N * N) throw new Error('no room left on the sheet of signs');

export function sheet() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N * S; g.fillStyle = '#c4c6c6'; g.fillRect(0, 0, c.width, c.height);
  NAMES.forEach((n, i) => { g.save(); g.beginPath(); g.rect(i % N * S, Math.floor(i / N) * S, S, S); g.clip(); g.translate(i % N * S + 4, Math.floor(i / N) * S + 4); g.scale((S - 8) / 100, (S - 8) / 100); DRAW[n][0](kit(g)); g.restore(); });
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); return press(Object.assign(new THREE.CanvasTexture(fit(c)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }));
}
export const cell = (name, u, v) => { const i = NAMES.indexOf(name); if (i < 0) throw new Error(`no picture ${name}`); const e = 4.5 / S, k = 1 - 2 * e; return [(i % N + e + u * k) / N, 1 - (Math.floor(i / N) + e + (1 - v) * k) / N]; };

const OUTLINE = { // corners from -.5 to .5, counterclockwise
  round: Array.from({ length: 24 }, (_, i) => [Math.cos(i * Math.PI / 12) / 2, Math.sin(i * Math.PI / 12) / 2]), eight: Array.from({ length: 8 }, (_, i) => [.51 * Math.cos((i + .5) * Math.PI / 4), .51 * Math.sin((i + .5) * Math.PI / 4)]),
  diamond: [[0, .5], [-.5, 0], [0, -.5], [.5, 0]], square: [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]],
  up: [[-.48, -.4], [.48, -.4], [0, .43]], down: [[-.48, .4], [0, -.43], [.48, .4]],
};
export const SIGNS = Object.fromEntries(NAMES.filter((n) => DRAW[n][1]).map((n) => [n, { outline: OUTLINE[DRAW[n][1]], w: DRAW[n][2], h: DRAW[n][3] }]));

// Street names, white on blue, as in the display at the top of the screen.
export const NAME = { w: 1, h: .17, cols: 4, rows: 25, px: 512, py: 80 };
export function nameSheets(names) {
  const out = [], { cols, rows, px, py } = NAME;
  for (let at = 0; at < names.length; at += cols * rows) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = cols * px; c.height = Math.ceil(Math.min(cols * rows, names.length - at) / cols) * py; g.textAlign = 'center'; g.textBaseline = 'middle';
    names.slice(at, at + cols * rows).forEach((n, i) => { const x = i % cols * px, y = Math.floor(i / cols) * py; g.fillStyle = PAPER; g.fillRect(x, y, px, py); g.fillStyle = BLUE; g.fillRect(x + 5, y + 5, px - 10, py - 10); g.fillStyle = PAPER; g.font = '600 50px Barlow, "DIN Alternate", Arial, sans-serif'; g.fillText(n, x + px / 2, y + py / 2 + 3, px - 36); });
    out.push(press(Object.assign(new THREE.CanvasTexture(fit(c)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }), { own: true }));
  }
  return out;
}
export const nameCell = (i, u, v, tall) => { const { cols, rows, py } = NAME, k = i % (cols * rows); return [(k % cols + .004 + u * .992) / cols, 1 - (Math.floor(k / cols) + .02 + (1 - v) * .96) * py / tall]; };
