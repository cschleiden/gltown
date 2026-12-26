// Shops. Where they are, their names and what they sell come from the open map; how they look follows from the kind.
import * as THREE from 'three';
import { fit } from './thrift.js';
import { press } from './press.js';
import { MIRROR, mirrored } from './reflections.js';
import { bins } from './houses.js';
import { mood } from './night.js';
import { behind } from './windows.js';

// awning, frame, board, lettering, font, floor, wall behind the counter
const LOOK = {
  fashion: ['', '#26282b', '#f1efea', '#1d1d1f', '500 38px Barlow', '#b9a184', '#efebe4'], food: ['#3f7d4e', '#3a4a3f', '#2f6b41', '#fdf8e6', '700 40px Barlow', '#c9c4b8', '#e9e6db'],
  cafe: ['#7b3f35', '#3d2c25', '#4a3027', '#f6e7cd', 'italic 600 40px Georgia', '#8d6a4b', '#c9a27c'], restaurant: ['#8c2f2b', '#33261f', '#5a1f1d', '#f4dfb4', '600 40px Georgia', '#7a583e', '#b98e68'],
  beauty: ['', '#d9d4cc', '#2b2b30', '#f3d9d4', '400 40px Barlow', '#d8d3ca', '#f1e4df'], pharmacy: ['', '#e8e8e4', '#f6f5f1', '#c0272d', '700 42px Barlow', '#d5d3cc', '#f3f2ee'],
  bank: ['', '#6f777d', '#b3262b', '#ffffff', '600 42px Barlow', '#a9a7a2', '#e5e4e0'], books: ['#2f4e6b', '#2c3b47', '#284660', '#f4eedd', '600 40px Georgia', '#a98962', '#d9c7a8'],
  home: ['', '#4c4a46', '#e8e2d5', '#4a3b2c', '600 40px Barlow', '#b79b78', '#e6ddcf'], electronics: ['', '#1f2226', '#1c2a44', '#ffffff', '700 40px Barlow', '#8e9094', '#dfe3e8'],
  flowers: ['#5c8a55', '#3f5a45', '#e9efe0', '#3b6a3a', 'italic 600 40px Georgia', '#a39a8a', '#dfe6d3'], optics: ['', '#5b6067', '#f3f4f4', '#1f4d7a', '600 40px Barlow', '#cfcbc3', '#f2f2f0'],
  office: ['', '#6b6f73', '#e9e8e4', '#2f3c4a', '600 38px Barlow', '#9a9a98', '#ecebe7'], bakery: ['#c98a3c', '#5a4130', '#6a4326', '#fbe9c8', '700 42px Georgia', '#c2a37d', '#e2c79d'],
  jewellery: ['', '#2b2622', '#1f1c1a', '#d9b56a', '600 40px Georgia', '#6d5a4b', '#3b3532'], shoes: ['', '#3a3a3c', '#f0ece4', '#7a2f22', '600 40px Barlow', '#b79f82', '#ece5da'],
};
const W = 256, H = 160; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];

function rooms(kinds) { // left half: the back wall of each kind of shop; right half: what stands in the window, cut out
  const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 1024; c.canvas.height = Math.ceil(kinds.length / 2) * H;
  const r = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); }, disc = (x, y, a, b, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
  const shelf = (x, y, w, h, rows, item) => { r(x, y, w, h, 'rgba(60,45,35,.35)'); for (let i = 0; i < rows; i++) { const t = y + h * (i + 1) / rows; for (let k = x + 2; k < x + w - 4;) k += item(k, t - 2, h / rows - 5) + 1; r(x, t - 2, w, 2.5, '#8d7a66'); } };
  const box = (l, a = 5, b = 11) => (x, y, h) => { const w = between(a, b), t = h * between(.55, 1); r(x, y - t, w, t, pick(l)); return w; };
  const bottle = (l) => (x, y, h) => { r(x, y - h * .65, 4, h * .65, pick(l)); r(x + 1, y - h * .9, 2, h * .3, '#333'); return 5; };
  const cloth = (l) => (x, y, h) => { const w = between(4, 7); r(x, y - h * between(.7, .9), w, h * .7, pick(l)); return w * .8; };
  const counter = (f, top = '#3b332c') => { r(40, 104, 176, 56, f); r(36, 100, 184, 5, top); };
  const SOFT = ['#c9b8a5', '#7f8a94', '#3c4048', '#b5695a', '#e9e2d6', '#5b7168', '#d9b36a'], LOUD = ['#d7443a', '#f0b323', '#3a7bbf', '#4f9a4c', '#f4efe2', '#e07b2f', '#7a4b9a'];
  const back = {
    fashion() { for (const x of [16, 100, 184]) { r(x, 44, 58, 2, '#555'); shelf(x, 46, 58, 52, 1, cloth(SOFT)); shelf(x, 104, 58, 34, 2, box(SOFT, 9, 14)); } }, shoes() { shelf(12, 30, 232, 110, 5, (x, y) => { disc(x + 6, y - 3, 6, 3, pick(SOFT)); r(x + 8, y - 8, 4, 6, pick(SOFT)); return 13; }); },
    food() { shelf(8, 26, 240, 112, 5, box(LOUD)); }, books() { shelf(8, 24, 240, 118, 5, box([...SOFT, ...LOUD], 3, 6)); }, pharmacy() { shelf(8, 24, 240, 70, 4, box(['#fff', '#dfe9f0', '#cfe3d4', '#f3d7d3', '#8fb7d6'], 5, 9)); counter('#f4f3ef', '#c0272d'); },
    cafe() { r(20, 30, 90, 46, '#2f2b28'); for (let i = 0; i < 5; i++) r(28, 38 + i * 7, between(40, 74), 2, '#e8e0cf'); shelf(130, 34, 106, 44, 2, bottle(['#7a4a2a', '#d9c7a3', '#5b7d63'])); counter('#6b4a35'); r(150, 84, 40, 16, '#b8bbbe'); }, bakery() { shelf(20, 30, 216, 62, 3, (x, y) => { disc(x + 7, y - 5, between(6, 8), 5, pick(['#b97a3b', '#c98f4e', '#9a5f2c'])); return 15; }); counter('#d9b98c'); r(44, 82, 168, 18, 'rgba(230,240,245,.5)'); for (let i = 0; i < 11; i++) disc(54 + i * 15, 95, 6, 4, pick(['#e0b26a', '#f1d9b0', '#a65b3a'])); },
    restaurant() { r(0, 96, 256, 64, '#6d4a33'); for (const x of [30, 108, 186]) r(x, 34, 40, 34, pick(['#8f7a55', '#5d7a7f', '#a4553f'])); for (const x of [50, 128, 206]) { r(x - 24, 118, 48, 4, '#efe9dd'); r(x - 2, 122, 4, 38, '#2b211b'); r(x - 36, 104, 6, 50, '#3a2a20'); r(x + 30, 104, 6, 50, '#3a2a20'); } }, beauty() { for (const x of [24, 102, 180]) { r(x, 36, 52, 62, '#fbf6f2'); r(x + 3, 39, 46, 56, '#aebcc4'); r(x + 10, 112, 32, 8, '#2f2f33'); r(x + 10, 92, 32, 20, '#3b3b40'); r(x + 23, 120, 6, 30, '#999'); } },
    bank() { r(0, 26, 256, 30, '#b3262b'); for (const x of [30, 100, 170]) { r(x, 70, 46, 80, '#8f959a'); r(x + 8, 80, 30, 22, '#2d5e86'); r(x + 10, 110, 26, 8, '#444'); } }, home() { shelf(8, 40, 110, 100, 3, box(SOFT, 10, 22)); r(140, 104, 96, 34, '#9a6f4b'); r(140, 88, 96, 18, '#6f8791'); for (const x of [160, 200]) { r(x, 0, 1.5, 40, '#333'); disc(x, 44, 12, 7, '#f7e3ae'); } },
    electronics() { for (let i = 0; i < 6; i++) { const x = 14 + (i % 3) * 80, y = 30 + Math.floor(i / 3) * 40; r(x, y, 68, 34, '#111'); r(x + 2, y + 2, 64, 30, pick(['#2f6fb0', '#3aa07a', '#a04a7a', '#d08a35'])); } r(14, 118, 228, 6, '#eee'); for (let i = 0; i < 14; i++) r(22 + i * 16, 112, 7, 6, '#222'); }, flowers() { shelf(8, 40, 240, 104, 3, (x, y, h) => { r(x + 3, y - 9, 9, 9, '#a5673f'); for (let i = 0; i < 6; i++) disc(x + between(1, 14), y - between(11, h), 3.4, 3.4, pick(['#5c8a4a', '#4a7a3d', '#d9476a', '#f2b73c', '#f1ede8', '#a05bb0'])); return 15; }); },
    optics() { shelf(12, 32, 232, 96, 5, (x, y) => { c.strokeStyle = pick(['#222', '#7a4a2a', '#345']); c.lineWidth = 1.4; c.strokeRect(x + 1, y - 9, 6, 5); c.strokeRect(x + 9, y - 9, 6, 5); return 19; }); }, office() { for (let i = 0; i < 8; i++) r(18 + (i % 4) * 58, 32 + Math.floor(i / 4) * 36, 46, 30, pick(['#7fa7c4', '#9db78a', '#d8b98a', '#c98f7c'])); r(60, 118, 136, 5, '#8c7258'); r(110, 98, 34, 20, '#222'); }, jewellery() { for (const x of [14, 96, 178]) { r(x, 40, 64, 56, '#6b5f55'); r(x + 3, 43, 58, 50, '#f3ead6'); for (let i = 0; i < 9; i++) disc(x + 12 + (i % 3) * 20, 54 + Math.floor(i / 3) * 15, 3, 3, pick(['#d9b04a', '#c9ced6', '#e9d9a0'])); } counter('#4a3c33', '#d9b56a'); },
  };
  const doll = (x, a) => { disc(x, 34, 6, 8, '#d8cfc4'); r(x - 11, 46, 22, 36, a); r(x - 15, 47, 5, 32, a); r(x + 10, 47, 5, 32, a); r(x - 10, 82, 20, 26, pick(SOFT)); r(x - 9, 108, 7, 40, pick(['#333a44', '#8b8f96'])); r(x + 2, 108, 7, 40, '#333a44'); };
  const heap = (l, y = 134) => { r(6, y, 244, 26, '#b59a78'); for (let x = 12; x < 240; x += 15) disc(x + 6, y - 2, 8, 6, pick(l)); }, stand = (x, w, y, f) => r(x, y, w, 160 - y, f);
  const front = {
    fashion() { doll(48, pick(SOFT)); doll(98, pick(SOFT)); doll(204, pick(LOUD)); }, shoes() { for (const [x, y] of [[20, 118], [76, 100], [140, 122], [196, 106]]) { stand(x, 40, y, '#e6ded0'); disc(x + 14, y - 5, 10, 5, pick(SOFT)); disc(x + 28, y - 5, 10, 5, pick(SOFT)); } }, food() { heap(['#d7443a', '#e8892b', '#7fa63a', '#f0c23a', '#6a3a62']); }, cafe() { for (const x of [58, 190]) { r(x - 26, 112, 52, 4, '#5a3d2a'); r(x - 2, 116, 4, 44, '#2b211b'); r(x - 8, 104, 8, 8, '#f4f1ea'); r(x + 26, 96, 5, 64, '#4a3427'); } }, restaurant() { for (const x of [58, 190]) { r(x - 30, 114, 60, 14, '#f3ede1'); r(x - 2, 128, 4, 32, '#2b211b'); r(x - 4, 100, 3, 14, '#d9e2e4'); r(x + 6, 100, 3, 14, '#d9e2e4'); } r(0, 0, 14, 160, '#8c2f2b'); r(242, 0, 14, 160, '#8c2f2b'); },
    beauty() { shelf(14, 96, 66, 62, 3, bottle(['#c56a86', '#5aa1a8', '#e7c86a', '#f4f1ec'])); disc(210, 140, 22, 12, '#5c8a4a'); disc(204, 122, 14, 16, '#4a7a3d'); }, pharmacy() { r(20, 74, 70, 76, '#e8f2ea'); r(28, 82, 54, 26, '#c0272d'); stand(160, 70, 124, '#f2f1ec'); for (let i = 0; i < 4; i++) r(166 + i * 16, 108, 12, 16, pick(['#8fb7d6', '#cfe3d4', '#f3d7d3'])); }, bank() { r(26, 60, 70, 90, '#f4f3ef'); r(32, 66, 58, 44, '#b3262b'); }, books() { stand(12, 232, 132, '#8f6f4d'); for (let x = 18; x < 232; x += 24) { r(x, 132 - 26, 17, 26, pick([...LOUD, ...SOFT])); r(x + 3, 112, 11, 3, '#f7f2e6'); } }, home() { stand(24, 60, 122, '#c9b08d'); disc(54, 108, 11, 14, '#3f6f86'); disc(196, 86, 20, 13, '#f2dfae'); r(194, 96, 4, 64, '#333'); },
    electronics() { stand(12, 232, 134, '#e9ebee'); for (let x = 24; x < 220; x += 36) { r(x, 112, 24, 16, '#15181c'); r(x + 2, 114, 20, 12, pick(['#2f6fb0', '#3aa07a', '#a04a7a'])); r(x + 10, 128, 4, 6, '#333'); } }, flowers() { for (let x = 8; x < 244; x += 20) { r(x + 4, 138, 13, 22, pick(['#8b949a', '#a5673f'])); for (let i = 0; i < 11; i++) disc(x + between(0, 20), between(104, 138), 4.5, 4.5, pick(['#5c8a4a', '#4a7a3d', '#d9476a', '#f2b73c', '#f1ede8', '#a05bb0', '#e4572e'])); } }, optics() { r(24, 64, 84, 78, '#dfe8ee'); disc(66, 88, 14, 17, '#d9b99b'); c.strokeStyle = '#222'; c.lineWidth = 2; c.strokeRect(54, 84, 10, 7); c.strokeRect(68, 84, 10, 7); stand(150, 86, 128, '#f1f1ef'); },
    office() { for (let i = 0; i < 6; i++) { r(20 + (i % 3) * 78, 50 + Math.floor(i / 3) * 46, 60, 38, '#fbfaf6'); r(23 + (i % 3) * 78, 53 + Math.floor(i / 3) * 46, 54, 22, pick(['#7fa7c4', '#9db78a', '#d8b98a'])); } }, bakery() { heap(['#b97a3b', '#c98f4e', '#9a5f2c', '#d9a760'], 130); }, jewellery() { stand(8, 240, 122, '#39312c'); for (let x = 22; x < 236; x += 22) { disc(x + 6, 112, 7, 10, '#efe6d4'); disc(x + 6, 116, 3, 2, '#d9b04a'); } },
  };
  kinds.forEach((k, i) => { const y = Math.floor(i / 2) * H; for (const [side, f] of [[0, back], [1, front]]) { c.save(); c.translate((i % 2) * W + side * 512, y); c.beginPath(); c.rect(0, 0, W, H); c.clip(); if (!side) { r(0, 0, W, H, LOOK[k][6]); r(0, 146, W, 14, LOOK[k][5]); } f[k](); c.restore(); } });
  return press(Object.assign(new THREE.CanvasTexture(fit(c.canvas)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4, generateMipmaps: false, minFilter: THREE.LinearFilter }));
}

const glass = (map, kinds) => { // every pane looks into a room 4 m deep, worked out per pixel
  const m = new THREE.MeshBasicMaterial({ map });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirrored, { mood: { value: mood } }); s.uniforms.floors = { value: kinds.map((k) => new THREE.Color(LOOK[k][5])) }; s.uniforms.skins = { value: kinds.map((k) => new THREE.Color(LOOK[k][6])) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 room; varying vec4 vRoom; varying vec3 paneN, paneP; varying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = room; paneN = normal; paneP = position; at = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vRoom; varying vec3 paneN, paneP; varying vec2 at; uniform vec4 mood; uniform vec3 floors[${kinds.length}], skins[${kinds.length}];`)
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>${MIRROR}
      vec4 cell(vec2 p, float kind, float side) { kind = floor(kind + .5); p = clamp(p, .006, .994); return textureLod(map, vec2((mod(kind, 2.) + p.x) / 4. + side * .5, 1. - (floor(kind / 2.) + 1. - p.y) / ${Math.ceil(kinds.length / 2)}.), 0.); }`)
      .replace('#include <map_fragment>', `
        int k = int(vRoom.x + .5); vec3 size = vec3(vRoom.y, vRoom.z, 4.), N = normalize(paneN), T = vec3(N.z, 0., -N.x), ray = normalize(paneP - cameraPosition), go = vec3(dot(ray, T), ray.y, max(1e-3, -dot(ray, N))), p = vec3(at, 0.);
        vec3 t = (mix(vec3(0.), size, step(0., go)) - p) / (sign(go) * max(abs(go), 1e-4)); float d = min(t.x, min(t.y, t.z)); vec3 hit = p + go * d, c; float dim = 1. - .1 * hit.z;
        if (d == t.z) c = cell(hit.xy / size.xy, vRoom.x, 0.).rgb;
        else if (d == t.x) c = mix(skins[k], cell(vec2(fract(hit.z / 4.), hit.y / size.y), vRoom.x, 0.).rgb, .75) * .8;
        else if (go.y < 0.) c = floors[k] * (.9 - .06 * step(.5, fract(hit.x * 1.6)));
        else { vec2 q = abs(fract(vec2(hit.x / 1.7, hit.z / 1.4)) - .5); c = q.x < .3 && q.y < .08 ? vec3(1.9, 1.8, 1.6) : vec3(.72); }
        c *= dim; vec3 near = p + go * (.55 / go.z); if (.55 / go.z < d) { vec4 w = cell(near.xy / size.xy, vRoom.x, 1.); c = mix(c, w.rgb, w.a); }
        float open = 1. - go.z; vec3 sky = mix(vec3(.30, .32, .33), vec3(.62, .72, .84), smoothstep(-.1, .5, reflect(ray, N).y)) * mix(1., mix(.3, .05, mood.w), min(1., mood.x)); sky = inStreet(paneP, reflect(ray, N), 0., sky); sky *= 1.; float open_ = mood.w > .5 ? step(.35, fract(vRoom.w * .377)) : 1.; c *= mix(vec3(1.), vec3(1.85, 1.5, 1.05) * mix(.12, 1., open_), min(1., mood.x)); // at night some shops are dark but for a lamp in the back
        diffuseColor.rgb = mix(c * .62, sky, .19 + .75 * pow(open, 4.));`);
  };
  return m;
};

function boards(names, kinds) { // the names, 96 boards to a sheet
  const sheets = []; names.forEach(([name, kind], i) => {
    if (i % 96 === 0) { const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 2048; c.canvas.height = 64 * Math.ceil(Math.min(96, names.length - i) / 4); sheets.push(c); }
    const c = sheets.at(-1), L = LOOK[kinds[kind]], x = (i % 4) * 512, y = Math.floor(i % 96 / 4) * 64; c.fillStyle = L[2]; c.fillRect(x, y, 512, 64); c.fillStyle = L[3]; c.font = `${L[4]}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, x + 256, y + 34, 480);
  });
  return sheets.map((c) => new THREE.MeshStandardMaterial({ map: press(Object.assign(new THREE.CanvasTexture(fit(c.canvas)), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }), { own: true }), roughness: .6, vertexColors: true, userData: { own: true } })).map(lettered);
}

const lettered = (m) => { m.customProgramCacheKey = () => 'boards'; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mood.x * vec3(1.15, 1.02, .86);'); }; return m; }; // the boards are lit in the evening
let panes = null; // the same for all tiles
export function* shops(world, { kinds, shops: list }, mats) {
  if (!list.length) return new THREE.Group();
  const bin = bins(), C = new THREE.Color(), white = new THREE.Color('#fff'), pane = { p: [], n: [], u: [], r: [] }, group = new THREE.Group(), signs = boards(list.map((s) => [s[6], s[5]]), kinds);
  const build = ([ox, oz, nx, nz, w10, kind, name], id) => {
    const x = ox / 10, z = oz / 10, n = [nx / 1000, 0, nz / 1000], w = w10 / 10, T = [n[2], 0, -n[0]], look = LOOK[kinds[kind]], up = [-.5, 0, .5].map((k) => world.height(x + T[0] * w * k + n[0], z + T[2] * w * k + n[2])), base = Math.max(...up) + .02, low = Math.min(...up) - .3 - base;
    const at = (s, y, out) => [x + T[0] * (s - w / 2) + n[0] * out, base + y, z + T[2] * (s - w / 2) + n[2] * out];
    const quad = (m, P, N, hex, uv) => { const o = bin.at(x, z, m); C.set(hex); for (const i of [0, 1, 2, 0, 2, 3]) bin.put(o, at(...P[i]), N, ...(uv ? uv[i] : [P[i][0] / 2, P[i][1] / 2]), C); };
    const slab = (hex, a, b, y0, y1, out) => { quad('render', [[a, y0, out], [b, y0, out], [b, y1, out], [a, y1, out]], n, hex); quad('render', [[a, y1, out], [b, y1, out], [b, y1, 0], [a, y1, 0]], [0, 1, 0], hex); quad('render', [[a, y0, 0], [b, y0, 0], [b, y0, out], [a, y0, out]], [0, -1, 0], hex); quad('render', [[b, y0, out], [b, y0, 0], [b, y1, 0], [b, y1, out]], T, hex); quad('render', [[a, y0, 0], [a, y0, out], [a, y1, out], [a, y1, 0]], T.map((v) => -v), hex); };
    behind(world, x, z, n, w, base, base + 3.1); const top = 2.5, frame = look[1], door = id % 2 ? .12 : w - 1.17; // glass from wall to wall, then the woodwork on it
    for (const [s, y] of [[0, 0], [w, 0], [w, top], [0, 0], [w, top], [0, top]]) { pane.p.push(...at(s, y, .06)); pane.n.push(...n); pane.u.push(s, y); pane.r.push(kind, w, top, id); }
    slab(frame, 0, .12, low, top, .14); slab(frame, w - .12, w, low, top, .14); slab(frame, 0, w, top - .06, top + .04, .16); if (low < -.02) slab('#8b8883', 0, w, low, .02, .12);
    const a = id % 2 ? 1.25 : .12, b = id % 2 ? w - .12 : w - 1.25; slab(frame, a, b, 0, .38, .13); slab(frame, door - .06, door + 1.11, 2.1, 2.17, .12); slab(frame, id % 2 ? 1.17 : w - 1.25, id % 2 ? 1.25 : w - 1.17, 0, top, .13);
    const n2 = Math.max(1, Math.round((b - a) / 1.7)); for (let i = 1; i < n2; i++) slab(frame, a + (b - a) * i / n2 - .03, a + (b - a) * i / n2 + .03, .38, top, .11); slab('#c9cbcc', id % 2 ? 1.02 : w - 1.05, id % 2 ? 1.05 : w - 1.02, .9, 1.35, .16);
    slab(look[2], 0, w, 2.56, 3.16, .15); const i = id % 96, u = (i % 4) / 4, rows = Math.ceil(Math.min(96, list.length - id + i) / 4), v = 1 - Math.floor(i / 4) / rows, h = 1 / rows, mid = w / 2, half = Math.min(w / 2 - .05, 2.4); quad(`sign${Math.floor(id / 96)}`, [[mid - half, 2.58, .17], [mid + half, 2.58, .17], [mid + half, 3.14, .17], [mid - half, 3.14, .17]], n, '#fff', [[u + .001, v - h * .984], [u + .249, v - h * .984], [u + .249, v - h * .024], [u + .001, v - h * .024]]);
    if (look[0] && id % 3) for (let s = 0, k = 0; s < w - .01; s += .4, k++) { const e = Math.min(w, s + .4), hex = k % 2 ? '#f3eee2' : look[0], N = [n[0] * .5, .86, n[2] * .5]; for (const m of [N, N.map((q) => -q)]) quad('render', m === N ? [[s, 2.3, 1.15], [e, 2.3, 1.15], [e, 2.72, .16], [s, 2.72, .16]] : [[e, 2.3, 1.15], [s, 2.3, 1.15], [s, 2.72, .16], [e, 2.72, .16]], m, hex); quad('render', [[s, 2.12, 1.16], [e, 2.12, 1.16], [e, 2.3, 1.15], [s, 2.3, 1.15]], n, hex); } // the awning
  };
  for (const [id, s] of list.entries()) { yield; build(s, id); } yield;
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', pane.p, 3], ['normal', pane.n, 3], ['uv', pane.u, 2], ['room', pane.r, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s));
  group.add(new THREE.Mesh(g, panes ??= Object.assign(glass(rooms(kinds), kinds), { userData: { shared: true } })), bin.meshes({ render: mats.render, ...Object.fromEntries(signs.map((m, i) => [`sign${i}`, m])) }));
  return group;
}
