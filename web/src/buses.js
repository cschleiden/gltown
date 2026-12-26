// Draws the buses that traffic.js drives: all of them from outside (busbody.js), and those close by with clear windows and everything inside (businside.js), with the driver and a few people on the seats.
import * as THREE from 'three';
import { fit } from './thrift.js';
import { press } from './press.js';
import { finished } from './mould.js';
import { Person } from './people.js';
import { sit } from './riders.js';
import { LONG, L, FRONT, REAR, WHEEL, DOORS, WIDE, HALF, FLOOR, HIGH, LOOKS, sideX, picture, body, panes, leaf, pane, wheel } from './busbody.js';
import * as inside from './businside.js';

const NEAR = 38, FOLK = ['Female_Adult_01', 'Male_Adult_08', 'Female_Adult_09', 'Male_Adult_04', 'Female_Adult_06'], CHAUFFEURS = ['Business_Male_03', 'Male_Adult_11']; // nearer than this one can look in, m
function signs(LINES) { // one row for each line
  const c = document.createElement('canvas'); c.width = 512; c.height = 64 * LINES.length; const g = c.getContext('2d'); g.fillStyle = '#0a0a09'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#ffb033'; g.textBaseline = 'middle'; LINES.forEach(([n, to], i) => { g.font = '700 50px Barlow, Arial, sans-serif'; g.fillText(n, 14, i * 64 + 34); g.font = '600 42px Barlow, Arial, sans-serif'; g.fillText(to, 122, i * 64 + 34, 376); });
  const map = new THREE.CanvasTexture(fit(c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: press(map) }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float row;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.y = (uv.y + row) / ${LINES.length}.;`); }; return m;
}

const lit = (m) => { m.customProgramCacheKey = () => 'bus windows'; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mood.x * vec3(.34, .31, .24);'); }; return m; }; // from afar: light behind the windows in the evening (night.js)

export class Buses { // the same questions as `movers` in cars.js
  constructor(most, anisotropy, lines, small) { // lines: [number, where to]
    Object.assign(this, { most, lines, small, anisotropy, group: new THREE.Group(), slots: Array.from({ length: most }, () => null), near: [], deep: null, guest: null, turn: 0, lit: false }); this.group.visible = false;
    const paint = finished(picture(anisotropy), { looks: LOOKS }), dark = lit(new THREE.MeshStandardMaterial({ color: '#0b1013', roughness: .05 })), shell = body(); this.look = new Float32Array(most); shell.setAttribute('look', new THREE.InstancedBufferAttribute(this.look, 1)); this.paint = paint;
    this.bodies = this.#set(shell, paint, 1); this.wheels = this.#set(wheel(), paint, 4); this.leaves = this.#set(leaf(), paint, 4); this.dark = this.#set(panes(true), dark, 1); this.darkLeaves = this.#set(pane(), dark, 4); this.bodies.castShadow = this.wheels.castShadow = true;
    const plane = new THREE.PlaneGeometry(1, 1); this.rows = new Float32Array(most * 3); plane.setAttribute('row', new THREE.InstancedBufferAttribute(this.rows, 1)); this.signs = this.#set(plane, signs(lines), 3); this.lamps = this.#set(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 6); for (let i = 0; i < most * 6; i++) this.lamps.setColorAt(i, OFF);
    this.shape = { bus: true, long: LONG, wide: HALF, high: HIGH, front: FRONT, rear: REAR, radius: WHEEL, track: 2.1 }; this.half = new THREE.Vector3(1.75, 3.6, L + .6);
  }
  #set(g, m, n, most = this.most) { const o = new THREE.InstancedMesh(g, m, most * n); o.frustumCulled = false; o.receiveShadow = true; o.userData.n = n; for (let i = 0; i < most * n; i++) o.setMatrixAt(i, NONE); this.group.add(o); return o; }
  take(shape, c) { const i = this.slots.indexOf(null), box = new THREE.Object3D(); box.matrixAutoUpdate = false; this.slots[i] = { i, c, box, m: box.matrix, state: null, folk: null }; this.look[i] = this.turn++ % 3 === 1 ? 1 : 0; this.bodies.geometry.attributes.look.needsUpdate = true; this.label(i, c.path.bus.sign); return i; }
  label(i, line) { for (const k of [0, 1, 2]) this.rows[i * 3 + k] = this.lines.length - 1 - line; this.signs.geometry.attributes.row.needsUpdate = true; }
  free(i) { this.#empty(this.slots[i]); this.slots[i] = null; for (const o of [this.bodies, this.wheels, this.leaves, this.dark, this.darkLeaves, this.signs, this.lamps]) for (let k = 0, { n } = o.userData; k < n; k++) o.setMatrixAt(i * n + k, NONE); }
  put({ i, spin, steer, brake, blink, doors = 0 }, x, y, z, heading, pitch, roll) { const b = this.slots[i]; b.m.makeRotationFromEuler(E.set(pitch, heading, roll + doors * .02, 'YXZ')).setPosition(x, y, z); b.box.matrixWorld.copy(b.m); b.state = { spin, steer, brake, blink, doors }; }

  #draw(b, clear) {
    const { i, m, state: { spin, steer, brake, blink, doors } } = b, at = (o, k, l) => o.setMatrixAt(k, F.copy(l).premultiply(m)); this.bodies.setMatrixAt(i, m); this.dark.setMatrixAt(i, clear < 0 ? m : NONE);
    [[FRONT, 1], [FRONT, -1], [REAR, 1], [REAR, -1]].forEach(([f, s], k) => { T.makeRotationY((s > 0 ? 0 : Math.PI) + (k < 2 ? steer : 0)).multiply(R.makeRotationX(spin * s % (Math.PI * 2))).setPosition(s * (HALF - (k < 2 ? .06 : .02)), WHEEL, f); at(this.wheels, i * 4 + k, T); });
    DOORS.forEach((d, n) => [-1, 1].forEach((s, k) => { // they swing inwards until they stand across
      const e = doors * doors * (3 - 2 * doors), a = e * Math.PI / 2, w = WIDE / 4; T.makeRotationY(s * a); if (s > 0) T.multiply(R.makeScale(1, 1, 1)); T.setPosition(-sideX(1.4) + .022 + Math.sin(a) * w, 0, d + s * (w + e * (w - .035))); at(this.leaves, i * 4 + n * 2 + k, T); at(clear < 0 ? this.darkLeaves : this.deep.leaves, (clear < 0 ? i : clear) * 4 + n * 2 + k, T); if (clear >= 0) this.darkLeaves.setMatrixAt(i * 4 + n * 2 + k, NONE); }));
    at(this.signs, i * 3, T.makeRotationX(-.07).scale(S.set(1.75, .22, 1)).setPosition(0, 2.69, L - .143)); at(this.signs, i * 3 + 1, T.makeRotationY(-Math.PI / 2).scale(S.set(1.1, .138, 1)).setPosition(-sideX(2.4) - .012, 2.4, 3.25)); at(this.signs, i * 3 + 2, T.makeRotationY(Math.PI).scale(S.set(.8, .12, 1)).setPosition(0, 2.64, -L - .004));
    const lamp = (k, X, Y, Z, w, h, back, c) => { at(this.lamps, i * 6 + k, T.makeRotationY(back ? Math.PI : 0).scale(S.set(w, h, 1)).setPosition(X, Y, Z)); this.lamps.setColorAt(i * 6 + k, c); }; for (const [k, s] of [[0, 1], [1, -1]]) { const on = this.lit && blink * s > .5; lamp(k, s * 1.02, 1.12, -L - .004, .1, .34, true, brake > .4 ? RED : DIM); lamp(k + 2, s * 1.02, 1.42, -L - .004, .1, .16, true, on ? AMBER : OFF); lamp(k + 4, s * .93, .845, L - .02, .26, .022, false, on ? AMBER : WHITE); }
  }

  // Close by: everything that shows through the windows
  #open() {
    const n = this.small ? 1 : 2, clear = new THREE.MeshStandardMaterial({ color: '#0b1114', roughness: .05, transparent: true, opacity: .5, depthWrite: false }), set = (g, m, k) => this.#set(g, m, k, n), paint = finished(inside.picture(this.anisotropy), { inside: .62 }); this.deep = { n, inside: set(inside.interior(), paint, 1), glass: set(panes(false), clear, 1), leaves: set(pane(), clear, 4), screens: [] }; this.deep.glass.receiveShadow = this.deep.leaves.receiveShadow = false; const g = inside.screens();
    for (let k = 0; k < n; k++) { const c = document.createElement('canvas'); c.width = 768; c.height = 204; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, toneMapped: false })); o.matrixAutoUpdate = false; o.frustumCulled = false; o.userData = { g: c.getContext('2d'), map, text: '' }; this.group.add(o); this.deep.screens.push(o); }
  }
  #screen(o, b) { // the line, where it goes, and the next stops
    const { bus } = b.c.path, next = b.next ?? [], text = JSON.stringify([bus.name, bus.to, next, !!b.stopping]); if (text === o.userData.text) return; o.userData.text = text; const { g, map } = o.userData, say = (t, x, y, px, f, w = 600, most) => { g.fillStyle = f; g.font = `${w} ${px}px Barlow, Arial, sans-serif`; g.fillText(t, x, y, most); }; g.fillStyle = '#f3f5f6'; g.fillRect(0, 0, 768, 204); g.fillStyle = '#c8202a'; g.fillRect(0, 0, 768, 56); g.textBaseline = 'middle'; say(bus.name, 18, 30, 40, '#fff', 800); say(bus.to, 120, 30, 32, '#fff', 600, 430); if (b.stopping) say('Wagen hält', 590, 30, 30, '#ffe27a', 700);
    g.fillStyle = '#c8202a'; g.fillRect(37, 78, 6, next.length > 1 ? 104 : 1); next.slice(0, 3).forEach((n, k) => { const y = 80 + k * 48; g.fillStyle = k ? '#fff' : '#c8202a'; g.strokeStyle = '#c8202a'; g.lineWidth = 5; g.beginPath(); g.arc(40, y, 11, 0, 7); g.fill(); g.stroke(); say(n, 70, y + 2, k ? 32 : 40, k ? '#4a5257' : '#15181a', k ? 500 : 700, 660); }); map.needsUpdate = true;
  }
  #fill(b) { // the driver and some passengers
    if (b.folk) return; const folk = b.folk = new THREE.Group(); folk.matrixAutoUpdate = false; this.group.add(folk); const free = inside.SEATS.filter((s) => s[3] < .3), looks = [...FOLK].sort(() => Math.random() - .5), seats = [inside.DRIVER, ...Array.from({ length: this.small ? 0 : 3 }, () => free.splice(Math.floor(Math.random() * free.length), 1)[0])]; b.taken = seats.slice(1);
    seats.forEach((s, k) => Person.make(k ? looks[k - 1] : CHAUFFEURS[Math.floor(Math.random() * CHAUFFEURS.length)]).then((p) => { if (b.folk !== folk) { p.skeleton.dispose(); return; } sit(p, k ? {} : { drives: true }); const o = new THREE.Group(); o.rotation.y = s[2] > 0 ? 0 : Math.PI; o.position.set(s[0], FLOOR + s[3], s[1]); o.add(p.object); folk.add(o); p.mesh.castShadow = false; p.mesh.frustumCulled = false; (folk.userData.all ??= []).push(p); }, (e) => console.warn('bus', e)));
  }
  #empty(b) { if (!b?.folk) return; this.group.remove(b.folk); for (const p of b.folk.userData.all ?? []) p.skeleton.dispose(); b.folk = null; }

  step(view, now) {
    this.lit = now * 1.4 % 1 < .5; const all = this.slots.filter((b) => b?.state); this.group.visible = all.length > 0; const far = (b) => (b.c === this.guest ? 0 : Math.hypot(b.m.elements[12] - view.x, b.m.elements[14] - view.z)), seen = (b) => far(b) < 14 || Math.abs(Math.atan2(Math.sin(Math.atan2(b.m.elements[12] - view.x, b.m.elements[14] - view.z) - view.yaw), Math.cos(Math.atan2(b.m.elements[12] - view.x, b.m.elements[14] - view.z) - view.yaw))) < 1.2;
    const near = this.near = all.filter((b) => far(b) < NEAR && seen(b)).sort((a, b) => far(a) - far(b)).slice(0, this.small ? 1 : 2); if (near.length && !this.deep) this.#open(); for (const b of all) { this.#draw(b, near.indexOf(b)); if (b !== near[0] && b.folk && far(b) > NEAR + 10) this.#empty(b); if (b.folk) b.folk.visible = near.includes(b); }
    const { deep } = this; if (deep) { for (const o of [deep.inside, deep.glass, deep.leaves]) { o.count = near.length * o.userData.n; o.visible = near.length > 0; o.instanceMatrix.needsUpdate = true; } deep.screens.forEach((o, k) => { const b = near[k]; o.visible = !!b; if (!b) return; o.matrix.copy(b.m); o.matrixWorldNeedsUpdate = true; this.#screen(o, b); }); near.forEach((b, k) => { deep.inside.setMatrixAt(k, b.m); deep.glass.setMatrixAt(k, b.m); }); }
    if (near[0] && far(near[0]) < 26) this.#fill(near[0]); for (const b of near) if (b.folk) { b.folk.matrix.copy(b.m); b.folk.matrixWorldNeedsUpdate = true; } for (const o of [this.bodies, this.wheels, this.leaves, this.dark, this.darkLeaves, this.signs, this.lamps]) o.instanceMatrix.needsUpdate = true; this.lamps.instanceColor.needsUpdate = true;
  }
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0), S = new THREE.Vector3(), E = new THREE.Euler(), F = new THREE.Matrix4(), T = new THREE.Matrix4(), R = new THREE.Matrix4(), RED = new THREE.Color(3, .1, .05), DIM = new THREE.Color(.25, .02, .02), OFF = new THREE.Color(.28, .12, .02), AMBER = new THREE.Color(3, 1.2, .08), WHITE = new THREE.Color(1.5, 1.5, 1.4);
export const DOOR = DOORS[0]; // how far before the middle of the bus the front door is
