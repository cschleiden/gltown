// Loads the prepared city files and turns them into meshes, plus the questions the game asks of the city:
// how high is the ground here, which street is this, what would I bump into.
import * as THREE from 'three';
import { paint, SURFACES } from './textures.js';
import { buildings } from './buildings.js';
import { trees } from './trees.js';
import { cars } from './cars.js';
import { furniture } from './furniture.js';
import { houses } from './houses.js';
import { LOOKS, landmarks } from './landmarks.js';
import { photographed } from './photographed.js';
import { shops } from './shops.js';

export const SEA = 80; // metres above sea level that count as y = 0
const CELL = 24;
const key = (cx, cz) => cx * 4096 + cz;

class Hash { // things found by where they are
  constructor() { this.m = new Map(); }
  add(x0, z0, x1, z1, item) {
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
      for (let cz = Math.floor(Math.min(z0, z1) / CELL); cz <= Math.floor(Math.max(z0, z1) / CELL); cz++) {
        const k = key(cx, cz), l = this.m.get(k);
        if (l) l.push(item); else this.m.set(k, [item]);
      }
  }
  near(x, z, r, visit) {
    const seen = new Set();
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
        for (const i of this.m.get(key(cx, cz)) ?? []) if (!seen.has(i)) { seen.add(i); visit(i); }
  }
}

async function load(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const parts = [], reader = r.body.getReader();
  for (let c; !(c = await reader.read()).done;) { parts.push(c.value); onBytes(c.value.length); }
  return new Blob(parts);
}

export async function loadCity(progress) {
  const total = Number(await (await fetch('./data/size.json')).text()); let got = 0; // written by tools/build_world.py
  const bytes = (n) => { got += n; progress(Math.min(1, got / total)); };
  const json = async (n) => JSON.parse(await (await load(`./data/${n}.json`, bytes)).text());
  const [terrain, horizon, buildings, roads, trees, places, areas, props, houses, facades, shops, roofs, ground, ...scans] = await Promise.all([
    json('terrain'), json('horizon'), json('buildings'), json('roads'), json('trees'), json('places'), json('areas'), json('props'), json('houses'), json('facades'), json('shops'), json('roofs'),
    load('./data/ground.webp', bytes), ...SURFACES.flatMap((n) => [n, `${n}-n`]).map(async (n) => [n, await createImageBitmap(await load(`./textures/${n}.webp`, bytes), { imageOrientation: 'flipY', colorSpaceConversion: 'none' })])]);
  const { cols, cm } = terrain; for (let i = 0; i < cm.length; i++) if (i % cols) cm[i] += cm[i - 1]; // stored as steps along each row
  const image = await createImageBitmap(ground);
  return { terrain, horizon, buildings, roads, trees, places, areas, props, houses, facades, shops, roofs, image, scans: Object.fromEntries(scans) };
}

const mesh = (pos, nor, col, material, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (index) g.setIndex(index);
  if (!nor) g.computeVertexNormals();
  return new THREE.Mesh(g, material);
};

export class World {
  constructor(data, { small, anisotropy }) {
    this.group = new THREE.Group();
    this.t = data.terrain; this.image = data.image; this.roads = data.roads.roads;
    this.places = data.places.places; [this.x0, this.z0, this.x1, this.z1] = data.places.bounds;
    this.walls = new Hash(); this.streets = new Hash(); this.trunks = new Hash(); this.solids = new Hash(); this.mats = paint(anisotropy, data.scans);
    ['grass', 'town', 'water', 'parking', 'square', 'bed', 'walk', 'path', 'zone', 'band_', 'street', 'line', 'steel'].forEach((n, i) => Object.assign(this.mats[n], { polygonOffset: true, polygonOffsetFactor: -.5 * i - .5, polygonOffsetUnits: -6 * i - 6 })); // which one shows where two lie together
    this.#ground(anisotropy); this.#horizon(data.horizon);
    this.#roads(data.roads); this.#areas(data.areas);
    this.group.add(buildings(this, data.buildings, this.mats), houses(this, data.houses, this.mats, { ...photographed(data.facades), ...LOOKS }, data.roofs), shops(this, data.shops, this.mats), landmarks(this, this.mats), trees(this, data.trees, this.mats, small ? 5000 : 16000), cars(this, data.props.cars, small), furniture(this, data.props, this.mats));
    this.fading = []; this.group.traverse((o) => { if (o.userData.far < 9000) this.fading.push(o); });
  }

  wall(a, b, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top }); }
  solid(rings) { const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]); this.solids.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), rings); }
  trunk(x, z, r) { this.trunks.add(x, z, x, z, { x, z, r }); }

  // Small things far away are not drawn.
  thin(p) { for (const o of this.fading) o.visible = o.boundingSphere.center.distanceTo(p) - o.boundingSphere.radius < o.userData.far; }

  // Same triangles as the drawn ground, so nothing floats or sinks.
  height(x, z) {
    const { x0, z0, step, cols, rows, cm } = this.t;
    const u = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) / step));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i;
    const p = cm[k], q = cm[k + 1], r = cm[k + cols], s = cm[k + cols + 1];
    return (a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s)) / 100 - SEA;
  }

  #ground(anisotropy) {
    const c = document.createElement('canvas'); c.width = this.image.width; c.height = this.image.height;
    c.getContext('2d').drawImage(this.image, 0, 0);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
    const material = new THREE.MeshStandardMaterial({ map, roughness: 1 }), noise = this.mats.noise;
    material.onBeforeCompile = (p) => { // the picture is coarse close up: ragged edges and fine grain hide it
      p.uniforms.grain = { value: noise }; p.uniforms.lawn = { value: this.mats.grass.map }; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position.xz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 at; uniform sampler2D grain, lawn;').replace('#include <map_fragment>', `vec3 g1 = texture2D(grain, at / 5.).rgb, g2 = texture2D(grain, at / 61.).rgb; vec2 off = (texture2D(grain, at / 2.3).rg - texture2D(grain, at.yx / 3.1).rg) * vec2(${(2.4 / 3000).toFixed(6)}, ${(2.4 / 2300).toFixed(6)});
        diffuseColor *= texture2D(map, vMapUv + off); float green = smoothstep(1.02, 1.12, diffuseColor.g / diffuseColor.r); vec3 blades = texture2D(lawn, at / 3.7).rgb * 4.6; diffuseColor.rgb *= mix(.62 + .3 * g1, blades * vec3(.98, .72, 1.9) , green * .75) * (.72 + .36 * g2);`);
    };
    const { x0, z0, step, cols, rows, cm } = this.t, N = 50; // in squares, so that what is behind you is not drawn
    const at = (i, j) => cm[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))] / 100;
    for (let J = 0; J < rows - 1; J += N) for (let I = 0; I < cols - 1; I += N) {
      const w = Math.min(N, cols - 1 - I), d = Math.min(N, rows - 1 - J), pos = [], nor = [], uv = [], index = [];
      for (let j = J; j <= J + d; j++) for (let i = I; i <= I + w; i++) {
        const dx = (at(i - 1, j) - at(i + 1, j)) / 2 / step, dz = (at(i, j - 1) - at(i, j + 1)) / 2 / step, l = Math.hypot(dx, 1, dz);
        pos.push(x0 + i * step, at(i, j) - SEA, z0 + j * step); nor.push(dx / l, 1 / l, dz / l); uv.push(i / (cols - 1), 1 - j / (rows - 1));
        if (i < I + w && j < J + d) { const k = (j - J) * (w + 1) + i - I; index.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2); }
      }
      const m = mesh(pos, nor, null, material, index);
      m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.receiveShadow = true; this.group.add(m);
    }
    this.picture = c;
  }

  #horizon({ x0, z0, step, cols, rows, m }) {
    const pos = [], col = [], index = [], c = new THREE.Color();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = x0 + i * step, z = z0 + j * step, h = m[j * cols + i];
      const inside = x > this.x0 - 10 && x < this.x1 + 10 && z > this.z0 - 10 && z < this.z1 + 10;
      pos.push(x, h - SEA - (inside ? 40 : 3), z);
      c.set(h > 130 ? (i * 7 + j * 13) % 3 ? '#5f7c43' : '#6d8a4c' : (i * 5 + j * 3) % 4 ? '#93a36c' : '#a59f80'); col.push(c.r, c.g, c.b);
      if (i < cols - 1 && j < rows - 1) { const k = j * cols + i; index.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1); }
    }
    this.group.add(mesh(pos, null, col, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), index));
  }

  #areas(list) {
    const turn = (l, i) => (l[i + 3] - l[i + 1]) * (l[i + 4] - l[i]) - (l[i + 2] - l[i]) * (l[i + 5] - l[i + 1]) < 0; // all face up
    for (const [name, scale, lift] of [['grass', 7, .03], ['town', 2, .055], ['water', 1, .05], ['parking', 7, .06], ['square', 2.6, .07]]) {
      const p = [], n = [], u = []; for (let i = 0; i < list[name].length; i += 2) { const k = i % 6 && turn(list[name], i - i % 6) ? i - i % 6 + 6 - i % 6 : i, x = list[name][k] / 10, z = list[name][k + 1] / 10; p.push(x, this.height(x, z) + lift, z); n.push(0, 1, 0); u.push(x / scale, z / scale); }
      const m = mesh(p, n, null, this.mats[name]); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.receiveShadow = true; this.group.add(m);
    }
  }

  #ribbon(o, pts, width, lift, square) { // a strip laid on the ground, cut fine enough to follow it
    const cut = [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5));
      for (let k = i ? 1 : 0; k <= n; k++) cut.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    const base = o.p.length / 3, last = cut.length - 1, across = width > 7 ? 5 : width > 4 ? 3 : 2;
    cut.forEach(([x, z], i) => {
      const a = cut[Math.max(0, i - 1)], b = cut[Math.min(last, i + 1)]; let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const e = Math.hypot(b[0] - x, b[1] - z) || 1, wide = i && i < last ? Math.min(1.5, 1 / Math.max(.1, Math.abs(((b[0] - x) * nz - (b[1] - z) * nx) / e))) : 1; // full width round a bend
      for (let s = 0; s < across; s++) { const w = (s / (across - 1) - .5) * width * wide, X = x + nx * w, Z = z + nz * w; o.p.push(X, this.height(X, Z) + lift, Z); }
      if (i < last) for (let s = 0; s < across - 1; s++) { const k = base + i * across + s; o.i.push(k, k + 1, k + across, k + 1, k + across + 1, k + across); }
    });
    for (const [x, z] of square ? [] : [cut[0], cut[last]]) { // round ends close the gaps at crossings
      const k = o.p.length / 3, N = 10; o.p.push(x, this.height(x, z) + lift, z);
      for (let s = 0; s < N; s++) { const a = s / N * Math.PI * 2, X = x + Math.cos(a) * width / 2, Z = z + Math.sin(a) * width / 2; o.p.push(X, this.height(X, Z) + lift, Z); o.i.push(k, k + 1 + (s + 1) % N, k + 1 + s); }
    }
  }

  #bands(o, pts, w) { // red strips in the paving, along both sides and across
    for (const off of [-w / 2, w / 2]) { const l = []; for (let i = 0; i < pts.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2), dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], d = Math.hypot(dx, dz) || 1; l.push(pts[i] - dz / d * off, pts[i + 1] + dx / d * off); } this.#ribbon(o, l, .62, .125, true); }
    let next = 3; for (let i = 0; i + 3 < pts.length; i += 2) { const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l; for (; next < l; next += 7.5) { const x = ax + dx * next, z = az + dz * next, h = w / 2; this.#ribbon(o, [x - dz * h, z + dx * h, x + dz * h, z - dx * h], .62, .125, true); } next -= l; }
  }

  #dashes(o, pts) { // the broken line down the middle of a main road
    let run = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), at = (d) => [ax + (bx - ax) * d / l, az + (bz - az) * d / l];
      for (let d = -run; d < l; d += 9) { const a = Math.max(0, d), b = Math.min(l, d + 3.5); if (b - a > .4) this.#ribbon(o, [...at(a), ...at(b)], .16, .18, true); }
      run = (run + l) % 9;
    }
  }

  #roads({ roads, rails }) {
    const band = { p: [], i: [] }, zone = { p: [], i: [] }, stair = { p: [], i: [] }, walk = { p: [], i: [] }, path = { p: [], i: [] }, tar = { p: [], i: [] }, bed = { p: [], i: [] }, steel = { p: [], i: [] }, paint = { p: [], i: [] };
    this.names = new Map();
    for (const r of roads) {
      const [q, w, kind, name, side] = r, pts = q.map((v) => v / 10);
      if (side) this.#ribbon(walk, pts, w + 3.4, .1); if (kind === 2) this.#bands(band, pts, w);
      this.#ribbon([tar, path, zone, stair][kind], pts, w, [.13, .1, .11, .14][kind]);
      if (w > 6.5) this.#dashes(paint, pts);
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const s = { ax: pts[i], az: pts[i + 1], bx: pts[i + 2], bz: pts[i + 3], w, kind, name };
        this.streets.add(s.ax, s.az, s.bx, s.bz, s);
        if (name) { const l = this.names.get(name) ?? []; l.push(s); this.names.set(name, l); }
      }
    }
    for (const q of rails) {
      const pts = q.map((v) => v / 10); this.#ribbon(bed, pts, 3.2, .1);
      for (const off of [-.72, .72]) {
        const o = []; for (let i = 0; i < pts.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2), dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], l = Math.hypot(dx, dz) || 1; o.push(pts[i] - dz / l * off, pts[i + 1] + dx / l * off); }
        this.#ribbon(steel, o, .16, .22);
      }
    }
    for (const [o, name, scale] of [[walk, 'walk', 3.2], [path, 'path', 5], [bed, 'bed', 4], [zone, 'zone', 2], [band, 'band_', 1.6], [stair, 'walk', 1.6], [tar, 'street', 8], [steel, 'steel', 1], [paint, 'line', 1]]) {
      const n = [], u = []; for (let i = 0; i < o.p.length; i += 3) { n.push(0, 1, 0); u.push(o.p[i] / scale, o.p[i + 2] / scale); }
      const m = mesh(o.p, n, null, this.mats[name], o.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.receiveShadow = true; this.group.add(m);
    }
  }

  // The street under a point: { name, on, d, s }.
  street(x, z, reach = 14, only) {
    let best = null;
    this.streets.near(x, z, reach, (s) => {
      if (only && !only(s)) return;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / l));
      const px = s.ax + dx * t, pz = s.az + dz * t, d = Math.hypot(x - px, z - pz) - s.w / 2;
      if (!best || d < best.d) best = { d, s, x: px, z: pz, on: d < .4 };
    });
    return best && best.d < reach ? best : null;
  }

  // Pushes a round thing out of walls and trees. Returns the sum of the push, or null.
  push(p, r) {
    let hit = null;
    const out = (nx, nz, by) => { p.x += nx * by; p.z += nz * by; hit ??= { nx: 0, nz: 0 }; hit.nx += nx; hit.nz += nz; };
    this.walls.near(p.x, p.z, r, (w) => {
      const dx = w.bx - w.ax, dz = w.bz - w.az, t = Math.min(1, Math.max(0, ((p.x - w.ax) * dx + (p.z - w.az) * dz) / (dx * dx + dz * dz || 1)));
      const ox = p.x - w.ax - dx * t, oz = p.z - w.az - dz * t, d = Math.hypot(ox, oz);
      if (d < r && d > 1e-6) out(ox / d, oz / d, r - d);
    });
    this.trunks.near(p.x, p.z, r + 1, (t) => { const ox = p.x - t.x, oz = p.z - t.z, d = Math.hypot(ox, oz); if (d < r + t.r && d > 1e-6) out(ox / d, oz / d, r + t.r - d); });
    if (hit) { const l = Math.hypot(hit.nx, hit.nz) || 1; hit.nx /= l; hit.nz /= l; }
    return hit;
  }

  inside(x, z) { // is this point within a building or a parked car
    let yes = false;
    this.solids.near(x, z, .01, (rings) => {
      if (yes) return; let odd = false;
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
      yes = odd;
    });
    return yes;
  }

  // How far the line from a to b runs, 0 to 1, before a wall higher than it.
  clear(a, b) {
    let best = 1; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z;
    this.walls.near(mx, mz, Math.hypot(dx, dz) / 2 + 1, (w) => {
      const ex = w.bx - w.ax, ez = w.bz - w.az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((w.ax - a.x) * ez - (w.az - a.z) * ex) / den, u = ((w.ax - a.x) * dz - (w.az - a.z) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1 && a.y + (b.y - a.y) * t < w.top) best = t;
    });
    return best;
  }

  // A free spot on the nearest street, looking along it.
  spot(x, z) {
    let r = null; for (let reach = 30; !r && reach < 800; reach *= 2) r = this.street(x, z, reach, (s) => s.kind !== 3 && s.w >= 3.5);
    if (!r) return { x: 0, z: 0, heading: 0 };
    return { x: r.x, z: r.z, heading: Math.atan2(r.s.bx - r.s.ax, r.s.bz - r.s.az), name: r.s.name };
  }
}
