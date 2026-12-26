// Getting into a parked car, driving it, and leaving it somewhere else. How it moves is in vehicle.js; here is what it needs from the city, how it is drawn, and the dashboard.
import * as THREE from 'three';
import { Vehicle, build, touches, TICK } from './vehicle.js';
import { skin } from './cars.js';
import { Dial } from './hud.js';
import { t as say } from './texts.js';

const REACH = 1.6, UP = .1, clamp = THREE.MathUtils.clamp; // how near you must stand to a car; streets are drawn this much above world.height

// The one mesh of a car, taken apart into its body, four wheels that turn, and the brakes beside them that only steer. tools/pack_cars.mjs has marked which is which.
function assemble({ shape, colour, signs }, { wheels: w, size }, stop) {
  const at = shape.attributes.position, look = shape.attributes.look, ix = shape.index.array, sets = Array.from({ length: 9 }, () => []), tint = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) colour.toArray(tint, i * 3); shape.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  for (let t = 0; t < ix.length; t += 3) { const i = ix[t], mark = look.getW(i) >> 3; sets[mark ? mark * 4 - 3 + (at.getZ(i) > 0 ? 0 : 2) + (at.getX(i) > 0 ? 0 : 1) : 0].push(i, ix[t + 1], ix[t + 2]); } // wheels: left, right, left, right
  const material = skin(stop), group = new THREE.Group(), body = new THREE.Group(), part = (list, x = 0, y = 0, z = 0) => { const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(shape.attributes)) g.setAttribute(n, a); g.setIndex(list); const m = new THREE.Mesh(g, material); m.position.set(-x, -y, -z); m.castShadow = m.receiveShadow = true; return m; };
  body.add(part(sets[0]), ...signs); group.add(body);
  const dark = new THREE.MeshStandardMaterial({ color: '#070808', roughness: 1 }), span = w.inside * 2 - .16; for (const z of [w.front, w.rear]) { const m = new THREE.Mesh(new THREE.BoxGeometry(span, w.radius * 1.5, w.radius * 2.1), dark); m.position.set(0, w.radius * 1.15, z); body.add(m); } // nobody looks through the wheel arches
  const hubs = [0, 1, 2, 3].map((i) => { const x = (i % 2 ? -1 : 1) * w.track / 2, z = i < 2 ? w.front : w.rear, steer = new THREE.Group(), spin = new THREE.Group(); spin.add(part(sets[i + 1], x, w.radius, z)); steer.add(spin); if (sets[i + 5].length) steer.add(part(sets[i + 5], x, w.radius, z)); steer.position.set(x, w.radius, z); steer.rotation.order = 'YXZ'; group.add(steer); return { steer, spin }; });
  // The driver looks out from just before the windscreen, so that the bonnet is in view.
  const eyeY = Math.min(size[1] * .83, 1.95); let glass = -9; for (let i = 0; i < at.count; i++) if (look.getW(i) === 2 && Math.abs(at.getX(i)) < size[0] * .3 && Math.abs(at.getY(i) - eyeY) < .12) glass = Math.max(glass, at.getZ(i));
  return { group, body, hubs, material, dark, eye: new THREE.Vector3(.32, eyeY, (glass > -9 ? glass : size[2] * .1) + .2) };
}

export class Driving {
  constructor(world, me, scene, $) { Object.assign(this, { world, me, scene, $, car: null, near: null, stop: { value: 0 }, looked: 9, turned: 0, yaw: 0, age: 1, dial: new Dial($), half: new THREE.Vector3() }); this.aside = this.aside.bind(this); }

  get object() { return this.parts.group; } get x() { return this.car.x; } get z() { return this.car.z; } get y() { return this.car.y; } // stands for the player in what follows the player
  get wide() { return 2.6 + Math.min(9, this.car.speed * .55); }
  get name() { return this.world.cars.model(this.parked).name; }

  #ground() {
    const w = this.world, cache = { x: 1e9, z: 1e9, walls: [], rounds: [] }, road = { x: 1e9, z: 1e9, now: [1, 0] };
    return {
      height: (x, z) => w.height(x, z, (this.car?.y ?? this.me.y) - UP) + UP, // the level the car is on, where streets cross above each other
      grip: (x, z) => { if (Math.abs(x - road.x) + Math.abs(z - road.z) > .5) { const s = w.street(x, z, 12); Object.assign(road, { x, z, now: s && s.d < 3 ? [1, 0] : [.78, .22] }); } return road.now; }, // off the street it is grass or gravel, as far as the map tells
      hits: (car) => {
        const r = Math.hypot(car.spec.length, car.spec.width) / 2 + 2.5;
        if (Math.hypot(car.x - cache.x, car.z - cache.z) > 2 || cache.version !== w.version) { Object.assign(cache, { x: car.x, z: car.z, version: w.version, walls: [], rounds: [] }); w.walls.near(car.x, car.z, r, (i) => { if (!i.moving) cache.walls.push(i); }); const add = (i) => cache.rounds.push(i); w.trunks.near(car.x, car.z, r, add); w.tileAt(car.x, car.z)?.trunks.near(car.x, car.z, r, add); }
        const deep = w.levels.under(car), walls = [...cache.walls]; w.traffic?.walls.near(car.x, car.z, r, (i) => walls.push(i)); return touches(car, walls.filter((i) => i.top > car.y + .25 && w.meets(i, car.y, 1.5, deep)), deep ? [] : cache.rounds);
      },
      free: (x, z) => !w.inside(x, z, this.car?.y),
    };
  }

  enter(parked = this.near) {
    if (!parked || this.car) return false; const { world, me } = this, m = world.cars.model(parked), spec = build(m); this.lamps = m.lamps;
    this.parked = parked; this.model = m; this.near = null; this.parts = assemble(world.cars.take(parked), m, this.stop); this.half.set(m.size[0] / 2 + .05, m.size[1] / 2 + .06, m.size[2] / 2 + .05); this.scene.add(this.parts.group);
    this.car = new Vehicle(spec, this.#ground()); this.car.place(parked.x, parked.z, parked.heading); this.yaw = parked.heading; this.turned = 0; this.#follow(); me.object.visible = false; document.body.classList.add('driving'); this.settle(0); this.show(true); return true;
  }

  leave() {
    const { car, world, me, parts } = this; if (!car || car.speed > 1.5) return false; const s = car.spec, A = s.length / 2 + .5, B = s.width / 2 + .5;
    const free = ([a, b]) => { const [x, z] = car.at(a, b), p = { x, z, y: car.y }; return !world.inside(x, z, car.y) && !world.push(p, .36) && world.clear({ x: car.x, y: car.y + 1, z: car.z }, { x, y: car.y + 1, z }) === 1; }; // driver's door, the other door, behind, in front
    const door = [[.2, B], [-.8, B], [.2, -B], [-.8, -B], [-A, 0], [A, 0]].find(free); if (!door) { this.say(say('No room to get out here')); return false; }
    const [x, z] = car.at(...door); parts.body.updateMatrixWorld(true); car.steer = 0; this.settle(0); world.cars.put(this.parked, { x: car.x, z: car.z, y: car.y, heading: car.heading, pose: parts.body.matrixWorld.clone() });
    this.scene.remove(parts.group); parts.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); parts.material.dispose(); parts.dark.dispose(); this.car = this.parts = null; document.body.classList.remove('driving'); me.place(x, z, car.heading + Math.PI / 2 * Math.sign(door[1]), car.y); this.age = 1; return true;
  }

  place(x, z, heading) { this.car.y = Infinity; this.car.place(x, z, heading); this.yaw = heading; this.turned = 0; this.#follow(); }
  #follow() { Object.assign(this.me, { x: this.car.x, z: this.car.z, y: this.car.y, heading: this.car.heading, pace: 0, vy: 0, air: false }); }

  step(dt, i) { // once a frame
    const { car } = this, n = Math.max(1, Math.ceil(Math.min(dt, .1) / TICK - 1e-6)), wish = { gas: i.gas, brake: i.brake, steer: -(i.steer ?? i.right), hand: i.hand }; for (let k = 0; k < n; k++) car.step(wish, Math.min(dt, .1) / n); // the steps fill the frame exactly: what is left over would show as a jerk of 13 cm at 110 km/h
    this.#follow(); this.stop.value += ((car.brake > .05 || i.hand ? 1 : 0) - this.stop.value) * Math.min(1, dt * 20);
  }

  settle(dt) { // puts body and wheels where the springs have them
    const { car, parts: { group, body, hubs } } = this, R = car.spec.radius; group.position.set(car.x, car.y, car.z); group.rotation.y = car.heading; body.rotation.set(-car.pitch, 0, car.roll, 'YXZ');
    const [fl, fr, rl, rr] = car.wheels, slope = Math.atan((fl.floor + rl.floor - fr.floor - rr.floor) / 2 / (2 * car.spec.half));
    hubs.forEach(({ steer, spin }, i) => { const w = car.wheels[i], reach = car.y + w.a * car.pitch + w.b * car.roll; steer.position.y = clamp(w.floor, reach - .13, reach + .1) - car.y + R; steer.rotation.set(0, i < 2 ? car.steer : 0, slope); spin.rotation.x = w.spin % (Math.PI * 2); });
    if ((this.age += dt) > .08) { this.age = 0; this.show(); }
  }

  // The camera hangs behind the car and comes round after it; where you look with the mouse stays for a moment.
  look(dt, lookX, own) {
    const { car } = this; this.looked = lookX ? 0 : this.looked + dt; this.turned -= lookX * .0032; if (this.looked > 1.2 && car.speed > 1.5) this.turned *= Math.exp(-dt * 2.5); this.turned = Math.atan2(Math.sin(this.turned), Math.cos(this.turned));
    const slip = !own && car.forward > 4 ? clamp(Math.atan2(car.vx * Math.cos(car.heading) - car.vz * Math.sin(car.heading), car.forward), -.5, .5) * .4 : 0, to = car.heading + slip, off = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += own ? off : off * (1 - Math.exp(-dt * 3.8)); return this.yaw + this.turned; // slip: in a slide it looks where the car is going
  }
  eye(to) { this.parts.group.updateMatrixWorld(true); return this.parts.body.localToWorld(to.copy(this.parts.eye)); }

  aside(o) { // people never end up under the car
    const { car } = this, s = Math.sin(car.heading), c = Math.cos(car.heading), dx = o.x - car.x, dz = o.z - car.z, a = dx * s + dz * c, b = dx * c - dz * s, A = car.spec.length / 2 + .35, B = car.spec.width / 2 + .35;
    if (Math.abs(a) < A && Math.abs(b) < B) { const by = (Math.sign(b) || 1) * B - b; o.x += c * by; o.z -= s * by; }
  }

  // On foot: which car could I get into?
  search(dt) { if ((this.age += dt) < .12) return; this.age = 0; const n = this.me.air ? null : this.world.cars.near(this.me.x, this.me.z, REACH); if (n !== this.near) { this.near = n; this.show(); } }

  say(text) { this.said = text; this.until = performance.now() + 2500; this.show(); }
  show() {
    const { $, car } = this, note = this.said && performance.now() < this.until ? this.said : null, name = this.near && this.world.cars.model(this.near).name; document.body.classList.toggle('near', !!name && !car);
    $('hint').hidden = !(note || name && !car); if (!$('hint').hidden) { const [k, t] = $('hint').children; k.hidden = !!note; t.textContent = note ?? say('Drive the {0}', name); }
    if (car) { this.dial.show(car.speed * 3.6, clamp(car.engine / car.spec.rpm, 0, 1), car.back ? 'R' : car.still ? 'P' : car.spec.electric ? 'D' : `${car.gear + 1}`, this.model.drive.top); }
  }
}
