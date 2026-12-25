// Parked cars.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { spread, tint, box, triples } from './pieces.js';

function carParts() {
  const slab = (side, width, hex) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(side.map((p) => new THREE.Vector2(...p))), { depth: width - .16, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -(width - .16) / 2).rotateY(-Math.PI / 2); return tint(g.toNonIndexed ? g : g, hex); };
  const paintwork = mergeGeometries([slab([[-1.95, .34], [1.9, .34], [1.98, .6], [1.84, .8], [1, .94], [-1.86, .97], [-2, .7]], 1.74, '#fff'), slab([[-1.36, 1.41], [.34, 1.38], [.26, 1.45], [-1.28, 1.48]], 1.42, '#fff')]);
  const glass = slab([[-1.76, .95], [1, .92], [.34, 1.38], [-1.36, 1.42]], 1.5, '#fff');
  const wheels = [[.76, 1.28], [-.76, 1.28], [.76, -1.28], [-.76, -1.28]].flatMap(([x, z]) => [tint(new THREE.CylinderGeometry(.33, .33, .22, 16).rotateZ(Math.PI / 2).translate(x, .33, z), '#1d1f21'), tint(new THREE.CylinderGeometry(.2, .2, .24, 10).rotateZ(Math.PI / 2).translate(x, .33, z), '#a9adb0')]);
  const trim = mergeGeometries([...wheels, ...[-.6, .6].flatMap((s) => [box(.36, .13, .1, s, .7, 1.99, '#f4f1e6'), box(.3, .14, .08, s * 1.08, .78, -2.02, '#8f1a16')]), box(.52, .11, .04, 0, .52, -2.09, '#f4f4f0'), box(.52, .11, .04, 0, .48, 2.05, '#f4f4f0'), box(1.5, .12, .06, 0, .36, 2.02, '#26282a')].map((g) => (g.index ? g.toNonIndexed() : g)));
  return { paintwork, glass, trim };
}

export function cars(world, list, few) {
  const group = new THREE.Group();
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), c = new THREE.Color();
  const on = (o, x, z, lift = .12) => o.position.set(x, world.height(x, z) + lift, z);
  const parked = triples(list, 3).filter((_, i) => !few || i % 2 === 0), { paintwork, glass, trim } = carParts(), PAINT = ['#d9dbdc', '#1f2226', '#8d9297', '#3b4046', '#f1f1ee', '#7c1f1f', '#23406b', '#5c6166', '#b7bbbe', '#2f4a3c', '#9b8b6f'];
  const stand = (o, [x, z, a], i) => { const s = Math.sin(a), k = Math.cos(a), f = world.height(x + s, z + k), b = world.height(x - s, z - k); on(o, x, z, .14); o.rotation.set(-Math.atan((f - b) / 2), a, 0, 'YXZ'); o.scale.set(1, 1 + (i % 4) * .045, .92 + (i % 5) * .05); };
  spread(group, world, parked, [[paintwork, new THREE.MeshStandardMaterial({ roughness: .3, metalness: .25 }), { color: (_, i) => c.set(PAINT[i * 7 % PAINT.length]), far: 420 }], [glass, new THREE.MeshStandardMaterial({ color: '#1b2329', roughness: .06, metalness: .4 }), { shadow: false, far: 420 }], [trim, matte, { shadow: false, far: 180 }]], stand);
  for (const [x, z, a] of parked) { const s = Math.sin(a), k = Math.cos(a), q = [[2, .88], [2, -.88], [-2, -.88], [-2, .88]].map(([f, w]) => [x + s * f + k * w, z + k * f - s * w]); q.forEach((e, i) => world.wall(e, q[(i + 1) % 4], world.height(x, z) + 1.4)); world.solid([q]); }
  return group;
}
