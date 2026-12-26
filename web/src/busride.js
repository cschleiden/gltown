// Riding the bus: calling one to a stop, getting on through an open door, walking around inside while it runs along its line, sitting down, and getting off. How buses look is in buses.js, how they drive in
// traffic.js; the S-Bahn's counterpart is passenger.js. `Trips` lets main.js treat both alike.
import * as THREE from 'three';
import { HALF, FLOOR, DOORS } from './busbody.js';
import { SEATS, RAISED } from './businside.js';
import { t as say } from './texts.js';

const NEAR = 14, REACH = 2.6, ONTO = .9, SILL = HALF + .4, INNER = 1.02, STEP = .26, UP = 1.56, clamp = THREE.MathUtils.clamp, P = new THREE.Vector3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // how near a stop you can call a bus; how near a door you must stand; how far from the bus you are set down; where you step off; how far you get beside closed doors; the eye over the floor
const room = (u) => (u > 5.12 ? [-.75, -.2] : u > 4.08 ? [-INNER, -.2] : u > 2.6 ? [-.45, .45] : u < -.55 && u > -1.86 ? [-INNER, .78] : u < -.1 && u > -1.86 ? [-.1, .78] : [-.12, .12]); // how far one can go to the right (-) and to the left at u metres before the middle
const REAR = RAISED[0] - .1, AHEAD = 5.3;

export class BusRide {
  constructor(world, me, $) { Object.assign(this, { world, me, $, on: null, turned: 0, stop: null, door: null, age: 1, plan: 1, text: '', called: null, ways: new WeakMap(), offers: new WeakMap(), list: null, items: [] }); }
  get traffic() { return this.world.traffic; }
  get box() { return this.on && this.#slot(this.on.c)?.box; }
  motion() { if (!this.on) return null; const { c } = this.on; return { speed: c.v, vx: c.dx * c.v, vz: c.dz * c.v }; } // m/s
  #slot(c) { return this.traffic.buses?.slots[c.i]; }
  #open(c) { return c.doors > .6; }
  #at(u) { return DOORS.reduce((p, q) => (Math.abs(q - u) < Math.abs(p - u) ? q : p)); } // the nearest door

  #place(dt = 0) { // where I am, from where the bus is now
    const { on, me } = this, slot = this.#slot(on.c); if (!slot) return; const s = on.seat, high = s ? s[3] : on.u < REAR + .1 || on.u < RAISED[1] && Math.abs(on.v) > .27 ? STEP : 0; on.up += (high - on.up) * (dt ? 1 - Math.exp(-dt * 14) : 1); on.low += ((s ? .36 : 0) - on.low) * (dt ? 1 - Math.exp(-dt * 7) : 1);
    P.set(on.v, FLOOR + on.up, on.u).applyMatrix4(slot.m); const h = Math.atan2(on.c.dx, on.c.dz); this.turned = on.h === undefined ? 0 : wrap(h - on.h); on.h = h; me.x = P.x; me.y = P.y; me.z = P.z; me.heading += this.turned; me.vy = 0; me.air = false;
  }

  // Moves through the bus like a walker on the ground, and out through an open door: then it says true. x, z: the wished direction in the world
  step(dt, { x = 0, z = 0, run = false }) {
    const { on, me } = this, m = Math.min(1, Math.hypot(x, z)), { c } = on; me.pace += (m * (run ? 3.4 : 1.6) - me.pace) * (1 - Math.exp(-dt * 10)); if (on.seat) { me.pace = 0; if (m < .3) return false; on.u = on.seat[1] + on.seat[2] * .3; on.seat = null; } me.phase += me.pace * dt * 2.4;
    const out = on.v < -INNER - .01, open = this.#open(c); if (open && (out || m > .1 && Math.abs(this.#at(on.u) - on.u) < .7 && on.v < -.5)) c.waits = Math.max(c.waits, 2.6); // the driver waits for whoever is at the door
    if (out && !open) { if (on.v < -HALF + .1) return this.#ashore(); on.v = Math.min(-INNER, on.v + dt * 2); } if (m < .05) return false;
    const s = Math.sin(on.h), k = Math.cos(on.h), l = Math.hypot(x, z), a = (x * s + z * k) / l * me.pace * dt, b = (x * k - z * s) / l * me.pace * dt; me.heading = Math.atan2(x, z);
    if (open && (out || on.v < -INNER + .05 && b < 0) && Math.abs(this.#at(on.u) - on.u) < .5) { const d = this.#at(on.u); on.u = clamp(on.u + a, d - .4, d + .4); on.v = Math.min(-INNER + .04, on.v + b); return on.v < -SILL ? this.#ashore() : false; } // in the doorway
    const u = clamp(on.u + a, REAR, AHEAD), [lo, hi] = room(u), v = on.v + b; if (on.v < lo - .02 || on.v > hi + .02) { on.v += clamp((lo + hi) / 2 - on.v, -Math.abs(a) * .9, Math.abs(a) * .9); const [p, q] = room(on.u); on.v = clamp(on.v + b, p, q); return false; } on.u = u; on.v = clamp(v, lo, hi); return false;
  }
  follow(dt) { if (this.on) this.#place(dt); } // after the traffic has moved
  eye(to, bob) { const { on, me } = this; return to.set(me.x, me.y + UP - on.low + (on.seat ? 0 : bob), me.z); }

  // Where a door stands open near me: { c, u, far: along the bus, off: from its side; x, z: the way in }
  #doorway() {
    const { me } = this; let best = null; if (me.air) return null; for (const c of this.traffic.list) { if (!c.shape.bus || !c.at || !this.#open(c) || c.waits < 2.4) continue; const dx = me.x - c.x, dz = me.z - c.z, along = dx * c.dx + dz * c.dz, off = dz * c.dx - dx * c.dz - HALF; if (off < -.2 || off > REACH || Math.abs(along) > c.half + 1 || Math.abs(me.y - c.y) > 1.2) continue; const u = this.#at(along), far = Math.abs(u - along); if (!best || far < best.far) best = { c, u, at: along, far, off, x: c.dz, z: -c.dx }; } return best;
  }
  through({ x, z }) { // on foot: does this step lead through an open door?
    if (this.on || !this.traffic.lanes || Math.hypot(x, z) < .05) return false; const d = this.#doorway(); if (!d || d.far > .55 || d.off > .55 || (x * d.x + z * d.z) / Math.hypot(x, z) < .4) return false; this.#board(d.c, clamp(d.at, d.u - .4, d.u + .4), -Math.min(SILL - .02, HALF + d.off)); return true;
  }
  #board(c, u, v) { this.on = { c, u, v, h: undefined, up: 0, low: 0, seat: null }; c.waits = Math.min(Math.max(c.waits, 4), 12); this.traffic.guest = c; this.traffic.buses.guest = c; this.called = this.door = null; document.body.classList.add('riding'); this.#place(); this.me.object.visible = false; this.age = this.plan = 1; }
  #ashore() { const { on, me } = this; on.v = -Math.max(SILL + .02, -on.v); this.#place(); const { x, y, z, heading, pace } = me; this.#off(); me.place(x, z, heading, y); me.pace = pace; return true; }
  enter() { const d = this.door; if (!d || this.on) return false; this.me.pace = 0; this.#board(d.c, d.u, -.8); this.me.heading = this.on.h + Math.PI / 2; this.#show(); return true; }
  leave() {
    const { on, me } = this; if (!on) return false; if (!on.c.at || on.c.doors < .35) { this.say(say(on.c.at ? (on.c.waits < 3 ? 'The doors are closing' : 'The doors open in a moment') : 'You can get off at the next stop')); return false; }
    on.u = this.#at(on.u); on.v = -(HALF + ONTO); on.seat = null; this.#place(); const h = on.h - Math.PI / 2, { x, y, z } = me; this.#off(); me.place(x, z, h, y); return true;
  }
  #off() { this.on = null; this.traffic.guest = null; if (this.traffic.buses) this.traffic.buses.guest = null; document.body.classList.remove('riding'); this.me.pace = 0; this.turned = 0; this.age = 1; }
  drop() { if (this.on) this.#off(); }
  border() { const c = this.on?.c; return c?.edge ? { x: c.x, z: c.z, text: say('This is the edge of the city. The bus goes on without you.') } : null; } // where the line leaves the city: where to be set down

  // T: calls a bus to the stop I am at, or shows the lines to choose from where there are several; inside, sits down or gets up
  call() {
    const { on } = this; if (on) { if (on.seat) { on.u = on.seat[1] + on.seat[2] * .3; on.v = clamp(on.v, ...room(on.u)); on.seat = null; return; } const s = this.#seat(); if (s) { on.seat = s; on.v = s[0]; on.u = s[1] + s[2] * .2; this.me.pace = 0; this.me.heading = on.h + (s[2] > 0 ? 0 : Math.PI); this.faced = true; } this.age = 1; return; }
    const { stop } = this; if (!stop) return; const all = this.#lines(stop); if (all.length === 1) { if (this.called?.stop !== stop && this.asked?.stop !== stop) this.#send(all[0]); } else if (all.length) this.list = this.list ? null : { stop }; this.#show();
  }
  pick(n) { this.items[n]?.go(); } // the choice with this number
  close() { if (this.list) { this.list = null; this.#show(); } }
  #send(o) { const { stop } = this; this.list = null; this.called = null; this.asked = { stop, o, until: performance.now() + 45000 }; this.#ask(); this.#show(); }
  #ask() { const { asked } = this, c = asked && this.traffic.call(asked.stop, asked.o.lines); if (c) { this.called = { stop: asked.stop, c }; this.asked = null; this.said = ''; } else if (asked && performance.now() > asked.until) { this.asked = null; this.say(say('No {0} can come right now', asked.o.name)); } } // where every street is taken just now, it tries again
  #lines(stop) { // what one can take from here: { name, to, lines }, without those that end here
    let out = this.offers.get(stop); if (out || !this.traffic.lanes) return out ?? []; out = []; for (const { line } of this.traffic.serves(stop)) {
      const w = this.#way(line), at = stop.a === undefined ? this.#along(w, stop.x, stop.z) : this.#along(w, stop.x, stop.z, -Math.sin(stop.a), -Math.cos(stop.a)); if (w.s.at(-1) - at.s < 150) continue; const same = out.find((o) => o.name === line.name && o.to === line.to); if (same) { same.lines.push(line); same.trips += line.trips; } else out.push({ name: line.name, to: line.to, lines: [line], trips: line.trips });
    } out.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }) || b.trips - a.trips); this.offers.set(stop, out); return out;
  }
  #choices(stop) { // for the list: each line with where it goes, or at a busy stop first the lines, then where the chosen one goes
    const all = this.#lines(stop), names = [...new Set(all.map((o) => o.name))], { name } = this.list, take = (o) => ({ name: o.name, to: o.to, go: () => this.#send(o) }); if (name) return [...all.filter((o) => o.name === name).map(take), { name: '', to: say('Back to all lines'), go: () => { this.list = { stop }; this.#show(); } }];
    if (all.length <= 6) return all.map(take); return names.map((n) => { const of = all.filter((o) => o.name === n); return of.length === 1 ? take(of[0]) : { name: n, to: of.map((o) => o.to).join(', '), go: () => { this.list = { stop, name: n }; this.#show(); } }; });
  }
  #seat() { const { on } = this, taken = this.#slot(on.c)?.taken ?? []; let best = null; for (const s of SEATS) { if (taken.includes(s)) continue; const d = Math.hypot(s[0] - on.v, (s[1] + s[2] * .3 - on.u) * 1.2); if (d < 1 && (!best || d < best.d)) best = { d, s }; } return best?.s; }

  // The stops of a line in their order, and those that a bus has before it
  #way(line) {
    let w = this.ways.get(line); if (w) return w; const q = [], s = []; let l = 0; for (const r of line.runs) { const n = r.way.q.length; for (let i = 0; i < n; i += 2) { const j = r.ahead ? i : n - 2 - i, x = r.way.q[j], z = r.way.q[j + 1]; if (q.length) l += Math.hypot(x - q.at(-2), z - q.at(-1)); q.push(x, z); s.push(l); } }
    w = { q, s }; const at = []; for (let i = 0; i < line.at.length; i += 2) { const p = this.#along(w, line.at[i], line.at[i + 1]), name = this.traffic.stopName(line.at[i], line.at[i + 1]); if (name) at.push({ name, s: p.s }); } at.sort((a, b) => a.s - b.s); { const end = this.traffic.stopName(q.at(-2), q.at(-1)); if (end && at.at(-1)?.name !== end) at.push({ name: end, s: l + 5 }); } w.at = at.filter((o, i) => !i || at[i - 1].name !== o.name); this.ways.set(line, w); return w;
  }
  #along({ q, s }, x, z, dx = 0, dz = 0, near) { let best = { d: 1e9, s: 0 }; for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], ex = q[i + 2] - ax, ez = q[i + 3] - az, n = ex * ex + ez * ez; if (!n) continue; const t = clamp(((x - ax) * ex + (z - az) * ez) / n, 0, 1); let d = Math.hypot(ax + ex * t - x, az + ez * t - z); if ((dx || dz) && ex * dx + ez * dz < 0) d += 30; const S = s[i / 2] + Math.sqrt(n) * t; if (near !== undefined && Math.abs(S - near) > 150) d += 40; if (d < best.d) best = { d, s: S }; } return best; }
  next(c) { // the names of the stops ahead
    const w = this.#way(c.path.bus), p = this.#along(w, c.x, c.z, c.dx, c.dz, c.along?.w === w ? c.along.s : undefined); c.along = { w, s: p.s }; const past = p.s + (c.at || c.served && c.s - c.served < 25 ? 16 : 3); return w.at.filter((o) => o.s > past).slice(0, 3).map((o) => o.name);
  }

  search(dt, driving, busy, train = 1e9) { // busy: one is on the S-Bahn or at its door; train: how far its line is, m
    if (!this.traffic?.lanes) return; if ((this.plan += dt) > .7) { this.plan = 0; if (this.asked) { if (this.on || Math.hypot(this.asked.stop.x - this.me.x, this.asked.stop.z - this.me.z) > 60) this.asked = null; else this.#ask(); } for (const b of this.traffic.buses.near) { b.next = this.next(b.c); b.stopping = !!b.c.at || b.c.why === 'stop'; } }
    if ((this.age += dt) < .12) return; this.age = 0; const { me } = this, free = !this.on && !driving && !busy; this.door = free ? this.#doorway() : null; this.stop = null; let near = NEAR * 2; if (free) for (const l of [this.traffic.loose(), ...[...this.world.tiles.values()].map((t) => t.stops ?? [])]) for (const g of l) { const d = Math.hypot(g.x - me.x, g.z - me.z); if (d < NEAR && d + (this.#lines(g).length ? 0 : NEAR) < near) { near = d + (this.#lines(g).length ? 0 : NEAR); this.stop = g; this.far = d; } } if (this.stop && this.far > train) this.stop = null; if (this.list && this.list.stop !== this.stop) this.list = null;
    if (this.called) { const { c, stop } = this.called; if (!this.traffic.list.includes(c) || c.at || Math.hypot(stop.x - me.x, stop.z - me.z) > 60) this.called = null; } this.#show(busy && !this.on);
  }
  #leave() { const n = this.traffic.loose().filter((g) => g.number && this.#lines(g).length).map((g) => +g.number).sort((a, b) => a - b); return n.length ? say('buses only arrive here, they leave from bays {0} to {1}', n[0], n.at(-1)) : say('buses only arrive here'); } // at the bay where nothing can be called
  say(text) { this.said = text; this.until = performance.now() + 4000; this.age = 1; this.#show(); }
  #show(quiet) {
    const { on, door, stop, called, $ } = this, rows = []; let items = []; const b = document.body.classList, bus = (c) => say('{0} to {1}', c.path.bus.name, c.path.bus.to); if (!quiet && this.said && performance.now() < this.until) rows.push(['', this.said]);
    if (quiet) ; else if (on) {
      const { c } = on, next = this.next(c)[0], seat = on.seat ? say('Stand up') : this.#seat() && say('Sit down'); if (c.at) { if (!rows.length) rows.push(['', say(next ? '{0}, next: {1}' : '{0}, the line ends here', this.traffic.stopName(c.x, c.z) || say('Stop'), next)]); if (c.doors > .3) rows.push(['E', say('Get off')]); } else if (!rows.length) rows.push(['', say(next ? '{0}. Next stop: {1}' : '{0}. The line ends here', bus(c).replace(/\.$/, ''), next)]); if (seat) rows.push(['T', seat]);
    } else if (door && !this.list) { rows.push(['E', say('Get on the bus {0}', bus(door.c))]); if (stop && this.#lines(stop).length > 1) rows.push(['T', say('Another bus')]); }
    else if (stop) {
      const all = this.#lines(stop), at = this.traffic.stopName(stop.x, stop.z) || say('Bus stop'), name = stop.number ? say('{0}, bay {1}', at, stop.number) : at, names = [...new Set(all.map((o) => o.name))], mine = called?.stop === stop && called.c, asked = this.asked?.stop === stop && this.asked.o;
      if (this.list) { if (!rows.length) rows.push(['', this.list.name ? say('Where should the {0} go?', this.list.name) : say('{0}: which bus?', name)]); items = this.#choices(stop); }
      else {
        for (const c of this.traffic.list) if (c.shape.bus && c.at && (stop.number ? c.at.stop === stop : Math.hypot(c.x - stop.x, c.z - stop.z) < 24) && c.dx * -Math.sin(stop.a ?? Math.atan2(-c.dx, -c.dz)) + c.dz * -Math.cos(stop.a ?? Math.atan2(-c.dx, -c.dz)) > 0) rows.push(['', say('Here now: {0}', bus(c))]);
        if (mine && mine.why === 'you') rows.push(['', say('The {0} waits for you to step off the road', mine.path.bus.name)]); else if (mine) rows.push(['', say('{0} is on its way, {1} m', bus(mine), Math.max(10, Math.round(Math.hypot(mine.x - stop.x, mine.z - stop.z) / 10) * 10))]); else if (asked) rows.push(['', say('{0} to {1} sets off in a moment', asked.name, asked.to)]); else rows.push(['', !all.length ? (this.traffic.serves(stop).length ? `${name}: ${this.#leave()}` : say('{0}: no bus line stops here', name)) : all.length === 1 ? `${name}: ${say('{0} to {1}', names[0], all[0].to)}` : say(names.length > 1 ? '{0}: lines {1}' : '{0}: line {1}', name, names.join(', '))]);
        if (all.length > 1) rows.push(['T', say(mine || asked ? 'Another bus' : 'Choose a bus')]); else if (all.length && !mine && !asked) rows.push(['T', say('Call the bus')]);
      }
    }
    this.items = items; const keys = rows.map((r) => r[0]), T = keys.includes('T') || !!items.length, E = keys.includes('E'); if (T) b.add('station'); else if (this.hadT) b.remove('station'); if (E) b.add('board'); else if (this.hadE) b.remove('board'); this.hadT = T; this.hadE = E;
    const text = JSON.stringify([rows, items]); if (text === this.text) return; this.text = text; const pad = document.querySelector('[data-do=call]'); if (pad) pad.textContent = T ? say(on ? 'Sit/stand' : items.length ? 'Close' : 'Bus') : 'S-Bahn';
    $('bus').hidden = !rows.length; $('bus').classList.toggle('pick', !!items.length); $('bus').replaceChildren(...rows.map(([k, t]) => { const p = document.createElement('p'); if (k) { const e = document.createElement('kbd'); e.textContent = b.contains('touch') ? { T: say(on ? 'Sit/stand' : 'Bus'), E: say('Get in/out') }[k] : k; p.append(e); } p.append(t); return p; }), ...items.map((o, i) => { const e = document.createElement('button'), k = document.createElement('kbd'), n = document.createElement('b'), to = document.createElement('span'); e.type = 'button'; k.textContent = (i + 1) % 10; n.textContent = o.name; to.textContent = o.to; if (i < 10) e.append(k); if (o.name) e.append(n); e.append(to); e.addEventListener('click', () => { o.go(); e.blur(); }); return e; }));
  }
}

export class Trips { // whichever of the two one rides
  constructor(rail, bus) { this.rail = rail; this.bus = bus; }
  get who() { return this.bus.on ? this.bus : this.rail.on ? this.rail : null; }
  get on() { return this.who?.on ?? null; }
  get turned() { return this.who?.turned ?? 0; }
  get box() { return this.bus.box; }
  motion() { return this.who?.motion() ?? null; }
  step(dt, wish) { return this.who.step(dt, wish); }
  through(wish) { return this.rail.through(wish) || this.bus.through(wish); }
  follow() { this.rail.follow(); }
  eye(to, bob) { return this.who.eye(to, bob); }
  enter() { return this.rail.enter() || this.bus.enter(); }
  leave() { return this.who.leave(); }
  drop() { this.who?.drop(); }
  border() { return this.who?.border() ?? null; }
  say(text) { this.rail.say(text); }
  call() { if (this.who) this.who.call(); else if (this.rail.stop) this.rail.call(); else this.bus.call(); }
  search(dt, driving) { if (this.bus.on) { this.bus.search(dt, driving, false); this.rail.search(dt, true); } else { this.rail.other = this.bus.door ? 0 : this.bus.stop ? this.bus.far : 1e9; this.rail.search(dt, driving); this.bus.search(dt, driving, !!(this.rail.on || this.rail.door), this.rail.far); } } // the nearer stop has the word
}
