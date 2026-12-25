// Building by hand: collects shapes in the frame of one landmark and hands them over sorted by material.
// The frame: x to the right along the front, y up from the ground, z out of the front.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';

export const pictures = (tile) => [tile % 4 / 4 + .001, 1 - Math.floor(tile / 4) / 4 - .249]; // where a picture lies in the sheet of openings (materials/buildings.js)

export function kit(world, origin, front, base) { // collects shapes in the frame of one landmark
  const v = new THREE.Vector3(front[0], 0, front[1]).normalize(), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(v.z, 0, -v.x), new THREE.Vector3(0, 1, 0), v).setPosition(origin[0], base - 80, origin[1]), parts = new Map();
  const add = (mat, g, hex, scale = 4) => {
    g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (scale) { const p = g.attributes.position, q = g.attributes.normal, u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const ax = Math.abs(q.getX(i)), ay = Math.abs(q.getY(i)); u[i * 2] = (ax > .7 ? p.getZ(i) : p.getX(i)) / scale; u[i * 2 + 1] = (ay > .7 ? p.getZ(i) : p.getY(i)) / scale; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
    g.applyMatrix4(m); (parts.get(mat) ?? parts.set(mat, []).get(mat)).push(g);
  };
  return { ...shapes(add), add,
    post(x, z, r) { const p = new THREE.Vector3(x, 0, z).applyMatrix4(m); world.trunk(p.x, p.z, r); },
    done(mats) { const g = new THREE.Group(); for (const [k, l] of parts) { const o = new THREE.Mesh(mergeGeometries(l), mats[k]); o.castShadow = k !== 'openings'; o.receiveShadow = true; g.add(o); } return g; },
  };
}

export function shapes(add) { // what can be made, handed to add(material, geometry, colour, metres to one unit of the pattern)
  const flat = (points) => { const g = new THREE.BufferGeometry(), p = []; for (let i = 1; i < points.length - 1; i++) p.push(...points[0], ...points[i], ...points[i + 1]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  const face = (mat, hex, points, scale) => add(mat, flat(points), hex, scale);
  return {
    face,
    box: (mat, hex, x0, x1, y0, y1, z0, z1, scale) => add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex, scale),
    round: (mat, hex, x, z, profile, n = 20) => add(mat, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n).translate(x, 0, z), hex, 3),
    open: (tile, x, y, w, h, z, turn = 0) => { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, .05), [u, t] = pictures(tile), q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, u + q.getX(i) * .248, t + q.getY(i) * .248); add('openings', g.rotateY(turn).translate(x, y, z), '#fff', 0); },
    gable(mat, hex, x0, x1, y0, y1, z0, z1) { const c = (x0 + x1) / 2; face(mat, hex, [[x0, y0, z1], [x1, y0, z1], [c, y1, z1]]); face(mat, hex, [[x1, y0, z0], [x0, y0, z0], [c, y1, z0]]); },
    ridge(hex, x0, x1, y0, y1, z0, z1, mat = ['#3d4148', '#54565b'].includes(hex) ? 'slates' : 'tiles') { const c = (x0 + x1) / 2; face(mat, hex, [[x0, y0, z0], [x0, y0, z1], [c, y1, z1], [c, y1, z0]], 3.4); face(mat, hex, [[x1, y0, z1], [x1, y0, z0], [c, y1, z0], [c, y1, z1]], 3.4); },
  };
}
