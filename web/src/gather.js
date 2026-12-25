// Draws everything that stands still and shares a material in one go. Each patch of the city stays its own piece
// inside, so what is behind you or in nobody's shadow is still left out.
import * as THREE from 'three';

export function gather(group) {
  const sets = new Map(); group.updateMatrixWorld(true); const still = new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material) || o.material.transparent || o.customDepthMaterial || o.children.length || o.userData.far || !o.matrixWorld.equals(still)) return;
    const a = o.geometry.attributes, k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!o.geometry.index, ...Object.keys(a).sort().map((n) => n + a[n].itemSize + a[n].array.constructor.name + a[n].normalized)].join();
    (sets.get(k) ?? sets.set(k, []).get(k)).push(o);
  });
  for (const l of sets.values()) {
    if (l.length < 2) continue;
    let points = 0, corners = 0; for (const { geometry: g } of l) { points += g.attributes.position.count; corners += g.index?.count ?? 0; }
    const all = new THREE.BatchedMesh(l.length, points, corners, l[0].material); all.sortObjects = false; all.castShadow = l[0].castShadow; all.receiveShadow = l[0].receiveShadow; all.renderOrder = l[0].renderOrder; all.frustumCulled = false;
    for (const o of l) { all.addInstance(all.addGeometry(o.geometry)); o.removeFromParent(); o.geometry.dispose(); }
    group.add(all);
  }
  return group;
}
