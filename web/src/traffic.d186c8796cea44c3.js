// Cars that drive by themselves around the player: they keep to their lane, follow each other, stop at lights, barriers and for people who cross, and give way by the German rules.
// Where they can drive is in lanes.js. They are only there near the player; far away and out of sight they come and go.
import * as THREE from 'three';
import { Lanes, Path } from './lanes.js';
import { Buses, DOOR } from './buses.js';
import { Riders } from './riders.js';
import { cars as lights } from './signals.js';
import { boards } from './bays.js';
import { HOME } from './station.js';
import { chosen } from './settings.js';
import { assetURL } from './assets.js';

const ARRIVE = '7'; // the bay of the bus station where buses only arrive
const GO = 4, YELLOW = 2, PULL = 1.7, EASE = 2, HARD = 6.5, GAP = 2, TIME = 1.25; // speeding up, braking gently and hard, m/s²; metres and seconds behind the car ahead
const UP = .1, DENSE = [1.15, .8, .16]; // cars for every 100 m of street, by class of street
const clamp = THREE.MathUtils.clamp, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), P = {}, Q = {};
const follow = (gap, v, lead, least = GAP) => { const want = least + Math.max(0, v * TIME + v * (v - lead) / (2 * Math.sqrt(PULL * EASE))); return PULL * (1 - (want / Math.max(gap, .1)) ** 2); }; // the Intelligent Driver Model of Treiber, Hennecke and Helbing

const halt = (d, v, least) => { const left = d - least; if (left < .25 && v < .4) return -3; return 3 * (1.6 - v * v / 2 / Math.max(left, .05)); }; // comes to a stand so far before a line

const BUS = { head: [.93, .85, 6.05], tail: [1.02, 1.12, -6.05] }; // where its lights are (buses.js)

class Car {
  constructor(shape, path, s) { Object.assign(this, { shape, path, s, v: 0, a: 0, think: Math.random() * .1, waits: 0, why: '', brake: 0, blink: 0, spin: 0, steer: 0, y: undefined, age: 0, ghost: 0, stood: 0, held: 0, wish: 0, left: 0, tail: 0 }); this.half = shape.long / 2; this.place(); }
  get front() { return this.s + this.half; }
  place() { // the axles stand on the path
    const { path, shape: m } = this; path.at(this.s + m.front, P); path.at(this.s + m.rear, Q); P.x += P.dz * this.left; P.z -= P.dx * this.left; Q.x += Q.dz * this.tail; Q.z -= Q.dx * this.tail; const dx = P.x - Q.x, dz = P.z - Q.z, l = Math.hypot(dx, dz) || 1; this.dx = dx / l; this.dz = dz / l; this.x = Q.x - this.dx * m.rear; this.z = Q.z - this.dz * m.rear; this.fx = P.x; this.fz = P.z; this.rx = Q.x; this.rz = Q.z; this.steer = clamp(wrap(Math.atan2(P.dx, P.dz) - Math.atan2(dx, dz)), -.6, .6);
  }
}
const within = (b, x, z, r) => { const ex = x - b.x, ez = z - b.z; return Math.abs(ex * b.dx + ez * b.dz) < b.half + r && Math.abs(ex * b.dz - ez * b.dx) < b.wide + r; }; // is a point in a body, or nearer than r to it

export class Traffic {
  constructor(world, small) {
    Object.assign(this, { world, small, group: new THREE.Group(), list: [], near: [], reach: small ? 150 : 250, most: small ? 10 : 36, room: 1.5, clock: () => Date.now() / 1000, age: 0, late: 0, wild: 0, removed: 0, honks: [], names: [], served: new WeakMap(), guest: null, called: null });
    this.walls = { near: (x, z, r, visit) => this.#walls(x, z, r, visit) };
  }
  // router: the streets of the map, which come after the first picture
  async start(router) { const looks = await this.world.cars.movers(Math.ceil(this.most * this.room)); if (!looks) return; this.looks = looks; const list = await fetch(assetURL('./data/buses.json')).then((r) => r.json()).then((d) => { this.names = d.names ?? []; this.edges = d.bays ?? []; return d.lines; }, () => []), lanes = new Lanes(this.world, router); this.lines = lanes.lines(router.ways, list, this.edges); this.buses = new Buses(this.small ? 2 : 6, this.world.anisotropy, lanes.signs, this.small); this.riders = new Riders(this.small ? 1 : 3); this.group.add(looks.group, this.buses.group, this.riders.group); this.lanes = lanes; }

  // Once a frame. eye: the player or their car; people: everybody on foot; view: { x, z, yaw } of the camera.
  step(dt, eye, me, ride, people, view) {
    if (!this.lanes) return; this.age += dt; this.eye = eye; const now = this.clock(); this.#bodies(me, ride, people);
    if ((this.late += dt) > .3) { this.late = 0; this.#around(eye); this.#come(eye, view); this.#signs(eye); }
    this.list = this.list.filter((c) => {
      if (c.shape.bus) this.#halt(c, dt); c.age += dt; c.ghost = Math.max(0, c.ghost - dt); if ((c.think -= dt) <= 0) { c.think = .08 + Math.random() * .04; c.a = this.#decide(c, now); }
      const v = c.v; c.v = Math.max(0, c.v + c.a * dt); c.s += (v + c.v) / 2 * dt; c.stood = c.v < .15 ? c.stood + dt : 0; if (c.at || /^(light|rail|stop|you)$/.test(c.why) || !(Math.hypot(c.x - c.wasX, c.z - c.wasZ) < 2.5)) { c.held = 0; c.wasX = c.x; c.wasZ = c.z; } else c.held += dt; const go = (v + c.v) / 2 * dt, out = go * .13; c.left += clamp(c.wish - c.left, -out, out); c.tail += (c.left - c.tail) * Math.min(1, go / (c.shape.front - c.shape.rear)); c.place(); c.spin += (v + c.v) / 2 * dt / c.shape.radius; const slows = c.a < -.7 && c.v > .1 || c.v < .15 ? 1 : 0; c.brake += (slows - c.brake) * Math.min(1, dt * 14);
      const far = Math.hypot(c.x - eye.x, c.z - eye.z); if (far > this.reach * 1.3 || c.path.end && c.front > c.path.long - .5 || !this.world.tileAt(c.x, c.z) || this.#lost(c, far, view)) { if (c === this.guest) { c.edge = true; c.v = 0; this.#draw(c, dt, far); return true; } this.#leave(c); return false; }
      this.#draw(c, dt, far); return true;
    }); this.looks.step(view, now); this.buses.step(view, now); this.riders.step({ x: view.x, z: view.z });
  }
  shining() { return this.list.map((c) => ({ x: c.x, y: c.y, z: c.z, heading: Math.atan2(c.dx, c.dz), long: c.shape.long, lamps: c.shape.bus ? BUS : c.shape.bike ? null : this.world.cars.model({ model: c.shape.k }).lamps, bike: c.shape.bike, brake: c.brake > .4 })); } // whose lights are on in the evening (night.js)
  #leave(c) { for (const m of c.path.marks) if (m.kind === 'slim') m.way.users.delete(c); for (const k of c.path.spans) k.way.users.delete(c); c.path.tail.way.users.delete(c); this.#drawer(c.shape).free(c.i); }
  #drawer(m) { return m.bus ? this.buses : m.bike ? this.riders : this.looks; }
  #lost(c, far, view) { // whoever cannot get on is taken away where nobody sees it, or passes through what blocks it as the last resort (held: how long it has not got on, even if it creeps)
    const long = c.inside ? 14.5 : 26; // out of a narrow street first, or nobody gets in
    if (c === this.guest || c === this.called) { if (c.at) this.called = null; if (c.held > long && /^(car|give|slim|full)$/.test(c.why)) { c.ghost = 8; c.stood = c.held = 0; } return false; } if (c.stood < 14 || !/^(car|give|slim|full)$/.test(c.why)) return false; if (far > 110 || !this.#seen(c.x, c.z, view) && far > 30) { this.removed++; return true; } if (c.held > long) { c.ghost = 8; c.stood = c.held = 0; this.wild++; } return false;
  }
  #seen(x, z, view) { return Math.abs(wrap(Math.atan2(x - view.x, z - view.z) - view.yaw)) < 1.05; }

  #around(eye) { // the streets within reach
    if (this.from && Math.hypot(this.from.x - eye.x, this.from.z - eye.z) < 30) return; this.from = { x: eye.x, z: eye.z }; const R = this.reach; this.near = []; let sum = 0;
    for (const r of this.lanes.runs) { const { q } = r.way; let yes = false; for (let i = 0; i < q.length && !yes; i += 2) yes = Math.hypot(q[i] - eye.x, q[i + 1] - eye.z) < R; if (yes && !r.way.deep) this.near.push([sum += r.way.long * DENSE[r.way.kind] / (r.way.both ? 2 : 1), r]); }
    this.wanted = Math.round(Math.min(this.most, sum / 100) * chosen.traffic / 100); this.routes = this.lines.map((l) => ({ line: l, at: l.runs.flatMap((r, i) => { const q = r.way.q, k = (q.length >> 2) * 2, d = Math.hypot(q[k] - eye.x, q[k + 1] - eye.z); return d < R ? [[i, d]] : []; }) })).filter((o) => o.at.length); this.passing = new Set(this.routes.map((o) => o.line.name)).size; // the bus lines that pass here
  }
  #come(eye, view) { // new ones
    const first = this.age < 2.5 || this.fresh > 0; this.fresh = Math.max(0, (this.fresh ?? 0) - 1); if (first && this.edges.length) this.#wait(eye); for (let k = 0; k < (first ? 60 : 6) && this.list.length < this.wanted; k++) {
      const bus = this.routes.length && this.list.filter((c) => c.shape.bus).length < Math.min(this.buses.most, Math.ceil(this.passing / 3)) && this.#line(first), pick = Math.random() * this.near.at(-1)[0], plan = bus && bus.runs, bike = !bus && this.list.filter((c) => c.shape.bike).length < Math.min(this.riders.slots.length, Math.ceil(this.wanted / 7)) && Math.random() < .3, run = bus ? plan.shift() : this.near.find(([s]) => s >= pick)[1], w = run.way, s = 4 + Math.random() * (w.long - 8); if (w.long < 14) continue;
      if (w.slim && [...w.users.values()].some((a) => a !== run.ahead)) continue; if (bus && w.long < 24) continue; const shape = bus ? this.buses.shape : bike ? this.riders.shape : this.looks.pick(), path = new Path(this.lanes, run, Math.max(0, s - shape.long / 2 - 1), bus && bus.line, bike); if (!path.tail.free) continue; path.plan = plan || []; for (let n = 0; n < 8 && path.long < 90 && !path.end; n++) this.#on(path); if (path.long < shape.long + 4) continue;
      const c = new Car(shape, path, shape.long / 2 + 1), d = Math.hypot(c.x - eye.x, c.z - eye.z); if (d > this.reach || d < 12 || !first && d < 120 && (d < 45 || this.#seen(c.x, c.z, view))) continue; if (!this.world.tileAt(c.x, c.z) || Math.abs(this.world.height(c.x, c.z) - this.world.height(c.x, c.z, Infinity)) > 1) continue; // not where one street lies over another
      if (path.marks.some((m) => m.kind === 'junction' && m.s < c.front + 1) || this.bodies.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < b.half + c.half + 6)) continue;
      if (w.slim && !bike) w.users.set(c, run.ahead); c.v = path.at(c.s, P).v * .7; c.i = this.#drawer(shape).take(shape, c); this.list.push(c); this.bodies.push(this.#body(c));
    }
  }
  #wait(eye) { // when the player comes to the bus station from afar, half of the buses already stand in their bays
    const lines = this.routes.map((o) => o.line).filter((l) => l.at.some((_, i) => i % 2 === 0 && this.lanes.bays.some((b) => b.number !== ARRIVE && b.stop.x === l.at[i] && b.stop.z === l.at[i + 1] && Math.hypot(b.fx - eye.x, b.fz - eye.z) < this.reach * .8)));
    for (let k = 0; k < 6 && lines.length && this.list.length < this.wanted && this.list.filter((c) => c.shape.bus).length < this.buses.most / 2; k++) {
      const line = lines[Math.floor(Math.random() * lines.length)], [run, ...plan] = line.runs, shape = this.buses.shape, path = new Path(this.lanes, run, 0, line); path.plan = plan; if (!path.tail.free) continue; const own = () => path.marks.find((m) => m.bay && m.bay.number !== ARRIVE && m.stop && line.at.includes(m.stop.x)); for (let n = 0; n < 12 && !path.end && (!own() || path.long < own().s + 60); n++) this.#on(path);
      const at = own(); if (!at || at.s < shape.long + 1) continue; const c = new Car(shape, path, at.s - shape.long / 2 - .8); if (!this.world.tileAt(c.x, c.z) || Math.hypot(c.x - eye.x, c.z - eye.z) < 9 || this.bodies.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < b.half + c.half + 1)) continue;
      c.at = at; c.waits = 8 + Math.random() * 60; c.i = this.#drawer(shape).take(shape, c); this.list.push(c); this.bodies.push(this.#body(c));
    }
  }
  #line(first) { // a bus line that passes here, more often one that runs often, and where on its way the bus begins
    let x = Math.random() * this.routes.reduce((s, o) => s + o.line.trips, 0); const { line, at } = this.routes.find((o) => (x -= o.line.trips) < 0) ?? this.routes[0]; let k = Math.floor(Math.random() * at.length); if (!first && Math.random() < .8) { k = at.reduce((b, o, i) => (o[1] < at[b][1] ? i : b), 0); while (k && at[k - 1][0] === at[k][0] - 1 && at[k][1] < 130) k--; } // so that it comes by
    return { line, runs: line.runs.slice(at[k][0]) };
  }
  #halt(c, dt) { // a bus at its stop: doors open, people get on and off (people.js), doors close, and it sets off
    if (c.path.fresh && c.s > c.path.fresh - 40) { c.path.fresh = 0; this.buses.label(c.i, c.path.bus.sign); } c.leaves = Math.max(0, (c.leaves ?? 0) - dt); if (c.at) { c.waits -= dt; if (c.at.bay && c.waits > 6 && this.list.some((o) => o.by === c && o.shape.bus && o.stood > 4)) c.waits = 6; if (c.waits <= 0) c.leaves = 3.5; } c.doors = clamp((c.doors ?? 0) + (c.at && c.waits > 2 ? dt : -dt) / 1.3, 0, 1);
  }
  get halts() { return this.list.filter((c) => c.at && c.doors > .9).map((c) => ({ bus: c, stop: c.at.stop, x: c.x + c.dx * DOOR - c.dz * (c.shape.wide + .15), z: c.z + c.dz * DOOR + c.dx * (c.shape.wide + .15) })); } // buses with open doors, and the place before the front door
  stopName(x, z) { let best = null, near = 60; for (const n of this.names) { const d = Math.hypot(n[0] - x, n[1] - z); if (d < near) { near = d; best = n[2]; } } return best?.replace(/^Bergisch Gladbach (?=\p{L})/u, '').replace(/ \((Bussteig [^)]*|Ankunft)\)/, '') ?? ''; }
  #signs(eye) { // the signs over the bays of the bus station, once one comes near
    const near = Math.hypot(HOME[0] - eye.x, HOME[1] - eye.z) < 220; if (near && this.boards === undefined && this.world.tileAt(...HOME)) { this.boards = boards(this, this.world); if (this.boards) this.group.add(this.boards); } if (this.boards) this.boards.visible = near;
  }
  loose() { // stops of the lines where the city has no sign, as at the bus station
    const now = this.world.tiles.size; if (this.looseAt !== now) { this.looseAt = now; const signs = [...this.world.tiles.values()].flatMap((t) => t.stops ?? []); this.unsigned = (this.unmarked ??= this.names.map(([x, z]) => this.lanes?.bays.find((b) => b.stop.x === x && b.stop.z === z)?.stop ?? { x, z, loose: true })).filter((s) => this.world.tileAt(s.x, s.z) && !signs.some((g) => Math.hypot(g.x - s.x, g.z - s.z) < 45)); } return this.unsigned;
  }
  serves(stop) { // the lines that halt at this stop: { line, i: the street of their way where it stands }
    if (!this.lanes) return []; let found = this.served.get(stop); if (found) return found; const sx = Math.sin(stop.a), sz = Math.cos(stop.a); this.served.set(stop, found = []);
    if (stop.loose) { for (const line of this.lines) if (line.at.some((v, i) => i % 2 === 0 && v === stop.x && line.at[i + 1] === stop.z)) { let best = 30, at = -1; line.runs.forEach((r, i) => { const { q } = r.way; for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], t = clamp(((stop.x - q[k]) * dx + (stop.z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(q[k] + dx * t - stop.x, q[k + 1] + dz * t - stop.z); if (d < best) { best = d; at = i; } } }); if (at >= 0) found.push({ line, i: at }); } return found; }
    for (const line of this.lines) { if (!line.at.some((_, i) => i % 2 === 0 && Math.hypot(line.at[i] - stop.x, line.at[i + 1] - stop.z) < 45)) continue; line.runs.some((r, i) => { const { q } = r.way, w = r.way.wide / 2 + 4; for (let k = 0; k + 3 < q.length; k += 2) { const e = r.ahead ? 1 : -1, dx = (q[k + 2] - q[k]) * e, dz = (q[k + 3] - q[k + 1]) * e, l = Math.hypot(dx, dz); if (l < .1 || (dx * sx + dz * sz) / l > -.8) continue; const t = ((stop.x - q[k]) * dx + (stop.z - q[k + 1]) * dz) * e / l, off = ((stop.x - q[k]) * -dz + (stop.z - q[k + 1]) * dx) / l; if (t > -1 && t < l + 1 && off > 0 && off < w) { found.push({ line, i }); return true; } } return false; }); } return found;
  }
  call(stop, lines) { // sends a bus of one of these lines to this stop, from somewhere on its way where nobody sees it come: gives it, or null
    const found = this.serves(stop).filter((f) => lines.includes(f.line)); if (!found.length) return null;
    const on = this.list.find((c) => c.shape.bus && !c.at && lines.includes(c.path.bus) && c.path.marks.some((m) => m.kind === 'stop' && (m.stop === stop || m.stop.x === stop.x && m.stop.z === stop.z) && !m.done && m.s > c.front)); if (on) return this.called = on;
    const total = found.reduce((s, f) => s + f.line.trips, 0); for (let n = 0; n < 12 && found.length; n++) { let x = Math.random() * total; const { line, i } = found.find((f) => (x -= f.line.trips) < 0) ?? found[0]; const runs = this.#before(line.runs, i); for (let k = runs.length - line.runs.length + i, from = k; k >= 0; k--) { const { way } = runs[k]; if (way.long < 24) continue; for (let s = way.long - 16; s > 8; s -= 14) { const c = this.#bus(line, runs.slice(k), s, stop); if (c) return this.called = c; } if (from - k > 14) break; } } return null;
  }
  #before(runs, i) { // where a line begins just before the stop, the bus gets there over the streets of other lines
    const out = [...runs], buses = [...new Set([...this.lanes.onward.values()].flatMap((o) => [...o]))]; let long = out.slice(0, i).reduce((s, r) => s + r.way.long, 0);
    while (long < 320) { const into = (l) => l.filter((r) => r.to === out[0].from && r.way !== out[0].way && !out.includes(r) && !r.way.slim), all = into(buses), any = all.length ? all : into(this.lanes.runs); if (!any.length) break; const r = any[Math.floor(Math.random() * any.length)]; out.unshift(r); long += r.way.long; } return out; // or, as at the bus station, over any other street
  }
  #bus(line, plan, s, stop) { // puts one on the first of these streets, if it is out of sight and free there
    const run = plan.shift(), path = new Path(this.lanes, run, Math.max(0, s - this.buses.shape.long / 2 - 1), line); if (!path.tail.free) return null; const { shape } = this.buses; path.plan = plan; for (let n = 0; n < 8 && path.long < 90 && !path.end; n++) this.#on(path); if (path.long < shape.long + 4) return null; const c0 = path.at(shape.long / 2 + 1, P), d = Math.hypot(c0.x - stop.x, c0.z - stop.z); if (d < 75 || d > this.reach || !this.world.tileAt(c0.x, c0.z)) return null; if (d < 160 && this.world.clear({ x: c0.x, y: this.world.height(c0.x, c0.z) + 2, z: c0.z }, { x: this.eye.x, y: this.eye.y + 1.6, z: this.eye.z }) >= 1) return null;
    const c = new Car(shape, path, shape.long / 2 + 1); if (path.marks.some((m) => m.kind === 'junction' && m.s < c.front + 1) || this.bodies.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < b.half + c.half + 6)) return null;
    if (this.list.filter((o) => o.shape.bus).length >= this.buses.most) { const away = this.list.filter((o) => o.shape.bus && o !== this.guest).sort((a, b) => Math.hypot(b.x - this.eye.x, b.z - this.eye.z) - Math.hypot(a.x - this.eye.x, a.z - this.eye.z))[0]; if (!away || Math.hypot(away.x - this.eye.x, away.z - this.eye.z) < 60) return null; this.#leave(away); this.list = this.list.filter((o) => o !== away); }
    c.v = path.at(c.s, P).v * .7; c.i = this.buses.take(shape, c); this.list.push(c); this.bodies.push(this.#body(c)); return c;
  }
  scatter() { this.from = null; this.fresh = 8; for (const c of this.list) this.#leave(c); this.list = []; } // after a leap to another place

  #on(path) { // chooses where to go next
    const { tail } = path, w = tail.way; if (path.bus) { if (!path.plan?.length) { const on = this.lanes.link(tail.run, this.lines); if (on) { path.plan = on.runs; path.bus = on.line; const { marks } = tail, bays = this.lanes.marks(tail, on.line.at).filter((m) => m.bay && !marks.some((o) => o.bay === m.bay)); marks.push(...bays); path.stops = [...marks.flatMap((m) => (m.bay ? [m.stop.x, m.stop.z] : [])), ...on.line.at]; path.fresh = path.long; } } const r = path.plan?.shift(); if (r && !this.world.tileAt(r.way.q[0], r.way.q[1])) path.plan = [], path.add(null); else path.add(r ?? null); return; } const all = (this.lanes.next[tail.to] ?? []).filter((r) => r.way !== w && this.world.tileAt(r.x, r.z) && !(r.exit && this.eye && Math.hypot(r.x - this.eye.x, r.z - this.eye.z) < 130)); if (!all.length) { path.add(null); return; }
    const end = tail.p[Math.max(0, tail.p.length - 2)], bend = (r) => { const { q } = r.way, i = r.ahead ? 0 : q.length - 2, j = r.ahead ? 2 : q.length - 4; return Math.abs(wrap(Math.atan2(q[j] - q[i], q[j + 1] - q[i + 1]) - Math.atan2(end.dx, end.dz))); };
    const like = all.map((r) => { const b = bend(r); return (b > 1.95 ? .001 : b < .5 ? 3 : 1) * [3, 2, r.way.slim ? .25 : .6][r.way.kind] * (r.way.slim && [...r.way.users.values()].some((a) => a !== r.ahead) ? .1 : 1); }); let x = Math.random() * like.reduce((a, b) => a + b, 0), k = like.findIndex((l) => (x -= l) <= 0); if (k < 0) k = 0; path.add(all[k]); if (!path.tail.free) path.tail.speed = 3;
  }

  // Everything a car could run into: { x, z, dx, dz, half, wide, v }.
  #body(c) { return { car: c, x: c.x, z: c.z, dx: c.dx, dz: c.dz, half: c.half, wide: c.shape.wide, v: c.v, bike: c.shape.bike }; }
  #bodies(me, ride, people) {
    const all = this.bodies = this.list.map((c) => this.#body(c)), { car } = ride; this.walkers = [];
    if (car) { const s = Math.sin(car.heading), k = Math.cos(car.heading); this.driver = { x: car.x, z: car.z, dx: s, dz: k, half: car.spec.length / 2, wide: car.spec.width / 2 * .92, v: car.forward, vx: car.vx, vz: car.vz, you: true }; all.push(this.driver); } else { this.driver = null; if (!this.guest && !this.world.trains.guest) this.walkers.push({ x: me.x, z: me.z, dx: 0, dz: 1, half: .3, wide: .3, v: 0, you: true }); }
    for (const o of people) if (Math.hypot(o.x - this.eye.x, o.z - this.eye.z) < 90) this.walkers.push({ x: o.x, z: o.z, dx: 0, dz: 1, half: .3, wide: .3, v: 0, over: o.line?.kind === 2, asks: !!o.wait }); all.push(...this.walkers);
  }

  #decide(c, now) { // how much to speed up or brake, m/s²
    const { path, shape: m } = c, v = c.v, front = c.front; while (path.long < front + 75 && !path.end) this.#on(path); path.cut(c.s - 25);
    const free = Math.min(path.at(c.s, P).v, m.bike ? 5 : 99); let a = PULL * (1 - (v / Math.max(free, .5)) ** 4), why = ''; c.stops = 0; if (v > free) a = Math.max(a, -2.2); const least = (b, w, s = 0, by) => { if (b < a) { a = b; why = w; if (by) c.by = by; } if (s) c.stops = Math.min(c.stops || 1e9, s); }, brake = v * v / 2 / HARD;
    for (let k = path.k; k < path.s.length && path.s[k] < c.s + 60; k++) { const to = path.v[k], d = path.s[k] - c.s; if (to < v && d > 0) { const need = (v * v - to * to) / 2 / d; if (need > 1.3) least(-Math.min(need, 4), 'bend'); } }
    // The body ahead: the first point of the way that something stands on.
    const look = Math.min(60, v * v / 3.2 + 9), r = m.wide + .22; if (!m.bike) this.#pass(c);
    for (const b of this.bodies) {
      if (b.car === c || c.ghost && b.car || b.car && b.car === c.past && c.pastTill > now || c.nudge > now && !b.car && !b.you) continue; const ex = b.x - c.x, ez = b.z - c.z; if (Math.hypot(ex, ez) > look + b.half + c.half) continue; if (!b.car && !b.you && ex * c.dx + ez * c.dz < front - c.s + .3 && Math.abs(ex * c.dz - ez * c.dx) > m.wide + .1) continue; // beside it, not in front
      const tight = b.car && c.stood > 2 && b.car.by === c && b.car.why === 'car'; // two that wait for each other squeeze past
      for (let s = front + .2; s < front + look; s += .9) { path.at(s, P); if (c.wish || c.left > .1) { const out = c.wish ? Math.min(c.wish, c.left + (s - front) * .13) : Math.max(0, c.left - (s - front) * .13); P.x += P.dz * out; P.z -= P.dx * out; } if (!within(b, P.x, P.z, tight ? m.wide * .4 : b.car || b.you || Math.abs(b.dx * P.dx + b.dz * P.dz) < .8 ? r : m.wide + .04)) continue; /* who walks along the kerb needs less room than who may step out */ const along = b.v * (b.dx * P.dx + b.dz * P.dz); least(follow(s - front, v, Math.max(0, along), b.you || !b.car ? 1.6 : GAP), b.car ? 'car' : b.you ? 'you' : 'people', 0, b.car); break; }
    }
    if (c.why === 'car' && c.held > 4 && c.by?.by === c && c.by.why === 'car') { c.past = c.by; c.by.past = c; c.pastTill = c.by.pastTill = now + 10; } // two that hold each other up, as in a narrow bend, get past each other
    if (c.why === 'people' && c.held > 10) c.nudge = now + 5; if (c.nudge > now && v > .7) least(-1, 'people'); // after a long wait it creeps on, and they are pushed aside
    c.blink = c.wish && c.left < c.wish - .3 ? 1 : 0; let over = false, tied = false; const inside = c.inside = path.spans.some((k) => k.way.slim && k.way.users.has(c)); // whoever is in a narrow street already has to come out of it
    for (const k of path.marks) {
      const d = k.s - front;
      if (k.kind === 'slim') { // a street too narrow for two: one direction at a time
        if (k.held || m.bike || d > 30 || tied) continue; const all = [k]; for (const n of path.marks) if (n.kind === 'slim' && n.s > k.s && n.s < all.at(-1).s + all.at(-1).way.long + c.half * 2 + 4) all.push(n); // with those right behind it, where nobody could wait in between
        if (d > -1 && all.some((n) => [...n.way.users].some(([o, ahead]) => o !== c && ahead !== n.ahead) || !inside && n.way.ask && n.way.ask.c !== c && n.way.ask.ahead !== n.ahead && n.way.ask.at > now - 2 && n.way.ask.c.stood > Math.max(8, c.stood))) { tied = true; for (const n of all) if (!(n.way.ask?.at > now - 2 && n.way.ask.c.stood > c.stood)) n.way.ask = { c, ahead: n.ahead, at: now }; const room = all.some((n) => [...n.way.users.keys()].some((o) => o !== c && o.shape.bus)) ? 9 : .8; if (d > brake) least(halt(Math.max(d, room - 1), v, room), 'slim'); } else for (const n of all) { n.way.users.set(c, n.ahead); n.held = true; } continue; // who has waited longest goes first, and a bus needs room to come out
      }
      if (k.kind === 'junction') { if (k.exit < c.s) continue; if (Math.abs(k.turn) > .55 && d < 32) c.blink ||= Math.sign(k.turn); if (d < -.6 || over) continue; over = true; if (d > 45 || d < brake - .5) continue; const w = this.#mustWait(c, k, d, now); if (w) least(halt(d, v, .7), w); continue; }
      if (d < -.6 || d > look + 15) continue;
      if (k.kind === 'light') { const lit = lights(k.signal.street, k.signal.start, now); if (lit === GO || lit === YELLOW && d < v * v / 2 / 3.2) continue; if (d > brake - 1) least(halt(d, v, .8), 'light', k.s); }
      else if (k.kind === 'walk') { if (d > v * v / 2 / 3 - .3 && this.walkers.some((b) => this.#crosses(b, k))) least(halt(d, v, .7), 'walk', k.s); }
      else if (k.kind === 'stop') { if (!m.bus || k.done || k.s < c.served + (k.bay ? 12 : 30)) continue; if (d < 40) c.blink = -1; if (d > brake) least(halt(d, v, .5), 'stop', k.s); if (!c.at && d < 1.6 && v < .2) { c.at = k; c.waits = 9 + Math.random() * 5 + (c === this.called ? 8 : k.bay && k.bay.number !== ARRIVE && c !== this.guest ? 20 + Math.random() * 50 : 0); } }
      else if (k.kind === 'rail') { if (d > brake - 1 && this.#shut(k, now)) least(halt(d, v, .8), 'rail', k.s); }
    }
    if (c.at) { a = -3; why = 'stop'; c.blink = 0; if (c.waits <= 0) { c.at.done = true; c.at = null; c.served = c.s; } } if (c.leaves > 0) c.blink = 1;
    path.spans = path.spans.filter((k) => { if (k.until > c.s - c.half) return true; k.way.users.delete(c); return false; }); // through a narrow street: free for the others
    if (why === 'you' && c.stood > 5 && !m.bike) { c.stood = 0; this.honks.push({ x: c.x, z: c.z, bus: m.bus }); if (this.honks.length > 4) this.honks.shift(); }
    c.why = why; return clamp(a, -HARD - 1, PULL);
  }

  #pass(c) { // round somebody on a bicycle, with a metre and a half between them, once the other side of the street is free for long enough
    const { path } = c, side = (b) => (b.x - c.x) * c.dz - (b.z - c.z) * c.dx, ahead = (b) => (b.x - c.x) * c.dx + (b.z - c.z) * c.dz, near = this.bodies.filter((b) => b.bike && b.dx * c.dx + b.dz * c.dz > .8 && Math.abs(side(b)) < 5 && ahead(b) > -c.half - 4 && ahead(b) < 24).sort((a, b) => ahead(a) - ahead(b))[0];
    if (!near) { c.wish = 0; return; } if (c.wish) return; const w = path.tail.way, wish = c.shape.wide + near.wide + 1.5 + side(near); path.at(c.s, P); if (wish < .1 || wish > 2.6 || c.v < 1 || near.v < 1 || P.v < 9 || !w.both || w.wide < 5.8 || c.stops && c.stops < c.front + 60) return;
    const need = (ahead(near) + c.half + 10) * P.v / (P.v - near.v); if (path.marks.some((k) => k.s > c.front - 1 && k.s < c.front + need && (k.kind !== 'junction' || Math.abs(k.turn) > .3)) || this.bodies.some((b) => b.car !== c && !b.bike && ahead(b) > 0 && ahead(b) < (b.dx * c.dx + b.dz * c.dz < 0 ? need * 2 + 10 : need) && Math.abs(side(b)) < 8 && !(b.car && b.dx * c.dx + b.dz * c.dz > .8 && b.v > 7))) return; c.wish = wish;
  }

  #crosses(b, { line: l, lit }) { // somebody on this crossing, or about to step on it
    const dx = l.bx - l.ax, dz = l.bz - l.az, n = dx * dx + dz * dz || 1, t = ((b.x - l.ax) * dx + (b.z - l.az) * dz) / n, off = Math.abs((b.x - l.ax) * dz - (b.z - l.az) * dx) / Math.sqrt(n); if (off > 1.9) return false; const e = (b.you ? -.4 : .9) / Math.sqrt(n); if (t < -e || t > 1 + e) return false;
    return b.you || b.over || b.asks && !lit;
  }
  #shut({ line, c }, now) { const t = Math.floor(now * 3); if (c.asked !== t) { c.asked = t; const at = this.world.trains.time(); c.shut = [0, 4, 8, 12, 16, 20, 24, 28].some((k) => { const s = line.state(at + k); return !s.away && Math.abs(s.s - c.s) < 80; }); } return c.shut; } // as the barriers in trains.js

  #mustWait(c, k, d, now) { // at a junction: why, or nothing
    const v = Math.max(c.v, 3.2), mine = d / v + (c.v < 1 ? 1 : 0), light = this.#light(c, k, now); let room = null;
    if (!c.ghost) for (const b of this.bodies) if (b.car && b.car !== c && b.v < 1 && Math.hypot(b.x - c.x, b.z - c.z) < 70) for (let s = k.exit; s < k.exit + c.half * 2 + 1.5; s += 1) { c.path.at(Math.min(s, c.path.long), P); if (within(b, P.x, P.z, .3)) { c.by = room = b.car; break; } } if (room && d > 0) return 'full'; // nobody stops on the junction
    if (light === 'red') return null; // it stops at the line anyway
    const y = this.driver; if (y && Math.hypot(y.vx, y.vz) > 1.5 && Math.hypot(y.x - c.x, y.z - c.z) < 60 && y.dx * k.dx + y.dz * k.dz < .8) for (let t = .3; t < Math.min(4, mine + 2.5); t += .5) if (this.#touches(c, k, y.x + y.vx * t, y.z + y.vz * t)) return 'you';
    const soon = (way) => (Math.sqrt(c.v * c.v + 3 * Math.max(0, way)) - c.v) / 1.5; // seconds c needs for so many metres
    for (const o of this.list) {
      if (o === c || o.ghost) continue; const n = o.path.marks.find((n) => n.kind === 'junction' && n.knot === k.knot && n.exit + o.half > o.s); if (!n) continue; const inside = n.s - o.front < -.6; if (!inside && n.from === k.from) continue;
      const x = this.#cross(c, k, o, n); if (!x || x.past < o.s - o.half - .5) continue; const its = this.#light(o, n, now); if (!inside && (its === 'red' || o.stops && o.stops < n.s) || inside && o.v < .3 && o.stood > 1.5) continue; // one that stands there is a body in the way or it is not
      const comes = (x.theirs - o.front) / Math.max(o.v, o.why === 'give' || o.why === 'slim' ? .6 : 2.5), gone = soon(Math.min(x.over, x.mine + 5) - c.front + c.half * 2); if (comes > gone + .7) continue;
      if (inside || this.#first(n, k, light && its, comes, mine)) { if (!inside && c.stood > 7 && o.v < .3) continue; c.by = o; return 'give'; } // whoever has waited long goes when the other stands, too
    }
    return null;
  }
  #light(c, k, now) { const l = c.path.marks.find((m) => m.kind === 'light' && m.s < k.s + 4 && m.s > k.s - 45); if (!l) return null; if (l.s < c.front - .6) return 'past'; const s = lights(l.signal.street, l.signal.start, now); return s === GO || s === YELLOW && l.s - c.front < c.v * c.v / 6.4 ? 'go' : 'red'; }
  #first(n, k, lit, comes, mine) { // does the other one (n) go before me (k)?
    const facing = n.dx * k.dx + n.dz * k.dz; if (!lit && n.rank !== k.rank) return n.rank < k.rank; if (facing < -.5) { const a = k.turn > .55, b = n.turn > .55; return a === b ? !a && comes < mine : a; } // who turns left lets those coming the other way through
    if (lit) return comes < mine; const right = n.dx * -k.dz + n.dz * k.dx; return right < -.4; // on equal streets, whoever comes from the right
  }
  #along(k, path) { return k.points ??= (() => { const out = []; for (let s = k.s; s < k.exit + 4; s += 1.6) { path.at(Math.min(s, path.long), Q); out.push(Q.x, Q.z); } return out; })(); }
  #cross(c, k, o, n) { // where two ways through a junction come too close: metres along mine from and to there, and along theirs
    const a = this.#along(k, c.path), b = this.#along(n, o.path), r = c.shape.wide + o.shape.wide + .3; let mine = -1, over = 0, theirs = 1e9, past = 0;
    for (let i = 0; i < a.length; i += 2) for (let j = 0; j < b.length; j += 2) if (Math.abs(a[i] - b[j]) < r && Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1]) < r) { if (mine < 0) mine = k.s + i * .8; over = k.s + i * .8; theirs = Math.min(theirs, n.s + j * .8); past = Math.max(past, n.s + j * .8); } return mine < 0 ? null : { mine, over, theirs, past };
  }
  #touches(c, k, x, z) { const a = this.#along(k, c.path); for (let i = 0; i < a.length; i += 2) if (Math.hypot(a[i] - x, a[i + 1] - z) < c.shape.wide + 1.4) return true; return false; }

  aside(o) { // somebody walks where a bus or car wants to go, as on the market square: which way they step out of it
    for (const c of this.list) { if (c.why !== 'people' && !(c.shape.bus && c.v > .3)) continue; const x = o.x - c.x, z = o.z - c.z, along = x * c.dx + z * c.dz, side = x * c.dz - z * c.dx; if (along < c.half - 1 || along > c.half + 11 || Math.abs(side) > c.shape.wide + .8 || o.line?.kind === 2 && c.stood < 6) continue; if (o.gives !== c) { o.gives = c; o.side = side < 0 ? -1 : 1; } const s = o.side; return { x: c.dz * s + c.dx * .3, z: -c.dx * s + c.dz * .3 }; } o.gives = null; return null;
  }

  coming(line) { // would somebody who steps on this crossing now walk in front of a car?
    const p = line.p, x = (p[0] + p.at(-2)) / 2, z = (p[1] + p.at(-1)) / 2; if (!this.lanes) return false; for (const c of this.list) { if (c.v < .8 || Math.hypot(c.x - x, c.z - z) > 60) continue; const k = c.path.marks.find((m) => m.kind === 'walk' && Math.abs((m.line.ax + m.line.bx) / 2 - x) + Math.abs((m.line.az + m.line.bz) / 2 - z) < .5 && m.over + 3 > c.s - c.half); if (k && (k.s - c.front) / c.v < 4) return true; }
    return !!this.driver && Math.hypot(this.driver.x - x, this.driver.z - z) < this.driver.v * 3.5;
  }

  #draw(c, dt, far) { // where the ground is under each wheel
    const { world } = this, m = c.shape, y = c.y ?? Infinity, h = (x, z) => world.height(x, z, y), t = m.track / 2, f = far < 130 ? [h(c.fx + c.dz * t, c.fz - c.dx * t), h(c.fx - c.dz * t, c.fz + c.dx * t)] : [h(c.fx, c.fz)], r = far < 130 ? [h(c.rx + c.dz * t, c.rz - c.dx * t), h(c.rx - c.dz * t, c.rz + c.dx * t)] : [h(c.rx, c.rz)];
    const F = (f[0] + (f[1] ?? f[0])) / 2, R = (r[0] + (r[1] ?? r[0])) / 2, base = m.front - m.rear, roll = f.length > 1 ? (f[0] + r[0] - f[1] - r[1]) / 4 / t : 0, k = c.y === undefined ? 1 : 1 - Math.exp(-dt * 14); c.pitch = (c.pitch ?? (F - R) / base) + ((F - R) / base - (c.pitch ?? 0)) * (c.pitch === undefined ? 0 : k); c.roll = (c.roll ?? roll) + (roll - (c.roll ?? roll)) * k; const to = R - m.rear * (F - R) / base; c.y = c.y === undefined ? to : c.y + (to - c.y) * k;
    c.lean = (c.lean ?? 0) + (clamp(-c.a * .006, -.02, .03) - (c.lean ?? 0)) * Math.min(1, dt * 5); this.#drawer(m).put(c, c.x, c.y + UP, c.z, Math.atan2(c.dx, c.dz), -Math.atan(c.pitch) + c.lean, Math.atan(c.roll));
  }
  #walls(x, z, r, visit) { for (const c of this.list) { if (Math.hypot(c.x - x, c.z - z) > c.half + 2 + r) continue; const A = c.half, B = c.shape.wide, q = [[A, B], [A, -B], [-A, -B], [-A, B]].map(([a, b]) => [c.x + c.dx * a + c.dz * b, c.z + c.dz * a - c.dx * b]); q.forEach((a, i) => { const b = q[(i + 1) % 4]; visit({ ax: a[0], az: a[1], bx: b[0], bz: b[1], top: c.y + c.shape.high, moving: true }); }); } }
}
