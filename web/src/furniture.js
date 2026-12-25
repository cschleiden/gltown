// Street furniture: hedges, and everything that tools/world/furniture.py has placed in the street. How the things look is in clutter.js.
import * as THREE from 'three';
import { spread, triples } from './pieces.js';
import { clutter, FLAT, THINGS } from './clutter.js';

export function furniture(world, p, mats, data, few) {
  const group = new THREE.Group();
  const on = (o, x, z, lift = .12) => o.position.set(x, world.height(x, z) + lift, z);
  const hedge = new THREE.BoxGeometry(.75, 1.25, 5.05, 1, 1, 1).translate(0, .5, 0), hs = triples(p.hedges, 3); { const u = hedge.attributes.uv, q = hedge.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (q.getZ(i) + q.getX(i)) / 2.5, q.getY(i) / 2.5); }
  spread(group, world, hs, [[hedge, new THREE.MeshStandardMaterial({ map: mats.grass.map, color: '#9db183', roughness: 1 }), { far: 300 }]], (o, [x, z, a], i) => { const s = Math.sin(a), k = Math.cos(a); on(o, x, z, 0); o.rotation.set(-Math.atan((world.height(x + s * 2, z + k * 2) - world.height(x - s * 2, z - k * 2)) / 4), a, 0, 'YXZ'); o.scale.y = .8 + (i * 7 % 5) * .1; });
  for (const [x, z, a] of hs) { const s = Math.sin(a), k = Math.cos(a), q = [[2.5, .37], [2.5, -.37], [-2.5, -.37], [-2.5, .37]].map(([f, w]) => [x + s * f + k * w, z + k * f - s * w]); q.forEach((e, i) => world.wall(e, q[(i + 1) % 4], world.height(x, z) + 1.1)); world.solid([q]); }
  // Where the things stand comes in centimetres and hundredths of a radian, by number of the thing.
  const rows = (l, n) => { const out = []; for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n)); return out; }, m = (v) => v / 100, top = (x, z) => world.height(x, z) + .1;
  const slope = (x, z) => new THREE.Vector3(world.height(x - .4, z) - world.height(x + .4, z), .8, world.height(x, z - .4) - world.height(x, z + .4)).normalize();
  const items = rows(data.items, 4).map(([k, x, z, a]) => { const n = data.things[k], flat = FLAT.has(n); x = m(x); z = m(z); a = m(a); return [n, x, top(x, z) + (flat ? .012 : 0), z, a, flat || n.startsWith('bike') ? slope(x, z) : null]; });
  for (const [n, x, y, z, a] of items) {
    const block = THINGS[n][2]; if (!block) continue; if (typeof block === 'number') { world.trunk(x, z, block); continue; }
    const [w, d, h] = block, s = Math.sin(a), k = Math.cos(a), q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, c]) => [x + s * f * d / 2 + k * c * w / 2, z + k * f * d / 2 - s * c * w / 2]); q.forEach((e, i) => world.wall(e, q[(i + 1) % 4], y + h)); world.solid([q]);
  }
  for (const [n, x, , z, a] of items) if (n === 'shelter') { const s = Math.sin(a), k = Math.cos(a), at = (u, v) => [x + k * u + s * v, z - s * u + k * v], y = top(x, z) + 2.3; for (const [p, q] of [[at(-1.9, -.7), at(1.9, -.7)], [at(1.9, -.7), at(1.9, .45)], [at(-1.9, -.7), at(-1.9, .45)]]) world.wall(p, q, y); }
  const signs = rows(data.signs, 5).map(([k, x, z, a, h]) => [data.pictures[k], m(x), top(m(x), m(z)) + m(h), m(z), m(a)]), names = rows(data.names, 5).map(([k, x, z, a, h]) => [k, m(x), top(m(x), m(z)) + m(h), m(z), m(a)]);
  const things = clutter(items, signs, names, data.streets, few); group.userData.look = things.userData.look; group.add(things);
  return group;
}
