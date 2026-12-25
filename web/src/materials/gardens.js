// What grows and stands in gardens: clipped hedges seen from further off, small plants, blades of grass, fences and garden earth.
import * as THREE from 'three';
import { rnd, between, sheet, clouds, speckle, maker } from './kit.js';
import { CUT, fuller } from './plants.js';

const TAU = Math.PI * 2, SIDE = 512;
function clipped(scan, squares, dark, layers, size) { // twigs from the leaf sheet laid thickly over each other, dark ones first; the same on both sides of the seams
  const c = sheet(SIDE, SIDE, dark), w = scan.width / 4, h = scan.height / 3, stamp = squares.map((q) => [1, .8, .6].map((l) => { const s = document.createElement('canvas'); s.width = s.height = 160; const g = s.getContext('2d'); g.drawImage(scan, q % 4 * w, (2 - Math.floor(q / 4)) * h, w, h, 0, 0, 160, 160); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(8,14,4,${1 - l})`; g.fillRect(0, 0, 160, 160); return s; }));
  for (let l = 0; l < 3; l++) for (let i = 0; i < layers; i++) {
    const x = rnd() * SIDE, y = rnd() * SIDE, a = rnd() * TAU, s = size * between(.75, 1.2), p = stamp[Math.floor(rnd() * stamp.length)][2 - l];
    for (const dx of [-SIDE, 0, SIDE]) for (const dy of [-SIDE, 0, SIDE]) { if (x + dx < -s || x + dx > SIDE + s || y + dy < -s || y + dy > SIDE + s) continue; c.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x + dx, y + dy); c.drawImage(p, -s / 2, -s / 2, s, s); }
  }
  c.setTransform(1, 0, 0, 1, 0, 0); return { map: c, bumpMap: c };
}

function flora() { // eight small pictures: green ones above, blossoms below in white, coloured by the plant
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), S = 256;
  const at = (i, draw) => { g.save(); g.beginPath(); g.rect(i % 4 * S + 2, Math.floor(i / 4) * S + 2, S - 4, S - 4); g.clip(); g.translate(i % 4 * S + S / 2, Math.floor(i / 4) * S + S); draw(); g.restore(); };
  const green = (l = 1) => { const v = between(.75, 1.2) * l; return `rgb(${96 * v | 0},${124 * v | 0},${54 * v | 0})`; };
  const blade = (x, lean, h, w, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(x - w, 0); g.quadraticCurveTo(x - w * .6 + lean * .3, -h * .6, x + lean, -h); g.quadraticCurveTo(x + w + lean * .3, -h * .6, x + w, 0); g.fill(); };
  const petal = (x, y, r, n, light) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(); const v = 255 * light * between(.85, 1) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .32, a, 0, TAU); g.fill(); } };
  at(0, () => { for (let i = 0; i < 46; i++) blade(between(-70, 70), between(-46, 46), between(90, 235), between(2.5, 5), green(.7 + .4 * i / 46)); }); // long grass
  at(1, () => { for (let i = 0; i < 30; i++) blade(between(-60, 60), between(-60, 60), between(80, 190), between(2, 4), green(.8)); for (let i = 0; i < 12; i++) { const x = between(-60, 60), l = between(-40, 40), h = between(170, 240); blade(x, l, h, 1.8, '#a79a63'); for (let k = 0; k < 14; k++) { g.fillStyle = k % 2 ? '#b8a870' : '#998a55'; g.beginPath(); g.ellipse(x + l * (1 - k * .02) + between(-5, 5), -h + k * 4.4, 3, 6, between(-.6, .6), 0, TAU); g.fill(); } } }); // with seeds
  at(2, () => { for (let i = 0; i < 9; i++) { const a = (i - 4) * .3 + between(-.08, .08), L = between(170, 235), col = green(.65 + .3 * rnd()); for (let k = 0; k < 26; k++) { const t = k / 26, x = Math.sin(a) * L * t + Math.sin(a) * t * t * 40, y = -Math.cos(a) * L * t + t * t * 50 * Math.abs(Math.sin(a)), r = 34 * Math.sin(Math.PI * (t * .86 + .12)); g.strokeStyle = col; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * r + Math.sin(a) * r * .5, y + Math.sin(a) * s * r - Math.cos(a) * r * .5); g.stroke(); } } } }); // fern
  at(3, () => { for (let i = 0; i < 60; i++) { const x = between(-90, 90), h = between(20, 200) * (1 - Math.abs(x) / 170), a = between(-.9, .9), l = between(34, 58); g.save(); g.translate(x, -h); g.rotate(a); g.fillStyle = green(.6 + .55 * i / 60); g.beginPath(); g.ellipse(0, -l / 2, l * .27, l / 2, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(200,215,150,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * .9); g.stroke(); g.restore(); } }); // leaves of a perennial
  at(4, () => { for (let i = 0; i < 26; i++) { const x = between(-96, 96), y = -between(110, 235); petal(x, y, between(9, 15), 8, 1); g.fillStyle = '#ffd34a'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); } }); // daisies
  at(5, () => { for (let i = 0; i < 17; i++) { const x = between(-90, 90), h = between(150, 235), l = x * .25; for (let k = 0; k < 17; k++) petal(x + l * (1 - k / 40) + between(-4, 4), -h + k * 5.6, 6, 3, between(.7, 1)); } }); // spikes, as of lavender or sage
  at(6, () => { for (let i = 0; i < 9; i++) { const x = between(-86, 86), y = -between(80, 212), r = between(26, 38); for (let k = 0; k < 44; k++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r; petal(x + Math.cos(a) * q, y + Math.sin(a) * q, 7.5, 4, .72 + .28 * (1 - q / r) - .1 * Math.sin(a)); } } }); // balls, as of hydrangea
  at(7, () => { for (let i = 0; i < 15; i++) { const x = between(-94, 94), y = -between(70, 225), r = between(13, 21); petal(x, y, r, 7, .82); petal(x, y, r * .7, 6, .93); petal(x, y, r * .35, 5, .74); } }); // roses
  const d = g.getImageData(0, 0, 1024, 512), p = d.data; for (let i = 0; i < 1024 * 512; i++) if (p[i * 4 + 3] < 8) { const low = i >= 1024 * 256; p[i * 4] = low ? 235 : 88; p[i * 4 + 1] = low ? 235 : 112; p[i * 4 + 2] = low ? 235 : 50; p[i * 4 + 3] = 0; } g.putImageData(d, 0, 0); return c;
}

export const FENCES = { bars: 0, lattice: 1, pickets: 2, screen: 3 };
function fences() { // four fences above each other, each a metre wide and as high as it is
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'), S = 256, wood = (x, y, w, h, l = 1) => { const v = between(.86, 1) * l * 255 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(60,45,30,.18)'; for (let i = 0; i < 5; i++) g.fillRect(x + rnd() * w, y, 1, h); };
  g.fillStyle = '#e8e8e8'; for (let i = 0; i < 20; i++) g.fillRect(i * 25.6 + 11, 4, 4, 252); g.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) g.fillRect(0, 6 + i * 48, 512, 5); // welded bars
  g.save(); g.beginPath(); g.rect(0, S, 512, S); g.clip(); for (const s of [1, -1]) for (let i = -3; i < 8; i++) { const v = s > 0 ? 235 : 205; g.fillStyle = `rgb(${v},${v},${v})`; g.save(); g.translate(i * 128 + 64, S * 1.5); g.rotate(s * .62); g.fillRect(-17, -200, 34, 400); g.restore(); } g.restore(); // crossed laths
  wood(0, S * 2 + 46, 512, 26, .75); wood(0, S * 2 + 176, 512, 26, .75); for (let i = 0; i < 6; i++) wood(i * 85.33 + 14, S * 2 + 6, 56, 250); // upright boards
  for (let i = 0; i < 12; i++) wood(0, S * 3 + 2 + i * 21.2, 512, 19.4, i % 2 ? .9 : 1); // boards lying on each other
  const d = g.getImageData(0, 0, 512, 1024), p = d.data; for (let i = 0; i < 512 * 1024; i++) if (p[i * 4 + 3] < 8) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 225; p[i * 4 + 3] = 0; } g.putImageData(d, 0, 0); return c;
}

export function gardens(anisotropy, scans) {
  const { make, std, scan } = maker(anisotropy, scans, 11), time = { value: 0 }, picture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t; };
  const hedge = std(make(clipped(scans.leaves, [3, 10, 11], '#141d0a', 420, 105)), { vertexColors: true, bumpScale: 3 }), conifer = std(make(clipped(scans.leaves, [8], '#0f170a', 330, 130)), { vertexColors: true, bumpScale: 3 });
  const small = std({ map: picture(flora()) }, { ...CUT, alphaTest: .4, vertexColors: true, roughness: .9 });
  small.onBeforeCompile = (s) => { // green parts keep their colour, blossoms (the lower row) take the plant's; everything sways a little
    s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <color_vertex>', 'vColor = vec4(1.); vColor.rgb = color.rgb; if (uv.y < .5) vColor.rgb *= instanceColor.rgb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 at = instanceMatrix[3].xyz; transformed.xz += position.y * .06 * vec2(sin(time * 1.7 + at.x * .8 + at.z * .3), cos(time * 1.3 + at.z * .9)); }');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;').replace('#include <map_fragment>', fuller('.2'));
  };
  const lawn = std({}, { side: THREE.DoubleSide, roughness: .9 }); // blades take the colour of the ground they stand on
  lawn.userData.ground = { eye: { value: new THREE.Vector3() }, reach: { value: 14 }, time };
  lawn.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, Object.fromEntries(Object.entries(lawn.userData.ground).map(([k, v]) => [`g_${k}`, v])));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 g_eye; uniform float g_reach, g_time; varying vec3 vBlade;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; { vec3 at = (instanceMatrix * vec4(position.x, 0., position.z, 1.)).xyz;
        float tip = uv.y, one = fract(uv.x * 7.13), near = 1. - smoothstep(.6, 1., distance(at.xz, g_eye.xz) / g_reach + one * .25); transformed.y *= near; transformed *= smoothstep(0., .12, near); transformed.xz += tip * tip * .012 * vec2(sin(g_time * 1.9 + at.x), cos(g_time * 1.4 + at.z));
        vBlade = instanceColor.rgb * vec3(1.02, 1.02, .82) * mix(.62, 1.2 + .35 * one, tip) * mix(vec3(1.), vec3(1.25, 1.1, .7), step(.86, one)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;').replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');
  };
  const f = picture(fences()); f.wrapS = THREE.RepeatWrapping;
  const fence = std({ map: f }, { ...CUT, alphaTest: .35, vertexColors: true, roughness: .75 }); fence.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', fuller('.1')); };
  const earth = std(scan('gravel', 1.6), { color: '#54402d' });
  return { hedge, conifer, flora: small, blades: lawn, fence, laths: std({}, { vertexColors: true, roughness: .8 }), earth, gardenTick: () => { time.value = performance.now() / 1000; } };
}
