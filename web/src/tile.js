// One square of the city, 500 m wide, with everything that stands on it. To the pieces that draw houses, streets or lamps it is the world: they ask it for heights and
// streets and give it their walls. What it does not know itself it asks the city.
import * as THREE from 'three';
import { buildings } from './buildings.js';
import { furniture } from './furniture.js';
import { lampsOf } from './night.js';
import { houses } from './houses.js';
import { LOOKS, landmarks } from './landmarks.js';
import { photographed } from './photographed.js';
import { garages } from './garages.js';
import { gardens } from './gardens.js';
import { settle } from './homely.js';
import { gather } from './gather.js';
import { kombibad } from './kombibad.js';
import { pannenberg } from './pannenberg.js';
import { kittelburg } from './kittelburg.js';
import { burg } from './burg.js';
import { schloss } from './schloss.js';
import { walterscheidt } from './walterscheidt.js';
import { ncg } from './ncg.js';
import { pools } from './pools.js';
import { water } from './water.js';
import { footprints } from './lawn.js';
import { shops } from './shops.js';
import { rails as railway } from './rails.js';
import { joints } from './levels.js';
import { ground, railsBy, areasBy } from './streets.js';
import { lieOn, unstep } from './pieces.js';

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

const SITES = { kombibad, pannenberg, kittelburg, schloss, burg, walterscheidt, ncg }; // places that are drawn by hand as a whole, by `look` in sites/*.json

export class Tile {
  constructor(city, name, data, image, day) {
    const [i, j] = name.split('_').map(Number), s = city.city.tile; Object.assign(this, { city, key: name, image, day, x0: i * s, z0: j * s + city.city.off, x1: i * s + s, z1: j * s + city.city.off + s, rim: data.ground.rim });
    this.plots = []; this.group = new THREE.Group(); this.mats = city.mats; this.streets = city.streets; this.walls = new Hash(); this.solids = new Hash(); this.trunks = new Hash(); this.decks = new Hash();
    this.t = unstep(data.terrain); this.open = joints(data.joints);
    const own = city.city.tiles[name], put = (o) => this.group.add(o);
    this.steps = [ // each takes a few milliseconds or gives way every now and then, so that walking on is smooth while a tile is built
      () => ground(this, city.anisotropy, data.areas.cut), () => areasBy(this, data.areas), function* () { put(yield* water(this, data.water)); }.bind(this), () => railsBy(this, own.rails.map((q) => q.map((v) => v / 10))), () => city.levels.add(this, data.levels), () => put(buildings(this, data.buildings, this.mats)),
      ...Array.from({ length: Math.ceil(data.houses.length / 120) }, (_, k) => function* () { this.fronts ??= data.shops.shops; this.numbers ??= data.numbers; this.doors ??= data.doors; this.garageDoors ??= data.garages; put(yield* houses(this, data.houses, this.mats, { ...photographed(data.facades), ...LOOKS }, data.roofs, k * 120, k * 120 + 120)); }.bind(this)),
      function* () { put(yield* shops(this, data.shops, this.mats)); }.bind(this), () => { put(landmarks(this, this.mats)); put(garages(this, data.garages)); }, function* () { put(yield* railway(this, data.rail, city.trains)); }.bind(this), () => { put(pools(this, data.sites.pools)); for (const s of data.sites.sites) put(SITES[s.look](this, s)); }, () => { const f = furniture(this, data.props, this.mats, data.furniture, city.small); put(f); this.look = f.userData.look; this.signals = f.userData.signals; this.stops = f.userData.stops; this.placed = f.userData.items; this.lamps = [...lampsOf(this.placed), ...(this.lanterns ?? [])]; this.shopfronts = data.shops.shops.map(([x, z, nx, nz, w]) => [x / 10, z / 10, nx / 1000, nz / 1000, w / 10]); city.cars.add(this, data.props.cars); },
      function* () { city.household.add(this, yield* settle(this, data, this.placed, city.small)); this.homes = this.placed = null; }.bind(this),
      ...gardens(this, data.gardens, this.mats, city.greenery, data.garages),
      function* () { this.footprints = yield* footprints(this); yield* gather(this.group); this.fading = []; this.group.traverse((o) => { if (o.userData.far < 9000) this.fading.push(o); }); }.bind(this),
    ];
  }
  #now = null; get busy() { return !!this.#now; } // in the middle of a step
  step() { this.#now ??= this.steps.shift()?.(); const r = this.#now?.next?.(); this.waits = r?.value === 'wait'; if (!r || r.done) this.#now = null; return !this.#now && !this.steps.length; } // a step may hand back a generator, which is then taken a bit at a time; true when all is done. waits: nothing to do for now but wait for the graphics card

  wall(a, b, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top }); }
  block(a, b, foot, stop, top) { this.walls.add(a[0], a[1], b[0], b[1], { ax: a[0], az: a[1], bx: b[0], bz: b[1], top, foot, stop }); } // stops only what is between these two heights, and blocks the view up to `top`
  solid(rings) { this.plots.push(rings); const xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]); this.solids.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), rings); }
  trunk(x, z, r) { this.trunks.add(x, z, x, z, { x, z, r }); }
  deck(q) { const xs = q.map((p) => p[0]), zs = q.map((p) => p[2]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; this.decks.add(...box, q); if (q.some((p) => !this.has(p[0], p[2]))) { this.city.across.add(...box, q); (this.across ??= []).push([...box, q]); } } // a floor above the ground, four corners [x, y, z]
  street(...a) { return this.city.street(...a); }
  has(x, z) { return x >= this.x0 && x < this.x1 && z >= this.z0 && z < this.z1; }

  height(x, z, y) { return this.has(x, z) || !this.city.tileAt(x, z) ? this.raised(x, z, y, this.bed?.(x, z)?.y ?? this.lie(x, z) + (this.dip?.(x, z) ?? 0)) : this.city.height(x, z, y); }
  raised(x, z, y = 1e9, best) { // the highest floor that somebody at height y stands on or can step up to
    const seen = (q) => { for (const [a, b, c] of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) { const D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D; if (u > -1e-3 && v > -1e-3 && u + v < 1.001) { const h = u * a[1] + v * b[1] + (1 - u - v) * c[1] - .1; if (h > best && h < y + .6) best = h; } } }; this.decks.near(x, z, .01, seen); this.city.across.near(x, z, .01, seen); return best; // the second: floors that reach over from the tile next to this one
  }
  // Same triangles as the drawn ground, so nothing floats or sinks. The points reach one step beyond the tile.
  lie(x, z) { return lieOn(this.t, x, z); }

  dispose() { // gives the memory back; materials that all tiles share stay
    for (const d of this.across ?? []) this.city.across.drop(...d); this.city.cars.remove(this); this.city.greenery.remove(this); this.city.household.remove(this); this.city.levels.remove(this); this.footprints?.geometry.dispose(); this.image.close?.(); this.day.close?.();
    this.group.traverse((o) => { if (!o.isMesh) return; o.isBatchedMesh || o.isInstancedMesh ? o.dispose() : 0; o.geometry.dispose(); for (const m of [o.material].flat()) if (!this.city.shared.has(m) && !m.userData.shared) { if (m.userData.own) m.map?.dispose(); m.dispose(); } });
  }
}
