// The city: what is known of all of it from the start (city.json), the squares of 1 km with trees and blocks for houses that are loaded within 2 km of the player (data/far/, tools/world/squares.py),
// the tiles of 500 m with everything in them close by, and the questions the game asks:
// how high is the ground here, which street is this, what would I bump into.
import * as THREE from 'three';
import { paint, SURFACES, DEEP } from './textures.js';
import { backdrop } from './backdrop.js';
import { pylons } from './pylons.js';
import { trees } from './trees.js';
import { fleet } from './cars.js';
import { greenery } from './gardens.js';
import { household } from './homely.js';
import { Tile, Hash } from './tile.js';
import { meadow } from './lawn.js';
import { roadPlan } from './roadplan.js';
import { Trains } from './trains.js';
import { daylight } from './daylight.js';
import { shine } from './night.js';
import { Levels } from './levels.js';
import { spent } from './press.js';
import { half, release } from './thrift.js';
import { mesh, SEA } from './pieces.js';
export { SEA };
import { NEAR } from './windows.js';
import { fine } from './settings.js';
import { assetURL } from './assets.js';

async function load(url, onBytes = () => {}) {
  const r = await fetch(assetURL(url));
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const parts = [], reader = r.body.getReader();
  for (let c; !(c = await reader.read()).done;) { parts.push(c.value); onBytes(c.value.length); }
  return new Blob(parts);
}
const bytesOf = (text) => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text); const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; }; // a loop, since Uint8Array.from with a function takes ten times as long: 30 ms for a tile, in one go
const unzip = (text) => new Response(new Blob([bytesOf(text)]).stream().pipeThrough(new DecompressionStream('gzip'))), unpack = async (blob) => unzip(JSON.parse(await blob.text())).json(); // zipped inside a json file, since shared pages do not serve .bin files
export const fetchPacked = async (url) => unpack(await load(url));
const picture = (blob, how) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...how }), UP = { imageOrientation: 'flipY' };

export async function loadCity(progress) {
  const total = Number(await (await fetch(assetURL('./data/size.json'))).text()); let got = 0; // written by tools/build_world.py
  const bytes = (n) => { got += n; progress(Math.min(1, got / total)); };
  const scan = async (name, url) => [name, await load(url, bytes).then(async (b) => picture(b, { ...UP, ...await half(b) }))];
  const [city, sheet, sky, ...scans] = await Promise.all([load('./data/city.json', bytes).then(unpack), load('./data/city.webp', bytes).then((b) => picture(b)), scan('sky', './sky/sky.webp'), scan('leaves', './trees/leaves.webp'), ...SURFACES.flatMap((n) => [n, n !== 'litter' && `${n}-n`, DEEP[n] && `${n}-d`].filter(Boolean)).map((n) => scan(n, `./textures/${n}.webp`))]);
  return { city, sheet, sky: sky[1], scans: Object.fromEntries(scans), bytes };
}

export class World {
  #fetching = new Map(); #work = []; #steps = []; #far = new Map(); #at = { x: 0, z: 0 }; #bytes;
  constructor({ city, sheet, scans, bytes }, { small, anisotropy, renderer, view }) {
    this.group = new THREE.Group(); this.city = city; this.sheet = sheet; this.small = small; this.anisotropy = anisotropy; this.renderer = renderer; this.running = false; // whether pictures are being drawn all the time
    this.drawn = false; this.#bytes = bytes; this.open = Promise.resolve();
    this.mats = paint(anisotropy, scans); this.shared = new Set(Object.values(this.mats)); this.places = city.places; [this.x0, this.z0, this.x1, this.z1] = city.bounds;
    this.tiles = new Map(); this.streets = new Hash(); this.trunks = new Hash(); this.across = new Hash(); this.names = new Map(); this.roads = []; this.levels = new Levels();
    this.REACH = small ? 300 : 360; // tiles nearer than this are built, and dropped again a little further away. Beyond it the blocks of the squares look nearly the same, and roam() looks ahead while you drive
    this.FAR = view; /* metres, from the settings */ this.squares = new Map(); for (const k of Object.keys(city.tiles)) { const s = this.squareOf(k); (this.squares.get(s) ?? this.squares.set(s, { tiles: [], there: false }).get(s)).tiles.push(k); }
    for (const t of Object.values(city.tiles)) for (const r of t.roads) {
      this.roads.push(r); const [q, w, kind, name, , level] = r;
      for (let i = 0; i + 3 < q.length; i += 2) { const s = { ax: q[i] / 10, az: q[i + 1] / 10, bx: q[i + 2] / 10, bz: q[i + 3] / 10, w, kind, name, level }; this.streets.add(s.ax, s.az, s.bx, s.bz, s); if (name) (this.names.get(name) ?? this.names.set(name, []).get(name)).push(s); }
    }
    this.#horizon(city.horizon); this.trunk = (x, z, r) => this.trunks.add(x, z, x, z, { x, z, r }); this.backdrop = backdrop(this); this.trees = trees(this, this.mats, small ? 10000 : 60000); this.cars = fleet(small); this.trains = new Trains(this, city.rail); this.greenery = greenery(this.mats, small); this.household = household(small); this.lawn = meadow(this, small); this.wear = small ? () => false : roadPlan(this); this.group.add(this.lawn.group, this.backdrop.group, pylons(this, city.lines), this.trees, this.cars.group, this.greenery.group, this.household.group, this.trains.group);
    spent([sheet, ...Object.values(scans)]); this.walls = this.#all('walls'); this.solids = this.#all('solids');
  }

  // Tiles
  keyAt(x, z) { return `${Math.floor(x / this.city.tile)}_${Math.floor((z - this.city.off) / this.city.tile)}`; }
  tileAt(x, z) { return this.tiles.get(this.keyAt(x, z)); }
  #all(what) { return { near: (x, z, r, visit) => { for (const t of this.tiles.values()) if (x + r > t.x0 - 60 && x - r < t.x1 + 60 && z + r > t.z0 - 60 && z - r < t.z1 + 60) t[what].near(x, z, r, visit); this.cars[what].near(x, z, r, visit); this.trains[what].near(x, z, r, visit); if (what === 'walls') this.traffic?.walls.near(x, z, r, visit); } }; } // houses reach over the edge of their tile
  squareOf(key) { return key.split('_').map((v) => Math.floor(v / this.city.square)).join('_'); }
  #distance(key, x, z, n = 1) { const [i, j] = key.split('_').map(Number), s = this.city.tile * n, a = i * s, b = j * s + this.city.off; return Math.hypot(Math.max(a - x, 0, x - a - s), Math.max(b - z, 0, z - b - s)); }
  #wanted(x, z, reach) { return Object.keys(this.city.tiles).map((k) => [this.#distance(k, x, z), k]).filter(([d]) => d < reach).sort((a, b) => a[0] - b[0]).map(([, k]) => k); }

  // Call it with the player's place a few times a second: it fetches what is near and drops what is far.
  roam(x, z) {
    this.#at = { x, z }; this.#spread(x, z, this.FAR);
    for (const k of this.#wanted(x, z, this.REACH)) if (!this.tiles.has(k) && !this.#fetching.has(k) && this.#fetching.size < 4) this.#fetch(k);
    for (const [k, t] of this.tiles) if (this.#distance(k, x, z) > this.REACH + 150) { this.#drop(k, t); break; }
  }
  // The squares: fetched within reach, the nearest first, and dropped again when they are 400 m further off than what is wanted at most.
  #spread(x, z, reach, most = 3) {
    const n = this.city.square; for (const [d, k] of [...this.squares.keys()].filter((k) => !this.squares.get(k).there && !this.#far.has(k)).map((k) => [this.#distance(k, x, z, n), k]).filter(([d]) => d < reach).sort((a, b) => a[0] - b[0])) { if (this.#far.size >= most) break; this.#gather(k); }
    for (const [k, s] of this.squares) if (s.there && this.#distance(k, x, z, n) > this.FAR + 400) { s.there = false; for (const t of s.tiles) delete this.city.tiles[t].walks; this.backdrop.remove(k); this.trees.userData.remove(k); break; }
  }
  #gather(key) {
    const s = this.squares.get(key), gone = () => this.#distance(key, this.#at.x, this.#at.z, this.city.square) > this.FAR + 400;
    this.#far.set(key, load(`./data/far/${key}.json`, this.drawn ? undefined : this.#bytes).then((b) => this.#calm((pause) => this.#unpack(b, pause))).then(async (d) => {
      const blob = new Blob([bytesOf(d.webp)]), image = await picture(blob, await half(blob)); this.failed = null; this.tries = 0;
      this.#steps.push((function* () { if (gone()) { image.close(); return; } yield* this.backdrop.add(key, d.tiles, image); yield* this.trees.userData.add(key, d.tiles); for (const t of s.tiles) this.city.tiles[t].walks = d.tiles[t].walks; s.there = true; }).call(this));
      this.#steps.at(-1).key = key;
    }).catch((e) => this.#missed(this.#far, key, e)));
  }
  // Unpacks files one after the other while the game runs, with a pause before each part of the work: it does not count in build(), so it must not pile up in one frame.
  #calm(work) { if (!this.drawn) return work(() => {}); const pause = () => new Promise((r) => setTimeout(r, 12)), mine = this.open.then(() => work(pause)); this.open = mine.catch(() => {}); return mine; }
  async #unpack(blob, pause) { const text = JSON.parse(await blob.text()); await pause(); const plain = await unzip(text).text(); await pause(); return JSON.parse(plain); }
  #missed(list, key, e) { list.delete(key); if ((this.tries = (this.tries ?? 0) + 1) > 6) this.failed = e; } // the next roam() tries again
  // Resolves when everything within reach is built. Without a drawing loop it does the building itself.
  async arrive(x, z, reach = 60) {
    for (const [k, t] of [...this.tiles]) if (this.#distance(k, x, z) > this.REACH + 150) this.#drop(k, t); // after a leap, before anything new comes: tiles 3.2 km apart share a place in the picture of the light (daylight.js)
    this.#at = { x, z }; const n = this.city.square, near = Math.max(700, reach), around = [...this.squares.keys()].filter((k) => this.#distance(k, x, z, n) < near), keys = this.#wanted(x, z, reach); this.#spread(x, z, near, 99); for (const k of keys) if (!this.tiles.has(k) && !this.#fetching.has(k)) this.#fetch(k);
    while (keys.some((k) => !this.tiles.has(k)) || around.some((k) => !this.squares.get(k).there)) { if (this.failed) throw this.failed; if (!this.running) while (this.#work.length || this.#steps.length) this.build(1e3); await new Promise((r) => setTimeout(r, 4)); }
  }
  #fetch(key) {
    const job = load(`./data/tiles/${key}.json`, this.drawn ? undefined : this.#bytes).then((b) => this.#calm(async (pause) => {
      const d = await this.#unpack(b, pause), { cover } = d.gardens; await pause(); const [ground, day, bits] = await Promise.all([picture(new Blob([bytesOf(d.ground.webp)])), picture(new Blob([bytesOf(d.light)])), unzip(cover.bits).arrayBuffer()]); cover.bits = new Uint8Array(bits); this.#work.push(new Tile(this, key, d, ground, day)); this.failed = null; this.tries = 0;
    })).catch((e) => this.#missed(this.#fetching, key, e));
    this.#fetching.set(key, job);
  }
  // Builds what has arrived, one step after the other, for about so many milliseconds.
  build(ms) {
    const end = performance.now() + ms;
    while (this.#steps.length && performance.now() < end) { const s = this.#steps[0]; if (s.next().done) { this.#steps.shift(); this.#far.delete(s.key); } } // small steps, so they go first
    while (this.#work.length && performance.now() < end) {
      const [d, t] = this.#work.map((t) => [this.#distance(t.key, this.#at.x, this.#at.z), t]).reduce((a, b) => (!a[1].busy && (b[1].busy || b[0] < a[0]) ? b : a)); // the nearest first, but no step is left half done
      if (d > this.REACH + 150) { this.#work.splice(this.#work.indexOf(t), 1); this.#fetching.delete(t.key); t.dispose(); continue; } // you have moved on
      if (!t.step()) { if (t.waits) break; continue; }
      if (!t.lit) { t.lit = true; t.steps.push(() => daylight(t.day, [t.x0, t.z0, t.x1, t.z1], (x, z) => t.lie(x, z), this.drawn ? this.renderer : null, t.lamps, t.shopfronts)); continue; }
      if (this.running && !t.warmed) { t.warmed = true; release(t.group); t.steps.push(() => this.warm(t.group)); continue; } // what the graphics card needs for it goes there first, a bit at a time
      this.#work.splice(this.#work.indexOf(t), 1); this.#fetching.delete(t.key); this.tiles.set(t.key, t); shine(t.key, t.lamps); this.group.add(t.group); if (!t.warmed) release(t.group);
      this.backdrop.show(t.key, false); this.trees.userData.settle(t.key); this.#changed();
    }
  }
  #drop(key, t) { this.tiles.delete(key); shine(key, null); this.group.remove(t.group); t.dispose(); this.backdrop.show(key, true); this.trees.userData.settle(key); this.#steps.push(daylight(null, [t.x0, t.z0, t.x1, t.z1], null, this.renderer)); this.#changed(); }
  #changed() { this.version = (this.version ?? 0) + 1; this.fading = [...this.tiles.values()].flatMap((t) => t.fading); this.thinAt = null; }

  // Small things far away are not drawn. A group with userData.look(p), or a tile with look(p), picks for itself what to draw from here.
  thin(p) { const now = Date.now() / 1000; for (const o of this.group.children) o.userData.look?.(p); for (const t of this.tiles.values()) { t.look?.(p); t.signals?.step(now); } for (const o of this.fading ?? []) o.visible = o.boundingSphere.center.distanceTo(p) - o.boundingSphere.radius < (o.userData.panes ? NEAR.value + 1 : o.userData.far * fine.k); }

  // Where things stand: the ground, or the carriageway, which lies lower (streets.js sets dip). Without its tile, a place only has a rough height.
  // y: how high up something is, to tell whether it is on a bridge or below it; Infinity for the topmost. Without y it is the ground, or the platform of a station.
  surface(x, z, y) { return Math.max(this.height(x, z, y), this.tileAt(x, z)?.bed?.(x, z)?.top ?? -1e9); } // of the water, where there is some
  height(x, z, y) { const l = this.levels.height(x, z, y); if (l !== null) return l; const t = this.tileAt(x, z); return t ? t.height(x, z, y) : this.lie(x, z); }
  lie(x, z) {
    const t = this.tileAt(x, z); if (t) return t.lie(x, z);
    const { tile, off, coarse, tiles } = this.city, X = Math.min(this.x1 - .01, Math.max(this.x0, x)), Z = Math.min(this.z1 - .01, Math.max(this.z0, z)), i = Math.floor(X / tile), j = Math.floor((Z - off) / tile), c = tiles[`${i}_${j}`]; if (!c) return 0;
    const n = tile / coarse + 1, u = (X - i * tile) / coarse, v = (Z - off - j * tile) / coarse, a = Math.min(n - 2, Math.floor(u)), b = Math.min(n - 2, Math.floor(v)), f = u - a, g = v - b, k = b * n + a, h = c.dm;
    return ((h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + n] * (1 - f) + h[k + n + 1] * f) * g) / 10 - SEA;
  }

  // The hills around the city, a point every 150 m. They end where the city ends: squares at its edge are split so finely that the edge falls on their sides, and there they take the city's own height.
  #horizon({ x0, z0, step, cols, rows, m }) {
    const FINE = step / 3, UNDER = 40, NEXT = .3, pos = [], col = [], index = [], seen = new Map(), c = new THREE.Color(), ours = (x, z) => this.city.tiles[this.keyAt(x, z)], dark = new THREE.Color('#0b0b0a');
    const raw = (x, z) => { const u = (x - x0) / step, v = (z - z0) / step, a = Math.min(cols - 2, Math.floor(u)), b = Math.min(rows - 2, Math.floor(v)), f = u - a, g = v - b, k = b * cols + a; return (m[k] * (1 - f) + m[k + 1] * f) * (1 - g) + (m[k + cols] * (1 - f) + m[k + cols + 1] * f) * g - SEA; };
    const point = (x, z, below) => { // below: the dark floor under the city: nothing may shine through the hair-thin seams of a road
      const key = `${x},${z},${below}`; if (seen.has(key)) return seen.get(key);
      const own = !below && [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [x + a * .02, z + b * .02]).find(([a, b]) => ours(a, b)), h = raw(x, z), i = Math.round((x - x0) / step), j = Math.round((z - z0) / step);
      c.set(h + SEA > 130 ? (i * 7 + j * 13) % 3 ? '#5f7c43' : '#6d8a4c' : (i * 5 + j * 3) % 4 ? '#93a36c' : '#a59f80'); if (below) c.copy(dark);
      pos.push(x, own ? this.lie(...own) - NEXT : h - (below ? UNDER : 3), z); col.push(c.r, c.g, c.b); seen.set(key, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    const square = (x, z, s, below) => { const [a, b, d, e] = [point(x, z, below), point(x, z + s, below), point(x + s, z, below), point(x + s, z + s, below)]; index.push(a, b, d, d, b, e); };
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const x = x0 + i * step, z = z0 + j * step, parts = []; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) parts.push([x + a * FINE, z + b * FINE]);
      const inside = parts.map(([a, b]) => !!ours(a + FINE / 2, b + FINE / 2)), all = inside.every(Boolean), near = all || [-1, 1].some((d) => ours(x + step / 2 + d * step, z + step / 2) || ours(x + step / 2, z + step / 2 + d * step) || ours(x + step / 2 + d * step, z + step / 2 + step) || ours(x + step / 2 + d * step, z + step / 2 - step));
      if (all || !near && !inside.some(Boolean)) square(x, z, step, all); else parts.forEach(([a, b], k) => square(a, b, FINE, inside[k]));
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

  // Whether something this tall, standing at height y, can touch a wall: walls of bridges and tunnels only count on their own level, houses not from within a tunnel (deep).
  meets(w, y, tall, deep) { return w.foot === undefined ? !deep : y <= w.stop && y + tall >= w.foot; }

  // Pushes a round thing out of walls and trees. Returns the sum of the push, or null.
  push(p, r) {
    let hit = null; const deep = this.levels.under(p), y = p.y ?? this.height(p.x, p.z);
    const out = (nx, nz, by) => { p.x += nx * by; p.z += nz * by; hit ??= { nx: 0, nz: 0 }; hit.nx += nx; hit.nz += nz; };
    this.walls.near(p.x, p.z, r, (w) => {
      if (w.low && p.y > w.top - .6) return; // the edge of a platform, for somebody who stands on it
      if (!this.meets(w, y, 1.8, deep)) return;
      const dx = w.bx - w.ax, dz = w.bz - w.az, t = Math.min(1, Math.max(0, ((p.x - w.ax) * dx + (p.z - w.az) * dz) / (dx * dx + dz * dz || 1)));
      const ox = p.x - w.ax - dx * t, oz = p.z - w.az - dz * t, d = Math.hypot(ox, oz);
      if (d < r && d > 1e-6) out(ox / d, oz / d, r - d);
    });
    const round = (t) => { const ox = p.x - t.x, oz = p.z - t.z, d = Math.hypot(ox, oz); if (d < r + t.r && d > 1e-6) out(ox / d, oz / d, r + t.r - d); };
    if (!deep) { this.trunks.near(p.x, p.z, r + 1, round); this.trees.userData.near(p.x, p.z, r + 1, round); this.tileAt(p.x, p.z)?.trunks.near(p.x, p.z, r + 1, round); }
    if (hit) { const l = Math.hypot(hit.nx, hit.nz) || 1; hit.nx /= l; hit.nz /= l; }
    return hit;
  }

  inside(x, z, y) { // is this point within a building or a parked car, or where there is no city (yet)
    if (!this.tileAt(x, z)) return true;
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
      if (w.moving || deep && w.foot === undefined) return; const ex = w.bx - w.ax, ez = w.bz - w.az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((w.ax - a.x) * ez - (w.az - a.z) * ex) / den, u = ((w.ax - a.x) * dz - (w.az - a.z) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1 && a.y + (b.y - a.y) * t < w.top && !(a.y + (b.y - a.y) * t < w.foot)) best = t;
    });
    return best;
  }

  // A free spot on the nearest street, looking along it.
  spot(x, z) {
    let r = null; for (let reach = 30; !r && reach < 8000; reach *= 2) r = this.street(x, z, reach, (s) => s.kind !== 3 && s.w >= 3.5 && s.level !== 2);
    if (!r) return { x: 0, z: 0, heading: 0 };
    return { x: r.x, z: r.z, heading: Math.atan2(r.s.bx - r.s.ax, r.s.bz - r.s.az), name: r.s.name, w: r.s.w };
  }
}
