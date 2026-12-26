// Draws everything that stands still and shares a material in one go. Each patch of the city stays its own piece
// inside, so what is behind you or in nobody's shadow is still left out.
import * as THREE from 'three';

// How weathered a wall is and how far below the eaves (weather.js), in thousandths and centimetres: 4 bytes instead of 8.
const wear = (g) => { const a = g.attributes.old; if (!(a?.array instanceof Float32Array)) return 0; const l = a.array, to = new Uint16Array(l.length); for (let i = 0; i < l.length; i += 2) { to[i] = Math.max(0, Math.round(l[i] * 1000)); to[i + 1] = Math.max(0, Math.round(l[i + 1] * 100)); } g.setAttribute('old', new THREE.BufferAttribute(to, 2)); return a.count; };

// Which way a corner faces needs no more than a byte each way: 4 bytes instead of 12.
export function slim(g) {
  const n = g.attributes.normal; if (!n || n.itemSize !== 3 || !(n.array instanceof Float32Array) || n.isInterleavedBufferAttribute) return false;
  const from = n.array, to = new Int8Array(n.count * 4); for (let i = 0, j = 0; i < from.length; i += 3, j += 4) { to[j] = Math.round(from[i] * 127); to[j + 1] = Math.round(from[i + 1] * 127); to[j + 2] = Math.round(from[i + 2] * 127); }
  g.setAttribute('normal', new THREE.BufferAttribute(to, 4, true)); return true;
}

export function* gather(group) { // a little at a time
  yield; const sets = new Map(); group.updateMatrixWorld(true); const still = new THREE.Matrix4();
  const all = []; group.traverse((o) => all.push(o)); let done = 0; for (const o of all) if (o.isMesh && (done += wear(o.geometry)) > 40000) { done = 0; yield; } for (const o of all) if (o.isMesh && !o.isBatchedMesh && !o.material.userData?.shared && slim(o.geometry) && (done += o.geometry.attributes.position.count) > 20000) { done = 0; yield; }
  for (const o of all) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material) || o.material.transparent || o.customDepthMaterial || o.children.length || o.userData.far || !o.matrixWorld.equals(still)) continue;
    const a = o.geometry.attributes; if (o.material.defines?.AGES !== undefined && !a.old) o.geometry.setAttribute('old', new THREE.BufferAttribute(new Uint16Array(a.position.count * 2), 2)); // so that a garage or a wall is drawn along with the houses
    const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!o.geometry.index, ...Object.keys(a).sort().map((n) => n + a[n].itemSize + a[n].array.constructor.name + a[n].normalized)].join();
    (sets.get(k) ?? sets.set(k, []).get(k)).push(o);
  }
  yield;
  for (const l of sets.values()) {
    if (l.length < 2) continue;
    let points = 0, corners = 0; for (const { geometry: g } of l) { points += g.attributes.position.count; corners += g.index?.count ?? 0; }
    const all = new THREE.BatchedMesh(l.length, points, corners, l[0].material); all.sortObjects = false; all.castShadow = l[0].castShadow; all.receiveShadow = l[0].receiveShadow; all.renderOrder = l[0].renderOrder; all.frustumCulled = false;
    for (const o of l) { all.addInstance(all.addGeometry(o.geometry)); o.removeFromParent(); o.geometry.dispose(); yield; }
    group.add(all);
  }
  return group;
}
