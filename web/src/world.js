// Loads the prepared city files and turns them into meshes, plus the questions the game asks of the city:
// how high is the ground here, which street is this, what would I bump into.
import * as THREE from 'three';
import { paint, SURFACES } from './textures.js';
import { buildings } from './buildings.js';
import { trees } from './trees.js';
import { cars } from './cars.js';
import { furniture } from './furniture.js';
import { houses } from './houses.js';
import { garages } from './garages.js';
import { LOOKS, landmarks } from './landmarks.js';
import { photographed } from './photographed.js';
import { daylight } from './daylight.js';
import { gather } from './gather.js';
import { shops } from './shops.js';
import { ground, roads, areas } from './streets.js';
import { Levels } from './levels.js';
import { mesh, SEA } from './pieces.js';
export { SEA };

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
  const unpacked = async (n) => new Response(new Blob([Uint8Array.from(atob(await json(n)), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).json(); // zipped inside a json file, since shared pages do not serve .bin files
  const picture = async (name, url) => [name, await createImageBitmap(await load(url, bytes), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' })];
  const [terrain, horizon, buildings, roads, trees, places, areas, levels, props, houses, facades, shops, roofs, doors, ground, light, sky, ...scans] = await Promise.all([
    json('terrain'), json('horizon'), json('buildings'), json('roads'), json('trees'), json('places'), unpacked('areas'), unpacked('levels'), json('props'), json('houses'), json('facades'), json('shops'), json('roofs'), json('garages'),
    load('./data/ground.webp', bytes), load('./data/light.webp', bytes), picture('sky', './sky/sky.webp'), picture('leaves', './trees/leaves.webp'), ...SURFACES.flatMap((n) => [n, `${n}-n`]).map((n) => picture(n, `./textures/${n}.webp`))]);
  const { cols, cm } = terrain; for (let i = 0; i < cm.length; i++) if (i % cols) cm[i] += cm[i - 1]; // stored as steps along each row
  const image = await createImageBitmap(ground), day = await createImageBitmap(light, { colorSpaceConversion: 'none' });
  return { terrain, horizon, buildings, roads, trees, places, areas, levels, props, houses, facades, shops, roofs, doors, image, day, sky: sky[1], scans: Object.fromEntries(scans) };
}


export class World {
  constructor(data, { small, anisotropy }) {
    this.group = new THREE.Group();
    this.t = data.terrain; this.image = data.image; this.roads = data.roads.roads;
    this.places = data.places.places; [this.x0, this.z0, this.x1, this.z1] = data.places.bounds;
    this.walls = new Hash(); this.streets = new Hash(); this.trunks = new Hash(); this.solids = new Hash(); this.mats = paint(anisotropy, data.scans);
    daylight(data.day, data.places.bounds, (x, z) => this.lie(x, z));
    ground(this, anisotropy, data.areas.cut); this.#horizon(data.horizon);
    this.levels = new Levels(this, data.levels); this.open = (a, b) => this.levels.joint(a, b); areas(this, data.areas); roads(this, data.roads); this.levels.build();
    this.group.add(buildings(this, data.buildings, this.mats), houses(this, data.houses, this.mats, { ...photographed(data.facades), ...LOOKS }, data.roofs), garages(this, data.doors), shops(this, data.shops, this.mats), landmarks(this, this.mats), trees(this, data.trees, this.mats, small ? 5000 : 16000), cars(this, data.props.cars, small), furniture(this, data.props, this.mats));
    gather(this.group); this.fading = []; this.group.traverse((o) => { if (o.userData.far < 9000) this.fading.push(o); });
  }

  wall(a, b, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top }); }
  block(a, b, foot, stop, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top, foot, stop }); } // stops only people between these heights, and looks up to `top`
  solid(rings) { const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]); this.solids.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), rings); }
  trunk(x, z, r) { this.trunks.add(x, z, x, z, { x, z, r }); }

  // Small things far away are not drawn. A group with userData.look(p) picks for itself what to draw from here.
  thin(p) { for (const o of this.group.children) o.userData.look?.(p); for (const o of this.fading) o.visible = o.boundingSphere.center.distanceTo(p) - o.boundingSphere.radius < o.userData.far; }

  // Where things stand: the ground, or the carriageway, which lies lower (streets.js sets dip). y: how high up someone is, to tell whether they are on a bridge or below it, Infinity for the topmost.
  height(x, z, y) { return this.levels?.height(x, z, y) ?? this.lie(x, z) + (this.dip?.(x, z) ?? 0); }

  // Same triangles as the drawn ground, so nothing floats or sinks.
  lie(x, z) {
    const { x0, z0, step, cols, rows, cm } = this.t;
    const u = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) / step));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i;
    const p = cm[k], q = cm[k + 1], r = cm[k + cols], s = cm[k + cols + 1];
    return (a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s)) / 100 - SEA;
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
    let hit = null; const deep = this.levels.under(p), y = p.y ?? this.height(p.x, p.z);
    const out = (nx, nz, by) => { p.x += nx * by; p.z += nz * by; hit ??= { nx: 0, nz: 0 }; hit.nx += nx; hit.nz += nz; };
    this.walls.near(p.x, p.z, r, (w) => {
      if (w.foot === undefined ? deep : y > w.stop || y + 1.8 < w.foot) return;
      const dx = w.bx - w.ax, dz = w.bz - w.az, t = Math.min(1, Math.max(0, ((p.x - w.ax) * dx + (p.z - w.az) * dz) / (dx * dx + dz * dz || 1)));
      const ox = p.x - w.ax - dx * t, oz = p.z - w.az - dz * t, d = Math.hypot(ox, oz);
      if (d < r && d > 1e-6) out(ox / d, oz / d, r - d);
    });
    if (!deep) this.trunks.near(p.x, p.z, r + 1, (t) => { const ox = p.x - t.x, oz = p.z - t.z, d = Math.hypot(ox, oz); if (d < r + t.r && d > 1e-6) out(ox / d, oz / d, r + t.r - d); });
    if (hit) { const l = Math.hypot(hit.nx, hit.nz) || 1; hit.nx /= l; hit.nz /= l; }
    return hit;
  }

  inside(x, z, y) { // is this point within a building or a parked car
    if (this.levels.under({ x, y, z })) return false; let yes = false;
    this.solids.near(x, z, .01, (rings) => {
      if (yes) return; let odd = false;
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
      yes = odd;
    });
    return yes;
  }

  // How far the line from a to b runs, 0 to 1, before a wall higher than it.
  clear(a, b) {
    let best = 1; const deep = this.levels.under(a), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z;
    this.walls.near(mx, mz, Math.hypot(dx, dz) / 2 + 1, (w) => {
      if (deep && w.foot === undefined) return; const ex = w.bx - w.ax, ez = w.bz - w.az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((w.ax - a.x) * ez - (w.az - a.z) * ex) / den, u = ((w.ax - a.x) * dz - (w.az - a.z) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1 && a.y + (b.y - a.y) * t < w.top && !(a.y + (b.y - a.y) * t < w.foot)) best = t;
    });
    return best;
  }

  // A free spot on the nearest street, looking along it.
  spot(x, z) {
    let r = null; for (let reach = 30; !r && reach < 800; reach *= 2) r = this.street(x, z, reach, (s) => s.kind !== 3 && s.w >= 3.5 && s.level !== 2);
    if (!r) return { x: 0, z: 0, heading: 0 };
    return { x: r.x, z: r.z, heading: Math.atan2(r.s.bx - r.s.ax, r.s.bz - r.s.az), name: r.s.name };
  }
}
