// Small coloured pieces, and drawing many copies of a thing at little cost.
import * as THREE from 'three';

export const CELLS = 220;
export function spread(group, world, items, parts, place, wide = CELLS) { // wide: metres a patch measures; one instanced mesh per part and patch of the city, so that what is behind you costs nothing
  const cells = new Map(); items.forEach((it, i) => { const k = `${Math.floor(it[0] / wide)},${Math.floor(it[1] / wide)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push([it, i]); });
  const o = new THREE.Object3D();
  for (const l of cells.values()) for (const [geo, mat, { shadow = true, color, far = 9999 } = {}] of parts) {
    const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach(([it, i], k) => { o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); place(o, it, i); o.updateMatrix(); m.setMatrixAt(k, o.matrix); if (color) m.setColorAt(k, color(it, i)); });
    m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.far = far; group.add(m);
  }
}
export const tint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
export const box = (sx, sy, sz, x, y, z, hex) => tint(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), hex);
export const rod = (r0, r1, h, x, y, z, hex, n = 8) => tint(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), hex);

export const triples = (l, n) => { const o = []; for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n).map((v) => v / 100)); return o; }; // a flat list of centimetres as points in metres

export const SUN_AT = new THREE.Vector3(-105, 123.2, 80); // where the sun stands, seen from the player: southwest, 43 degrees up, as in the picture of the sky
export const SEA = 80; // metres above sea level that count as y = 0

// The height of the ground at a point, from its points on a grid (heights in centimetres above sea level), along the same triangles as are drawn.
export function lieOn({ x0, z0, step, cols, rows, cm }, x, z) {
  const u = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) / step));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i, p = cm[k], q = cm[k + 1], r = cm[k + cols], s = cm[k + cols + 1];
  return (a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s)) / 100 - SEA;
}
export const unstep = (t) => { for (let k = 0; k < t.cm.length; k++) if (k % t.cols) t.cm[k] += t.cm[k - 1]; return t; }; // the heights are stored as steps along each row

export const mesh = (pos, nor, col, material, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (index) g.setIndex(index);
  if (!nor) g.computeVertexNormals();
  return new THREE.Mesh(g, material);
};
