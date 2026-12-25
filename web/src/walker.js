// The person on foot.
import * as THREE from 'three';
import { Person } from './people.js';

export class Walker {
  constructor(world) { this.world = world; this.x = this.z = this.heading = this.vy = this.pace = this.phase = 0; this.y = 0; this.air = false; this.object = this.#model(); }

  place(x, z, heading, y = Infinity) { Object.assign(this, { x, z, heading, vy: 0, pace: 0, air: false }); this.y = this.world.height(x, z, y) + .1; }

  step(dt, { x = 0, z = 0, run = false, jump = false }) { // x, z: the wished direction in the world
    const m = Math.min(1, Math.hypot(x, z)), want = m * (run ? 6.5 : 2.1);
    this.pace += (want - this.pace) * (1 - Math.exp(-dt * 10));
    if (m > .05) { const to = Math.atan2(x, z); this.heading += Math.atan2(Math.sin(to - this.heading), Math.cos(to - this.heading)) * (1 - Math.exp(-dt * 12)); }
    const was = { x: this.x, z: this.z };
    this.x += Math.sin(this.heading) * this.pace * dt; this.z += Math.cos(this.heading) * this.pace * dt;
    for (let i = 0; i < 3 && this.world.push(this, .36); i++);
    if (this.world.inside(this.x, this.z, this.y)) { this.x = was.x; this.z = was.z; } // never through a gap that is too narrow
    const went = Math.hypot(this.x - was.x, this.z - was.z) / dt; if (went < this.pace * .5) this.pace = Math.max(went, this.pace * .9); // no running on the spot at a wall
    const w = this.world; this.x = Math.min(w.x1 - 3, Math.max(w.x0 + 3, this.x)); this.z = Math.min(w.z1 - 3, Math.max(w.z0 + 3, this.z));
    const floor = w.height(this.x, this.z, this.y) + .1;
    if (jump && !this.air) { this.vy = 4.8; this.air = true; }
    if (this.air) { this.vy -= 12 * dt; this.y += this.vy * dt; if (this.y <= floor && this.vy < 0) { this.y = floor; this.air = false; } } else this.y = Math.abs(floor - this.y) > .5 ? floor : this.y + (floor - this.y) * (1 - Math.exp(-dt * 26)); // up and down kerbs without a jolt
    this.phase += Math.min(this.pace, 6) * dt * 2.4;
  }

  async dress(name) { // the plain figure stands in until the avatar is here
    try { const p = await Person.make(name); this.object.clear(); p.object.children[0].position.y = -.04; this.object.add(p.object); this.person = p; } catch (e) { console.warn('avatar', e); }
  }

  settle(dt = 0) {
    if (this.person) { this.object.position.set(this.x, this.y, this.z); this.object.rotation.set(0, this.heading, 0); this.person.pose(dt, this.pace, this.air); return; }
    const o = this.object, k = Math.min(1, this.pace / 3.2), s = Math.sin(this.phase) * .75 * k;
    o.position.set(this.x, this.y + Math.abs(Math.cos(this.phase)) * .05 * k, this.z); o.rotation.set(this.pace * .012, this.heading, 0, 'YXZ');
    const [la, ra, ll, rl] = this.limbs; ll.rotation.x = s; rl.rotation.x = -s; la.rotation.x = -s; ra.rotation.x = s;
    if (this.air) { ll.rotation.x = -.7; rl.rotation.x = .3; }
  }

  #model() {
    const g = new THREE.Group(), mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: .85 }), add = (geo, m, x, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    const coat = mat('#7b3a2c'), skin = mat('#e0b08e'), jeans = mat('#34415a'), shoe = mat('#e9e6df');
    add(new THREE.CapsuleGeometry(.165, .34, 6, 14), coat, 0, 1.2).scale.set(1.18, 1, .78); add(new THREE.CylinderGeometry(.17, .185, .16, 14), coat, 0, .93).scale.z = .8; // jacket
    add(new THREE.CylinderGeometry(.055, .06, .12, 10), skin, 0, 1.5); add(new THREE.SphereGeometry(.112, 18, 14), skin, 0, 1.64).scale.set(.92, 1.15, 1); add(new THREE.TorusGeometry(.075, .035, 8, 16).rotateX(Math.PI / 2), mat('#d8c9a4'), 0, 1.475); // scarf
    add(new THREE.SphereGeometry(.122, 18, 10, 0, 7, 0, 1.75), mat('#33281f'), 0, 1.665, -.014).scale.set(.95, 1.1, 1); const pack = add(new THREE.BoxGeometry(.27, .36, .13), mat('#3d5a4a'), 0, 1.23, -.19); pack.rotation.x = .06;
    const limb = (x, y, len, r, m, end, ez) => { const p = new THREE.Group(), o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m), e = new THREE.Mesh(end[0], end[1]); o.position.y = -len / 2; e.position.set(0, -len - r * .6, ez); o.castShadow = e.castShadow = true; p.add(o, e); p.position.set(x, y, 0); g.add(p); return p; };
    const hand = [new THREE.SphereGeometry(.043, 10, 8), skin], foot = [new THREE.BoxGeometry(.095, .08, .25), shoe];
    this.limbs = [limb(.225, 1.385, .5, .05, coat, hand, 0), limb(-.225, 1.385, .5, .05, coat, hand, 0), limb(.09, .88, .78, .072, jeans, foot, .045), limb(-.09, .88, .78, .072, jeans, foot, .045)];
    this.limbs[0].rotation.z = .09; this.limbs[1].rotation.z = -.09;
    return g;
  }
}
