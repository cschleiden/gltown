// What the ground around the player lies next to: a picture from straight above that says how far each spot is from the nearest kerb, whether a crown hangs over it,
// where tyres run, and how old the asphalt is. Dirt, moss, leaves and polish on streets and sidewalks follow it (materials/road.js), so they lie where they would gather.
// It is drawn from the lines of the kerbs, the streets and the trees, again every 24 m. Phones have none.
import * as THREE from 'three';
import { road } from './materials/road.js';

const SIDE = 1536, WIDE = 256, AGAIN = 24, SEAM = 90; // pixels, metres, how far you go until the next, and how long a street keeps one age of asphalt
export const BESIDE = 2; // metres from a kerb that count as beside it

const quads = (n, sizes) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; for (const [k, a, size] of sizes) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size)); return g; };
const HEAD = 'uniform vec4 place; vec4 seen(vec2 p) { return vec4((p - place.xy) * place.z * vec2(1., -1.), 0., 1.); }';
const paint = (o) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, ...o }); // the most of what lies on a spot counts

export function roadPlan(world) {
  const { renderer } = world, target = new THREE.WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), place = { value: new THREE.Vector4() }, eye = new THREE.Camera(), stage = new THREE.Scene();
  const kerb = paint({ uniforms: { place }, vertexShader: `${HEAD} attribute vec4 line; varying vec2 at; varying float far; void main() { vec2 d = line.zw - line.xy; far = length(d); d /= max(far, 1e-4); at = vec2(position.x * (far / 2. + ${BESIDE}.) + far / 2., position.y * ${BESIDE}.); gl_Position = seen(line.xy + d * at.x + vec2(-d.y, d.x) * at.y); }`,
    fragmentShader: `varying vec2 at; varying float far; void main() { float d = length(vec2(at.x - clamp(at.x, 0., far), at.y)); gl_FragColor = vec4(max(0., 1. - d / ${BESIDE}.), 0., 0., 0.); }` });
  const crown = paint({ uniforms: { place }, vertexShader: `${HEAD} attribute vec3 tree; varying vec2 at; void main() { at = position.xy; gl_Position = seen(tree.xy + at * tree.z); }`, fragmentShader: 'varying vec2 at; void main() { gl_FragColor = vec4(0., 1. - smoothstep(.45, 1., length(at)), 0., 0.); }' });
  // Two tyres for each way, 1.5 m apart, in long uneven streaks. A narrow street has one track for both ways.
  const lane = paint({ uniforms: { place, noise: road.lawnNoise }, vertexShader: `${HEAD} attribute vec4 line, more; varying vec2 at; varying vec3 of; void main() { vec2 d = line.zw - line.xy; float l = length(d); d /= max(l, 1e-4); of = more.yzw; at = vec2(position.x * (l / 2. + .2) + l / 2. + more.x, position.y * (more.y / 2. + .8)); gl_Position = seen((line.xy + line.zw) / 2. + d * position.x * (l / 2. + .2) + vec2(-d.y, d.x) * at.y); }`,
    fragmentShader: `varying vec2 at; varying vec3 of; uniform sampler2D noise; void main() { float u = of.x > 4.7 ? abs(at.y) - min(of.x / 4., 1.9) : at.y, wander = (texture2D(noise, vec2(at.x / 60. + of.y, .3)).r - .5) * .5; u += wander;
      float tyre = exp(-pow((abs(u) - .76) / .26, 2.)), streak = texture2D(noise, vec2(at.x / 46. + of.y * 7., at.y / 1.7)).b; gl_FragColor = vec4(0., 0., tyre * (.55 + .7 * streak), .08 + .92 * of.y); }` });
  const put = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; }, kerbs = new WeakMap(), at = new THREE.Vector3(1e9, 0, 0); let version = -1;
  const linesOf = (t) => { // the kerbs of a tile, sent to the graphics card once
    if (!t.edge) return null; let g = kerbs.get(t); if (g) return g; let n = 0; for (const { p } of t.edge) n += p.length - 1; const a = new Float32Array(n * 4); let i = 0; for (const { p } of t.edge) for (let k = 1; k < p.length; k++) { a.set([...p[k - 1], ...p[k]], i); i += 4; }
    kerbs.set(t, g = quads(n, [['line', a, 4]])); t.group.add(Object.assign(put(g, kerb), { visible: false })); return g; // in the tile's group only to be thrown away with it
  };
  const luck = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const streets = (x, z, r) => {
    const a = [], b = []; for (const [q, w, kind, name, walk, level] of world.roads) {
      if (kind !== 0 || !walk || level === 2) continue; let s = 0; // by streets with sidewalks; where another tile goes on, so does the street
      for (let i = 0; i + 3 < q.length; i += 2) { const p = [q[i] / 10, q[i + 1] / 10, q[i + 2] / 10, q[i + 3] / 10], l = Math.hypot(p[2] - p[0], p[3] - p[1]), m = Math.max(1, Math.round(l / SEAM)); if (Math.max(p[0], p[2]) > x - r && Math.min(p[0], p[2]) < x + r && Math.max(p[1], p[3]) > z - r && Math.min(p[1], p[3]) < z + r)
        for (let k = 0; k < m; k++) { const e = (f) => [p[0] + (p[2] - p[0]) * f, p[1] + (p[3] - p[1]) * f], [ax, az] = e(k / m), [bx, bz] = e((k + 1) / m); a.push(ax, az, bx, bz); b.push(s + l * k / m, w, luck(`${name}${Math.round((ax + bx) / 2 / SEAM / 1.5)} ${Math.round((az + bz) / 2 / SEAM / 1.5)}`), 0); }
        s += l; }
    } return [new Float32Array(a), new Float32Array(b)];
  };
  road.roadPlan.value = target.texture;
  return (x, z) => { // where the player will be for the next metres; true when it was drawn again
    if (Math.hypot(x - at.x, z - at.z) < AGAIN && version === world.version) return false; version = world.version;
    const g = WIDE / SIDE, X = Math.round(x / g) * g, Z = Math.round(z / g) * g, r = WIDE / 2; at.set(X, 0, Z); place.value.set(X, Z, 1 / r, 0); stage.clear();
    for (const t of world.tiles.values()) { if (X + r < t.x0 || X - r > t.x1 || Z + r < t.z0 || Z - r > t.z1) continue; const l = linesOf(t); if (l) stage.add(put(l, kerb)); }
    const [a, b] = streets(X, Z, r + 5), own = [quads(a.length / 4, [['line', a, 4], ['more', b, 4]])]; stage.add(put(own[0], lane)); const trees = []; world.trees.userData.crowns(X, Z, r + 6, (t) => trees.push(t.x, t.z, t.r * 1.15)); own.push(quads(trees.length / 3, [['tree', new Float32Array(trees), 3]])); stage.add(put(own[1], crown));
    const was = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, clear = renderer.getClearAlpha(); renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(stage, eye); renderer.setClearAlpha(clear); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = shadows;
    for (const q of own) q.dispose(); road.roadAt.value.set(X - r, Z + r, 1 / WIDE, 1); return true;
  };
}
