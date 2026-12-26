// Garage doors. Where they are and which way they face comes from tools/world/garages.py; what they look like is made up, one look per row of garages.
import * as THREE from 'three';
import { fit } from './thrift.js';
import { press } from './press.js';
import { SEA } from './pieces.js';

const LOOKS = [ // picture, colour of the door; common ones are listed more than once
  [0, '#f1f0ea'], [0, '#e9e6dc'], [0, '#c9ccca'], [0, '#7b5a44'], [0, '#5f7466'], [0, '#8f9da6'], [1, '#f3f3f0'], [1, '#f3f3f0'], [1, '#5b6166'], [1, '#8a5f3f'], [2, '#f0efe9'], [2, '#e2ded2'], [3, '#8a6242'], [3, '#6d7f70'],
], HIGH = 2.12, ON = .1; // height of a door, and of the paving over the ground

function picture() { // four doors side by side: ribbed up-and-over, sections, coffers, two wooden leaves
  const [map, bump] = ['#ffffff', '#a0a0a0'].map((f) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, 1024, 256); return g; });
  const groove = (x, y, w, h, dark = .3) => { map.fillStyle = `rgba(30,28,25,${dark})`; map.fillRect(x, y, w, h); bump.fillStyle = '#303030'; bump.fillRect(x, y, w, h); };
  const handle = (x, y) => { map.fillStyle = '#4a4a48'; map.fillRect(x - 11, y, 22, 5); bump.fillStyle = '#ffffff'; bump.fillRect(x - 11, y, 22, 5); };
  for (let x = 12; x < 250; x += 11) groove(x, 6, 3, 244, .2); handle(128, 128);
  for (let y = 0; y < 256; y += 51) groove(256, y, 256, 4, .42); for (let y = 25; y < 256; y += 51) groove(256, y, 256, 2, .18); handle(384, 226);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = 512 + 9 + x * 61, Y = 8 + y * 61; for (const e of [[X, Y, 54, 3], [X, Y + 48, 54, 3], [X, Y, 3, 48], [X + 51, Y, 3, 48]]) groove(...e, .24); if (!x && y) groove(512, y * 61 + 2, 256, 2, .3); } handle(640, 226);
  for (let x = 768; x < 1024; x += 16) groove(x, 0, 2, 256, .35); groove(893, 0, 6, 256, .7); for (const y of [40, 200]) for (const x of [772, 904]) { map.fillStyle = 'rgba(40,36,32,.75)'; map.fillRect(x, y, 116, 6); bump.fillStyle = '#f0f0f0'; bump.fillRect(x, y, 116, 6); } handle(882, 128);
  const foot = map.createLinearGradient(0, 256, 0, 190); foot.addColorStop(0, 'rgba(90,78,60,.35)'); foot.addColorStop(1, 'rgba(90,78,60,0)'); map.fillStyle = foot; map.fillRect(0, 190, 1024, 66); // splashes from the ground
  const texture = (g, colorSpace = THREE.NoColorSpace) => press(Object.assign(new THREE.CanvasTexture(fit(g.canvas)), { anisotropy: 8, colorSpace })), m = texture(map, THREE.SRGBColorSpace);
  return { map: m, bumpMap: texture(bump) };
}

export function garages(world, list) {
  const group = new THREE.Group(), blocks = new Map(), door = new THREE.Color(), frame = new THREE.Color(), sill = new THREE.Color('#a09d96');
  for (let i = 0; i < list.length; i += 6) {
    const x = list[i] / 100, z = list[i + 1] / 100, a = list[i + 2] / 1000, half = list[i + 3] / 200, eave = list[i + 4] / 100 - SEA, [kind, colour] = LOOKS[list[i + 5] % LOOKS.length];
    const nx = Math.sin(a), nz = Math.cos(a), at = (s, y, out) => [x + nz * s + nx * out, y, z - nx * s + nz * out];
    const ends = [-half, half].map((s) => { const p = at(s, 0, .3); return world.lie(p[0], p[2]) + ON; }), y0 = Math.max(...ends), foot = Math.min(...ends) - .1, y1 = Math.min(y0 + HIGH, eave - .16); if (y1 - y0 < 1.5) continue;
    const k = `${Math.floor(x / 250)},${Math.floor(z / 250)}`, o = blocks.get(k) ?? blocks.set(k, { p: [], n: [], u: [], c: [] }).get(k); door.set(colour); frame.set(kind === 3 ? '#d9d4c8' : '#c4c3be');
    const quad = (P, n, c, u0 = .002, u1 = .004, v0 = .97, v1 = .975) => { const U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; for (const j of [0, 1, 2, 0, 2, 3]) { o.p.push(...P[j]); o.n.push(...n); o.u.push(...U[j]); o.c.push(c.r, c.g, c.b); } };
    const front = [nx, 0, nz], right = [nz, 0, -nx], left = [-nz, 0, nx], W = .09, D = .08;
    quad([at(-half, y0, .015), at(half, y0, .015), at(half, y1, .015), at(-half, y1, .015)], front, door, kind / 4 + .001, kind / 4 + .249, 0, 1);
    if (y0 - foot > .12) quad([at(-half, foot, .012), at(half, foot, .012), at(half, y0, .012), at(-half, y0, .012)], front, sill); // the sill where the ground slopes along the wall
    for (const [s0, s1, inner] of [[-half - W, -half, right], [half, half + W, left]]) { // the frame stands out, so that the door lies back in it
      quad([at(s0, foot, D), at(s1, foot, D), at(s1, y1 + W, D), at(s0, y1 + W, D)], front, frame); const s = inner === right ? s1 : s0, t = inner === right ? s0 : s1, outer = inner === right ? left : right;
      const side = (q, n, turn) => quad(turn ? [at(q, foot, D), at(q, foot, 0), at(q, y1 + W, 0), at(q, y1 + W, D)] : [at(q, foot, 0), at(q, foot, D), at(q, y1 + W, D), at(q, y1 + W, 0)], n, frame); side(s, inner, inner === right); side(t, outer, inner !== right);
    }
    quad([at(-half, y1, D), at(half, y1, D), at(half, y1 + W, D), at(-half, y1 + W, D)], front, frame); quad([at(-half, y1, 0), at(half, y1, 0), at(half, y1, D), at(-half, y1, D)], [0, -1, 0], frame); quad([at(-half - W, y1 + W, D), at(half + W, y1 + W, D), at(half + W, y1 + W, 0), at(-half - W, y1 + W, 0)], [0, 1, 0], frame);
  }
  const material = world.mats.doors ??= new THREE.MeshStandardMaterial({ ...picture(), vertexColors: true, roughness: .62, bumpScale: 1.5, userData: { shared: true } });
  for (const o of blocks.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; g.computeBoundingSphere(); m.boundingSphere = g.boundingSphere; m.userData.far = 260; group.add(m);
  }
  return group;
}
