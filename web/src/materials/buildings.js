// Walls, roofs, doors and windows, and the surfaces of the landmarks.
import * as THREE from 'three';
import { rnd, between, sheet, grey, speckle, clouds, facade, maker } from './kit.js';
import { thrift } from '../thrift.js';
import { glazed } from '../night.js';
import { SUN_AT } from '../pieces.js';
import { NEAR, glazing } from '../windows.js';
import { DEEP, FAR, NEAR as NEAR_ } from './depth.js';

const homes = (age = 'post') => facade(1024, 512, (f) => { // 4 windows wide, 2 floors high; old: tall windows in a stone frame; new: large panes down to the floor, dark frames
  if (age !== 'post' && age !== 'wide') { for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
    const old = age === 'old', wide = old ? 100 : i % 2 ? 112 : 184, x = i * 256 + 128 - wide / 2, y = row * 256 + (old ? 46 : 42), tall = old ? 158 : 196, frame = old ? '#f7f4ea' : '#3a3e42', look = Math.floor(rnd() * 5);
    if (old) { f.rect(x - 16, y - 18, wide + 32, tall + 28, '#e6dcc6', 195); f.rect(x - 24, y - 30, wide + 48, 14, '#e6dcc6', 235); f.rect(x - 22, y + tall + 4, wide + 44, 12, '#d8ceb8', 235); if (i === 0) f.rect(0, row * 256 + 240, 1024, 12, '#e6dcc6', 225); }
    f.rect(x, y, wide, tall, frame, 120); const n = old || wide < 150 ? 2 : 3, pw = (wide - 6 * (n + 1)) / n; for (let p = 0; p < n; p++) if (old) { f.glass(x + 6 + p * (pw + 6), y + 6, pw, 40); f.glass(x + 6 + p * (pw + 6), y + 54, pw, tall - 60); } else f.glass(x + 6 + p * (pw + 6), y + 6, pw, tall - 12);
    f.col.globalAlpha = .75; if (look < 2) for (const s of [0, 1]) { f.col.fillStyle = look ? '#efe9dc' : '#cfd3d4'; f.col.fillRect(s ? x + wide - 28 : x + 6, y + 6, 22, tall - 12); } if (look === 3) { f.col.fillStyle = old ? '#efe9dc' : '#a4a8ab'; f.col.fillRect(x + 6, y + 6, wide - 12, between(20, 80)); } f.col.globalAlpha = 1;
    if (!old && wide > 150) { for (let k = 0; k <= wide; k += 11) f.rect(x + k, y + 118, 3, tall - 118, '#6a6f73', 150); f.rect(x, y + 112, wide, 6, '#54595d', 180); }
  } return; }
  for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
    const wide = (age === 'wide' ? [220, 118, 220, 88] : [118, 118, 150, 118])[i], x = i * 256 + 128 - wide / 2, y = row * 256 + 62, tall = age === 'wide' ? 128 : 132;
    f.rect(x - 9, y - 9, wide + 18, tall + 14, '#dedcd6', 185); f.rect(x, y, wide, tall, '#fbfbf8', 120);
    const panes = wide > 130 ? 3 : 2, pw = (wide - 8 * (panes + 1)) / panes; for (let p = 0; p < panes; p++) f.glass(x + 8 + p * (pw + 8), y + 8, pw, tall - 16);
    const look = Math.floor(rnd() * 5); f.col.globalAlpha = .82;
    if (look === 0) { f.col.fillStyle = '#e8e4da'; f.col.fillRect(x + 8, y + 8, wide - 16, between(20, 90)); } // blind half down
    if (look === 1) for (const s of [0, 1]) { f.col.fillStyle = '#d9cdb8'; f.col.fillRect(s ? x + wide - 30 : x + 8, y + 8, 22, tall - 16); } // curtains
    if (look === 2) { f.col.fillStyle = '#7d9a5c'; f.col.fillRect(x + 14, y + tall - 26, wide - 28, 18); } // plants
    f.col.globalAlpha = 1; for (let p = 1; p < panes; p++) f.rect(x + p * (pw + 8), y, 8, tall, '#fbfbf8', 120);
    f.rect(x - 14, y + tall + 4, wide + 28, 9, '#c9c6bf', 230);
    const q = f.col.createLinearGradient(0, y + tall + 13, 0, y + tall + 60); q.addColorStop(0, 'rgba(80,72,60,.2)'); q.addColorStop(1, 'rgba(80,72,60,0)'); f.col.fillStyle = q; f.col.fillRect(x - 10, y + tall + 13, wide + 20, 47);
  }
});
const shops = () => facade(1024, 256, (f) => { // 4 shop windows, ground floor
  f.rect(0, 0, 1024, 34, '#cfcabf', 190); const tones = ['#5b6b62', '#7c4b3c', '#3f4d63', '#8b8375'];
  for (let i = 0; i < 4; i++) { const x = i * 256; f.rect(x + 14, 44, 228, 30, tones[i], 215, 150); f.rect(x + 14, 78, 228, 178, '#4a4a4a', 130, 120); if (i === 2) { f.glass(x + 22, 86, 60, 150, 0); f.glass(x + 90, 86, 74, 166); f.glass(x + 172, 86, 62, 150, 0); } else { f.glass(x + 22, 86, 100, 146, 0); f.glass(x + 130, 86, 104, 146, 0); }
    for (let k = 0; k < 9; k++) { f.col.globalAlpha = .4; f.col.fillStyle = ['#e7d9b5', '#c98d6b', '#a9b7a0', '#e9e4da'][k % 4]; f.col.fillRect(x + 28 + k * 22, between(150, 190), between(8, 18), 40); } f.col.globalAlpha = 1; }
});
const halls = () => facade(512, 512, (f) => { // a band of high windows, 6 m by 5.5 m; the bricks round it come from the scan
  f.rect(56, 96, 400, 210, '#b9b4aa', 200); for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) f.glass(64 + i * 65, 104 + k * 66, 58, 58, (i + k) % 3 ? 1 : 0);
});
const church = () => facade(512, 1024, (f) => { // one tall arched window
  for (const [k, r, x, c, hgt] of [[0, 104, 152, '#d8cdb8', 190], [1, 84, 172, '#8d8472', 110], [2, 72, 184, '#28323c', 60]]) for (const g of [f.col, f.rel, f.rou]) { g.fillStyle = g === f.col ? c : g === f.rel ? grey(hgt) : grey(k === 2 ? 30 : 220); g.beginPath(); g.arc(256, 330, r, Math.PI, 0); g.lineTo(256 + r, 820 + 8 * (2 - k)); g.lineTo(x, 820 + 8 * (2 - k)); g.fill(); }
  f.col.strokeStyle = 'rgba(200,190,170,.7)'; f.col.lineWidth = 4; for (let y = 340; y < 820; y += 60) { f.col.beginPath(); f.col.moveTo(186, y); f.col.lineTo(326, y); f.col.stroke(); } f.rect(252, 262, 8, 560, '#b9ae99', 120);
  for (const x of [0, 482]) f.rect(x, 0, 30, 1024, '#dcd2bf', 215);
});
const blocks = () => { const c = sheet(256, 256, '#cfd3cc'), b = sheet(256, 256, grey(150)); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x * 64 + 4, Y = y * 64 + 4, t = between(.85, 1.12); c.fillStyle = `rgb(${142 * t | 0},${152 * t | 0},${146 * t | 0})`; c.fillRect(X, Y, 56, 56); b.fillStyle = grey(90); b.fillRect(X, Y, 56, 56); for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(${k % 2 ? '232,238,234' : '84,96,92'},.32)`; c.fillRect(X + 5 + k * 10, Y + 5, 6, 46); b.fillStyle = grey(k % 2 ? 130 : 60); b.fillRect(X + 5 + k * 10, Y + 5, 6, 46); } } return { map: c, bumpMap: b }; }; // glass bricks, 20 cm each
const door = () => facade(512, 256, (f) => { // the front door, and the windows that are not in the drawings above: small, usual, down to the floor
  f.rect(0, 0, 512, 256, '#fbfbf8', 160); f.rect(0, 0, 128, 256, '#e6e2d8', 200); f.rect(12, 12, 104, 244, '#5a4334', 120, 150); f.glass(30, 30, 68, 84, 0); f.rect(28, 140, 72, 90, '#4b372a', 100, 150); f.rect(98, 128, 6, 26, '#d9d6cf', 220, 60); 
  for (const [x, y, w, h] of [[140, 16, 104, 224], [264, 14, 50, 228], [326, 14, 50, 228], [392, 8, 52, 240], [452, 8, 52, 240]]) { f.glass(x, y, w, h, 0); f.col.fillStyle = 'rgba(214,218,220,.4)'; f.col.fillRect(x, y, w, h * .8); } // light, as if curtains hung there and the sky shone in them
});

// For the landmarks: rubble stone, brick with bands of stone, metal panels, and a sheet of windows, doors and ornaments.
const banded = () => { const c = sheet(512, 512, '#c98f55'), b = sheet(512, 512, grey(120)); for (let y = 0; y < 512; y += 12) for (let x = (y / 12 % 2) * 14 - 14; x < 512; x += 28) { const t = between(.86, 1.12); c.fillStyle = `rgb(${200 * t | 0},${146 * t | 0},${88 * t | 0})`; c.fillRect(x + 1, y + 1, 26, 10); b.fillStyle = grey(165); b.fillRect(x + 1, y + 1, 26, 10); } for (const y of [40, 210, 380]) { c.fillStyle = '#e0d5bd'; c.fillRect(0, y, 512, 52); b.fillStyle = grey(210); b.fillRect(0, y, 512, 52); c.fillStyle = 'rgba(90,75,55,.35)'; c.fillRect(0, y + 50, 512, 3); } speckle(c, 16); return { map: c, bumpMap: b }; };
const panels = () => { const c = sheet(512, 512, '#efefef'), b = sheet(512, 512, grey(170)); clouds(c, ['150,140,140', '255,255,255'], 12, 60, 200, .12); for (const [x, y, w, h] of [[0, 0, 512, 7], [0, 256, 512, 5], [0, 0, 7, 512], [256, 0, 5, 512]]) { c.fillStyle = 'rgba(40,10,10,.55)'; c.fillRect(x, y, w, h); b.fillStyle = grey(40); b.fillRect(x, y, w, h); } speckle(c, 8); return { map: c, bumpMap: b }; };
const openings = () => { // 4 by 4 pictures of 256, numbered from the top left; what is left clear is cut away
  const c = document.createElement('canvas').getContext('2d'); c.canvas.width = c.canvas.height = 1024;
  const on = (n, draw) => { c.save(); c.translate(n % 4 * 256, Math.floor(n / 4) * 256); c.beginPath(); c.rect(0, 0, 256, 256); c.clip(); draw(); c.restore(); }, box = (f, x, y, w, h) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const pane = (x, y, w, h) => { const q = c.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#52677a'); q.addColorStop(1, '#1b242c'); c.fillStyle = q; c.fillRect(x, y, w, h); }, bars = (f, x, y, w, h, nx, ny, t) => { c.fillStyle = f; for (let i = 0; i <= nx; i++) c.fillRect(x + (w - t) * i / nx, y, t, h); for (let i = 0; i <= ny; i++) c.fillRect(x, y + (h - t) * i / ny, w, t); };
  const arch = (f, x, y, w, h) => { c.fillStyle = f; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.fill(); }, inside = (x, y, w, h, draw) => { c.save(); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.clip(); draw(); c.restore(); };
  on(0, () => { box('#cfc8ba', 0, 0, 256, 256); pane(16, 16, 224, 224); bars('#f7f6f1', 16, 16, 224, 224, 3, 2, 14); });
  on(1, () => { arch('#b9ae9a', 0, 0, 256, 256); inside(22, 22, 212, 234, () => { pane(22, 22, 212, 234); bars('#f4f2ec', 22, 22, 212, 234, 3, 3, 12); }); });
  on(2, () => { box('#ded3bc', 0, 0, 256, 256); box('#c4b699', 0, 24, 256, 8); pane(46, 44, 164, 200); bars('#f2efe6', 46, 44, 164, 200, 2, 1, 12); box('#f2efe6', 46, 104, 164, 12); });
  on(3, () => { arch('#c9bda6', 0, 0, 256, 256); arch('#8f8370', 26, 26, 204, 230); arch('#4a2f22', 40, 40, 176, 216); c.strokeStyle = '#2d1b13'; c.lineWidth = 5; for (const x of [70, 99, 128, 157, 186]) { c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 256); c.stroke(); } for (const y of [130, 190]) box('#1f1512', 40, y, 176, 7); });
  on(4, () => { arch('#d6c9ae', 0, 0, 256, 256); for (const x of [36, 136]) { arch('#8d8068', x - 6, 84, 96, 172); arch('#20262b', x + 4, 94, 76, 162); } box('#e4dac4', 119, 130, 18, 126); });
  on(5, () => { arch('#e8e2d4', 20, 0, 216, 256); inside(46, 26, 164, 214, () => { pane(46, 26, 164, 214); c.fillStyle = 'rgba(70,95,130,.35)'; c.fillRect(46, 26, 164, 214); bars('#2b3036', 46, 26, 164, 214, 4, 7, 4); }); });
  on(6, () => { box('#8a7a5e', 0, 0, 256, 256); box('#17191a', 14, 14, 228, 228); c.strokeStyle = '#d6b04a'; c.lineWidth = 9; c.beginPath(); c.arc(128, 128, 98, 0, 7); c.stroke(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(128 + Math.sin(a) * 74, 128 - Math.cos(a) * 74); c.lineTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90); c.stroke(); } c.lineWidth = 11; c.beginPath(); c.moveTo(128, 128); c.lineTo(94, 84); c.moveTo(128, 128); c.lineTo(182, 86); c.stroke(); });
  on(7, () => { box('#4a221d', 0, 0, 256, 256); pane(12, 12, 232, 232); bars('#5c2a24', 12, 12, 232, 232, 3, 1, 10); box('#5c2a24', 12, 160, 232, 10); });
  on(8, () => { box('#2f6a5c', 0, 0, 256, 256); for (const x of [0, 192]) for (let y = 12; y < 250; y += 15) box('#24544a', x + 9, y, 46, 7); box('#f4f2ec', 64, 0, 128, 256); pane(74, 12, 108, 232); bars('#f4f2ec', 74, 12, 108, 232, 2, 2, 10); });
  on(9, () => { for (let i = 0; i < 420; i++) { c.fillStyle = i % 4 ? ['#c8261c', '#e03a26', '#b01b17'][i % 3] : '#4f7a38'; c.beginPath(); c.arc(between(14, 242), between(60, 236), between(9, 20), 0, 7); c.fill(); } });
  on(10, () => { box('#1f4f46', 0, 0, 256, 256); for (const x of [16, 134]) for (const y of [16, 92, 168]) pane(x, y, 106, 64); });
  on(11, () => { box('#cfae6a', 0, 0, 256, 256); box('#7d8b5e', 12, 12, 232, 74); box('#a9683c', 40, 40, 60, 46); box('#c89455', 150, 34, 60, 52); c.fillStyle = '#6f93b8'; c.fillRect(60, 104, 136, 110); c.strokeStyle = '#f1e6c4'; c.lineWidth = 4; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(128, 108); c.lineTo(64 + i * 16, 212); c.stroke(); } box('#e8d9ad', 24, 222, 208, 22); });
  on(12, () => { box('#6f8a72', 0, 0, 256, 256); c.fillStyle = '#b9a36a'; c.beginPath(); c.moveTo(50, 40); c.lineTo(206, 40); c.lineTo(206, 140); c.quadraticCurveTo(200, 210, 128, 232); c.quadraticCurveTo(56, 210, 50, 140); c.fill(); box('#8c3b2a', 70, 60, 116, 54); box('#4d5a45', 70, 132, 116, 14); });
  on(14, () => { box('#a59b88', 0, 0, 256, 256); box('#1b1f22', 28, 28, 200, 200); bars('#3a3f42', 28, 28, 200, 200, 4, 2, 8); });
  on(13, () => { box('#f3f1ea', 0, 0, 256, 256); pane(24, 24, 208, 208); bars('#f3f1ea', 24, 24, 208, 208, 2, 1, 18); }); // dormer window
  on(15, () => { box('#353a3d', 0, 0, 256, 14); box('#353a3d', 0, 226, 256, 12); for (let x = 4; x < 256; x += 25) box('#353a3d', x, 0, 9, 236); }); // railing
  return { map: c };
};

// Windows keep their true size: a wall is cut into cells (attribute cell: width and height in metres), and the drawing is laid into
// each at its own scale, from the middle and from the floor up; the rest of the cell is bare wall. Only where a cell is too small does the drawing shrink.
// They stand back in the wall. The shader works out where each line of sight meets the pane, the sides of the opening and the sun's shadow in it.
const SUN = SUN_AT.clone().normalize();
const paintShutters = ({ map: c, bumpMap }) => { for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) { const half = [59, 59, 75, 59][i], x = i * 256 + 128, y = row * 256 + 60; c.fillStyle = '#f6f4ee'; const glass = c.getImageData(x - half, y + 2, half * 2, 132); c.fillRect(x - half - 12, y - 16, half * 2 + 24, 168); c.putImageData(glass, x - half, y + 2); bumpMap.fillStyle = '#c4c4c4'; bumpMap.fillRect(x - half - 12, y - 16, half * 2 + 24, 16); if (half < 60) for (const s of [x - half - 50, x + half + 12]) { c.fillStyle = '#2c5b4d'; c.fillRect(s, y, 38, 138); c.fillStyle = '#1f463b'; for (let k = 8; k < 132; k += 8) c.fillRect(s + 5, y + k, 28, 3); } } }; // white frames and green shutters, the way of the Bergisches Land
const FINE = () => (thrift.on ? '1.' : '.71'); // as crisp() in finish.js
const recessed = (m, { cols = 4, rows, metre = 'vec2(1024. / 10.8, 256. / 3.)', need, raise = 0, half, top, bottom, back, skin, relief, depth, across, mean, plainOnly, bandless, sill = true }) => { // sizes in pixels of the drawing, whose cells are 256 square; back: depth in metres
  m.defines = { ...m.defines, PANES: '' };
  m.customProgramCacheKey = () => [cols, rows, metre, need, raise, half, top, bottom, back, across, mean, !!relief, !!depth, plainOnly, bandless, sill].join('|'); // three tells programs apart by the text of the function below, which is the same for all
  m.onBeforeCompile = (s) => {
    s.uniforms.sunAt = { value: SUN }; s.uniforms.built = NEAR; s.uniforms.skin = { value: skin }; if (relief) s.uniforms.relief = { value: relief }; if (depth) s.uniforms.depth = { value: depth };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell; varying vec2 vCell; varying vec3 wallN, wallP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = cell; wallN = mat3(modelMatrix) * normal; wallP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCell; varying vec3 wallN, wallP; uniform vec3 sunAt; uniform float built; uniform sampler2D skin' + (relief ? ', relief' : '') + (depth ? ', depth; uniform float deepReach' : '') + '; vec2 onWall; vec3 windowAt; vec2 inWindow;')
      .replace('#include <map_fragment>', `
        vec2 spot = vMapUv; float pane = 0., reveal = 0., shadeIn = 1., wide; vec2 px, whole, gx, gy; bool beyond; {
          const vec2 sheet = vec2(${cols * 256}., ${rows * 256}.); vec2 grid = vec2(fract(vMapUv.x) * ${cols}., (1. - fract(vMapUv.y)) * ${rows}.), cellAt = floor(grid), size = vCell.x > 0. ? abs(vCell) : 256. / ${metre};
          float small = min(1., min(size.x / ${need[0].toFixed(2)}, size.y / ${need[1].toFixed(2)})), lift = ${raise ? `clamp(${raise.toFixed(2)} + (size.y - 2.8) * .35, 0., .55) * step(.999, small)` : '0.'}; vec2 metre = ${metre} / small;
          px = fract(grid); px = vec2(128. + (px.x - .5) * size.x * metre.x, 256. - ((1. - px.y) * size.y - lift) * metre.y); beyond = px.x < 1.5 || px.x > 254.5 || px.y < 1.5 || px.y > 254.5; px = clamp(px, .5, 255.5);${bandless ? ` if (vMapUv.y < .5) px.y = min(px.y, ${bandless}.);` : ''}
          spot = whole = vec2(cellAt.x * 256. + px.x, sheet.y - cellAt.y * 256. - px.y) / sheet; vec2 stretch = size * metre / 256. * ${FINE()}; gx = dFdx(vMapUv) * stretch; gy = dFdy(vMapUv) * stretch;
          wide = ${half}; vec4 hole = vec4(128. - wide, ${top}., 128. + wide, ${bottom}.);
          vec3 N = normalize(wallN), T = normalize(vec3(N.z, 0., -N.x)), ray = wallP - cameraPosition; float away = length(ray); if (vCell.y < 0. && away < built && px.x > hole.x && px.x < hole.z && px.y > hole.y && px.y < hole.w) discard; // here stands one built from parts (windows.js)
          float deep = ${back} * smoothstep(110., 60., away);
          windowAt = wallP - T * (px.x - 128.) / metre.x - vec3(0., (${bottom}. - px.y) / metre.y, 0.); // the middle of its sill, as litHome wants it
          inWindow = vec2((px.x - 128.) / wide, (px.y - ${top}.) / ${bottom - top}.);
          if (px.x > hole.x && px.x < hole.z && px.y > hole.y && px.y < hole.w) {
            vec2 go = vec2(dot(ray, T), -ray.y) / max(.02 * away, -dot(ray, N)) * deep * metre, hit = px + go;
            pane = 1.; if (hit.x < hole.x || hit.x > hole.z || hit.y < hole.y || hit.y > hole.w) { reveal = 1.; pane = 0.; hit = clamp(hit, hole.xy, hole.zw); }
            spot += (hit - px) / vec2(sheet.x, -sheet.y);
            float face = dot(sunAt, N); vec2 out2 = hit + vec2(dot(sunAt, T), -sunAt.y) / max(face, .05) * deep * metre;
            vec2 e = max(hole.xy - out2, out2 - hole.zw); float lit = 1. - smoothstep(-2., 3., max(e.x, e.y)); shadeIn = mix(1., mix(.5, 1., lit), step(.0, face) * smoothstep(110., 60., away));
            shadeIn *= mix(1., .72 + .28 * smoothstep(0., 26., hit.y - hole.y), pane);
          }${sill ? ` else { // the sill's shadow on the wall below
            float face = dot(sunAt, N), under = (px.y - hole.w) / metre.y - .045, z = under * face / sunAt.y; float over = px.x - 128. + z * dot(sunAt, T) / max(face, .05) * metre.x;
            shadeIn = 1. - .5 * step(0., under) * step(.1, face) * smoothstep(110., 60., away) * smoothstep(.09, .075, z) * smoothstep(wide + 7., wide + 4., abs(over));
          }` : ''}
        }
        vec4 sampledDiffuseColor = textureGrad(map, spot, gx, gy); if (${plainOnly ? `pane + reveal < .5 && ${plainOnly}` : 'beyond'}) sampledDiffuseColor = vec4(.89, .89, .89, 1.); if (reveal > .5) sampledDiffuseColor = vec4(.78, .77, .74, 1.); diffuseColor *= sampledDiffuseColor; diffuseColor.rgb *= shadeIn;
        { vec3 N = normalize(wallN + 1e-6), T = normalize(vec3(N.z, 0., -N.x) + 1e-6); onWall = vec2(dot(wallP, T), wallP.y) / ${across};${depth ? `
          vec3 ray = wallP - cameraPosition; float away = length(ray), much = smoothstep(${FAR}., ${NEAR_}., away), level = deepSize(depth, dFdx(onWall), dFdy(onWall)); if (pane + reveal < .5) {
            if (deepReach > .5 && much > 0.) { float face = dot(sunAt, N); onWall = sink(depth, onWall, vec2(dot(ray, T), ray.y) / max(-dot(ray, N), .22 * away) * ${DEEP.brick} / ${across} * much, vec2(dot(sunAt, T), sunAt.y) / max(face, .25) * ${DEEP.brick} / ${across}, level, much); }
            if (${plainOnly ?? 'true'}) deepOpen = textureLod(depth, onWall, level).r; else deepSun = 1.; }` : ''} }
        if (pane + reveal < .5 && ${plainOnly ?? 'true'}) diffuseColor.rgb *= texture2D(skin, onWall).rgb / ${mean};
        drips = exp(min(0., ${bottom}. - px.y) / 40.) * step(${bottom}. + 4., px.y) * smoothstep(wide + 18., wide + 2., abs(px.x - 128.)) * mix(.45, 1., smoothstep(.55, .95, abs(px.x - 128.) / wide)); // where rain runs off the sill, most at its ends`)
      .replace('#include <color_fragment>', `diffuseColor.rgb *= mix(vColor.rgb, vec3(.93), max(pane, ${plainOnly ? `1. - float(${plainOnly})` : '0.'}));${sill ? '' : ` if (pane + reveal < .5 && !(${plainOnly ?? 'true'})) diffuseColor.rgb *= dot(vColor.rgb, vec3(.3, .6, .1)) > .5 ? vec3(.64, .61, .59) : vec3(1.2, 1.28, 1.5); // stone or white (dressed in houses.js)`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (mood.x > 0. && pane > .5 && sampledDiffuseColor.r < .97) { // light in the room; curtains and blinds in the drawing glow evenly, bare glass shows the lamp under the ceiling
          float cloth = smoothstep(.12, .5, sampledDiffuseColor.r); vec3 lamp = lampOf(windowAt); float lit = ${rows === 1 && cols === 4 ? '1.' : 'litHome(windowAt)'};
          totalEmissiveRadiance += mood.x * lit * lamp * mix(.42 + .5 * exp(-3. * dot(inWindow - vec2(0., .15), inWindow - vec2(0., .15))), .85 * dot(sampledDiffuseColor.rgb, vec3(.4)), cloth) * smoothstep(0., .08, shadeIn); diffuseColor.rgb *= .4;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * textureGrad(roughnessMap, spot, gx, gy).g; if (reveal > .5) roughnessFactor = .9;')
      .replace('#include <normal_fragment_maps>', '{ float h = textureGrad(bumpMap, whole, gx, gy).x; if (!beyond) normal = perturbNormalArb(-vViewPosition, normal, bumpScale / ' + FINE() + ' * vec2(textureGrad(bumpMap, whole + gx, gx, gy).x - h, textureGrad(bumpMap, whole + gy, gx, gy).x - h), faceDirection); }' + (relief ? `
        if (pane + reveal < .5 && dot(wallN, wallN) > .25 && ${plainOnly ?? 'true'}) { vec3 N = normalize(wallN), T = normalize(vec3(N.z, 0., -N.x)), r = vec3(texture2D(relief, onWall).xy * 2. - 1., 0.); r.z = sqrt(max(0., 1. - dot(r.xy, r.xy))); normal = normalize((viewMatrix * vec4(1.5 * (T * r.x + vec3(0., r.y, 0.)) + N * r.z, 0.)).xyz); }` : ''));
  };
  return m;
};

// The drawn windows beside the front door in its picture leave their place free where one is built from parts (windows.js).
const giving = (m) => {
  m.customProgramCacheKey = () => 'giving';
  m.onBeforeCompile = (s) => { s.uniforms.built = NEAR;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 standsAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nstandsAt = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 standsAt; uniform float built;').replace('#include <map_fragment>', 'if (vMapUv.x > .25 && length(standsAt - cameraPosition) < built) discard;\n#include <map_fragment>').replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vec3(1.), vColor.rgb, smoothstep(.6, .85, sampledDiffuseColor.r)); // the frame has a colour, the glass has not')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (mood.x > 0. && vMapUv.x > .25 && sampledDiffuseColor.b > sampledDiffuseColor.r * 1.08) { vec3 at_ = floor(standsAt / vec3(1.4, 2.8, 1.4) + .5) * vec3(1.4, 2.8, 1.4); totalEmissiveRadiance += mood.x * litHome(at_) * lampOf(at_) * .6; }`); };
  return m;
};

// How many metres one scanned picture covers. Bricks: 14 courses of 83 mm (German normal format). Slates on walls: 14 by 19 cm; on roofs 19 by 27 cm. Tiles: 12 by 8 of 22 by 32 cm.
const BRICKS = 1.17, SLATES = 5;

export function buildings(anisotropy, scans) {
  const { picture, scan, make, std, tint } = maker(anisotropy, scans, 1);
  const grain = (g, much, size = 1) => { const { width: w, height: h } = g.canvas, d = g.getImageData(0, 0, w, h), p = d.data; let a = much * 7919; for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; const v = (((t ^ t >>> 14) >>> 0) / 2 ** 32 - .5) * much; for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) for (let k = 0; k < 3; k++) p[((y + j) * w + x + i) * 4 + k] += v; } g.putImageData(d, 0, 0); }; // like speckle, without the stripes that its row of chance leaves on large even walls
  const stucco = make((() => { const map = sheet(512, 512, '#f4f4f4'), bumpMap = sheet(512, 512, grey(128)); clouds(map, ['225,223,218', '255,255,255'], 16, 60, 200, .16); grain(map, 9); grain(bumpMap, 80, 2); grain(bumpMap, 50); return { map, bumpMap }; })()); // smooth render, two metres of it
  const PLASTERED = { skin: stucco.map, relief: picture('plaster-n'), across: '2.', mean: '.843' }, render = (repeat) => { const at = (t) => { const c = t.clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; }; return { map: at(stucco.map), normalMap: picture('plaster-n', repeat), normalScale: new THREE.Vector2(1.5, 1.5) }; };
  return {
    oldhome: recessed(std(make(homes('old')), { ...tint, bumpScale: 4 }), { rows: 2, need: [1.6, 2.9], raise: .1, half: '50.', top: 46, bottom: 204, back: .2, ...PLASTERED, plainOnly: '(abs(px.x - 128.) > (px.y < 31. ? 74. : px.y > 207. ? 72. : 66.) || px.y < 16. || px.y > 220.) && (px.y < 240. || px.y > 252.)', bandless: 236, sill: false }),
    newhome: recessed(std(make(homes('new')), { ...tint, bumpScale: 3 }), { rows: 2, need: [2.05, 2.55], raise: .02, half: 'mod(cellAt.x, 2.) == 0. ? 92. : 56.', top: 42, bottom: 238, back: .22, ...PLASTERED }),
    home: recessed(std(make(homes()), { ...tint, bumpScale: 3 }), { rows: 2, need: [1.9, 2.5], raise: .1, half: 'cellAt.x == 2. ? 75. : 59.', top: 62, bottom: 194, back: .17, ...PLASTERED }),
    widehome: recessed(std(make(homes('wide')), { ...tint, bumpScale: 3 }), { rows: 2, need: [2.5, 2.5], raise: .1, half: 'mod(cellAt.x, 2.) == 0. ? 110. : cellAt.x == 1. ? 59. : 44.', top: 62, bottom: 190, back: .15, ...PLASTERED }),
    blocks: std(make(blocks()), { ...tint, roughness: .3, bumpScale: 4, envMapIntensity: 1.3 }),
    brickhome: recessed(std(make(homes()), { ...tint, bumpScale: 3 }), { rows: 2, need: [1.9, 2.5], raise: .1, half: 'cellAt.x == 2. ? 75. : 59.', top: 62, bottom: 194, back: .12, skin: picture('brick'), relief: picture('brick-n'), depth: picture('brick-d'), across: BRICKS.toFixed(2), mean: '.62' }),
    brickwall: std(scan('brick', 5 / BRICKS, 1.5), { ...tint, roughness: .92, color: new THREE.Color().setScalar(1.45) }),
    slatehome: recessed(std(make((() => { const set = homes(); paintShutters(set); return set; })()), { ...tint, bumpScale: 3 }), { rows: 2, need: [2.3, 2.5], raise: .1, half: 'cellAt.x == 2. ? 75. : 59.', top: 62, bottom: 194, back: .1, skin: picture('slates'), relief: picture('slates-n'), across: SLATES.toFixed(2), mean: '.62', plainOnly: '(abs(px.x - 128.) > wide + (wide < 60. ? 50. : 12.) || px.y < 60. - (abs(px.x - 128.) < wide + 12. ? 16. : 0.) || px.y > 212.)' }),
    slatewall: std(scan('slates', 5 / SLATES, 1.5), { ...tint, roughness: .72, color: new THREE.Color().setScalar(1.45) }),
    shop: recessed(std(make(shops()), { ...tint, bumpScale: 3 }), { rows: 1, need: [2.6, 2.9], sill: false, half: '114.', top: 78, bottom: 256, back: .3, ...PLASTERED }),
    hall: recessed(std(make(halls()), { ...tint, bumpScale: 3 }), { cols: 1, rows: 1, metre: 'vec2(256. / 6., 256. / 5.5)', need: [4.9, 4.6], half: '97.', top: 52, bottom: 147, back: .15, skin: picture('brick'), relief: picture('brick-n'), depth: picture('brick-d'), across: BRICKS.toFixed(2), mean: '.62', plainOnly: '(abs(px.x - 128.) > 100. || px.y < 48. || px.y > 153.)' }),
    glazing: glazing(),
    church: std(make(church()), { ...tint, bumpScale: 5 }),
    plain: std(render(2.5), tint),
    door: giving(std(make(door()), { ...tint, bumpScale: 3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })),
    tiles: std(scan('tiles', 1.31, 1.3), { ...tint, roughness: .86, side: THREE.DoubleSide, defines: { STANDARD: '', TILED: '' } }), // TILED: 12 by 8 of them in the picture, every other row half a tile on (weather.js)
    slates: std(scan('slates', 3.4 / 7, 1.2), { ...tint, roughness: .74, side: THREE.DoubleSide }),
    gravel: std(scan('gravel', 3), tint),
    stone: std(scan('stone', 1.6, 1.3), { ...tint, side: THREE.DoubleSide }),
    band: std(make(banded()), { ...tint, bumpScale: 2, side: THREE.DoubleSide }),
    panel: std(make(panels()), { ...tint, bumpScale: 2, roughness: .55, side: THREE.DoubleSide }),
    panel: std({}, { vertexColors: true, roughness: .2, envMapIntensity: .7 }), // solar panels
    render: std(render(2), { ...tint, side: THREE.DoubleSide }),
    openings: glazed(std(make(openings(), [1, 1], true), { ...tint, alphaTest: .5, roughness: .45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), 'sampledDiffuseColor.r < .2 && sampledDiffuseColor.b > sampledDiffuseColor.r * 1.35 && sampledDiffuseColor.g < sampledDiffuseColor.b'),
  };
}
