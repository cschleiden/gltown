// The city beyond the tiles that are loaded: its ground from the map, and a plain block with a roof for every house. The houses and a sharp picture of the ground
// come in squares of 1 km (world.js calls add and remove); further away than those there is only the ground of the whole city with a coarse picture.
import * as THREE from 'three';
import { SEA } from './pieces.js';
import { marked, marks } from './marks.js';
import { press } from './press.js';
import { release } from './thrift.js';

const WALLS = ['#e9e4d8', '#ddd6c6', '#efece4', '#d8cdb8', '#c9a58c', '#e4dccb'], ROOFS = ['#57504c', '#6a4b40', '#4a4c51', '#74523f'];

// In the evening the far houses have lit windows too: a pattern on their walls, three metres a window.
const lived = (m) => {
  m.customProgramCacheKey = () => 'lived';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 stands, faces;').replace('#include <begin_vertex>', '#include <begin_vertex>\nstands = position; faces = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 stands, faces;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (mood.x > 0. && abs(faces.y) < .2 && dot(faces, faces) > .5) { vec2 p = vec2(dot(stands, normalize(vec3(faces.z, 0., -faces.x))) / 3., stands.y / 2.85), q = fract(p) - .5, w = fwidth(p); vec3 at_ = vec3(floor(p.x) * 2.9 + faces.x * 5., floor(p.y) * 2.85, faces.z * 7. + floor(p.x) * .7); float in_ = smoothstep(.2 + w.x, .2 - w.x * .5, abs(q.x)) * smoothstep(.25 + w.y, .25 - w.y * .5, abs(q.y)); totalEmissiveRadiance += mood.x * litHome(at_) * lampOf(at_) * in_ * .6; }`);
  };
  return m;
};

export function backdrop(world) {
  const { tile: S, off, coarse, tiles } = world.city, n = S / coarse + 1, group = new THREE.Group(), keys = Object.keys(tiles), W = world.x1 - world.x0, H = world.z1 - world.z0;
  const picture = (image, how) => press(Object.assign(new THREE.Texture(image), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: world.anisotropy, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true }), how);
  const land = (k, X, Z, W, H) => { // slightly lower than the real ground, with a skirt that hides the step to it
    const [i, j] = k.split('_').map(Number), x0 = i * S, z0 = j * S + off, pos = [], uv = [], index = [], at = (a, b) => [Math.min(n - 1, Math.max(0, a - 1)), Math.min(n - 1, Math.max(0, b - 1))], m = n + 2;
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) { const [p, q] = at(a, b), rim = !a || !b || a === m - 1 || b === m - 1, x = x0 + p * coarse, z = z0 + q * coarse; pos.push(x, tiles[k].dm[q * n + p] / 10 - SEA - (rim ? 6 : .15), z); uv.push((x - X) / W, (z - Z) / H); if (a < m - 1 && b < m - 1) { const v = b * m + a; index.push(v, v + m, v + 1, v + 1, v + m, v + m + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
  };
  const A = new THREE.Color(), B = new THREE.Color(), GLASS = new THREE.Color('#6f7a83');
  const houses = (l, k) => {
    const pos = [], nor = [], col = [];
    // dull: less than 1 for walls without windows, told by a shorter normal
    const face = (P, c, dull = 1) => { const [a, b, d] = P, u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = Math.hypot(...N) || 1; for (const i of P.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { pos.push(...P[i]); nor.push(...N.map((v) => v / s * dull)); col.push(c.r, c.g, c.b); } };
    for (let i = 0; i < l.length; i += 9) {
      const [x, z, L, D, a, base, eave, top, roof] = l.slice(i, i + 9); if (marked(x / 10, z / 10)) continue; const c = Math.cos(a / 100), s = Math.sin(a / 100), r = (v) => { const q = Math.sin(i * 12.9 + v * 78.2 + x) * 43758.5; return q - Math.floor(q); };
      A.set(top > 300 ? '#e4e1da' : WALLS[Math.floor(r(1) * WALLS.length)]); if (roof) B.setHex(roof); else B.set(ROOFS[Math.floor(r(2) * ROOFS.length)]); 
      const y0 = base / 10 - SEA - .5, y1 = (base + eave) / 10 - SEA, y2 = (base + top) / 10 - SEA, p = (u, v, y) => [x / 10 + (c * u * L - s * v * D) / 20, y, z / 10 + (s * u * L + c * v * D) / 20], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      q.forEach((e, k) => { const f = q[(k + 1) % 4]; face([p(...f, y0), p(...e, y0), p(...e, y1), p(...f, y1)], A, Math.min(L, D) < 80 && top > 150 || Math.min(L, D) < 35 ? .5 : 1); }); // chimneys, masts and sheds
      if (top > 200 && Math.min(L, D) >= 80) for (let y = y0 + 1.8, o = 1 + 3 / L; y < y1 - 2; y += 2.85) for (const [e, f] of [[[-.85, -1], [.85, -1]], [[1, -.8], [1, .8]], [[.85, 1], [-.85, 1]], [[-1, .8], [-1, -.8]]]) { const g = (q, h) => p(q[0] * o, q[1] * (1 + 3 / D), h); face([g(f, y), g(e, y), g(e, y + 1.2), g(f, y + 1.2)], GLASS); } // highrises are seen from afar: their rows of windows
      if (top - eave < 5) face([p(-1, 1, y1), p(1, 1, y1), p(1, -1, y1), p(-1, -1, y1)], B);
      else { face([p(-1, 1, y1), p(1, 1, y1), p(1, 0, y2), p(-1, 0, y2)], B); face([p(1, -1, y1), p(-1, -1, y1), p(-1, 0, y2), p(1, 0, y2)], B); face([p(1, 1, y1), p(1, -1, y1), p(1, 0, y2)], A); face([p(-1, -1, y1), p(-1, 1, y1), p(-1, 0, y2)], A); }
    }
    const [i, j] = k.split('_').map(Number); marks(i * S, j * S + off, i * S + S, j * S + off + S, face);
    const g = new THREE.BufferGeometry(); if (!pos.length) for (let i = 0; i < 9; i++) { pos.push(0); nor.push(0); col.push(0); } for (const [name, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); return g;
  };
  const batch = (list, mat) => { const o = new THREE.BatchedMesh(list.length, list.reduce((s, g) => s + g.attributes.position.count, 0), list.reduce((s, g) => s + (g.index?.count ?? 0), 0), mat); o.sortObjects = false; o.receiveShadow = true; for (const g of list) { o.addInstance(o.addGeometry(g)); g.dispose(); } group.add(o); return o; };
  const plain = lived(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })), squares = new Map(), built = new Set(), whole = batch(keys.map((k) => land(k, world.x0, world.z0, W, H)), new THREE.MeshStandardMaterial({ map: picture(world.sheet), roughness: 1 })), place = new Map(keys.map((k, i) => [k, i])); whole.frustumCulled = false;
  const settle = (k) => { const s = squares.get(world.squareOf(k)), i = s?.keys.indexOf(k); whole.setVisibleAt(place.get(k), !s && !built.has(k)); if (s) for (const o of s.all) o.setVisibleAt(i, !built.has(k)); };
  return {
    group, show(key, yes) { if (yes) built.delete(key); else built.add(key); settle(key); },
    *add(key, data, image) { // step by step, so that no picture has to wait long
      const [i, j] = key.split('_').map(Number), own = Object.keys(data), side = S * world.city.square, grounds = [], blocks = []; for (const k of own) { grounds.push(land(k, i * side, j * side + off, side, side)); blocks.push(houses(data[k].blocks, k)); yield; }
      const ground = new THREE.MeshStandardMaterial({ map: picture(image, { own: true }), roughness: 1 }), s = { keys: own, all: [batch(grounds, ground), batch(blocks, plain)], ground }; if (ground.map.isExternalTexture) image.close(); for (const o of s.all) { o.computeBoundingSphere(); release(o); } squares.set(key, s); own.forEach(settle); yield;
    },
    remove(key) { const s = squares.get(key); if (!s) return; squares.delete(key); for (const o of s.all) { group.remove(o); o.dispose(); } s.ground.map.dispose(); s.ground.dispose(); s.keys.forEach(settle); },
  };
}
