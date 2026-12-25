// Birds: pigeons that peck in the squares and fly up when somebody comes close, and jackdaws and a buzzard in the sky. All of them are one drawing.
import * as THREE from 'three';

const TAU = Math.PI * 2, PIGEON = .34, CROW = .36, BUZZARD = .56; // metres from beak to tail
function shape() { // one bird of length 1, looking along z, with a number for each corner that says how far out on a wing it is
  const pos = [], tone = [], out = [], index = [], ring = (z, r, y, c, h = 1) => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; pos.push(Math.sin(a) * r, y + Math.cos(a) * r * h, z); tone.push(...c); out.push(0); } };
  const body = [.62, .64, .68], neck = [.34, .42, .42], dark = [.25, .27, .3]; ring(.52, .004, .1, [.5, .42, .35]); ring(.44, .03, .1, neck); ring(.38, .068, .11, neck); ring(.29, .062, .08, neck); ring(.16, .12, .02, body); ring(-.04, .135, 0, body); ring(-.22, .075, .015, body); ring(-.3, .05, .02, dark, .4);
  for (let r = 0; r < 7; r++) for (let i = 0; i < 6; i++) { const a = r * 6 + i, b = r * 6 + (i + 1) % 6; index.push(a, a + 6, b, b, a + 6, b + 6); }
  const flat = (l) => { const n = pos.length / 3; for (const [x, y, z, w, c] of l) { pos.push(x, y, z); tone.push(...c); out.push(w); } for (let i = 1; i + 1 < l.length; i++) index.push(n, n + i, n + i + 1); };
  flat([[-.045, .02, -.28, 0, dark], [.045, .02, -.28, 0, dark], [.12, .02, -.52, 0, dark], [-.12, .02, -.52, 0, dark]]);
  for (const s of [-1, 1]) { flat([[s * .06, .05, .16, 0, body], [s * .42, .05, .2, s * .42, body], [s * .42, .05, -.12, s * .42, dark], [s * .06, .05, -.16, 0, body]]); flat([[s * .42, .05, .2, s * .42, body], [s * .98, .05, .02, s * .98, dark], [s * .9, .05, -.12, s * .9, dark], [s * .42, .05, -.12, s * .42, dark]]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.setAttribute('span', new THREE.Float32BufferAttribute(out, 1)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const skin = () => { // wing: how far the wings are up, and how far they are spread, for each bird
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float span; attribute vec2 wing;').replace('#include <begin_vertex>', `#include <begin_vertex>
    float far_ = abs(span); if (far_ > 0.) { float bend = wing.x * (far_ > .5 ? 1.15 : 1.); vec3 open = vec3(sign(span) * (.06 + (far_ - .06) * cos(bend)), position.y + (far_ - .06) * sin(bend), position.z); transformed = mix(vec3(sign(span) * (.1 + far_ * .02), .06 - far_ * .03, position.z * .8 - far_ * .32), open, wing.y); }`); }; return m;
};

export class Birds {
  constructor(world, small) {
    this.world = world; this.small = small; this.most = small ? 16 : 52; this.mesh = new THREE.InstancedMesh(shape(), skin(), this.most); this.mesh.frustumCulled = false; this.mesh.castShadow = !small; this.wing = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 2), 2); this.mesh.geometry.setAttribute('wing', this.wing);
    this.flocks = []; this.time = 0; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.free = this.most; this.scared = 0; const c = new THREE.Color();
    // In the sky: a loose flock that wheels about, and one bird high up.
    const n = small ? 6 : 15; this.sky = Array.from({ length: n + 1 }, (_, i) => ({ high: i === n ? 95 : 26 + Math.random() * 14, round: i === n ? 60 : 34 + Math.random() * 16, turn: Math.random() * TAU, off: [(Math.random() - .5) * 22, (Math.random() - .5) * 22], beat: 3.6 + Math.random(), size: i === n ? BUZZARD * 1.9 : CROW, glide: i === n, phase: Math.random() * TAU })); this.middle = null;
    for (let i = 0; i < this.most; i++) this.mesh.setColorAt(i, i < n ? c.set('#2b2d33') : i === n ? c.set('#8a6a4c') : c.setHSL(.6, .06, [.62, .7, .5, .85, .36][i % 5])); this.first = n + 1;
  }

  #spot(eye, lines, from, to) { // a paved place that people like, and pigeons too
    for (let k = 0; k < 14 && lines.length; k++) { const { p } = lines[Math.floor(Math.random() * lines.length)], i = Math.floor(Math.random() * (p.length / 2 - 1)) * 2, t = Math.random(), x = p[i] + (p[i + 2] - p[i]) * t + (Math.random() - .5) * 6, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t + (Math.random() - .5) * 6, d = Math.hypot(x - eye.x, z - eye.z); if (d > from && d < to && !this.world.inside(x, z)) return { x, z }; } return null;
  }
  #flock(eye, lines) {
    const at = this.#spot(eye, lines, this.time < 4 ? 9 : 26, 60); if (!at) return; const n = 6 + Math.floor(Math.random() * 6), used = new Set(this.flocks.flatMap((f) => f.birds.map((b) => b.i))), open = []; for (let i = this.first; i < this.most; i++) if (!used.has(i)) open.push(i); if (open.length < n) return;
    this.flocks.push({ ...at, calm: 0, birds: open.slice(0, n).map((i) => { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 2.6, b = { i, x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r, h: Math.random() * TAU, walk: 0, peck: Math.random() * 3, phase: Math.random() * TAU, fly: null }; b.y = this.world.height(b.x, b.z) + .1; return b; }) });
  }
  #up(f, eye, lines) { // off they go, to another place nearby
    const to = this.#spot(eye, lines, 18, 55) ?? { x: f.x + (f.x - eye.x) * 4, z: f.z + (f.z - eye.z) * 4 }; Object.assign(f, to); this.scared++; this.flap = { x: f.birds[0].x, z: f.birds[0].z, at: this.time };
    for (const b of f.birds) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 3, x = to.x + Math.sin(a) * r, z = to.z + Math.cos(a) * r, far = Math.hypot(x - b.x, z - b.z); b.fly = { t: -Math.random() * .35, T: 1.6 + far / 9, x0: b.x, y0: b.y, z0: b.z, x1: x, y1: this.world.height(x, z) + .1, z1: z, high: 4 + Math.random() * 3 + far * .06, side: (Math.random() - .5) * 8 }; }
  }

  // eye: the player or their car; people and cars frighten them as well.
  step(dt, eye, crowd, traffic) {
    const { mesh, wing, o } = this; this.time += dt; const lines = crowd.close?.filter((l) => l.kind === 1) ?? [], show = (i, x, y, z, h, pitch, roll, size, flap, spread) => { o.position.set(x, y, z); o.rotation.set(pitch, h, roll); o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); wing.setXY(i, flap, spread); };
    if (!this.middle || Math.hypot(this.middle.x - eye.x, this.middle.z - eye.z) > 260) this.middle = { x: eye.x, z: eye.z, y: this.world.height(eye.x, eye.z) }; this.middle.x += (eye.x - this.middle.x) * dt * .02; this.middle.z += (eye.z - this.middle.z) * dt * .02; const drift = this.time * .11;
    this.sky.forEach((b, i) => { const w = (b.glide ? 7 : 9.5) / b.round, a = this.time * w * (b.glide ? 1 : .9) + (b.glide ? 0 : b.turn * .35), R = b.round * (1 + Math.sin(drift + i) * .15), cx = this.middle.x + (b.glide ? 70 : Math.sin(drift) * 60) + b.off[0], cz = this.middle.z + (b.glide ? -90 : Math.cos(drift * .8) * 60) + b.off[1], beats = b.glide ? 0 : Math.max(0, Math.sin(this.time * .7 + b.phase)); show(i, cx + Math.sin(a) * R, this.middle.y + b.high + Math.sin(this.time * .4 + b.phase) * 3, cz + Math.cos(a) * R, a + Math.PI / 2, 0, -.35, b.size, .12 + Math.sin(this.time * b.beat * TAU + b.phase) * .65 * beats, 1); });

    this.flocks = this.flocks.filter((f) => Math.hypot(f.x - eye.x, f.z - eye.z) < 90); if (this.flocks.length < (this.small ? 1 : 3) && lines.length && (this.wait = (this.wait ?? 0) - dt) < 0) { this.wait = 1.5; this.#flock(eye, lines); }
    const reach = (eye.wide ?? 1.6) + 1.8; for (const f of this.flocks) {
      f.calm -= dt; if (f.calm < 0 && f.birds.every((b) => !b.fly)) { const near = (x, z, r) => f.birds.some((b) => Math.abs(b.x - x) < r && Math.hypot(b.x - x, b.z - z) < r); if (near(eye.x, eye.z, reach) || traffic.list.some((c) => near(c.x, c.z, c.half + 1.5))) { f.calm = 6; this.#up(f, eye, lines); } }
      for (const b of f.birds) {
        if (b.fly) {
          const q = b.fly; q.t += dt; const t = Math.min(1, Math.max(0, q.t / q.T)), e = t * t * (3 - 2 * t), arc = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** .8, x = q.x0 + (q.x1 - q.x0) * e, z = q.z0 + (q.z1 - q.z0) * e, l = Math.hypot(q.x1 - q.x0, q.z1 - q.z0) || 1, s = Math.sin(t * Math.PI) * q.side, X = x + (q.z1 - q.z0) / l * s, Z = z - (q.x1 - q.x0) / l * s, y = q.y0 + (q.y1 - q.y0) * e + arc * q.high;
          if (q.t > 0 && t < 1) { const want = Math.atan2(X - b.x, Z - b.z); if (Math.hypot(X - b.x, Z - b.z) > .001) b.h += Math.atan2(Math.sin(want - b.h), Math.cos(want - b.h)) * Math.min(1, dt * 9); } const climb = Math.max(-.6, Math.min(.7, (y - b.y) / Math.max(dt, .001) / 9)); b.x = X; b.y = y; b.z = Z; if (t >= 1) { b.fly = null; b.y = q.y1; }
          show(b.i, b.x, b.y + PIGEON * .3, b.z, b.h, q.t > 0 ? -climb : 0, 0, PIGEON, .15 + Math.sin(this.time * (t < .3 ? 9 : 6.5) * TAU + b.phase) * (t < .85 ? .95 : .6), q.t > 0 ? 1 : 0); continue;
        }
        b.peck -= dt; if (b.peck < -1.4) { b.peck = .5 + Math.random() * 3.5; b.walk = Math.random() < .6 ? .5 + Math.random() * 1.6 : 0; const home = Math.atan2(f.x - b.x, f.z - b.z); b.h = Math.hypot(f.x - b.x, f.z - b.z) > 2.6 ? home : b.h + (Math.random() - .5) * 2.4; }
        let nod = 0; if (b.walk > 0 && b.peck > 0) { b.walk -= dt; const x = b.x + Math.sin(b.h) * .32 * dt, z = b.z + Math.cos(b.h) * .32 * dt; if (!this.world.inside(x, z)) { b.x = x; b.z = z; b.y = this.world.height(x, z) + .1; } nod = Math.sin(this.time * 15 + b.phase) * .06; } const down = b.peck < 0 ? Math.max(0, Math.sin(this.time * 9 + b.phase)) * .75 : 0;
        show(b.i, b.x, b.y + PIGEON * .3, b.z, b.h, down + nod - .12, 0, PIGEON, 0, 0);
      }
    }
    const used = new Set(this.flocks.flatMap((f) => f.birds.map((b) => b.i))); o.scale.setScalar(0); o.updateMatrix(); for (let i = this.first; i < this.most; i++) if (!used.has(i)) mesh.setMatrixAt(i, o.matrix); mesh.instanceMatrix.needsUpdate = wing.needsUpdate = true;
  }
}
