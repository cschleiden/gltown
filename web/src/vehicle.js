// How a car moves: engine and gears, four tyres that can lose their grip, springs, brakes, slopes and knocks. Draws nothing and knows nothing of three.js, so that
// tests/drive.mjs can measure it. Metres, seconds, kilograms, radians. Heading as everywhere in the game: 0 looks south (+z), more turns left. "left" is the car's left.
const G = 9.81, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const TICK = 1 / 240;

// A tyre pushes sideways the more, the further it points away from where it rolls; best at 8 degrees, then it slides and holds about a quarter less.
const BEST = .14, tyre = (slip) => Math.sin(1.5 * Math.atan(1.732 * slip / BEST));

// What is not said in cars.json about a car follows from its size and weight.
export function build({ size: [width, height, length], wheels: { front, rear, radius, track }, drive }) {
  const { kg, kW, Nm, rpm = 5500, gears = 5, top, driven = 'front', electric = false } = drive, base = front - rear, m = kg + 80; // with a driver
  const share = drive.front ?? ({ front: .6, rear: .52, all: .54 }[driven]), high = drive.high ?? .3 + height * .16; // weight on the front axle; how high the weight sits
  const best = kW * 9549 / Nm, first = 13.5; // metres a second at which first gear is at its end; the others are spaced evenly up to the top speed
  const ends = electric ? [top / 3.6 * 1.05] : Array.from({ length: gears }, (_, i) => first * (top / 3.6 * 1.08 / first) ** (i / (gears - 1)));
  return {
    m, width, height, length, radius, half: track / 2, driven, electric, kW, Nm, rpm, ends, high, base, a: base * (1 - share), b: base * share, turn: m * (length * length + width * width) / 12 * 1.05, best: Math.min(best, rpm * .9),
    spring: m / 4 * (2 * Math.PI * 1.55) ** 2, damp: 2 * .38 * (m / 4) * 2 * Math.PI * 1.55, pitchTurn: m * (length * length + height * height) / 14, rollTurn: m * (width * width + height * height) / 12, air: .5 * 1.2 * (height > 2 ? .36 : .31) * width * height * .85, lock: drive.lock ?? .62,
  };
}

export class Vehicle {
  // ground: { height(x, z), grip(x, z) → [grip, drag], hits(car) → [{ nx, nz, deep, x, z }], free(x, z) }
  constructor(spec, ground) { Object.assign(this, { spec, ground, x: 0, z: 0, heading: 0 }); this.place(0, 0, 0); }

  place(x, z, heading) {
    const { spec: s } = this; Object.assign(this, { x, z, heading, vx: 0, vz: 0, turn: 0, steer: 0, gear: 0, shift: 0, back: false, knock: 0, slide: 0, still: true, engine: 800, gas: 0, brake: 0, lift: 0, nose: 0, side: 0 });
    this.wheels = [[s.a, s.half, 0], [s.a, -s.half, 0], [-s.b, s.half, 1], [-s.b, -s.half, 1]].map(([a, b, axle]) => ({ a, b, axle, floor: 0, load: s.m * G * (axle ? s.a : s.b) / s.base / 2, spin: 0, slide: 0 }));
    for (const w of this.wheels) w.floor = this.#under(w);
    const [fl, fr, rl, rr] = this.wheels.map((w) => w.floor); this.pitch = Math.atan((fl + fr - rl - rr) / 2 / s.base); this.roll = Math.atan((fl + rl - fr - rr) / 2 / (2 * s.half)); this.y = (fl + fr) / 2 - s.a * this.pitch; this.good = { x, z, heading };
  }

  get forward() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  at(a, b) { const s = Math.sin(this.heading), c = Math.cos(this.heading); return [this.x + s * a + c * b, this.z + c * a - s * b]; }
  #under(w) { return this.ground.height(...this.at(w.a, w.b)); }

  // gas, brake: 0 to 1; steer: 1 is left; hand: the handbrake. One step of TICK.
  step({ gas = 0, brake = 0, steer = 0, hand = false }, dt = TICK) {
    const p = this.spec, s = Math.sin(this.heading), c = Math.cos(this.heading); let u = this.vx * s + this.vz * c, v = this.vx * c - this.vz * s; const fast = Math.abs(u);
    // One pedal forward, one back: the back pedal brakes until the car stands and then drives it backwards.
    if (this.back ? gas > .05 && u > -.4 : brake > .05 && u < .4 && gas < .05) this.back = !this.back; if (this.back) [gas, brake] = [brake, gas];
    this.gas += clamp(gas - this.gas, -dt * 8, dt * 4); this.brake += clamp(brake - this.brake, -dt * 10, dt * 6);

    // Steering: the faster, the less the wheel can be turned, just past what the tyres hold; in a slide the front wheels swing toward where the car is going.
    const drift = fast > 3 && u > 0 ? Math.atan2(v, u) : 0, most = Math.min(p.lock, Math.atan(p.base * 9 / Math.max(u * u, 1)) + BEST * .85), want = clamp(steer * most + drift * .75, -p.lock, p.lock), rate = steer * this.steer < 0 || !steer ? 3.4 : 1.1 + 1.6 / (1 + fast / 9);
    this.steer += clamp(want - this.steer, -dt * rate, dt * rate);

    // Ground under each wheel, and the springs above it. A kerb is climbed over the width of a tyre, not at once.
    let up = -p.m * G, nose = 0, side = 0; const [grip, drag] = this.ground.grip(this.x, this.z), soft = 1 - Math.exp(-dt * (12 + fast * 6));
    for (const w of this.wheels) {
      const was = w.floor; w.floor += (this.#under(w) - w.floor) * soft; const rest = p.m * G * (w.axle ? p.a : p.b) / p.base / 2;
      const squeeze = w.floor - (this.y + w.a * this.pitch + w.b * this.roll), rate = (w.floor - was) / dt - (this.lift + w.a * this.nose + w.b * this.side);
      w.load = clamp(rest + p.spring * squeeze + p.damp * rate + (squeeze > .09 ? (squeeze - .09) * p.spring * 6 : 0), 0, p.m * G * 1.6); w.hang = squeeze; up += w.load; nose += w.a * w.load; side += w.b * w.load;
    }
    const [fl, fr, rl, rr] = this.wheels, held = Math.min(1, (up + p.m * G) / (p.m * G)), hillF = (fl.floor + fr.floor - rl.floor - rr.floor) / 2 / p.base, hillL = (fl.floor + rl.floor - fr.floor - rr.floor) / 2 / (2 * p.half);

    // Engine and gearbox. pull: force at the driven wheels in newtons.
    const pull = this.#engine(u, dt) * (this.back ? -1 : 1), locks = hand, stop = this.brake * p.m * G * 1.05, none = this.gas < .02 && this.brake < .02;
    const hold = (locks || this.brake > .05 || none) && Math.hypot(u, v) < .25 && Math.hypot(hillF, hillL) < .7 && held > .5; // it stands: brakes on, or no pedal and the gear holds it
    let X = 0, L = 0, spinning = 0, sliding = 0, T = 0; const n = p.driven === 'all' ? 4 : 2, roads = fl.load + fr.load + rl.load + rr.load || 1;
    for (const w of this.wheels) {
      const angle = w.axle ? 0 : this.steer, cs = Math.cos(angle), sn = Math.sin(angle), f = u - this.turn * w.b, l = v + this.turn * w.a, along = f * cs + l * sn, across = l * cs - f * sn, most = grip * w.load * (w.axle ? 1.03 : .97); let x, y;
      if (locks && w.axle) { const fast = Math.max(.6, Math.hypot(along, across)); x = -most * .74 * along / fast; y = -most * .74 * across / fast; w.slide = Math.hypot(along, across); w.turn = 0; }
      else {
        const mine = p.driven === 'all' || (p.driven === 'front') === !w.axle ? pull / n : 0, slow = Math.min(stop * w.load / roads, Math.abs(along) * p.m / 4 / dt), wish = mine - Math.sign(along) * (slow + w.load * .013);
        x = clamp(wish, -most * .97, most * .97); const over = Math.abs(mine) > most ? Math.min(1, Math.abs(mine) / most - 1) : 0; // wheels that spin
        y = -most * tyre(Math.atan2(across, Math.max(Math.abs(along), 2.5))) * Math.sqrt(1 - (x / (most || 1)) ** 2 * (1 - .12)); if (over) { x *= 1 - .2 * over; y *= 1 - .45 * over; }
        w.slide = Math.max(Math.abs(across) - 1.1 - Math.abs(along) * .1, over * 5, 0); w.turn = along / p.radius + (over ? Math.sign(mine) * over * 14 : 0); spinning = Math.max(spinning, over);
      }
      w.spin += w.turn * dt; if (most < 1) w.slide = 0; sliding = Math.max(sliding, w.slide); const F = x * cs - y * sn, S = x * sn + y * cs; X += F; L += S; T += w.a * S - w.b * F;
    }
    // Stability control, as every car has had since 2014: it brakes single wheels when the car turns faster than the steering asks for. The handbrake switches it off for a moment.
    this.loose = hand ? .9 : Math.max(0, (this.loose ?? 0) - dt); if (!this.loose && fast > 6 && u > 0) { const can = grip * G * .93 / u, asked = clamp(u * Math.tan(this.steer) / p.base, -can, can), over = this.turn - asked; if (over * this.turn > 0 || drift * this.turn < -.1) T -= over * p.turn * 9 * Math.min(1, held); }
    const wind = p.air * Math.hypot(u, v), fx = X - (wind + drag * p.m * .4) * u, fy = L - (wind + drag * p.m * .4) * v;
    nose += X * p.high; side += L * p.high; this.slide = sliding; this.wheelspin = spinning;
    let au = fx / p.m - G * hillF * held, av = fy / p.m - G * hillL * held; this.still = hold && this.knock < .02;
    this.accel = au; this.across = av;
    if (this.still) { u = v = 0; this.turn = 0; } else {
      this.turn += T / p.turn * dt; this.vx += (au * s + av * c) * dt; this.vz += (au * c - av * s) * dt;
      this.heading += this.turn * dt; this.x += this.vx * dt; this.z += this.vz * dt;
    }
    if (this.still) this.vx = this.vz = 0;
    this.lift += up / p.m * dt; this.nose += nose / p.pitchTurn * dt; this.side += side / p.rollTurn * dt; this.y += this.lift * dt; this.pitch = clamp(this.pitch + this.nose * dt, -.7, .7); this.roll = clamp(this.roll + this.side * dt, -.6, .6);
    this.knock *= Math.exp(-dt * 4); if (!this.still) this.#collide();
  }

  #engine(u, dt) {
    const p = this.spec, fast = Math.abs(u), end = this.back ? p.ends[0] * .85 : p.ends[this.gear]; this.shift = Math.max(0, this.shift - dt);
    if (!this.back && !p.electric && !this.shift) { // changes up late with the pedal down, early when rolling along; never while the wheels spin or the car slides
      const r = fast / end, upAt = .48 + .47 * this.gas; if (r > upAt && this.gear < p.ends.length - 1 && !(this.wheelspin > .3)) { this.gear++; this.shift = .28; } else if (this.gear && fast / p.ends[this.gear - 1] < upAt * .72 - .06) { this.gear--; this.shift = .2; }
    } else if (this.back) this.gear = 0;
    const rpm = fast / end * p.rpm, spun = Math.max(rpm, p.electric ? 0 : 900 + this.gas * 1300 * (this.wheelspin ? 1.6 : 1)); this.engine += (Math.min(spun, p.rpm) - this.engine) * (1 - Math.exp(-dt * 14));
    if (this.shift && !p.electric) return 0; if (rpm > p.rpm * (this.back ? 1 : 1.02)) return -p.m * .8;
    const ratio = p.rpm * 2 * Math.PI / 60 / end, turns = Math.max(spun, 1), torque = p.electric ? p.Nm : p.Nm * Math.min(1, .62 + turns / p.rpm * .95), power = p.kW * 1000 * (turns > p.best ? 1 : 1.02);
    const push = Math.min(torque * ratio, power / Math.max(turns * 2 * Math.PI / 60 / ratio, .5)) * .9, idle = fast > 1 ? p.m * (p.electric ? .9 : .16 + .5 * rpm / p.rpm) * Math.min(1, fast / 4) : 0; // idle: the engine slows the car when no gas is given
    return push * this.gas - idle * (1 - Math.min(1, this.gas * 4)) * Math.sign(this.back ? -u : u);
  }

  // Knocks against walls, trees and cars: the car is pushed out, bounces a little, and turns when it is hit off its middle.
  #collide() {
    const p = this.spec; let hit = false;
    for (let k = 0; k < 4; k++) {
      const all = this.ground.hits(this); if (!all.length) break; const h = all.reduce((a, b) => (b.deep > a.deep ? b : a)); hit = true; // the worst first
      this.x += h.nx * h.deep; this.z += h.nz * h.deep; const rx = h.x - this.x, rz = h.z - this.z, vx = this.vx + this.turn * rz, vz = this.vz - this.turn * rx, into = vx * h.nx + vz * h.nz; if (into >= 0) continue;
      const lever = (nx, nz) => rz * nx - rx * nz, inv = (q) => 1 / p.m + q * q / p.turn, q = lever(h.nx, h.nz), j = -(1 + (into < -1.5 ? .12 : 0)) * into / inv(q), tx = -h.nz, tz = h.nx, along = vx * tx + vz * tz, qt = lever(tx, tz), f = clamp(-along / inv(qt), -.35 * j, .35 * j);
      this.vx += (h.nx * j + tx * f) / p.m; this.vz += (h.nz * j + tz * f) / p.m; this.turn += (q * j + qt * f) / p.turn; if (into < -1) { this.knock = Math.max(this.knock, Math.min(1, -into / 10)); this.nose += clamp(into * .05 * (this.vx * h.nx + this.vz * h.nz >= 0 ? 1 : -1), -.5, .5); }
    }
    if (!hit || !this.ground.hits(this).length) { if (this.ground.free(this.x, this.z)) { Object.assign(this.good, { x: this.x, z: this.z, heading: this.heading }); return; } }
    if (!this.ground.free(this.x, this.z)) { Object.assign(this, this.good, { vx: 0, vz: 0, turn: 0 }); } // never into a house
  }
}

// Where a car (a box) touches the walls and round things near it: a push direction, how deep, and the point.
export function touches(car, walls, rounds) {
  const { width, length } = car.spec, A = length / 2, B = width / 2 * .93, s = Math.sin(car.heading), c = Math.cos(car.heading), out = [];
  const local = (x, z) => { const dx = x - car.x, dz = z - car.z; return [dx * s + dz * c, dx * c - dz * s]; }, push = (na, nb, deep, a, b) => out.push({ nx: s * na + c * nb, nz: c * na - s * nb, deep, x: car.x + s * a + c * b, z: car.z + c * a - s * b });
  for (const w of walls) {
    const [a0, b0] = local(w.ax, w.az), [a1, b1] = local(w.bx, w.bz); let t0 = 0, t1 = 1; // the part of the wall within the box
    for (const [p, d, R] of [[a0, a1 - a0, A], [b0, b1 - b0, B]]) if (Math.abs(d) < 1e-9) { if (Math.abs(p) > R) t1 = -1; } else { const q = (-R - p) / d, r = (R - p) / d; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r)); }
    if (t1 <= t0) continue;
    const da = a1 - a0, db = b1 - b0, l = Math.hypot(da, db) || 1, m = (t0 + t1) / 2, ma = a0 + da * m, mb = b0 + db * m; let na = -db / l, nb = da / l, off = a0 * na + b0 * nb; if (off > 0) { na = -na; nb = -nb; off = -off; } // points from the wall to the middle of the car
    const best = [[A * Math.abs(na) + B * Math.abs(nb) + off, na, nb, 0]]; // out across the wall, or out over an end of it
    for (const [n, lo, hi, R] of [[0, Math.min(a0, a1), Math.max(a0, a1), A], [1, Math.min(b0, b1), Math.max(b0, b1), B]]) { best.push([R - lo, n ? 0 : -1, n ? -1 : 0, 1], [hi + R, n ? 0 : 1, n ? 1 : 0, 1]); }
    const [deep, pa, pb, end] = best.reduce((x, y) => (y[0] < x[0] ? y : x)); if (deep <= 0) continue;
    if (end) push(pa, pb, deep + 1e-4, ma, mb); else { const f = Math.abs(pa) < .06 ? 0 : -Math.sign(pa), g = Math.abs(pb) < .06 ? 0 : -Math.sign(pb); push(pa, pb, deep + 1e-4, f * A || clamp(ma, -A, A), g * B || clamp(mb, -B, B)); }
  }
  for (const o of rounds) {
    const [a, b] = local(o.x, o.z), qa = clamp(a, -A, A), qb = clamp(b, -B, B), da = qa - a, db = qb - b, d = Math.hypot(da, db); if (d >= o.r) continue;
    if (d > 1e-6) push(da / d, db / d, o.r - d + 1e-4, qa, qb); else if (A - Math.abs(a) < B - Math.abs(b)) push(-Math.sign(a) || 1, 0, A - Math.abs(a) + o.r, a, b); else push(0, -Math.sign(b) || 1, B - Math.abs(b) + o.r, a, b);
  }
  return out;
}
