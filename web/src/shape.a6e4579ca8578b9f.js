// Collects faces, each with its colour, and makes one mesh of them.
import * as THREE from 'three';

export class Shape { // collects faces, each with its colour
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.tone = new THREE.Color(); }
  quad(a, b, c, d, hex = '#ffffff', uv) { // corners against the clock, seen from outside; hex: one colour, or one for each corner
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; const each = Array.isArray(hex); if (!each) this.tone.set(hex); const P = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...P[i]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(...(uv?.[i] ?? [P[i][0] / 3.2, P[i][2] / 3.2])); if (each) this.tone.set(hex[i]); this.c.push(this.tone.r, this.tone.g, this.tone.b); }
  }
  up(a, b, c, d, hex, uv) { ((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) < 0) ? this.quad(a, b, c, d, hex, uv) : this.quad(d, c, b, a, Array.isArray(hex) ? [...hex].reverse() : hex, uv && [...uv].reverse()); } // whichever way round, it faces the sky
  bar(a, b, r, hex, n = 4) { // a rod with n sides
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A).normalize(), s = new THREE.Vector3(0, 1, 0).cross(D); if (s.lengthSq() < .01) s.set(1, 0, 0); s.normalize(); const t = new THREE.Vector3().crossVectors(D, s), at = (p, i) => { const q = (i + .5) / n * Math.PI * 2, x = Math.cos(q) * r * 1.2, y = Math.sin(q) * r * 1.2; return [p[0] + s.x * x + t.x * y, p[1] + s.y * x + t.y * y, p[2] + s.z * x + t.z * y]; };
    for (let i = 0; i < n; i++) this.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), hex);
  }
  box(at, x0, x1, y0, y1, z0, z1, hex) { // at(x, y, z) turns it into place
    const q = (l, h = hex) => this.quad(...l.map((c) => at(...c)), h);
    q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]); q([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]); q([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]); q([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]); q([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]); q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
  }
  geometry(colour) {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ...(colour ? [['color', this.c, 3]] : [])]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return g;
  }
  mesh(material, colour) {
    const o = new THREE.Mesh(this.geometry(colour), material); o.receiveShadow = true; return o;
  }
}
export const placed = (x, y, z, heading) => { const s = Math.sin(heading), k = Math.cos(heading); return (a, b, c) => [x + k * a + s * c, y + b, z - s * a + k * c]; }; // a to the left of where it looks, c ahead
