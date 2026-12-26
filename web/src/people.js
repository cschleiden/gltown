// People: Microsoft Rocketbox avatars (MIT) with their own walk, run and rest, for the walker and for passers-by.
import * as THREE from 'three';
import { half } from './thrift.js';
import { mayWalk } from './signals.js';
import { chosen } from './settings.js';
import { assetURL } from './assets.js';

const NAMES = ['Male_Adult_20', 'Male_Adult_04', 'Female_Adult_01', 'Female_Adult_09', 'Male_Adult_08', 'Female_Adult_06', 'Male_Adult_11', 'Female_Adult_12', 'Business_Male_03', 'Female_Adult_03', 'Male_Adult_15', 'Male_Adult_01'];
const KINDS = { Int8Array, Uint8Array, Int16Array, Uint16Array, Float32Array };
const fetched = async (f) => { const r = await fetch(assetURL(`./people/${f}`)); if (!r.ok) throw new Error(f); return r; };
async function read(name) {
  const b = await (await fetched(name + '.bin')).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), a = {};
  for (const [k, [kind, at, count]] of Object.entries(head.arrays)) a[k] = new KINDS[kind](b, 4 + n + at, count);
  return { ...head, ...a };
}
let moves; const clips = () => moves ??= Promise.all(['m', 'f'].map(async (s) => Object.fromEntries(await Promise.all(['walk', 'run', 'idle'].map(async (k) => [k, await read(`${s}_${k}`)]))))).then(([m, f]) => ({ m, f }));

// Cloth and skin from the one picture there is: folds and seams, which are only painted on it, catch the light; cloth has a soft fuzz along its edge, most against the sun; skin is smoother, and light goes a little way round it.
function dressed(s) {
  s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1)), skin = smoothstep(.09, .2, diffuseColor.r) * smoothstep(1.25, 1.5, diffuseColor.r / max(diffuseColor.g, .001));
    diffuseColor.rgb = mix(diffuseColor.rgb * 1.1 + .008, mix(vec3(lum), diffuseColor.rgb, .92) * vec3(.84, .86, .9), skin);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(.88, .55, skin);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float high = sqrt(lum) * mix(.02, .004, skin); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, normal), b = cross(normal, px); float d = dot(px, a);
      vec3 slope = sign(d) * (dFdx(high) * a + dFdy(high) * b); normal = normalize(abs(d) * normal - slope * faceDirection * (1. - smoothstep(6., 14., length(vViewPosition)))); }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { float edge = 1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), against = max(0., dot(-geometryViewDir, directLight.direction)), round = dot(geometryNormal, directLight.direction);
      reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * mix((diffuseColor.rgb * .8 + .03) * pow(edge, 3.) * (.25 + 1.5 * against), diffuseColor.rgb * vec3(1., .45, .3) * max(0., .3 - abs(round)) * .8, skin);
      reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * (diffuseColor.rgb * .8 + .03) * edge * edge * (1. - skin); }
    #endif`);
}

async function cast(name) { // everything that persons of one look share
  const [d, all, image] = await Promise.all([read(name), clips(), fetched(name + '.webp').then((r) => r.blob()).then(async (b) => createImageBitmap(b, { ...await half(b), imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]);
  const g = new THREE.BufferGeometry(), set = (k, a, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm)), at = new Float32Array(d.position.length); for (let i = 0; i < at.length; i++) at[i] = d.position[i] / 100;
  set('position', at, 3); set('normal', d.normal, 3, true); set('uv', d.uv, 2, true); set('skinIndex', d.skinIndex, 4); set('skinWeight', d.skinWeight, 4, true); g.setIndex(new THREE.BufferAttribute(d.index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 90, 0), 115);
  const map = Object.assign(new THREE.Texture(image), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 4, needsUpdate: true }), mat = new THREE.MeshStandardMaterial({ map, roughness: .8, alphaTest: .4, side: THREE.DoubleSide });
  mat.onBeforeCompile = dressed; return { ...d, geometry: g, mat, moves: all[/Female/.test(name) ? 'f' : 'm'] };
}
const casts = new Map(), castOf = (name) => casts.get(name) ?? casts.set(name, cast(name)).get(name);

const A = new THREE.Quaternion(), B = new THREE.Quaternion();
export class Person {
  static async make(name) { return new Person(await castOf(name)); }
  constructor(c) {
    this.cast = c; this.object = new THREE.Group(); const body = new THREE.Group(); body.scale.setScalar(.01); this.object.add(body); this.phase = Math.random(); this.rest = Math.random();
    const bones = c.bones.map(([n, , p, q]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(p); b.quaternion.fromArray(q); return b; }); c.bones.forEach(([, up], i) => (up < 0 ? body : bones[up]).add(bones[i])); this.root = bones[c.bones.findIndex((b) => b[1] < 0)];
    const inverse = Array.from({ length: c.skinned }, (_, i) => new THREE.Matrix4().fromArray(c.inverse, i * 16)); this.skeleton = new THREE.Skeleton(bones.slice(0, c.skinned), inverse);
    const m = this.mesh = new THREE.SkinnedMesh(c.geometry, c.mat); m.castShadow = m.receiveShadow = true; m.boundingSphere = c.geometry.boundingSphere; body.add(m); m.bind(this.skeleton, new THREE.Matrix4());
    const by = Object.fromEntries(bones.map((b) => [b.name, b])); this.tracks = Object.fromEntries(Object.entries(c.moves).map(([k, v]) => [k, v.bones.map((n) => by[n])])); this.rests = bones.map((b) => b.quaternion.clone()); this.bones = bones;
  }

  pose(dt, pace, air = false) { // pace in metres a second decides between rest, walk and run
    const { walk, run, idle } = this.cast.moves, step = Math.min(1, pace / .7), fast = Math.min(1, Math.max(0, (pace - 2.2) / 1.6)), stride = walk.metres + (run.metres - walk.metres) * fast;
    this.phase = (this.phase + (air ? .15 : pace / stride) * dt) % 1; this.rest = (this.rest + dt / idle.seconds) % 1; let y = 0;
    const put = (k, clip, t, w, first) => { if (w <= .001 && !first) return; const f = t * (clip.frames - 1), i = Math.floor(f), j = Math.min(clip.frames - 1, i + 1), r = f - i, { turn, place } = clip; this.tracks[k].forEach((b, n) => { if (!b) return; const o = n * clip.frames * 4; A.fromArray(turn, o + i * 4); B.fromArray(turn, o + j * 4); A.normalize().slerp(B.normalize(), r); if (first) b.quaternion.copy(A); else b.quaternion.slerp(A, w); });
      const h = place[i * 3 + 1] + (place[j * 3 + 1] - place[i * 3 + 1]) * r; y = first ? h : y + (h - y) * w; };
    put('idle', idle, this.rest, 1, true); put('walk', walk, this.phase, step); put('run', run, this.phase, fast * step); this.root.position.y = y;
  }
}

// Passers-by near you: many in the pedestrian streets, a few on the sidewalks elsewhere. The lines they follow come from tools/world/walks.py.
const STREET = 1, CROSSING = 2;
export class Crowd {
  constructor(world, small) {
    this.world = world; this.group = new THREE.Group(); this.list = []; this.usual = this.most = small ? 7 : 22; this.near = small ? 45 : 75; this.looks = NAMES.slice(1, small ? 5 : NAMES.length); this.busy = false; this.lines = new WeakMap();
  }
  #lines(walks) { // of a tile
    const have = this.lines.get(walks); if (have) return have; const out = []; this.lines.set(walks, out); for (const [q, kind] of walks) { const p = q.map((v) => v / 10); let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); out.push({ p, l, kind, ring: l > 8 && Math.hypot(p[0] - p.at(-2), p[1] - p.at(-1)) < .2 }); } return out;
  }

  #off(line) { return (Math.random() - .5) * [.7, 5, 1.2][line.kind]; } // close to the line on a sidewalk, anywhere in a pedestrian street
  #around(eye) { // the streets close by
    const { world, near } = this, tiles = new Set([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => world.city.tiles[world.keyAt(eye.x + a * near, eye.z + b * near)]?.walks).filter(Boolean)); // they come with the squares (world.js)
    if (this.from && Math.hypot(this.from.x - eye.x, this.from.z - eye.z) < 15 && (this.from.n >= tiles.size)) return this.close; this.from = { x: eye.x, z: eye.z, n: tiles.size };
    this.close = [...tiles].flatMap((t) => this.#lines(t)).filter(({ p }) => { for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.min(1, Math.max(0, ((eye.x - p[i]) * dx + (eye.z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(p[i] + dx * t - eye.x, p[i + 1] + dz * t - eye.z) < this.near) return true; } return false; });
    this.wanted = Math.round(Math.min(1, .2 + this.close.filter((l) => l.kind === STREET).reduce((s, l) => s + Math.min(150, l.l), 0) / 400) * this.most * chosen.people / 100); return this.close;
  }

  #spot(eye, far) { const near = this.#around(eye).filter((l) => l.kind !== CROSSING && l.l > 12); for (let k = 0; near.length && k < 12; k++) { const line = near[Math.floor(Math.random() * near.length)], i = Math.floor(Math.random() * (line.p.length / 2 - 1)) * 2, t = Math.random(), x = line.p[i] + (line.p[i + 2] - line.p[i]) * t, z = line.p[i + 1] + (line.p[i + 3] - line.p[i + 1]) * t, d = Math.hypot(x - eye.x, z - eye.z); if (d < this.near && d > far) return { line, i, x, z }; } return null; }

  async #join(eye, first) {
    const s = this.#spot(eye, first ? 6 : 30); if (!s) return; this.busy = true;
    try { const o = await Person.make(this.looks[Math.floor(Math.random() * this.looks.length)]), way = Math.random() < .5 ? 1 : -1; Object.assign(o, s, { way, next: way > 0 ? s.i + 2 : s.i, off: this.#off(s.line), speed: .95 + Math.random() * .5, pause: Math.random() < .2 ? 6 + Math.random() * 20 : 0, pace: 0, heading: Math.random() * 6, shown: 0 }); this.world.push(o, .4); if (!this.world.inside(o.x, o.z)) { this.group.add(o.object); this.list.push(o); } } catch (e) { this.most = 0; console.warn('people', e); } this.busy = false;
  }

  // Bus stops: somebody stands there now and then, gets on when a bus opens its doors, and others get off.
  async #wait(eye, first) {
    const spots = []; const { traffic } = this.world, bays = (traffic?.loose() ?? []).filter((g) => g.number && traffic.serves(g).length); for (const l of [bays, ...[...this.world.tiles.values()].map((t) => t.stops ?? [])]) for (const g of l) { const d = Math.hypot(g.x - eye.x, g.z - eye.z); if (d > this.near || !first && d < 35) continue; const n = Math.abs(Math.round(g.x * 13 + g.z * 7)) % 4, there = this.list.filter((o) => o.stop === g).length; if (there < n && !this.halts.some((h) => h.stop === g)) spots.push(g); } if (!spots.length) return;
    const g = spots[Math.floor(Math.random() * spots.length)], a = g.a ?? g.face, dx = -Math.sin(a), dz = -Math.cos(a), back = .8 + Math.random() * (g.number ? 6 : 3.6), off = .35 + Math.random() * .9, x = g.x - dx * back - dz * off, z = g.z - dz * back + dx * off; if (this.list.some((o) => Math.hypot(o.x - x, o.z - z) < .8) || this.world.inside(x, z)) return; // a street's right is (-dz, dx)
    await this.#add({ x, z, stop: g, home: { x, z }, heading: a + (Math.random() - .5) * 1.2, line: null, speed: 1.2, pause: 0, pace: 0, off: 0 });
  }
  async #add(what) { this.busy = true; try { const o = await Person.make(this.looks[Math.floor(Math.random() * this.looks.length)]); Object.assign(o, what); this.group.add(o.object); this.list.push(o); } catch (e) { this.most = 0; console.warn('people', e); } this.busy = false; }
  #alight(h) { // somebody gets off and walks on along the nearest line
    let best = null; for (const line of this.close) { if (line.kind === CROSSING) continue; const { p } = line; for (let i = 0; i + 3 < p.length; i += 2) { const d = Math.hypot((p[i] + p[i + 2]) / 2 - h.x, (p[i + 1] + p[i + 3]) / 2 - h.z); if (!best || d < best.d) best = { d, line, i }; } } if (!best || best.d > 25) return;
    const way = Math.random() < .5 ? 1 : -1, { dx, dz } = h.bus; this.#add({ x: h.x - dz * .5, z: h.z + dx * .5, line: best.line, i: best.i, way, next: way > 0 ? best.i + 2 : best.i, off: this.#off(best.line), speed: 1.1 + Math.random() * .4, pause: 0, pace: .8, heading: Math.atan2(-dz, dx) });
  }
  #stands(o, dt, d) { // who waits at a stop; true once they are on the bus
    const h = this.halts.find((h) => h.stop === o.stop), to = h ?? o.home, gx = to.x - o.x, gz = to.z - o.z, far = Math.hypot(gx, gz); if (h) h.bus.waits = Math.max(h.bus.waits, Math.min(far / 1.2 + 2.6, 9)); if (h && far < .45) return true;
    const want = far > (h ? .1 : .5) ? o.speed : 0, turn = want ? Math.atan2(gx, gz) : o.stop.a ?? o.stop.face; o.pace += (want - o.pace) * Math.min(1, dt * 4); if (want) o.heading += Math.atan2(Math.sin(turn - o.heading), Math.cos(turn - o.heading)) * Math.min(1, dt * 5); o.x += Math.sin(o.heading) * o.pace * dt; o.z += Math.cos(o.heading) * o.pace * dt; if (!h) this.world.push(o, .3); this.#show(o, dt, d); return false;
  }
  #show(o, dt, d) { o.object.position.set(o.x, this.world.height(o.x, o.z) + .1, o.z); o.object.rotation.y = o.heading; o.late = (o.late ?? 0) + dt; if (d < 30 || o.late > .06) { o.pose(o.late, o.pace); o.late = 0; } }

  step(dt, eye) {
    this.halts = this.world.traffic?.halts ?? []; for (const h of this.halts) if (!h.bus.at.met) { h.bus.at.met = true; if (Math.hypot(h.x - eye.x, h.z - eye.z) < this.near && Math.random() < .7) this.#alight(h); }
    if ((this.looked = (this.looked ?? 0) + dt) > .4 && !this.busy) { this.looked = 0; if (this.list.filter((o) => o.stop).length < (this.most > 10 ? 5 : 2) * chosen.people / 100) this.#wait(eye, (this.age ?? 0) < 6); }
    this.#around(eye); if (this.close.length && this.list.filter((o) => !o.stop).length < this.wanted && !this.busy) this.#join(eye, (this.age = (this.age ?? 0) + dt) < 6);
    this.list = this.list.filter((o) => { const d = Math.hypot(o.x - eye.x, o.z - eye.z); if (d > this.near * 1.35) { this.group.remove(o.object); o.skeleton.dispose(); return false; }
      if (o.stop) { if (!this.#stands(o, dt, d)) return true; this.group.remove(o.object); o.skeleton.dispose(); return false; }
      const p = o.line.p, tx = p[o.next], tz = p[o.next + 1], a = Math.min(p.length - 2, Math.max(0, o.next - o.way * 2)), dx = tx - p[a], dz = tz - p[a + 1], l = Math.hypot(dx, dz) || 1, gx = tx - dz / l * o.off - o.x, gz = tz + dx / l * o.off - o.z;
      if (o.pause > 0) o.pause -= dt; else if (gx * dx / l + gz * dz / l < .8) { o.next += o.way * 2; if (o.next < 0 || o.next >= p.length) this.#turn(o); if (o.line.kind !== CROSSING && Math.random() < .04) o.pause = 3 + Math.random() * 9; }
      this.#cross(o);
      let ax = gx / (Math.hypot(gx, gz) || 1), az = gz / (Math.hypot(gx, gz) || 1); const mx = o.x - eye.x, mz = o.z - eye.z; const wide = eye.wide ?? 1.6; if (d < wide && d > .01) { const k = Math.min(4, (wide - d) * 1.6); ax += mx / d * k - mz / d * k * .6; az += mz / d * k + mx / d * k * .6; } // they step around you
      const way = this.world.traffic?.aside(o); if (way) { ax = ax * .2 + way.x; az = az * .2 + way.z; } // and make room for a bus behind them
      const want = way ? 1.7 : eye.wide && d < wide ? 3.4 : o.pause > 0 && d > 1 ? 0 : o.speed; o.pace += (want - o.pace) * Math.min(1, dt * 4); if (want) { const to = Math.atan2(ax, az); o.heading += Math.atan2(Math.sin(to - o.heading), Math.cos(to - o.heading)) * Math.min(1, dt * (way ? 8 : 4)); }
      const x = o.x, z = o.z; o.x += Math.sin(o.heading) * o.pace * dt; o.z += Math.cos(o.heading) * o.pace * dt; this.world.push(o, .35); if (this.world.inside(o.x, o.z)) { o.x = x; o.z = z; } eye.aside?.(o); // out of the way of a car
      if (want && Math.hypot(o.x - x, o.z - z) < o.pace * dt * .3) { if ((o.stuck = (o.stuck ?? 0) + dt) > (way ? 2.5 : 1.5)) { o.stuck = 0; if (way) { o.side = -o.side; this.#show(o, dt, d); return true; } o.off = -o.off * .5; o.way = -o.way; o.next = Math.min(p.length - 2, Math.max(0, o.next + o.way * 2)); } } else o.stuck = 0;
      this.#show(o, dt, d); return true; });
  }

  #cross(o) { // now and then over the road, where there is a crossing
    if (o.line.kind === CROSSING) return;
    for (const l of this.close) {
      if (l.kind !== CROSSING) continue; const p = l.p, e = Math.hypot(p[0] - o.x, p[1] - o.z) < 1.3 ? 0 : Math.hypot(p.at(-2) - o.x, p.at(-1) - o.z) < 1.3 ? p.length - 2 : -1; if (e < 0 || o.passed === l) continue;
      if (o.wait !== l) { if (Math.random() < .5) { o.passed = l; return; } o.wait = l; } if (!mayWalk(this.world.tiles.values(), l, Date.now() / 1000) || this.world.traffic?.coming(l)) { o.pause = .4; return; } // they wait for green, and until no car comes
      o.passed = l; o.wait = null; o.line = l; o.way = e ? -1 : 1; o.next = e ? p.length - 4 : 2; o.off = this.#off(l); o.pause = 0; return;
    }
  }

  #turn(o) { // at the end of a line: around the block again, on along another line that passes here, or back
    const p = o.line.p, e = o.way > 0 ? p.length - 2 : 0, x = p[e], z = p[e + 1], on = []; if (o.line.ring) { o.next = o.way > 0 ? 2 : p.length - 4; return; }
    for (const l of this.close) {
      if (l === o.line || l.kind === CROSSING) continue; let far = 3, at = -1;
      for (let i = 0; i + 3 < l.p.length; i += 2) { const dx = l.p[i + 2] - l.p[i], dz = l.p[i + 3] - l.p[i + 1], t = Math.min(1, Math.max(0, ((x - l.p[i]) * dx + (z - l.p[i + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(l.p[i] + dx * t - x, l.p[i + 1] + dz * t - z); if (d < far) { far = d; at = i + (t > .99 ? 2 : 0); } }
      if (at >= 0) on.push([l, at]);
    }
    if (!on.length) { o.way = -o.way; o.off = -o.off; o.next = e + o.way * 2; return; }
    const [l, i] = on[Math.floor(Math.random() * on.length)], n = l.p.length; o.line = l; o.off = this.#off(l); o.way = i === 0 ? 1 : i >= n - 2 ? -1 : Math.random() < .5 ? 1 : -1; o.next = Math.min(n - 2, Math.max(0, o.way > 0 ? i + 2 : i >= n - 2 ? n - 4 : i));
  }
}
