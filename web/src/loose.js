// Loose leaves: a few come down from the trees around you, land, lie for a while and are blown on by the next gust. All of them are one drawing.
import * as THREE from 'three';
import { LAYER } from './lawn.js';
import { WAY, SPEED, gust } from './wind.js';

const TAU = Math.PI * 2, REACH = 26, rnd = (a, b) => a + Math.random() * (b - a), TONES = ['#b98a2a', '#a8661f', '#8a4a1c', '#7f8a35', '#c9a43a', '#6b7a2e', '#7a5a34'];
function shape() { // a leaf of length 1 with a point and a stalk, folded along its middle
  const edge = [[0, -.5], [.05, -.32], [.3, -.12], [.33, .08], [.2, .3], [0, .5]], pos = [], index = []; for (const s of [-1, 1]) { const k = pos.length / 3; for (const [x, z] of edge) pos.push(s * x, x * .3 + z * z * .3, z); pos.push(0, .02, 0); for (let i = 0; i < 5; i++) index.push(k + 6, k + i + (s > 0 ? 1 : 0), k + i + (s > 0 ? 0 : 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

export class Loose {
  constructor(world, small) {
    this.world = world; this.most = small ? 40 : 130; const mesh = this.mesh = new THREE.InstancedMesh(shape(), new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), this.most); mesh.frustumCulled = false; mesh.receiveShadow = true; if (!small) mesh.layers.set(LAYER);
    this.o = new THREE.Object3D(); const c = new THREE.Color(); this.list = Array.from({ length: this.most }, (_, i) => { mesh.setColorAt(i, c.set(TONES[i % TONES.length]).multiplyScalar(rnd(.75, 1.2))); return { size: 0, wait: i / this.most * 9 }; }); this.trees = []; this.seek = 0;
  }

  #floor(x, z) { return this.world.height(x, z) + (this.world.tileAt(x, z)?.covers?.(x, z) ? .03 : .1); } // paving lies 10 cm above the ground; in grass a leaf sinks in
  #fall(b, first) { // from the crown of a tree nearby; at the start most already lie there
    const t = this.trees[Math.floor(Math.random() * this.trees.length)]; if (!t) { b.wait = 2; return; }
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * t.r * (first ? 1.5 : .9), x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r;
    Object.assign(b, { x, z, y: t.y + t.h * rnd(.3, .75), full: rnd(.08, .13), size: .001, age: 0, lasts: rnd(25, 60), a: Math.random() * TAU, turn: rnd(-2.5, 2.5), beat: rnd(2.2, 3.6), sink: rnd(.8, 1.4), lies: false, light: rnd(.45, .85), pitch: 0, roll: 0, push: 0 });
    if (first) this.#land(b);
  }
  #land(b) { if (this.world.inside(b.x, b.z)) { b.size = 0; b.wait = rnd(0, 2); return; } b.lies = true; b.y = this.#floor(b.x, b.z); b.pitch = rnd(-.12, .12); b.roll = rnd(-.12, .12); }

  step(dt, eye) {
    const { o, mesh, world } = this; if ((this.seek -= dt) < 0) { this.seek = 1.2; this.trees.length = 0; world.trees.userData.crowns(eye.x, eye.z, REACH, (t) => { if (t.h > 5) this.trees.push(t); }); }
    this.list.forEach((b, i) => {
      if (!b.size) { if ((b.wait -= dt) < 0 || !this.begun) this.#fall(b, !this.begun && i % 3); if (!b.size) { o.scale.setScalar(0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); return; } }
      b.age += dt; const g = gust(b.x, b.z), gone = b.age > b.lasts || Math.hypot(b.x - eye.x, b.z - eye.z) > REACH * 1.7; b.size = Math.max(0, Math.min(b.full, b.size + (gone ? -.06 : .2) * dt)); if (!b.size) b.wait = rnd(0, 3);
      if (!b.lies) { // it swings from side to side as it sinks, and the wind takes it along
        const s = Math.sin(b.age * b.beat + b.a), v = SPEED * g * .38; b.x += (WAY[0] * v + Math.cos(b.a) * s * .9) * dt; b.z += (WAY[1] * v - Math.sin(b.a) * s * .9) * dt; b.y -= b.sink * (.55 + .75 * (1 - s * s)) * dt; b.a += b.turn * dt * .5; b.roll = s * .9; b.pitch = Math.cos(b.age * b.beat * .7) * .6;
        if (b.y < this.#floor(b.x, b.z) + .02) this.#land(b);
      } else { // on the ground: a gust drags it a few metres, hopping
        const want = Math.max(0, g - b.light) * 5; b.push += (want - b.push) * Math.min(1, dt * (want > b.push ? 2.5 : 4)); if (b.push > .02) {
          const x = b.x + WAY[0] * b.push * dt, z = b.z + WAY[1] * b.push * dt; if (world.inside(x, z)) b.push = 0; else { b.x = x; b.z = z; b.a += b.turn * b.push * dt * 1.6; b.roll += b.push * dt * 5; }
        } else b.roll += (Math.round(b.roll / Math.PI) * Math.PI - b.roll) * Math.min(1, dt * 3);
        b.y = this.#floor(b.x, b.z) + Math.abs(Math.sin(b.roll)) * b.full * .4 + Math.min(.12, b.push * .06) * Math.abs(Math.sin(b.age * b.beat * 2));
      }
      o.position.set(b.x, b.y + .012, b.z); o.rotation.set(b.pitch, b.a, b.roll); o.scale.setScalar(b.size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    }); if (this.trees.length) this.begun = true; mesh.instanceMatrix.needsUpdate = true;
  }
}
