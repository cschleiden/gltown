// Surfaces for wooden houses: boards that the weather has turned grey, a roof with grass on it, and the dry stalks that stand there.
// Everything is drawn here, nothing is copied.
import * as THREE from 'three';
import { maker, sheet, grey, clouds, speckle, rnd, between } from './kit.js';

const planks = () => { // upright boards, 2.4 metres of them: 16 side by side, brown where rain rarely comes, grey and streaked below
  const S = 512, map = sheet(S, S, '#8d8378'), rel = sheet(S, S, grey(150)), W = S / 16;
  for (let i = 0; i < 16; i++) {
    const t = between(.72, 1.16), warm = between(.94, 1.08), x = i * W; map.fillStyle = `rgb(${150 * t * warm | 0},${137 * t | 0},${123 * t / warm | 0})`; map.fillRect(x, 0, W, S); rel.fillStyle = grey(i % 2 ? 128 : 172); rel.fillRect(x, 0, W, S);
    for (let k = 0; k < 46; k++) { const a = x + rnd() * W, l = between(60, 420), y = rnd() * S; for (const d of [0, -S]) { map.fillStyle = `rgba(${rnd() < .6 ? '46,36,28' : '206,200,190'},${between(.05, .2)})`; map.fillRect(a, y + d, between(.6, 1.8), l); rel.fillStyle = `rgba(60,60,60,${between(.08, .25)})`; rel.fillRect(a, y + d, 1, l); } }
    for (let k = 0; k < 3; k++) { const a = x + between(6, W - 6), y = between(10, S - 10), r = between(1.6, 3.4); map.fillStyle = 'rgba(40,28,20,.75)'; map.beginPath(); map.ellipse(a, y, r, r * 1.7, 0, 0, 7); map.fill(); }
    map.fillStyle = 'rgba(20,15,11,.85)'; map.fillRect(x, 0, 2.4, S); rel.fillStyle = grey(20); rel.fillRect(x, 0, 2.4, S);
  }
  clouds(map, ['60,46,36', '170,164,156', '50,40,32'], 22, 40, 160, .22); speckle(map, 12); return { map, bumpMap: rel };
};

const sedum = () => { // a roof with moss, stonecrop and dry grass, 3 metres of it
  const S = 512, map = sheet(S, S, '#8f8a4c'), rel = sheet(S, S, grey(110)); clouds(map, ['120,128,58', '176,150,80', '96,82,48', '150,92,52'], 60, 24, 110, .42);
  for (let i = 0; i < 9000; i++) { const x = rnd() * S, y = rnd() * S, r = between(1, 3.4), v = between(60, 235); map.fillStyle = `rgba(${['122,132,52', '188,164,92', '92,104,44', '160,104,60', '206,190,128'][Math.floor(rnd() * 5)]},.55)`; map.beginPath(); map.ellipse(x, y, r * between(.5, 2), r, rnd() * 3, 0, 7); map.fill(); rel.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},.6)`; rel.fillRect(x, y, r * 1.5, r * 1.5); }
  return { map, bumpMap: rel };
};

const stalks = () => { // a tuft of dry grass with seed heads
  const c = document.createElement('canvas').getContext('2d'); c.canvas.width = c.canvas.height = 256; c.lineCap = 'round';
  for (let i = 0; i < 64; i++) { const x = 128 + (rnd() - .5) * 90, h = between(70, 236), lean = (x - 128) * between(.3, 1.3) + (rnd() - .5) * 60, tone = ['196,172,112', '168,146,86', '132,128,66', '214,196,142'][i % 4]; c.strokeStyle = c.fillStyle = `rgb(${tone})`; c.lineWidth = between(1.6, 3.2); c.beginPath(); c.moveTo(x, 256); c.quadraticCurveTo(x + lean * .2, 256 - h * .6, x + lean, 256 - h); c.stroke();
    if (i % 3 === 0) for (let k = 0; k < 7; k++) { c.beginPath(); c.ellipse(x + lean * (1 - k * .03) + (rnd() - .5) * 7, 256 - h + k * 5, 2, 4.4, rnd(), 0, 7); c.fill(); } }
  return { map: c };
};

export function timber(anisotropy) {
  const { make, std, tint } = maker(anisotropy, {}, 21), m = {
    planks: std(make(planks(), [4 / 2.4, 4 / 2.4]), { ...tint, bumpScale: 4, roughness: .9, side: THREE.DoubleSide }), // for uv at one unit in four metres
    sedum: std(make(sedum(), [4 / 3, 4 / 3]), { ...tint, bumpScale: 5, side: THREE.DoubleSide }),
    stalks: std(make(stalks()), { ...tint, alphaTest: .4, side: THREE.DoubleSide }),
    awning: std({}, { color: '#c9d2cc', roughness: .12, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false }), // a glass roof
  };
  for (const k in m) m[k].userData.shared = true; return m;
}
