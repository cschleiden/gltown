// People on bicycles. traffic.js drives them along the edge of the road; here they sit up, hold the bars and pedal. Bicycle from clutter.js, people from people.js.
import * as THREE from 'three';
import { Person } from './people.js';
import { bicycle } from './clutter.js';

const LOOKS = ['Male_Adult_04', 'Female_Adult_01', 'Male_Adult_08', 'Female_Adult_06', 'Female_Adult_09', 'Male_Adult_11'], TONES = ['#24282b', '#7c1f22', '#2c5a7d', '#d9dad5'];
const SEAT = [0, 1.04, -.2], CRANK = [.3, .02], ARM = .165; // metres on the bicycle: the hips, the middle of the cranks (y, z), and how long they are
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), T = new THREE.Vector3(), K = new THREE.Vector3();

const place = (b, to) => to.setFromMatrixPosition(b.matrixWorld);
const swing = (bone, q) => { bone.parent.getWorldQuaternion(R); bone.quaternion.premultiply(R).premultiply(q).premultiply(R.invert()); bone.updateMatrixWorld(true); }; // turns a bone about its own beginning, by a turn given in the world
const aim = (bone, tip, to) => { place(bone, A); place(tip, B).sub(A).normalize(); swing(bone, Q.setFromUnitVectors(B, C.copy(to).sub(A).normalize())); };
function reach(upper, lower, end, to, bend) { // two bones so that their end is at `to`; the joint between them points toward `bend`
  place(upper, A); place(lower, B); place(end, C); const a = A.distanceTo(B), b = B.distanceTo(C), way = to.clone().sub(A), d = Math.min(way.length(), (a + b) * .995); way.normalize(); const x = (a * a - b * b + d * d) / 2 / d, h = Math.sqrt(Math.max(0, a * a - x * x)), side = bend.clone().addScaledVector(way, -bend.dot(way)).normalize();
  K.copy(A).addScaledVector(way, x).addScaledVector(side, h); T.copy(A).addScaledVector(way, d); const end_ = T.clone(); aim(upper, lower, K.clone()); aim(lower, end, end_);
}

// Somebody on a seat: feet on the floor at y = 0, their back at z = 0, looking along z. p.object is moved so that they sit there. drives: with both hands on a steering wheel
export function sit(p, { drives = false } = {}) {
  const by = Object.fromEntries(p.bones.map((b) => [b.name.slice(6), b])), o = p.object, X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, .4, 1); o.position.set(0, 0, 0); p.pose(0, 0); o.updateMatrixWorld(true); place(by.Pelvis, A); o.position.set(-A.x, .56 - A.y, .17 - A.z); o.updateMatrixWorld(true);
  swing(by.Spine, Q.setFromAxisAngle(X, drives ? -.02 : -.08)); swing(by.Neck, Q.setFromAxisAngle(X, .08 + (drives ? 0 : Math.random() * .3)));
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const foot = new THREE.Vector3(s * .13, .1, drives ? .78 : .56 + Math.random() * .06); reach(by[`${n}_Thigh`], by[`${n}_Calf`], by[`${n}_Foot`], foot, Z); aim(by[`${n}_Foot`], by[`${n}_Toe0`], foot.clone().add(new THREE.Vector3(s * .02, -.05, .15)));
    reach(by[`${n}_UpperArm`], by[`${n}_Forearm`], by[`${n}_Hand`], drives ? new THREE.Vector3(s * .2, .66, .56) : new THREE.Vector3(s * .1, .66, .46), new THREE.Vector3(s * .6, -1, -.4));
  }
}

export class Riders { // the same questions as `movers` in cars.js
  constructor(most) { this.group = new THREE.Group(); this.slots = Array.from({ length: most }, () => null); this.shape = { bike: true, long: 1.8, wide: .3, high: 1.75, front: .52, rear: -.52, radius: .34, track: .1 }; }
  take() {
    const i = this.slots.indexOf(null), o = new THREE.Group(), r = this.slots[i] = { o, person: null }, { geometry, material } = bicycle(TONES[Math.floor(Math.random() * TONES.length)]), m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; o.rotation.order = 'YXZ'; o.add(m); this.group.add(o);
    Person.make(LOOKS[Math.floor(Math.random() * LOOKS.length)]).then((p) => { if (this.slots[i] !== r) return; r.person = p; r.by = Object.fromEntries(p.bones.map((b) => [b.name.slice(6), b])); o.add(p.object); this.#sit(r, 0); }, (e) => console.warn('riders', e)); return i;
  }
  free(i) { const r = this.slots[i]; this.group.remove(r.o); r.person?.skeleton.dispose(); this.slots[i] = null; }
  put({ i, spin, steer, v }, x, y, z, heading, pitch) { const { o } = this.slots[i]; o.position.set(x, y, z); o.rotation.set(pitch, heading, -steer * Math.min(1, v / 4) * .5); this.slots[i].turn = spin * .42; this.slots[i].v = v; }
  step(eye) { for (const r of this.slots) if (r?.person) { const d = r.o.position.distanceTo(eye.at ??= new THREE.Vector3(eye.x, r.o.position.y, eye.z)); if (d < 70) this.#sit(r, r.turn ?? 0); } }

  #sit(r, turn) {
    const { o, person: p, by } = r, at = o.position.clone(), was = o.quaternion.clone(); o.position.set(0, 0, 0); o.quaternion.identity(); p.object.position.set(0, 0, 0); p.pose(0, 0); o.updateMatrixWorld(true); // posed upright at the origin, so that x, y and z are the bicycle's
    place(by.Pelvis, A); p.object.position.set(SEAT[0] - A.x, SEAT[1] - A.y, SEAT[2] - A.z); o.updateMatrixWorld(true); const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, .25, 1), stand = (r.v ?? 1) < .3;
    swing(by.Spine, new THREE.Quaternion().setFromAxisAngle(X, .42)); swing(by.Neck, new THREE.Quaternion().setFromAxisAngle(X, -.3));
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const a = turn + (s > 0 ? 0 : Math.PI), foot = stand && s > 0 ? new THREE.Vector3(.3, .13, -.02) : new THREE.Vector3(s * .12, CRANK[0] + Math.cos(a) * ARM + .1, CRANK[1] + Math.sin(a) * ARM - .07); // waiting, one foot is on the ground
      reach(by[`${n}_Thigh`], by[`${n}_Calf`], by[`${n}_Foot`], foot, Z); aim(by[`${n}_Foot`], by[`${n}_Toe0`], foot.clone().add(new THREE.Vector3(s * .02, -.06, .15)));
      reach(by[`${n}_UpperArm`], by[`${n}_Forearm`], by[`${n}_Hand`], new THREE.Vector3(s * .29, 1.09, .1), new THREE.Vector3(s * .5, -1, -.3));
    }
    o.position.copy(at); o.quaternion.copy(was); o.updateMatrixWorld(true);
  }
}
