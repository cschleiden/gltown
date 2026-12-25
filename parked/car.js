// The car: a two-wheel model with grip that can be lost, on the slopes of the real ground.
import * as THREE from 'three';

const G = 9.81, BASE = 2.6, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const TUNE = { power: 6.2, brake: 10, reverse: 3.5, topSpeed: 47, grip: 9, slide: 1.7, lock: .58, lateral: 9.5 };

export class Car {
  constructor(world) {
    this.world = world; this.x = this.z = this.heading = this.vx = this.vz = this.steer = this.yawRate = 0;
    this.pitch = this.roll = this.lean = this.dive = this.spin = 0; this.y = 0; this.bump = 0; this.on = true;
    this.object = this.#model();
  }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get forward() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }

  place({ x, z, heading }) { Object.assign(this, { x, z, heading, vx: 0, vz: 0, steer: 0, yawRate: 0 }); this.y = this.world.height(x, z) + .15; this.settle(1); }

  step(dt, { gas = 0, brake = 0, steer = 0, hand = 0 }) {
    const w = this.world, s = Math.sin(this.heading), c = Math.cos(this.heading);
    let f = this.vx * s + this.vz * c, l = this.vx * c - this.vz * s; // along the car; to its left
    const before = f, away = Math.abs(f);
    const rise = (w.height(this.x + s, this.z + c) - w.height(this.x - s, this.z - c)) / 2;
    let a = -G * rise / Math.hypot(1, rise);
    if (gas) a += f < -.5 ? TUNE.brake * gas : TUNE.power * gas * Math.max(0, 1 - (f / TUNE.topSpeed) ** 2);
    if (brake) a -= f > .5 ? TUNE.brake * brake : TUNE.reverse * brake * Math.max(0, 1 + f / 9);
    const rough = this.on ? 0 : 1, held = !gas && !brake || hand;
    const rub = .25 + away * .02 + f * f * .0011 + rough * (.6 + away * .14) + (hand ? 6 : 0) + (held && away < .6 ? 4 : 0);
    f += a * dt; f = Math.abs(f) <= rub * dt && held ? 0 : f - Math.sign(f) * Math.min(Math.abs(f), rub * dt);
    const lock = TUNE.lock / (1 + (away / 11) ** 1.6), want = steer * lock;
    this.steer += clamp(want - this.steer, -dt * 2.6, dt * 2.6);
    const grip = (hand ? .62 : 1) * (rough ? .7 : 1), most = away > 1 ? TUNE.lateral * grip * (hand ? 2.1 : 1) / away : 9;
    const turn = clamp(f * Math.tan(this.steer) / BASE, -most, most);
    this.yawRate += (turn - this.yawRate) * (1 - Math.exp(-dt * 11));
    this.heading += this.yawRate * dt;
    // The body turns first; its sideways speed fades as fast as the tyres can hold.
    const ns = Math.sin(this.heading), nc = Math.cos(this.heading), vx = s * f + c * l, vz = c * f - s * l;
    f = vx * ns + vz * nc; l = vx * nc - vz * ns;
    l *= Math.exp(-dt * (hand ? TUNE.slide : TUNE.grip * grip)); this.slip = Math.abs(l);
    this.vx = ns * f + nc * l; this.vz = nc * f - ns * l;
    this.x += this.vx * dt; this.z += this.vz * dt;
    for (const o of [1.25, -1.25]) { // two round ends against the walls
      const p = { x: this.x + ns * o, z: this.z + nc * o }, x = p.x, z = p.z, hit = w.push(p, .95);
      if (!hit) continue;
      this.x += p.x - x; this.z += p.z - z;
      const into = this.vx * hit.nx + this.vz * hit.nz;
      if (into < 0) {
        this.vx -= hit.nx * into * 1.15; this.vz -= hit.nz * into * 1.15; this.vx *= 1 - dt * 3; this.vz *= 1 - dt * 3;
        this.heading += clamp((nc * hit.nx - ns * hit.nz) * -into * .012 * Math.sign(o), -.05, .05);
        this.bump = Math.max(this.bump, Math.min(1, -into / 12));
      }
    }
    const edge = 6; for (const [k, v, lo, hi] of [['x', 'vx', w.x0 + edge, w.x1 - edge], ['z', 'vz', w.z0 + edge, w.z1 - edge]]) if (this[k] < lo || this[k] > hi) { this[k] = clamp(this[k], lo, hi); this[v] = 0; }
    this.spin += f * dt / .33; this.accel = (f - before) / dt; this.side = this.yawRate * f;
  }

  settle(dt) { // once a frame: what is under the wheels, and how the body sits on it
    const w = this.world, s = Math.sin(this.heading), c = Math.cos(this.heading), k = 1 - Math.exp(-dt * 14), h = (o, p) => w.height(this.x + s * o + c * p, this.z + c * o - s * p);
    this.under = w.street(this.x, this.z, 25); this.on = !!this.under?.on;
    const fl = h(1.3, .75), fr = h(1.3, -.75), bl = h(-1.3, .75), br = h(-1.3, -.75), lift = this.on ? .15 : .04;
    this.y += ((fl + fr + bl + br) / 4 + lift - this.y) * k;
    this.pitch += (-Math.atan((fl + fr - bl - br) / 2 / BASE) - this.pitch) * k; this.roll += (Math.atan((fl + bl - fr - br) / 2 / 1.5) - this.roll) * k;
    const soft = 1 - Math.exp(-dt * 7);
    this.dive += (clamp(-(this.accel ?? 0) * .005, -.05, .06) - this.dive) * soft; this.lean += (clamp((this.side ?? 0) * -.007, -.07, .07) - this.lean) * soft;
    this.bump *= Math.exp(-dt * 5);
    const o = this.object; o.position.set(this.x, this.y, this.z); o.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
    this.body.rotation.set(this.dive, 0, -this.lean);
    this.wheels.forEach((m, i) => { m.rotation.set(0, i < 2 ? this.steer : 0, 0); m.children[0].rotation.x = this.spin; });
  }

  #model() {
    const car = new THREE.Group(), body = this.body = new THREE.Group(), red = new THREE.MeshLambertMaterial({ color: '#c8322b' }), glass = new THREE.MeshLambertMaterial({ color: '#2f3b45' }), dark = new THREE.MeshLambertMaterial({ color: '#25282b' });
    const slab = (side, width, mat) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(side.map((p) => new THREE.Vector2(...p))), { depth: width - .12, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2 }); g.translate(0, 0, -(width - .12) / 2); g.rotateY(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.castShadow = true; body.add(m); return m; };
    slab([[-1.95, .34], [1.9, .34], [1.98, .6], [1.86, .82], [1, .95], [-1.86, .98], [-2, .7]], 1.72, red); // long side view: x is forward
    slab([[-1.78, .96], [1, .93], [.32, 1.4], [-1.35, 1.44]], 1.5, glass);
    slab([[-1.4, 1.43], [.36, 1.4], [.28, 1.47], [-1.3, 1.5]], 1.44, red);
    const box = (x, y, z, sx, sy, sz, color, glow) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshLambertMaterial({ color, emissive: glow ?? '#000' })); m.position.set(x, y, z); body.add(m); return m; };
    for (const s of [-.62, .62]) { box(s, .7, 1.96, .36, .13, .1, '#fff', '#aaa58f'); }
    this.stop = [-.66, .66].map((s) => box(s, .78, -1.98, .3, .14, .08, '#7a1210', '#3a0000'));
    box(0, .52, -2.02, .52, .12, .04, '#f4f4f0'); box(0, .5, 2, .52, .12, .04, '#f4f4f0');
    const tyre = new THREE.CylinderGeometry(.33, .33, .22, 18).rotateZ(Math.PI / 2), hub = new THREE.BoxGeometry(.24, .34, .07), pale = new THREE.MeshLambertMaterial({ color: '#c9ccce' });
    this.wheels = [[.78, 1.3], [-.78, 1.3], [.78, -1.3], [-.78, -1.3]].map(([x, z]) => { const g = new THREE.Group(), r = new THREE.Group(), t = new THREE.Mesh(tyre, dark); t.castShadow = true; r.add(t, new THREE.Mesh(hub, pale), new THREE.Mesh(hub, pale)); r.children[2].rotation.x = Math.PI / 2; g.add(r); g.position.set(x, .33, z); car.add(g); return g; });
    car.add(body); return car;
  }
}
