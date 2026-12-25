// One square of the city, 500 m wide, with everything that stands on it. To the pieces that draw houses, streets or lamps it is the world: they ask it for heights and
// streets and give it their walls. What it does not know itself it asks the city.
import * as THREE from 'three';
import { buildings } from './buildings.js';
import { furniture } from './furniture.js';
import { houses } from './houses.js';
import { LOOKS, landmarks } from './landmarks.js';
import { photographed } from './photographed.js';
import { garages } from './garages.js';
import { gardens } from './gardens.js';
import { gather } from './gather.js';
import { kombibad } from './kombibad.js';
import { pools } from './pools.js';
import { shops } from './shops.js';
import { ground, roads, areas } from './streets.js';
import { SEA } from './pieces.js';

const CELL = 24, key = (cx, cz) => cx * 4096 + cz;
export class Hash { // things found by where they are
  constructor() { this.m = new Map(); }
  add(x0, z0, x1, z1, item) {
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
      for (let cz = Math.floor(Math.min(z0, z1) / CELL); cz <= Math.floor(Math.max(z0, z1) / CELL); cz++) {
        const k = key(cx, cz), l = this.m.get(k);
        if (l) l.push(item); else this.m.set(k, [item]);
      }
  }
  drop(x0, z0, x1, z1, item) { // the same numbers as when it was added
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
      for (let cz = Math.floor(Math.min(z0, z1) / CELL); cz <= Math.floor(Math.max(z0, z1) / CELL); cz++) { const l = this.m.get(key(cx, cz)), i = l?.indexOf(item) ?? -1; if (i >= 0) l.splice(i, 1); }
  }
  near(x, z, r, visit) {
    const seen = new Set();
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
        for (const i of this.m.get(key(cx, cz)) ?? []) if (!seen.has(i)) { seen.add(i); visit(i); }
  }
}

const SITES = { kombibad }; // places that are drawn by hand as a whole, by `look` in sites/*.json

export class Tile {
  constructor(city, name, data, image, day) {
    const [i, j] = name.split('_').map(Number), s = city.city.tile; Object.assign(this, { city, key: name, image, day, x0: i * s, z0: j * s + city.city.off, x1: i * s + s, z1: j * s + city.city.off + s, rim: data.ground.rim });
    this.group = new THREE.Group(); this.mats = city.mats; this.streets = city.streets; this.walls = new Hash(); this.solids = new Hash(); this.trunks = new Hash();
    const t = this.t = data.terrain; for (let k = 0; k < t.cm.length; k++) if (k % t.cols) t.cm[k] += t.cm[k - 1]; // stored as steps along each row
    const own = city.city.tiles[name], put = (o) => this.group.add(o);
    this.steps = [ // each takes some milliseconds, so that walking on is smooth while a tile is built
      () => ground(this, city.anisotropy, data.areas.cut), () => areas(this, data.areas), () => roads(this, own), () => put(buildings(this, data.buildings, this.mats)),
      ...Array.from({ length: Math.ceil(data.houses.length / 120) }, (_, k) => () => put(houses(this, data.houses, this.mats, { ...photographed(data.facades), ...LOOKS }, data.roofs, k * 120, k * 120 + 120))),
      () => put(shops(this, data.shops, this.mats)), () => { put(landmarks(this, this.mats)); put(garages(this, data.garages)); }, () => { put(pools(this, data.sites.pools)); for (const s of data.sites.sites) put(SITES[s.look](this, s)); }, () => { const f = furniture(this, data.props, this.mats, data.furniture, city.small); put(f); this.look = f.userData.look; city.cars.add(this, data.props.cars); },
      ...gardens(this, data.gardens, this.mats, city.greenery),
      () => { gather(this.group); this.fading = []; this.group.traverse((o) => { if (o.userData.far < 9000) this.fading.push(o); }); },
    ];
  }
  step() { this.steps.shift()?.(); return !this.steps.length; } // true when it is done

  wall(a, b, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top }); }
  solid(rings) { const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]); this.solids.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), rings); }
  trunk(x, z, r) { this.trunks.add(x, z, x, z, { x, z, r }); }
  street(...a) { return this.city.street(...a); }
  has(x, z) { return x >= this.x0 && x < this.x1 && z >= this.z0 && z < this.z1; }

  height(x, z) { return this.has(x, z) || !this.city.tileAt(x, z) ? this.lie(x, z) + (this.dip?.(x, z) ?? 0) : this.city.height(x, z); }
  // Same triangles as the drawn ground, so nothing floats or sinks. The points reach one step beyond the tile.
  lie(x, z) {
    const { x0, z0, step, cols, rows, cm } = this.t;
    const u = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) / step));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i;
    const p = cm[k], q = cm[k + 1], r = cm[k + cols], s = cm[k + cols + 1];
    return (a + b <= 1 ? p + a * (q - p) + b * (r - p) : s + (1 - a) * (r - s) + (1 - b) * (q - s)) / 100 - SEA;
  }

  dispose() { // gives the memory back; materials that all tiles share stay
    this.city.cars.remove(this); this.city.greenery.remove(this); this.image.close?.(); this.day.close?.();
    this.group.traverse((o) => { if (!o.isMesh) return; o.isBatchedMesh || o.isInstancedMesh ? o.dispose() : 0; o.geometry.dispose(); for (const m of [o.material].flat()) if (!this.city.shared.has(m) && !m.userData.shared) { if (m.userData.own) m.map?.dispose(); m.dispose(); } });
  }
}
