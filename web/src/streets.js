// Everything flat: the ground itself, lawns, paving, water, streets, paths and rails.
import * as THREE from 'three';
import { mesh, SEA } from './pieces.js';

export function ground(world, anisotropy) {
  ['grass', 'town', 'water', 'parking', 'square', 'bed', 'walk', 'path', 'zone', 'band_', 'street', 'line', 'steel'].forEach((n, i) => Object.assign(world.mats[n], { polygonOffset: true, polygonOffsetFactor: -.5 * i - .5, polygonOffsetUnits: -6 * i - 6 })); // which one shows where two lie together
  const c = document.createElement('canvas'); c.width = world.image.width; c.height = world.image.height;
  c.getContext('2d').drawImage(world.image, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1 }), noise = world.mats.noise;
  material.onBeforeCompile = (p) => { // the picture is coarse close up: ragged edges and fine grain hide it
    p.uniforms.grain = { value: noise }; p.uniforms.lawn = { value: world.mats.grass.map }; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position.xz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 at; uniform sampler2D grain, lawn;').replace('#include <map_fragment>', `vec3 g1 = texture2D(grain, at / 5.).rgb, g2 = texture2D(grain, at / 61.).rgb; vec2 off = (texture2D(grain, at / 2.3).rg - texture2D(grain, at.yx / 3.1).rg) * vec2(${(2.4 / 3000).toFixed(6)}, ${(2.4 / 2300).toFixed(6)});
      diffuseColor *= texture2D(map, vMapUv + off); float green = smoothstep(1.02, 1.12, diffuseColor.g / diffuseColor.r); vec3 blades = texture2D(lawn, at / 3.7).rgb * 4.6; diffuseColor.rgb *= mix(.62 + .3 * g1, blades * vec3(.98, .72, 1.9) , green * .75) * (.72 + .36 * g2);`);
  };
  const { x0, z0, step, cols, rows, cm } = world.t, N = 50; // in squares, so that what is behind you is not drawn
  const at = (i, j) => cm[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))] / 100;
  for (let J = 0; J < rows - 1; J += N) for (let I = 0; I < cols - 1; I += N) {
    const w = Math.min(N, cols - 1 - I), d = Math.min(N, rows - 1 - J), pos = [], nor = [], uv = [], index = [];
    for (let j = J; j <= J + d; j++) for (let i = I; i <= I + w; i++) {
      const dx = (at(i - 1, j) - at(i + 1, j)) / 2 / step, dz = (at(i, j - 1) - at(i, j + 1)) / 2 / step, l = Math.hypot(dx, 1, dz);
      pos.push(x0 + i * step, at(i, j) - SEA, z0 + j * step); nor.push(dx / l, 1 / l, dz / l); uv.push(i / (cols - 1), 1 - j / (rows - 1));
      if (i < I + w && j < J + d) { const k = (j - J) * (w + 1) + i - I; index.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
    }
    const m = mesh(pos, nor, null, material, index);
    m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.receiveShadow = true; world.group.add(m);
  }
  world.picture = c;
}

export function areas(world, list) {
  const turn = (l, i) => (l[i + 3] - l[i + 1]) * (l[i + 4] - l[i]) - (l[i + 2] - l[i]) * (l[i + 5] - l[i + 1]) < 0; // all face up
  for (const [name, scale, lift] of [['grass', 7, .03], ['town', 2, .055], ['water', 1, .05], ['parking', 7, .06], ['square', 2.6, .07]]) {
    const p = [], n = [], u = []; for (let i = 0; i < list[name].length; i += 2) { const k = i % 6 && turn(list[name], i - i % 6) ? i - i % 6 + 6 - i % 6 : i, x = list[name][k] / 10, z = list[name][k + 1] / 10; p.push(x, world.height(x, z) + lift, z); n.push(0, 1, 0); u.push(x / scale, z / scale); }
    const m = mesh(p, n, null, world.mats[name]); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.receiveShadow = true; world.group.add(m);
  }
}

function ribbon(world, o, pts, width, lift, square) { // a strip laid on the ground, cut fine enough to follow it
  const cut = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5));
    for (let k = i ? 1 : 0; k <= n; k++) cut.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  const base = o.p.length / 3, last = cut.length - 1, across = width > 7 ? 5 : width > 4 ? 3 : 2;
  cut.forEach(([x, z], i) => {
    const a = cut[Math.max(0, i - 1)], b = cut[Math.min(last, i + 1)]; let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const e = Math.hypot(b[0] - x, b[1] - z) || 1, wide = i && i < last ? Math.min(1.5, 1 / Math.max(.1, Math.abs(((b[0] - x) * nz - (b[1] - z) * nx) / e))) : 1; // full width round a bend
    for (let s = 0; s < across; s++) { const w = (s / (across - 1) - .5) * width * wide, X = x + nx * w, Z = z + nz * w; o.p.push(X, world.height(X, Z) + lift, Z); }
    if (i < last) for (let s = 0; s < across - 1; s++) { const k = base + i * across + s; o.i.push(k, k + 1, k + across, k + 1, k + across + 1, k + across); }
  });
  for (const [x, z] of square ? [] : [cut[0], cut[last]]) { // round ends close the gaps at crossings
    const k = o.p.length / 3, N = 10; o.p.push(x, world.height(x, z) + lift, z);
    for (let s = 0; s < N; s++) { const a = s / N * Math.PI * 2, X = x + Math.cos(a) * width / 2, Z = z + Math.sin(a) * width / 2; o.p.push(X, world.height(X, Z) + lift, Z); o.i.push(k, k + 1 + (s + 1) % N, k + 1 + s); }
  }
}

function bands(world, o, pts, w) { // red strips in the paving, along both sides and across
  for (const off of [-w / 2, w / 2]) { const l = []; for (let i = 0; i < pts.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2), dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], d = Math.hypot(dx, dz) || 1; l.push(pts[i] - dz / d * off, pts[i + 1] + dx / d * off); } ribbon(world, o, l, .62, .125, true); }
  let next = 3; for (let i = 0; i + 3 < pts.length; i += 2) { const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l; for (; next < l; next += 7.5) { const x = ax + dx * next, z = az + dz * next, h = w / 2; ribbon(world, o, [x - dz * h, z + dx * h, x + dz * h, z - dx * h], .62, .125, true); } next -= l; }
}

function dashes(world, o, pts) { // the broken line down the middle of a main road
  let run = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), at = (d) => [ax + (bx - ax) * d / l, az + (bz - az) * d / l];
    for (let d = -run; d < l; d += 9) { const a = Math.max(0, d), b = Math.min(l, d + 3.5); if (b - a > .4) ribbon(world, o, [...at(a), ...at(b)], .16, .18, true); }
    run = (run + l) % 9;
  }
}

export function roads(world, { roads: list, rails }) {
  const band = { p: [], i: [] }, zone = { p: [], i: [] }, stair = { p: [], i: [] }, walk = { p: [], i: [] }, path = { p: [], i: [] }, tar = { p: [], i: [] }, bed = { p: [], i: [] }, steel = { p: [], i: [] }, paint = { p: [], i: [] };
  world.names = new Map();
  for (const r of list) {
    const [q, w, kind, name, side] = r, pts = q.map((v) => v / 10);
    if (side) ribbon(world, walk, pts, w + 3.4, .1); if (kind === 2) bands(world, band, pts, w);
    ribbon(world, [tar, path, zone, stair][kind], pts, w, [.13, .1, .11, .14][kind]);
    if (w > 6.5) dashes(world, paint, pts);
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = { ax: pts[i], az: pts[i + 1], bx: pts[i + 2], bz: pts[i + 3], w, kind, name };
      world.streets.add(s.ax, s.az, s.bx, s.bz, s);
      if (name) { const l = world.names.get(name) ?? []; l.push(s); world.names.set(name, l); }
    }
  }
  for (const q of rails) {
    const pts = q.map((v) => v / 10); ribbon(world, bed, pts, 3.2, .1);
    for (const off of [-.72, .72]) {
      const o = []; for (let i = 0; i < pts.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2), dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], l = Math.hypot(dx, dz) || 1; o.push(pts[i] - dz / l * off, pts[i + 1] + dx / l * off); }
      ribbon(world, steel, o, .16, .22);
    }
  }
  for (const [o, name, scale] of [[walk, 'walk', 3.2], [path, 'path', 5], [bed, 'bed', 4], [zone, 'zone', 2], [band, 'band_', 1.6], [stair, 'walk', 1.6], [tar, 'street', 8], [steel, 'steel', 1], [paint, 'line', 1]]) {
    const n = [], u = []; for (let i = 0; i < o.p.length; i += 3) { n.push(0, 1, 0); u.push(o.p[i] / scale, o.p[i + 2] / scale); }
    const m = mesh(o.p, n, null, world.mats[name], o.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.receiveShadow = true; world.group.add(m);
  }
}
