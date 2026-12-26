// Before a new tile is shown, the graphics card gets what it takes to draw it, a bit in each frame: its corners, its pictures and the programs that colour its surfaces.
// Left to three.js, all of that would happen in the one frame in which the tile first shows, and the game would stand still for a moment.
import * as THREE from 'three';

const flags = (o) => `${o.isBatchedMesh ? 1 : 0}${o.isInstancedMesh ? o.instanceColor ? 2 : 1 : 0}${o.isBatchedMesh && o._colorsTexture ? 1 : 0}${o.receiveShadow ? 1 : 0}${o.type},${Object.entries(o.geometry.attributes).map(([n, a]) => n + a.itemSize).join()}`;

// film: what the city is drawn into, since a program for that differs from one for the screen.
export function warm(renderer, scene, camera, film) {
  const known = new WeakMap(), dot = new THREE.WebGLRenderTarget(1, 1), stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(), plain = new THREE.MeshBasicMaterial(); stage.matrixWorldAutoUpdate = false;
  const within = (target, work) => { const was = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); work(); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = shadows; };
  const keep = () => { for (const p of renderer.info.programs) if (!p.kept) { p.kept = true; p.usedTimes++; } }; // three.js throws a program away with the last material that uses it, and would have to make it again for the next tile
  return function* (group) {
    const all = [], programs = new Set(); group.traverse((o) => { if (o.isMesh || o.isLine) all.push(o); });
    for (const o of all) {
      if (Array.isArray(o.material)) continue; const m = o.material, k = flags(o); let seen = known.get(m); if (!seen) known.set(m, seen = new Set());
      if (!seen.has(k) && !(m.transparent && m.side === THREE.DoubleSide)) {
        seen.add(k); for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && t.image !== null && !t.isRenderTargetTexture && !t.isExternalTexture) renderer.initTexture(t);
        const { children } = o; o.children = []; within(film, () => renderer.compile(o, camera, scene)); o.children = children; const p = renderer.properties.get(m).currentProgram; if (p) programs.add(p); yield;
      }
    }
    keep();
    for (const o of all) { // drawn once, but no corner of it: that sends them all the same
      if (Array.isArray(o.material) || !o.isMesh) continue; const { material, frustumCulled, visible, children, geometry: g } = o, { start, count } = g.drawRange; g.setDrawRange(0, 0); o.material = plain; o.frustumCulled = false; o.visible = true; o.children = []; stage.children = [o];
      within(dot, () => renderer.render(stage, eye)); stage.children = []; g.setDrawRange(start, count); Object.assign(o, { material, frustumCulled, visible, children }); yield;
    }
    for (const until = performance.now() + 3000; performance.now() < until && [...programs].some((p) => !p.isReady());) yield 'wait'; // the card's driver makes programs beside the game; nothing to do but wait
  };
}
