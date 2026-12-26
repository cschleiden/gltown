// What is printed on the signs over the bays of the bus station: "Bussteig" with its number, the lines that leave there and where they go, all from buses.json. station.js builds and hangs the boxes.
// Their shape follows photographs of 2006 and 2012 (Commons: BF Bergisch-Gladbach.jpg by Marku1988, Bahnhof Bergisch Gladbach.JPG by "Busbahnhof"); lettering and colours are assumed.
import * as THREE from 'three';
import { BOARD, BOARDS, boardAt, LEVEL } from './station.js';
import { SEA } from './pieces.js';
import { fit } from './thrift.js';
import { press } from './press.js';

const W = 512, H = 166, HOME = /^Bergisch Gladbach \(S\)/, WORDS = { 7: ['Ankunft', 'Bitte aussteigen'], 8: ['Ersatzverkehr', ''] }; // 8 is kept for buses that replace trains (timetable)

function rows(traffic, bay) { // [line, where to] with the places it goes to most often first
  const by = new Map(); if (bay) for (const { line } of traffic.serves(bay)) { const l = by.get(line.name) ?? by.set(line.name, new Map()).get(line.name); if (!HOME.test(line.to)) l.set(line.to, (l.get(line.to) ?? 0) + line.trips); }
  return [...by].filter(([, l]) => l.size).map(([n, l]) => [n, [...l].sort((a, b) => b[1] - a[1]).map(([to]) => to)]).sort((a, b) => a[0] - b[0]);
}
function print(c, n, lines, words, x, y) {
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.fillStyle = '#f3f3ee'; c.fillRect(0, 0, W, H); c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#17181a';
  c.font = '600 27px Barlow, Arial, sans-serif'; c.fillText('Bussteig', W - 62, 26); c.font = '700 112px Barlow, Arial, sans-serif'; c.fillText(n, W - 62, 98, 112); c.fillRect(W - 126, 14, 3, H - 28); c.textAlign = 'left';
  if (words) { c.font = '700 50px Barlow, Arial, sans-serif'; c.fillText(words[0], 20, words[1] ? 62 : 84, 350); c.font = '500 30px Barlow, Arial, sans-serif'; c.fillText(words[1], 20, 118, 350); }
  const step = Math.min(58, (H - 16) / Math.max(1, lines.length)), size = Math.min(44, step * .9); lines.forEach(([l, to], i) => { const v = H / 2 + (i - (lines.length - 1) / 2) * step + 1; c.font = `700 ${size}px Barlow, Arial, sans-serif`; c.fillText(l, 16, v); c.font = `600 ${size * .82}px Barlow, Arial, sans-serif`; let t = to[0]; for (const more of to.slice(1)) { if (c.measureText(`${t} · ${more}`).width > 272) break; t += ` · ${more}`; } c.fillText(t, 104, v, 272); });
  c.restore();
}

export function boards(traffic, world) { // one mesh with both faces of all signs, or null where the city has no such station
  const bays = traffic.loose().filter((g) => g.number); if (!bays.length) return null;
  const s = document.createElement('canvas'); s.width = W * 2; s.height = H * 7; const c = s.getContext('2d'), p = [], u = [], q = [];
  BOARDS.forEach(([n, x, z, y], i) => {
    const col = i % 2, row = i >> 1, [X, Z, a] = boardAt(x, z), Y = LEVEL - SEA + y + BOARD[1] / 2 + (n > 7 ? world.height(...boardAt(x, 26)) + SEA - LEVEL + .1 : 0); print(c, `${n}`, WORDS[n] ? [] : rows(traffic, bays.find((b) => b.number === `${n}`)), WORDS[n], col * W, row * H);
    for (const turn of [0, Math.PI]) { const g = new THREE.PlaneGeometry(BOARD[0] - .04, BOARD[1] - .03).translate(0, 0, .053).rotateY(a + turn).translate(X, Y, Z).toNonIndexed(); p.push(...g.attributes.position.array); q.push(...g.attributes.normal.array); for (let k = 0; k < 6; k++) u.push((col + g.attributes.uv.getX(k)) / 2, 1 - (row + 1 - g.attributes.uv.getY(k)) / 7); }
  });
  const map = new THREE.CanvasTexture(fit(s)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', p, 3], ['normal', q, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: press(map), roughness: .5 })); m.receiveShadow = true; return m;
}
