// Builds one mesh out of many small parts, each corner with its colour, its place in a picture and its finish. Used for the buses (busbody.js, businside.js).
import * as THREE from 'three';

const TONE = new THREE.Color(), V = new THREE.Vector3();
export const GLOWS = 2; // added to `metal`: the part shines by itself
export const tone = (hex, rough = .6, metal = 0) => ({ hex, rough, metal });

export class Mould {
  constructor(white) { Object.assign(this, { white, p: [], u: [], c: [], f: [], i: [], turn: null }); } // white: where the picture is white, for plain colours
  corner(p, t, uv = this.white) { V.set(...p); if (this.turn) V.applyMatrix4(this.turn); this.p.push(V.x, V.y, V.z); this.u.push(...uv); TONE.set(t.hex); this.c.push(TONE.r, TONE.g, TONE.b); this.f.push(t.rough, t.metal); return this.p.length / 3 - 1; }
  at(m, what) { const was = this.turn; this.turn = was ? was.clone().multiply(m) : m; what(); this.turn = was; return this; } // everything in what() is moved and turned by m
  quad(a, b, c, d, t, uv) { const n = [a, b, c, d].map((p, k) => this.corner(p, t, uv?.[k])); this.i.push(n[0], n[1], n[2], n[0], n[2], n[3]); }
  sheet(rows, t, { flip = false, skip, uv } = {}) { // a smooth surface over rows of points
    const n = rows[0].length, b = this.p.length / 3; rows.forEach((r, j) => r.forEach((p, k) => this.corner(p, t, uv?.(j, k))));
    for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k + 1 < n; k++) { if (skip?.(j, k)) continue; const q = b + j * n + k; this.i.push(...(flip ? [q, q + n, q + 1, q + 1, q + n, q + n + 1] : [q, q + 1, q + n, q + 1, q + n + 1, q + n])); }
  }
  box(x0, x1, y0, y1, z0, z1, t) { const q = (...l) => this.quad(...l, t); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); }
  add(geometry, t) { const { position: q } = geometry.attributes, b = this.p.length / 3; for (let k = 0; k < q.count; k++) this.corner([q.getX(k), q.getY(k), q.getZ(k)], t); const n = geometry.index; for (let k = 0; k < (n ? n.count : q.count); k++) this.i.push(b + (n ? n.getX(k) : k)); }
  tube(points, r, t, sides = 7) { // a bent pipe
    const l = points.map((p) => new THREE.Vector3(...p)), D = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), rows = l.map((p, k) => {
      D.subVectors(l[Math.min(k + 1, l.length - 1)], l[Math.max(k - 1, 0)]).normalize(); if (!k) A.set(Math.abs(D.x) < .9 ? 1 : 0, 0, Math.abs(D.x) < .9 ? 0 : 1); A.addScaledVector(D, -A.dot(D)).normalize(); B.crossVectors(D, A);
      return Array.from({ length: sides + 1 }, (_, i) => { const a = i / sides * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; return [p.x + A.x * c + B.x * s, p.y + A.y * c + B.y * s, p.z + A.z * c + B.z * s]; }); }); this.sheet(rows, t);
  }
  bend(points, r, t, steps = 12, sides = 7) { this.tube(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', .4).getPoints(steps).map((p) => p.toArray()), r, t, sides); }
  slab(w, h, d, t, { r = .05, face, uv, steps = 3 } = {}) { // a plate with round corners, its middle at 0; face: the colour of its front (z = d / 2), uv(x, y): the picture on it, x and y from 0 to 1
    const ring = []; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= steps; k++) { const q = (a + k / steps) * Math.PI / 2; ring.push([sx * (w / 2 - r) + Math.cos(q) * r, sy * (h / 2 - r) + Math.sin(q) * r]); }
    for (const [z, way] of [[d / 2, 1], [-d / 2, -1]]) { const f = way > 0 ? face ?? t : t, n = ring.map(([x, y]) => this.corner([x, y, z], f, way > 0 && uv ? uv(x / w + .5, y / h + .5) : undefined)); for (let k = 1; k + 1 < n.length; k++) this.i.push(...(way > 0 ? [n[0], n[k], n[k + 1]] : [n[0], n[k + 1], n[k]])); }
    const loop = [...ring, ring[0]]; this.sheet([-d / 2, d / 2].map((z) => loop.map(([x, y]) => [x, y, z])), t);
  }
  done() { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['uv', this.u, 2], ['color', this.c, 3], ['fin', this.f, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}

// The material for such meshes. inside: how much of the sky's light gets in (1 outdoors); looks: how many versions lie below each other in the picture, chosen for each instance by `look`
export function finished(map, { inside = 1, looks = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true }); m.customProgramCacheKey = () => `finished ${inside} ${looks}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 fin; varying vec2 vFin; ${looks > 1 ? 'attribute float look;' : ''}`).replace('#include <uv_vertex>', `#include <uv_vertex>\nvFin = fin; ${looks > 1 ? `vMapUv.y -= look / ${looks}.;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFin;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y > 1.5 ? 0. : vFin.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vFin.y > 1.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;').replace('#include <aomap_fragment>', inside < 1 ? `reflectedLight.indirectDiffuse *= ${inside.toFixed(2)}; reflectedLight.indirectSpecular *= ${(inside * .5).toFixed(2)}; totalEmissiveRadiance += diffuseColor.rgb * (.1 + mood.x * .4); // with its lamps on in the evening\n` : '#include <aomap_fragment>');
  }; return m;
}
