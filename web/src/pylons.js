// The power line through Hand: a steel lattice for every pylon in the survey, and cables that sag between them.
import * as THREE from 'three';
import { SEA } from './pieces.js';

const ARMS = [[.62, 5.2], [.76, 7], [.9, 4.6]]; // how high up, and how far out
export function pylons(world, lines) {
  const pos = [], index = [], cable = [], group = new THREE.Group(), dir = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  const bar = (p, q, r) => { // a square rod from p to q
    a.set(...p); b.set(...q); dir.subVectors(b, a).normalize(); side.set(0, 1, 0).cross(dir); if (side.lengthSq() < .01) side.set(1, 0, 0); side.normalize().multiplyScalar(r); up.crossVectors(dir, side); const n = pos.length / 3;
    for (const e of [a, b]) for (const [s, u] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) pos.push(e.x + side.x * s + up.x * u, e.y + side.y * s + up.y * u, e.z + side.z * s + up.z * u);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; index.push(n + i, n + 4 + i, n + j, n + j, n + 4 + i, n + 4 + j); }
  };
  for (const line of lines) {
    const ends = line.map(([x, z, base, h], i) => {
      const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, along = [(q[0] - p[0]) / d, (q[1] - p[1]) / d], out = d > 1 ? [-along[1], along[0]] : [1, 0], foot = base - SEA;
      const at = (s, t, y) => [x + out[0] * s + along[0] * t, foot + y, z + out[1] * s + along[1] * t], wide = (y) => 2.3 * (1 - y / h) ** 1.4 + .32, LEGS = [[1, 1], [-1, 1], [-1, -1], [1, -1]], levels = [0]; while (levels.at(-1) < h - 1.2) levels.push(Math.min(h, levels.at(-1) + Math.max(1.6, wide(levels.at(-1)) * 2.1)));
      for (let k = 0; k + 1 < levels.length; k++) { const y = levels[k], Y = levels[k + 1], w = wide(y), W = wide(Y); LEGS.forEach(([s, t], i) => { const [S, T] = LEGS[(i + 1) % 4]; bar(at(s * w, t * w, y), at(s * W, t * W, Y), .07); bar(at(s * w, t * w, y), at(S * W, T * W, Y), .035); bar(at(S * w, T * w, y), at(s * W, t * W, Y), .035); }); }
      for (const [f, reach] of ARMS) for (const s of [-1, 1]) { const y = h * f; for (const t of [-1, 1]) { bar(at(s * wide(y), t * wide(y), y), at(s * reach, 0, y), .05); bar(at(s * wide(y), t * wide(y), y + 1.1), at(s * reach, 0, y), .04); } bar(at(s * reach, 0, y), at(s * reach, 0, y - 1.3), .06); }
      for (const [s, t] of LEGS) world.trunk(x + out[0] * s * 2.6 + along[0] * t * 2.6, z + out[1] * s * 2.6 + along[1] * t * 2.6, .3);
      return [...ARMS.flatMap(([f, reach]) => [-1, 1].map((s) => at(s * reach, 0, h * f - 1.3))), at(0, 0, h)];
    });
    for (let i = 0; i + 1 < ends.length; i++) ends[i].forEach((p, k) => { const q = ends[i + 1][k], sag = k === 6 ? 3 : 5, N = 14; for (let n = 0; n < N; n++) for (const t of [n / N, (n + 1) / N]) cable.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  const steel = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8b9492', roughness: .6, metalness: .3 })); steel.castShadow = true;
  const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(cable, 3));
  group.add(steel, new THREE.LineSegments(c, new THREE.LineBasicMaterial({ color: '#3b4042', transparent: true, opacity: .75 }))); return group;
}
