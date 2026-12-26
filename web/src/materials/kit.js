// Tools for painting surfaces: canvases, noise, and materials made from pictures. Shared by every file in this folder.
import * as THREE from 'three';
import { fit, shared } from '../thrift.js';
import { press } from '../press.js';
import { DEEP } from './depth.js';

let seed = 1; export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a, b) => a + rnd() * (b - a);
export const sheet = (w, h, fill) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = fill; g.fillRect(0, 0, w, h); return g; };
export const grey = (v) => { const n = Math.round(Math.max(0, Math.min(255, v))); return `rgb(${n},${n},${n})`; };

export function speckle(g, amount, size = 1) { // fine unevenness, the same on both sides of the seam
  const { width: w, height: h } = g.canvas, d = g.getImageData(0, 0, w, h), p = d.data;
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) { const n = (rnd() - .5) * amount; for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const k = ((y + j) * w + x + i) * 4; p[k] += n; p[k + 1] += n; p[k + 2] += n; } }
  g.putImageData(d, 0, 0);
}
export function clouds(g, tones, count, r0, r1, alpha) { // soft patches, wrapped
  const { width: w, height: h } = g.canvas;
  for (let i = 0; i < count; i++) { const x = rnd() * w, y = rnd() * h, r = between(r0, r1), t = tones[Math.floor(rnd() * tones.length)];
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx + r < 0 || x + dx - r > w || y + dy + r < 0 || y + dy - r > h) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${t},${alpha})`); q.addColorStop(1, `rgba(${t},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
}

// A facade is drawn three times over: its colour, its relief, and how rough it is (glass is not).
export function facade(w, h, draw) {
  const col = sheet(w, h, '#f4f4f4'), rel = sheet(w, h, grey(160)), rou = sheet(w, h, grey(235));
  clouds(col, ['120,115,105', '255,255,255'], 26, 40, 170, .07); speckle(col, 13);
  draw({
    rect(x, y, a, b, c, hgt, rough) { col.fillStyle = c; col.fillRect(x, y, a, b); if (hgt !== undefined) { rel.fillStyle = grey(hgt); rel.fillRect(x, y, a, b); } rou.fillStyle = grey(rough ?? 215); rou.fillRect(x, y, a, b); },
    glass(x, y, a, b, dark = 1) {
      const q = col.createLinearGradient(x, y, x, y + b); q.addColorStop(0, dark ? '#46586a' : '#6e7f8b'); q.addColorStop(1, dark ? '#1d262e' : '#39434a'); col.fillStyle = q; col.fillRect(x, y, a, b);
      rel.fillStyle = grey(70); rel.fillRect(x, y, a, b); rou.fillStyle = grey(22); rou.fillRect(x, y, a, b);
    }, col, rel, rou,
  });
  speckle(rel, 10); return { map: col, bumpMap: rel, roughnessMap: rou };
}

export const noise = () => { const c = sheet(512, 512, '#ffffff'); clouds(c, ['120,120,105', '255,255,255'], 60, 20, 130, .2); speckle(c, 40, 2); return { map: c }; };

// What a file in this folder gets to make its materials with. Each starts its own row of chance, so that changing one leaves the others as they were.
export function maker(anisotropy, scans, start = 1) {
  seed = start;
  const picture = (name, repeat = 1, wrap = THREE.RepeatWrapping) => { const t = shared(scans[name]), normal = name.endsWith('-n'), plain = normal || name.endsWith('-d'); t.flipY = false; t.wrapS = t.wrapT = wrap; t.repeat.set(repeat, repeat); t.anisotropy = anisotropy; t.needsUpdate = true; if (!plain) t.colorSpace = THREE.SRGBColorSpace; return press(t, { normal, alpha: name === 'leaves' }); };
  const scan = (name, repeat, deep = 1) => ({ map: picture(name, repeat), normalMap: picture(`${name}-n`, repeat), normalScale: new THREE.Vector2(deep, deep), ...(scans[`${name}-d`] && { roughnessMap: picture(`${name}-d`, repeat), defines: { STANDARD: '', DEEP: DEEP[name] } }) });
  const make = (set, repeat = [1, 1], alpha = false) => Object.fromEntries(Object.entries(set).map(([k, g]) => { const t = new THREE.CanvasTexture(fit(g.canvas)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = anisotropy; if (k === 'map') t.colorSpace = THREE.SRGBColorSpace; return [k, press(t, { normal: k === 'normalMap', alpha })]; })); // alpha: parts of it are clear
  const leafy = (m) => { m.defines = { ...m.defines, LEAFY: '' }; return m; };
  const std = (set, o = {}) => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...set, ...o });
  const flat = (level) => ({ polygonOffset: true, polygonOffsetFactor: -level, polygonOffsetUnits: -level * 4, side: THREE.DoubleSide }); // a level of flat surfaces: the higher one wins
  return { picture, scan, make, std, leafy, flat, tint: { vertexColors: true } };
}
