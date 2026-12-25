// Trees with leaves: trunk, branches and crown.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { spread } from './pieces.js';

export function trees(world, list, mats, most) {
  const group = new THREE.Group(), n = Math.min(most, list.length / 3), items = []; let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const x = list[i * 3] / 10, z = list[i * 3 + 1] / 10; items.push([x, z, Math.min(3.6, Math.max(.3, (list[i * 3 + 2] / 10 - 1) / 8))]); world.trunk(x, z, .35); }
  const crown = (lobes, count, size) => { // leaf cards on a cluster of overlapping balls, lit as if each were round and darker towards the inside
    const l = []; for (let j = 0; j < lobes; j++) {
      const top = j === 0, a0 = j * 2.39996, cy = top ? .5 : -.42 + .62 * ((j * 7) % lobes) / lobes, out = top ? .05 : .5, R = top ? .56 : .44 + rnd() * .14, mid = new THREE.Vector3(Math.cos(a0) * out, cy, Math.sin(a0) * out);
      for (let i = 0; i < count; i++) {
        const y = 1 - 2 * (i + .5) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996 + j, d = R * (.72 + rnd() * .4), way = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), g = new THREE.PlaneGeometry(size, size);
        g.rotateZ(rnd() * 7).rotateX((rnd() - .5) * 1.6).rotateY(a + Math.PI / 2 + (rnd() - .5)).translate(mid.x + way.x * d, mid.y + way.y * d, mid.z + way.z * d);
        const q = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), shade = new Float32Array(12);
        for (let k = 0; k < 4; k++) { v.fromBufferAttribute(q, k); const far = v.length(), lit = Math.min(1, .68 + far * .34 + v.y * .16); shade.set([lit, lit, lit], k * 3); v.multiplyScalar(.5).addScaledVector(way, .6); v.y += .2; v.normalize(); nn.setXYZ(k, v.x, v.y, v.z); }
        g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); l.push(g);
      }
    } return mergeGeometries(l);
  };
  const branch = () => mergeGeometries([[0, .9], [2.1, .8], [4.2, 1]].map(([a, h]) => new THREE.CylinderGeometry(.03, .09, h, 5).translate(0, h / 2, 0).rotateZ(.55).rotateY(a).translate(0, .82, 0)));
  const c = new THREE.Color(), trunk = new THREE.CylinderGeometry(.1, .2, 1, 7).translate(0, .5, 0), wide = (k) => 2.9 * k ** .72; // k: how tall it is against a tree of 9 m
  spread(group, world, items, [
    [most < 9000 ? crown(4, 7, 1) : crown(7, 11, .82), mats.leaves, { color: (_, i) => c.set(['#a9c470', '#97b663', '#b3c774', '#8aab5e', '#bcca78'][i % 5]) }]], (o, [x, z, k], i) => { o.position.set(x, world.height(x, z) + 4.6 * k + 1, z); o.scale.set(wide(k), 3 * k, wide(k)); o.rotation.y = i * 2.4; });
  spread(group, world, items, [[trunk, mats.bark, { far: 500 }], [branch(), mats.bark, { far: 160 }]], (o, [x, z, k], i) => { o.position.set(x, world.height(x, z) - .2, z); o.scale.set(k * 1.1 + .1, 4.4 * k + 1, k * 1.1 + .1); o.rotation.y = i; });
  return group;
}
