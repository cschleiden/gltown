// Street furniture: hedges, lamps, benches, signals, bus stops.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { spread, tint, box, rod, triples } from './pieces.js';

export function furniture(world, p, mats) {
  const group = new THREE.Group();
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const on = (o, x, z, lift = .12) => o.position.set(x, world.height(x, z) + lift, z);
  const hedge = new THREE.BoxGeometry(.75, 1.25, 5.05, 1, 1, 1).translate(0, .5, 0), hs = triples(p.hedges, 3); { const u = hedge.attributes.uv, q = hedge.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (q.getZ(i) + q.getX(i)) / 2.5, q.getY(i) / 2.5); }
  spread(group, world, hs, [[hedge, new THREE.MeshStandardMaterial({ map: mats.grass.map, color: '#9db183', roughness: 1 }), { far: 300 }]], (o, [x, z, a], i) => { const s = Math.sin(a), k = Math.cos(a); on(o, x, z, 0); o.rotation.set(-Math.atan((world.height(x + s * 2, z + k * 2) - world.height(x - s * 2, z - k * 2)) / 4), a, 0, 'YXZ'); o.scale.y = .8 + (i * 7 % 5) * .1; });
  for (const [x, z, a] of hs) { const s = Math.sin(a), k = Math.cos(a), q = [[2.5, .37], [2.5, -.37], [-2.5, -.37], [-2.5, .37]].map(([f, w]) => [x + s * f + k * w, z + k * f - s * w]); q.forEach((e, i) => world.wall(e, q[(i + 1) % 4], world.height(x, z) + 1.1)); world.solid([q]); }
  const lamp = mergeGeometries([rod(.07, .045, 5.6, 0, 0, 0, '#5a6062'), box(.05, .05, 1, 0, 5.6, .5, '#5a6062'), box(.2, .09, .62, 0, 5.58, 1.1, '#4c5153'), box(.15, .02, .5, 0, 5.53, 1.1, '#fff7dd')]);
  const lamps = triples(p.lamps, 3); spread(group, world, lamps, [[lamp, matte, { far: 260 }]], (o, [x, z, a]) => { on(o, x, z, .05); o.rotation.y = a; }); for (const [x, z] of lamps) world.trunk(x, z, .08);
  const globe = mergeGeometries([rod(.09, .06, 3.1, 0, 0, 0, '#33393b'), ...[0, 1, 2, 3].flatMap((i) => { const a = i * Math.PI / 2, x = Math.cos(a) * .55, z = Math.sin(a) * .55; return [box(Math.abs(x) + .05, .05, Math.abs(z) + .05, x / 2, 3, z / 2, '#33393b'), rod(.025, .025, .3, x, 3, z, '#33393b', 6), tint(new THREE.SphereGeometry(.24, 16, 12).translate(x, 3.5, z), '#e9e8e2')]; }), tint(new THREE.SphereGeometry(.24, 16, 12).translate(0, 3.95, 0), '#e9e8e2'), rod(.03, .03, .7, 0, 3.05, 0, '#33393b', 6)].map((g) => (g.index ? g.toNonIndexed() : g))); // the lamps of the old town
  const globes = triples(p.globes, 2); spread(group, world, globes, [[globe, matte, { far: 260 }]], (o, [x, z], i) => { on(o, x, z, .05); o.rotation.y = i; }); for (const [x, z] of globes) world.trunk(x, z, .1);
  const bench = mergeGeometries([box(1.7, .06, .42, 0, .45, 0, '#8f6b45'), box(1.7, .34, .05, 0, .74, -.22, '#8f6b45'), box(.07, .45, .4, -.65, .22, 0, '#4a4d50'), box(.07, .45, .4, .65, .22, 0, '#4a4d50')]);
  spread(group, world, triples(p.benches, 2), [[bench, matte, { far: 150 }]], (o, [x, z]) => { on(o, x, z); const s = world.street(x, z, 30, () => true); if (s) o.rotation.y = Math.atan2(s.x - x, s.z - z); });
  const signal = mergeGeometries([rod(.06, .06, 3, 0, 0, 0, '#6a6f72'), box(.3, .86, .22, 0, 2.95, 0, '#1f2224'), ...[['#c93a2e', 3.2], ['#5c4a1d', 2.95], ['#1d3b2a', 2.7]].map(([h, y]) => tint(new THREE.CylinderGeometry(.09, .09, .06, 12).rotateX(Math.PI / 2).translate(0, y, .13), h))]);
  const kerb = (o, x, z) => { const s = world.street(x, z, 20, (r) => r.kind === 0), d = s ? Math.hypot(x - s.x, z - s.z) : 0; if (!s || d > s.s.w / 2 + .5) return [x, z]; let nx = -(s.s.bz - s.s.az), nz = s.s.bx - s.s.ax; const l = Math.hypot(nx, nz) || 1; if (d > .2) { nx = (x - s.x) / d; nz = (z - s.z) / d; } else { nx /= l; nz /= l; } return [s.x + nx * (s.s.w / 2 + .7), s.z + nz * (s.s.w / 2 + .7)]; }; // the map puts them in the middle of the lane
  spread(group, world, triples(p.signals, 2), [[signal, matte, { far: 260 }]], (o, [x, z], i) => { const [X, Z] = kerb(o, x, z); on(o, X, Z, .05); const s = world.street(X, Z, 20, (r) => r.kind === 0); if (s) o.rotation.y = Math.atan2(s.s.bx - s.s.ax, s.s.bz - s.s.az); world.trunk(X, Z, .1); });
  const stop = mergeGeometries([rod(.035, .035, 2.7, 0, 0, 0, '#8d9396'), tint(new THREE.CylinderGeometry(.24, .24, .04, 24).rotateX(Math.PI / 2).translate(0, 2.55, 0), '#e8c21c'), tint(new THREE.CylinderGeometry(.19, .19, .05, 24).rotateX(Math.PI / 2).translate(0, 2.55, 0), '#1d7a3e'), box(.34, .5, .03, 0, 1.6, .04, '#f2f2ee')]);
  spread(group, world, triples(p.stops, 2), [[stop, matte, { far: 200 }]], (o, [x, z]) => { const [X, Z] = kerb(o, x, z); on(o, X, Z, .05); const s = world.street(X, Z, 25, (r) => r.kind === 0); if (s) o.rotation.y = Math.atan2(s.s.bx - s.s.ax, s.s.bz - s.s.az); });
  return group;
}
