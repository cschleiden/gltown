// The camera that follows the player from behind: over the shoulder on foot, low behind the car when driving. Everything eases by time, not by frames, so that a late frame does not show.
import * as THREE from 'three';
import { chosen } from './settings.js';

const clamp = THREE.MathUtils.clamp, ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-dt * rate));
const SWIFT = 24, RAISED = .3; // how fast the eye follows its place; how much steeper it looks down when something low, like a parked car, is in the way

export class Chase {
  #spot = new THREE.Vector3(); #side = new THREE.Vector3(); #over = new THREE.Vector3(); #aim = new THREE.Vector3(); #went = new THREE.Vector3(); #eye = new THREE.Vector3();
  constructor(world) { Object.assign(this, { world, target: new THREE.Vector3(), y: 0, run: 0, lean: 0, push: 0, lift: 0, reach: 1, bank: 0 }); }

  rest(car) { return car ? .1 : .07; } // how far down it looks when nobody says otherwise
  // Height of the picture in degrees: narrow at rest, wider with speed. Upright screens need more.
  lens(car, pace) { return (car ? chosen.carView - 53 : chosen.footView - 54) + (innerWidth < innerHeight ? 72 + (car ? Math.min(6, car.speed * .2) : 0) : car ? 53 + Math.min(15, car.speed * .45) : 54 + 6 * clamp((pace - 2.1) / 4.4, 0, 1)); }

  // me: where the player is; snap: be there at once, after a jump to another place or a change of view
  step(dt, camera, me, car, { yaw, tilt, zoom, snap }) {
    const { world, target } = this, spot = this.#spot, s = Math.sin(yaw), c = Math.cos(yaw), go = (v, to, rate) => (snap ? to : ease(v, to, rate, dt));
    this.y = Math.abs(me.y - this.y) > 1.5 ? me.y : go(this.y, me.y, car ? 14 : 10); // kerbs and bumps stay below, the picture is calm
    this.run = go(this.run, car ? 0 : clamp((me.pace - 2.1) / 4.4, 0, 1), 3);
    this.lean = go(this.lean, car ? car.pitch : 0, 2.5); // uphill it goes down behind the car, downhill up
    this.push = go(this.push, car && !snap ? clamp(car.accel * .035, -.2, .2) : 0, 2); // falls back a little under gas, comes closer when braking
    this.bank = go(this.bank, car ? clamp(car.turn * car.forward, -9, 9) * .0014 : 0, 3);

    const far = (car ? car.spec.length * .5 + 3.2 + Math.min(.8, car.speed * .025) + this.push + (innerWidth < innerHeight ? 1.5 : 0) : 2.85 + .5 * this.run) * zoom, raw = tilt - this.lean * .85, low = Math.max(raw, car ? -.12 : -.35);
    target.set(me.x, this.y + (car ? car.spec.height * .6 + .3 : 1.45), me.z);
    if (!car) { const side = .5 * Math.min(1, zoom); this.#side.set(-c * side, 0, s * side); this.#over.copy(target).add(this.#side); target.addScaledVector(this.#side, Math.max(0, world.clear(target, this.#over) - .15)); } // over the right shoulder
    const put = (t) => spot.set(target.x - s * Math.cos(t) * far, target.y + Math.sin(t) * far + .1, target.z - c * Math.cos(t) * far);
    let free = world.clear(target, put(low)), up = 0; if (free < 1) { const above = world.clear(target, put(low + RAISED)); if (above > free + .1) { free = above; up = RAISED; } }
    this.lift = go(this.lift, up, up > this.lift ? 6 : 1.5); this.reach = snap ? free : Math.min(free, ease(this.reach, free, 3, dt)); // in at once, out again slowly
    put(low + this.lift); if (this.reach < 1) spot.lerpVectors(target, spot, Math.max(.1, this.reach - .25 / far));
    spot.y = Math.min(Math.max(spot.y, world.surface(spot.x, spot.z, me.y) + (car ? .5 : .3)), world.levels.ceiling(spot.x, spot.z, me.y) - .3);

    // The eye follows as if its place had moved evenly from aim to spot during the frame, so that it stays as far behind after a long frame as after a short one.
    const eye = this.#eye, aim = this.#aim; if (snap) eye.copy(spot); else { const e = Math.exp(-dt * SWIFT); this.#went.subVectors(spot, aim).multiplyScalar((1 - e) / (dt * SWIFT)); eye.sub(aim).multiplyScalar(e).add(spot).sub(this.#went); } aim.copy(spot); camera.position.copy(eye);
    target.y += car ? .3 : .02; if (raw < low) target.y += (low - raw) * 4; // looking up from there
  }
}
