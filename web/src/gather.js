// Draws everything that stands still and shares a material in one go. Each patch of the city stays its own piece
// inside, so what is behind you or in nobody's shadow is still left out.
import * as THREE from 'three';

export function* gather(group) { // a little at a time
  const sets = new Map(); group.updateMatrixWorld(true); const still = new THREE.Matrix4();
  const all = []; group.traverse((o) => all.push(o)); for (const o of all) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material) || o.material.transparent || o.customDepthMaterial || o.children.length || o.userData.far || !o.matrixWorld.equals(still)) continue;
    const a = o.geometry.attributes; if (o.material.defines?.AGES !== undefined && !a.old) o.geometry.setAttribute('old', new THREE.Float32BufferAttribute(new Float32Array(a.position.count * 2), 2)); // so that a garage or a wall is drawn along with the houses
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
