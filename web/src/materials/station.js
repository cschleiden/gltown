// The S-Bahn station and the bus stands beside it: painted steel, white sheet metal, glass that stands outdoors, paving of a platform, and what is printed on signs and machines. Used by station.js and rails.js.
import * as THREE from 'three';
import { rnd, between, sheet, speckle, clouds, grey, maker } from './kit.js';

const steel = () => { // two metres of paint: dust, streaks, scratches down to the primer, a little rust
  const c = sheet(512, 512, '#dcdcdc'), rel = sheet(512, 512, grey(150)); clouds(c, ['120,116,108', '255,255,255', '150,140,124'], 40, 20, 120, .16);
  for (let i = 0; i < 90; i++) { const x = rnd() * 512, y = rnd() * 512, l = between(40, 300); for (const d of [0, -512]) { const q = c.createLinearGradient(0, y + d, 0, y + d + l); q.addColorStop(0, `rgba(${rnd() < .6 ? '96,90,80' : '250,248,240'},${between(.06, .22)})`); q.addColorStop(1, 'rgba(128,122,112,0)'); c.fillStyle = q; c.fillRect(x, y + d, between(1, 8), l); } }
  for (let i = 0; i < 130; i++) { const x = rnd() * 512, y = rnd() * 512, r = between(.8, 3); c.fillStyle = rnd() < .3 ? 'rgba(134,78,44,.6)' : 'rgba(255,255,255,.35)'; c.fillRect(x, y, r * between(1, 3), r); rel.fillStyle = grey(90); rel.fillRect(x, y, r * 1.5, r); } speckle(c, 14); return { map: c, bumpMap: rel };
};
const cladding = () => { // white sheet metal in panels of 1.25 by 1 metre, 2.5 metres of it: grey runs below every joint, green where it stays damp
  const c = sheet(512, 512, '#efefec'), rel = sheet(512, 512, grey(170)); clouds(c, ['186,182,170', '255,255,255', '176,178,160'], 30, 40, 150, .16);
  for (const Y of [0, 205, 410]) for (let i = 0; i < 46; i++) { const x = rnd() * 512, l = between(14, 120), q = c.createLinearGradient(0, Y, 0, Y + l); q.addColorStop(0, `rgba(${rnd() < .3 ? '104,108,82' : '94,90,80'},${between(.05, .2)})`); q.addColorStop(1, 'rgba(110,106,94,0)'); c.fillStyle = q; c.fillRect(x, Y, between(1, 9), l); }
  for (const x of [0, 256]) { c.fillStyle = 'rgba(82,80,74,.6)'; c.fillRect(x, 0, 2.5, 512); c.fillStyle = 'rgba(90,86,76,.25)'; c.fillRect(x + 2, 0, 7, 512); rel.fillStyle = grey(50); rel.fillRect(x, 0, 3, 512); } for (const y of [0, 205, 410]) { c.fillStyle = 'rgba(60,58,52,.6)'; c.fillRect(0, y, 512, 2); rel.fillStyle = grey(60); rel.fillRect(0, y, 512, 2); } speckle(c, 10); return { map: c, bumpMap: rel };
};
const pane = (S, tone, clear, dirt) => { // glass with alpha: clear: how much of it one sees; dirt: dust, dried drops, leaves
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.canvas.width = c.canvas.height = S; c.fillStyle = `rgba(${tone},${clear})`; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) { const x = rnd() * S, y = rnd() * S, r = between(20, 90), q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rnd() < .5 ? '126,122,104' : '206,208,198'},${dirt * between(.3, 1)})`); q.addColorStop(1, 'rgba(150,146,130,0)'); c.fillStyle = q; c.fillRect(0, 0, S, S); }
  for (let i = 0; i < 160; i++) { const x = rnd() * S, y = rnd() * S; c.fillStyle = `rgba(118,112,92,${dirt * between(.4, 1.6)})`; c.fillRect(x, y, between(1, 3), between(4, 50)); } return c;
};
const frosted = () => { const S = 512, c = pane(S, '196,216,212', .56, .28); for (let i = 0; i < 70; i++) { c.save(); c.translate(rnd() * S, rnd() * S); c.rotate(rnd() * 6); c.fillStyle = `rgba(${rnd() < .5 ? '92,66,34' : '64,58,34'},.85)`; c.beginPath(); c.ellipse(0, 0, between(3, 8), between(1.5, 4), 0, 0, 7); c.fill(); c.restore(); } return { map: c }; };
const clear = () => ({ map: pane(256, '170,190,186', .16, .2) });

const PX = 256; // to the metre
const paving = () => { // the platform, 4 metres along and 4 metres from the edge backwards: edge slabs, small grey blocks, the white line, joints full of sand, stains, moss, a drain
  const S = 1024, c = sheet(S, S, '#6b675f'), rel = sheet(S, S, grey(70)), M = (v) => v * PX;
  for (let y = M(.5), j = 0; y < S; y += 25.6, j++) for (let x = j % 2 ? -25.6 : 0; x < S; x += 51.2) { const t = between(.82, 1.1), w = rnd(); for (const d of x < 0 ? [0, S] : [0]) { c.fillStyle = `rgb(${(134 + w * 9) * t | 0},${(133 + w * 5) * t | 0},${130 * t | 0})`; c.fillRect(x + d + 1.2, y + 1.2, 48.8, 23.2); c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x + d + 1.2, y + 1.2, 48.8, 2); c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x + d + 1.2, y + 22, 48.8, 2.4); rel.fillStyle = grey(150 + rnd() * 50); rel.fillRect(x + d + 1.5, y + 1.5, 48.2, 22.6); } }
  for (let i = 0; i < 4; i++) { const t = between(.92, 1.06); c.fillStyle = `rgb(${160 * t | 0},${158 * t | 0},${152 * t | 0})`; c.fillRect(i * 256 + 2, 0, 252, M(.5) - 2); rel.fillStyle = grey(200); rel.fillRect(i * 256 + 2, 0, 252, M(.5) - 3); } c.fillStyle = 'rgba(60,54,46,.4)'; c.fillRect(0, 0, S, 7);
  c.fillStyle = 'rgba(236,235,228,.93)'; c.fillRect(0, M(.94), S, M(.13)); for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(118,112,102,${between(.2, .75)})`; c.fillRect(rnd() * S, M(.94) + rnd() * M(.13), between(1, 14), between(1, 4)); } // worn by feet
  for (let i = 0; i < 260; i++) { const x = rnd() * S, y = M(.55) + rnd() * (S - M(.55)), r = between(1.5, 5); c.fillStyle = rnd() < .6 ? 'rgba(44,42,40,.5)' : 'rgba(176,172,164,.5)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } // old chewing gum
  clouds(c, ['62,56,48', '200,196,186', '70,72,50'], 46, 40, 210, .17); for (let i = 0; i < 26; i++) { const x = rnd() * S, y = S - rnd() * rnd() * 420, r = between(8, 40), q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(58,70,30,.4)'); q.addColorStop(1, 'rgba(58,70,30,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
  speckle(c, 26); return { map: c, bumpMap: rel };
};

export const PRINT = Object.fromEntries(['name', 'way', 'clock', 'machine', 'poster', 'times', 'map', 'warn', 'stand1', 'stand2', 'stand3', 'stand4', 'nosmoke', 'lightbox', 'bin', 'perf'].map((n, i) => [n, i])); // pictures of 256 by 256, four in a row
const prints = () => {
  const c = sheet(1024, 1024, '#ffffff'), F = 'Barlow, Arial, sans-serif', on = (n, f) => { c.save(); c.translate(PRINT[n] % 4 * 256, Math.floor(PRINT[n] / 4) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); f(); c.restore(); }, box = (h, x, y, w, k) => { c.fillStyle = h; c.fillRect(x, y, w, k); }, say = (t, x, y, s, h = '#fff', a = 'center', w = 600, m) => { c.fillStyle = h; c.font = `${w} ${s}px ${F}`; c.textAlign = a; c.textBaseline = 'middle'; c.fillText(t, x, y, m); };
  const lines = (x, y, w, n, h, step = 7) => { for (let i = 0; i < n; i++) box(h, x, y + i * step, w * between(.5, 1), 2.4); };
  on('name', () => { box('#f1f1ec', 0, 0, 256, 256); say('Bergisch Gladbach', 128, 128, 33, '#16181a', 'center', 600, 238); });
  on('way', () => { box('#14357e', 0, 0, 256, 256); say('↑', 26, 128, 44); say('Richtung Köln', 48, 128, 23, '#fff', 'left'); c.fillStyle = '#1f8a3c'; c.beginPath(); c.arc(232, 128, 16, 0, 7); c.fill(); say('S', 232, 130, 25); });
  on('clock', () => { box('#1d3a86', 0, 0, 256, 256); c.fillStyle = '#f4f3ec'; c.beginPath(); c.arc(128, 128, 108, 0, 7); c.fill(); for (let i = 0; i < 60; i++) { c.save(); c.translate(128, 128); c.rotate(i * Math.PI / 30); box('#15171a', i % 5 ? -1.5 : -4, -102, i % 5 ? 3 : 8, i % 5 ? 9 : 26); c.restore(); } for (const [a, l, w] of [[4.72 * .5236, 62, 11], [4.3, 92, 8]]) { c.save(); c.translate(128, 128); c.rotate(a); box('#15171a', -w / 2, -l, w, l + 16); c.restore(); } });
  on('machine', () => { box('#b9bec1', 0, 0, 256, 256); box('#c8231c', 0, 0, 256, 34); say('Fahrkarten', 128, 18, 22); box('#20262b', 58, 48, 140, 78); box('#4d7fae', 66, 55, 124, 64); lines(74, 64, 90, 6, '#dfe9f2', 8); box('#8f9598', 40, 140, 70, 30); box('#15181a', 52, 152, 46, 5); box('#8f9598', 140, 140, 76, 58); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) box('#33383b', 150 + i * 20, 146 + j * 12, 13, 8); box('#15181a', 70, 206, 116, 34); });
  on('poster', () => { box('#e9b32a', 0, 0, 256, 256); box('#7a1f2b', 0, 150, 256, 106); c.fillStyle = '#f5eedb'; c.beginPath(); c.arc(128, 126, 64, 0, 7); c.fill(); say('SOMMER', 128, 190, 46); say('im Park', 128, 228, 28, '#f3d98a'); });
  on('times', () => { box('#f7f6ee', 0, 0, 256, 256); box('#f2c500', 0, 0, 256, 38); say('Abfahrt', 14, 20, 26, '#15171a', 'left'); for (const x of [12, 94, 176]) lines(x, 50, 70, 28, '#6f716d'); });
  on('map', () => { box('#f3f3ec', 0, 0, 256, 256); for (const [h, P] of [['#1f8a3c', [[10, 200], [90, 140], [240, 120]]], ['#c8231c', [[20, 40], [110, 130], [230, 220]]], ['#2255a4', [[60, 240], [120, 120], [140, 20]]], ['#8a5aa0', [[10, 100], [120, 128], [246, 60]]]]) { c.strokeStyle = h; c.lineWidth = 6; c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } lines(12, 226, 80, 4, '#777'); });
  on('warn', () => { box('#ece9dc', 0, 0, 256, 256); c.fillStyle = '#17181a'; c.beginPath(); c.moveTo(128, 8); c.lineTo(250, 176); c.lineTo(6, 176); c.fill(); c.fillStyle = '#f0b91a'; c.beginPath(); c.moveTo(128, 34); c.lineTo(224, 164); c.lineTo(32, 164); c.fill(); say('⚡', 128, 116, 78, '#17181a'); say('Vorsicht Zug', 128, 206, 32, '#17181a'); });
  ['1', '2', '3', '4'].forEach((n) => on(`stand${n}`, () => { box('#f4f3ec', 0, 0, 256, 256); say('Bussteig', 128, 48, 40, '#1d1f21'); say(n, 128, 138, 120, '#1d1f21'); c.fillStyle = '#1f8a3c'; c.beginPath(); c.arc(128, 224, 21, 0, 7); c.fill(); say('H', 128, 226, 30, '#f3d21b'); }));
  on('nosmoke', () => { box('#f4f3ec', 0, 0, 256, 256); c.strokeStyle = '#c8201c'; c.lineWidth = 20; c.beginPath(); c.arc(128, 116, 84, 0, 7); c.stroke(); box('#17181a', 70, 108, 116, 18); c.beginPath(); c.moveTo(68, 56); c.lineTo(188, 176); c.stroke(); say('Rauchfreier Bahnhof', 128, 230, 25, '#17181a'); });
  on('lightbox', () => { const q = c.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#3f8fb8'); q.addColorStop(1, '#d9e9e4'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); c.fillStyle = '#2d6b3b'; c.beginPath(); c.moveTo(0, 200); c.lineTo(80, 120); c.lineTo(150, 180); c.lineTo(210, 130); c.lineTo(256, 170); c.lineTo(256, 256); c.lineTo(0, 256); c.fill(); say('Bergisches Land', 128, 44, 32); say('Wandern ab Bahnhof', 128, 78, 22); });
  on('bin', () => { box('#54585c', 0, 0, 256, 256); box('#16181a', 40, 26, 176, 46); say('Restmüll', 128, 120, 36, '#e6e6e0'); });
  on('perf', () => { box('#3f444a', 0, 0, 256, 256); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { c.fillStyle = '#15181b'; c.beginPath(); c.arc(i * 16 + 8, j * 16 + 8, 5, 0, 7); c.fill(); } });
  clouds(c, ['90,84,72', '255,255,250'], 30, 30, 140, .12); speckle(c, 10); return { map: c };
};

const mirrored = (set) => { for (const t of Object.values(set)) t.wrapT = THREE.MirroredRepeatWrapping; return set; }; // a platform wider than 4 metres goes on with paving, not with another edge

export function station(anisotropy, scans) {
  const { scan, make, std, flat, tint } = maker(anisotropy, scans, 11), glass = { ...tint, transparent: true, depthWrite: false, roughness: .16, side: THREE.DoubleSide, forceSinglePass: true };
  return {
    steelwork: std(make(steel()), { ...tint, bumpScale: .8, roughness: .55, metalness: .15, side: THREE.DoubleSide }), // for uv at one unit in two metres
    cladding: std(make(cladding()), { ...tint, bumpScale: 1.2, roughness: .6, side: THREE.DoubleSide }), // 2.5 metres
    frosted: std(make(frosted()), glass), clearglass: std(make(clear()), { ...glass, roughness: .06 }),
    platform: std(scan('pavers', 1.6), { color: '#a2a7b0' }), platformtop: std(mirrored(make(paving())), { bumpScale: 1.6, roughness: .95 }),
    prints: std(make(prints()), { ...tint, roughness: .45 }), yard: std(scan('asphalt', 1), { color: '#96999e', ...flat(9) }), stand: std(scan('pavers', 1.6), { color: '#a2a7b0', ...flat(9) }),
  };
}
