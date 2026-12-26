// Traffic lights. The poles stand with the street furniture (clutter.js); here is what is lit and when. Which street a signal belongs to and when the plan of its
// junction begins comes from tools/world/furniture.py. Like the trains, the lights depend on nothing but the time of day.
import * as THREE from 'three';

const ROUND = 62, TURN = 31, GREEN = 23, WALK = 13; // seconds: the whole plan, the turn of one street in it, green for its cars and for those who walk beside them
const OFF = 0, RED = 1, YELLOW = 2, GO = 4;
const turn = (street, start, now) => (((now + start - street * TURN) % ROUND) + ROUND) % ROUND; // seconds since this street got green
export const cars = (street, start, now) => { const t = turn(street, start, now); return t < GREEN ? GO : t < GREEN + 3 ? YELLOW : t >= ROUND - 1 ? RED | YELLOW : RED; };
export const walkers = (street, start, now) => (turn(street, start, now) < WALK ? GO : RED);
export const same = (street, start, now) => WALK - turn(street, start, now); // how long walkers still have

const LAMPS = [[[RED, 3.23, .273, '#ff2a16', '#2c0d0a'], [YELLOW, 2.93, .273, '#ffab1c', '#2b200b'], [GO, 2.63, .273, '#22f08a', '#0a2417']], [[RED, 2.62, .213, '#ff2a16', '#2c0d0a'], [GO, 2.32, .213, '#22f08a', '#0a2417']]]; // height and how far in front of the pole, lit and dark
const disc = new THREE.CircleGeometry(.1, 14), glow = new THREE.MeshBasicMaterial({ userData: { shared: true } }), tone = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const TONES = LAMPS.map((l) => l.map(([, , , on, off]) => [tone(off, 1), tone(on, 2.2)]));

export class Signals { // those of one tile
  constructor(world, rows) {
    this.list = rows.map(([walk, x, z, a, street, start]) => ({ walk, x: x / 100, z: z / 100, a: a / 100, street, start, lit: -1 }));
    this.items = this.list.map((s) => [s.walk ? 'walklight' : 'signal', s.x, world.height(s.x, s.z) + .1, s.z, s.a, null]); if (!this.list.length) return;
    const o = new THREE.Object3D(), m = this.mesh = new THREE.InstancedMesh(disc, glow, this.list.reduce((n, s) => n + LAMPS[s.walk].length, 0)); let k = 0;
    this.list.forEach((s, i) => { s.first = k; for (const [, y, f] of LAMPS[s.walk]) { o.position.set(s.x + Math.sin(s.a) * f, this.items[i][2] + y, s.z + Math.cos(s.a) * f); o.rotation.y = s.a; o.updateMatrix(); m.setMatrixAt(k++, o.matrix); } });
    this.step(Date.now() / 1000); m.computeBoundingSphere();
  }

  step(now) {
    let any = false; for (const s of this.list) {
      const lit = (s.walk ? walkers : cars)(s.street, s.start, now); if (lit === s.lit) continue; s.lit = lit; any = true;
      LAMPS[s.walk].forEach(([bit], i) => this.mesh.setColorAt(s.first + i, TONES[s.walk][i][lit & bit ? 1 : 0]));
    }
    if (any) this.mesh.instanceColor.needsUpdate = true;
  }
}

export const mayWalk = (tiles, line, now) => { // may somebody start along this crossing? Where nothing stands, always
  const p = line.p, n = p.length; let best = 6, at = null; for (const t of tiles) for (const s of t.signals?.list ?? []) { if (!s.walk) continue; const d = Math.min(Math.hypot(s.x - p[0], s.z - p[1]), Math.hypot(s.x - p[n - 2], s.z - p[n - 1])); if (d < best) { best = d; at = s; } }
  return !at || same(at.street, at.start, now) > 5;
};
