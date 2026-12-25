// Joins small shapes into one. All must carry the same attributes; those with an index are opened first.
import * as THREE from 'three';
export function mergeGeometries(list) {
  const l = list.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry();
  for (const k of Object.keys(l[0].attributes)) { const size = l[0].attributes[k].itemSize, a = new Float32Array(l.reduce((s, g) => s + g.attributes[k].count * size, 0)); let at = 0; for (const g of l) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, size)); }
  return out;
}
