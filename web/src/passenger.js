// Riding the S-Bahn: calling a train to the platform, getting on at a door, walking through the unit while it runs, and getting off. How trains look and when they run is in trains.js.
import * as THREE from 'three';
import { HALF, FLOOR, UNIT, GAP } from './trains.js';

const NEAR = 160, REACH = 2.6, ONTO = .9, clamp = THREE.MathUtils.clamp; // how near the platform you can call a train; how near a door you must stand; how far from the train you are set down
const town = (to) => (/Düsseldorf/.test(to) ? 'Köln' : to); // what a sign would say first

export class Passenger {
  constructor(world, me, $) { Object.assign(this, { world, me, $, trains: world.trains, on: null, turned: 0, stop: null, door: null, age: 1, text: '' }); this.edge = this.trains.lines.map((l) => this.#edge(l)); }

  #edge(l) { let i = l.s.length - 1; const { city } = this.world; while (i > 0 && city.tiles[this.world.keyAt(l.x[i], l.z[i])]) i--; return l.s[i] + 14; } // up to where there is a city along this line
  get state() { return this.on.train.now; }
  motion() { if (!this.on) return null; const speed = this.on.train.speed, w = this.state.way * speed; return { speed, vx: Math.sin(this.on.h) * w, vz: Math.cos(this.on.h) * w }; } // m/s

  #place() { // where I am, from where the car is now
    const { on, me } = this, J = on.train.joints, i = on.u < J[1] ? 0 : on.u < J[2] ? 1 : on.u < J[3] ? 2 : 3, car = on.train.cars[(on.unit < 0 ? 0 : 4) + i], mid = (J[i] + J[i + 1]) / 2;
    const p = P.set(on.v, FLOOR, on.u - mid).applyMatrix4(car.m), h = Math.atan2(car.sin, car.cos); this.turned = on.h === undefined ? 0 : Math.atan2(Math.sin(h - on.h), Math.cos(h - on.h)); on.h = h; me.x = p.x; me.y = p.y; me.z = p.z; me.heading += this.turned; me.vy = 0; me.air = false;
  }
  #free(u) { return this.on.train.doors.some((d) => Math.abs(d - u) < .5) ? 1.08 : .3; } // room to each side: more at the doors than between the seats

  // Moves through the train like a walker on the ground. x, z: the wished direction in the world
  step(dt, { x = 0, z = 0, run = false }) {
    const { on, me } = this, m = Math.min(1, Math.hypot(x, z)), want = m * (run ? 4 : 1.7); me.pace += (want - me.pace) * (1 - Math.exp(-dt * 10)); me.phase += me.pace * dt * 2.4; if (m < .05) return;
    const s = Math.sin(on.h), c = Math.cos(on.h), a = (x * s + z * c) / Math.hypot(x, z) * me.pace * dt, b = (x * c - z * s) / Math.hypot(x, z) * me.pace * dt, end = UNIT / 2 - 3.05; me.heading = Math.atan2(x, z);
    let u = clamp(on.u + a, -end, end); if (Math.abs(on.v) > this.#free(u) + .02) { const d = on.train.doors.reduce((p, q) => (Math.abs(q - on.u) < Math.abs(p - on.u) ? q : p)); on.v -= Math.sign(on.v) * Math.min(Math.abs(on.v) - .3, Math.abs(a) * .8); u = clamp(u, d - .49, d + .49); } on.u = u; on.v = clamp(on.v + b, -this.#free(u), this.#free(u));
  }
  follow() { if (this.on) this.#place(); } // after the trains have moved
  eye(to, bob) { return to.set(this.me.x, this.me.y + 1.56 + bob, this.me.z); }

  // Where a door of a standing train is open near me: { train, unit, u, side }
  #doorway() {
    const { me } = this; let best = null; if (me.air) return null;
    this.trains.trains.forEach((t, line) => { const st = t.now; if (!st?.stop || st.doors < .5 || st.left < 3.2 || !t.group.visible) return; const side = st.stop.side > 0 ? -1 : 1;
      t.cars.forEach((c, n) => { const dx = me.x - c.x, dz = me.z - c.z, along = dx * c.sin + dz * c.cos, off = (dx * c.cos - dz * c.sin) * side - HALF; if (off < -.2 || off > REACH || Math.abs(along) > c.half + 1 || Math.abs(me.y - c.y - FLOOR) > 1.2) return; const i = n % 4, u = along + (t.joints[i] + t.joints[i + 1]) / 2, d = t.doors.reduce((p, q) => (Math.abs(q - u) < Math.abs(p - u) ? q : p)), far = Math.abs(d - u); if (!best || far < best.far) best = { train: t, line, unit: n < 4 ? -1 : 1, u: d, side, far }; }); });
    return best;
  }
  enter() {
    const d = this.door; if (!d || this.on) return false; this.on = { train: d.train, line: d.line, unit: d.unit, u: d.u, v: d.side * .8, h: undefined, going: false }; this.me.pace = 0; this.trains.guest = this.on; this.door = null; document.body.classList.add('riding'); this.#place(); this.me.heading = this.on.h - d.side * Math.PI / 2; this.me.object.visible = false; this.#show(); return true; // from the door you look into the train
  }
  leave() {
    const { on, me } = this, st = this.state; if (!on) return false; if (!st.stop || st.doors < .35) { this.say(st.stop ? (st.left < 5 ? 'The doors are closing' : 'The doors open in a moment') : 'You can get off at the next stop'); return false; }
    const side = st.stop.side > 0 ? -1 : 1, d = on.train.doors.reduce((p, q) => (Math.abs(q - on.u) < Math.abs(p - on.u) ? q : p)); on.u = d; on.v = side * (HALF + ONTO); this.#place(); const h = on.h + side * Math.PI / 2, { x, y, z } = me; this.#off(); me.place(x, z, h, y); return true;
  }
  #off() { this.on = null; this.trains.guest = null; document.body.classList.remove('riding'); this.me.pace = 0; this.turned = 0; this.age = 1; }
  drop() { if (this.on) this.#off(); } // taken out of the train, to be put somewhere else

  // At the edge of the city: where to be set down, or null. Trains go on, there is just nothing there to see.
  border() {
    const { on } = this; if (!on) return null; const l = this.trains.lines[on.line], s = this.state.s + on.unit * (UNIT + GAP) / 2 + on.u; if (s > this.edge[on.line]) { on.was = true; return null; } if (!on.was) return null;
    const q = l.point(this.edge[on.line] + 4); return { x: q.x, z: q.z };
  }

  // T: calls a train to the station I am at, or sends off the one I sit in
  call() {
    if (this.on) { const l = this.trains.lines[this.on.line], st = this.state; if (!st.stop) this.say('The train is on its way'); else if (st.left > 7) { l.hurry(this.trains.time(), 6); this.say('Off we go'); } return; }
    if (!this.stop) return; const { line, stop } = this.stop, ways = line.ways(stop), was = this.trains.called, again = was && was.stop === stop && ways.length > 1 && was.left > 3;
    this.trains.call(line, stop, again ? -was.way : ways.length > 1 ? line.next(stop, this.trains.time(), 1)[0].way : ways[0]); this.age = 1;
  }

  // On foot, a few times a second: which station am I at, and is there an open door?
  search(dt) {
    if ((this.age += dt) < .12) return; this.age = 0; const { me } = this; this.door = this.on ? null : this.#doorway(); this.stop = null;
    if (!this.on) for (const line of this.trains.lines) for (const stop of line.stops) { let d = 1e9; for (let s = stop.a; s <= stop.b; s += 20) { const p = line.point(s); d = Math.min(d, Math.hypot(p.x - me.x, p.z - me.z)); } if (d < NEAR) this.stop = { line, stop }; }
    this.#show();
  }
  say(text) { this.said = text; this.until = performance.now() + 4000; this.age = 1; this.#show(); }

  #show() {
    const { on, door, stop, $ } = this, rows = [], name = (t) => this.trains.lines[t.line].name, call = this.trains.called, b = document.body.classList; if (this.said && performance.now() < this.until) rows.push(['', this.said]);
    if (on) {
      const l = this.trains.lines[on.line], st = this.state, to = st.way > 0 ? l.stops.at(-1).name : town(l.to); if (st.stop && st.doors > .3) { if (!rows.length) rows.push(['', `${st.stop.name}${st.way > 0 && st.stop === l.stops.at(-1) ? '' : `. Next: ${l.after(st) ?? `${to}, beyond the city`}`}`]); rows.push(['E', 'Get off']); if (st.left > 7) rows.push(['T', 'Leave now']); } else if (!rows.length) rows.push(['', `${l.name} to ${to}. Next stop: ${l.after(st) ?? 'beyond the edge of the city'}`]);
    } else if (door) { const l = this.trains.lines[door.line], st = door.train.now; rows.push(['E', `Get on the ${name(door)} to ${st.stop === l.stops.at(-1) || st.way < 0 ? town(l.to) : l.stops.at(-1).name}`]); }
    else if (stop) {
      const { line, stop: s } = stop, here = this.trains.trains[this.trains.lines.indexOf(line)].now, both = line.ways(s).length > 1, to = (w) => (w > 0 ? line.stops.at(-1).name : town(line.to));
      if (call?.stop === s) { if (!rows.length) rows.push(['', call.waits ? 'Your train comes once this one has left' : `${line.name} to ${to(both ? call.way : -1)} arrives in ${Math.max(1, Math.ceil(call.left))} s`]); if (both && call.left > 3) rows.push(['T', `One to ${to(-call.way)} instead`]); }
      else if (here?.stop === s) { if (!rows.length) rows.push(['', `${line.name} to ${to(s === line.stops.at(-1) ? -1 : here.way)} leaves in ${Math.ceil(here.left)} s`]); }
      else if (!rows.length) rows.push(['T', `Call the ${line.name}`]);
    }
    b.toggle('station', !!(rows.some((r) => r[0] === 'T'))); b.toggle('board', !!(rows.some((r) => r[0] === 'E'))); const text = JSON.stringify(rows); if (text === this.text) return; this.text = text;
    $('rail').hidden = !rows.length; $('rail').replaceChildren(...rows.map(([k, t]) => { const p = document.createElement('p'); if (k) { const e = document.createElement('kbd'); e.textContent = b.contains('touch') ? { T: 'S-Bahn', E: 'Get in/out' }[k] : k; p.append(e); } p.append(t); return p; }));
  }
}
const P = new THREE.Vector3();
