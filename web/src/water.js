// Ponds and streams of one tile: the bank and the bed, the water over them, reeds and stones along the shore (tools/world/water.py).
// The water mirrors what the frame before showed there (finish.js); what was not in that picture comes from the street's mirror and the sky.
import * as THREE from 'three';
import { mesh, SEA } from './pieces.js';
import { soil } from './streets.js';

const now = { value: 0 };
export const before = { was: { value: null }, wasFrom: { value: new THREE.Matrix4() }, seen: { value: 0 } }; // the last picture with how far away everything in it is, and the camera it was taken with; seen: whether it may be used

const ripples = (() => { // slopes of a rippled surface, the same on both sides of the seam: many small waves that run in all directions
  const N = 256, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N * 2); let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 44; k++) {
    const l = 3 + 26 * r() ** 1.6, a = r() * 6.2832, u = Math.round(Math.cos(a) * l), v = Math.round(Math.sin(a) * l), f = r() * 6.2832, s = 1 / Math.hypot(u, v, 1) ** .5;
    for (let j = 0, i = 0; j < N; j++) for (let m = 0; m < N; m++, i += 2) { const c = Math.cos((u * m + v * j) / N * 6.2832 + f) * s / (Math.hypot(u, v) || 1); h[i] += c * u; h[i + 1] += c * v; }
  }
  for (let i = 0; i < N * N; i++) { d[i * 4] = 128 + h[i * 2] * 34; d[i * 4 + 1] = 128 + h[i * 2 + 1] * 34; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return t;
})();

export const flowing = Object.assign(() => { now.value = performance.now() / 1000 % 3600; }, { now }); // before the water is drawn
// other: what a basin does differently (fountain.js), pieces of the shader and their uniforms
export function surface(other = null) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .11, metalness: 0, userData: { shared: true } });
  if (other) m.customProgramCacheKey = () => 'basin' + Object.values(other).join();
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { now, ripples: { value: ripples }, ...before, ...other?.uniforms });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 flow; varying vec3 vFlow, vHere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow; vHere = position;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFlow, vHere; uniform float now, seen; uniform sampler2D ripples; uniform highp sampler2D was; uniform mat4 wasFrom; vec3 swell; float shore; ${other?.common ?? ''}
      vec2 rip(vec2 q) { return texture2D(ripples, q).rg * 2. - 1.; }
      vec4 again(vec3 at, vec3 r) { // follows the mirrored ray through the last picture
        float D = length(at - cameraPosition), s = .1, last = 0., t = max(.4, .0018 * D * D / max(.3, cameraPosition.y - at.y)) + .2 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); vec3 q; float a = 0.; // it begins far enough away to have left its own pixel, or water far off would mirror itself
        for (int i = 0; i < 26; i++) {
          vec4 h = wasFrom * vec4(at + r * t, 1.); if (h.w < .1) return vec4(0.); q = vec3(h.xy / h.w * .5 + .5, h.w); if (q.x < 0. || q.x > 1. || q.y > 1. || q.y < 0.) break;
          float d = textureLod(was, q.xy, 0.).a; if (d < h.w - .02 && d > h.w - s * 1.6 - .3) { a = 1.; break; }
          last = t; s = .22 + t * .2; t += s;
        }
        if (a > .5) for (int i = 0; i < 5; i++) { float m = (last + t) * .5; vec4 h = wasFrom * vec4(at + r * m, 1.); vec2 uv = h.xy / h.w * .5 + .5; if (textureLod(was, uv, 0.).a < h.w - .02) { t = m; q.xy = uv; } else last = m; }
        else { vec4 h = wasFrom * vec4(at + r * 900., 1.); if (h.w < .1) return vec4(0.); q.xy = h.xy / h.w * .5 + .5; a = 1.; } // nothing in the way: what lies in that direction, mostly the sky
        vec2 e = smoothstep(0., .07, q.xy) * smoothstep(0., .07, 1. - q.xy); return vec4(min(textureLod(was, clamp(q.xy, 0., 1.), 0.).rgb, 8.), a * e.x * e.y);
      }`)
      .replace('#include <map_fragment>', `if (vFlow.z < -.03) discard; vec3 look = normalize(vHere - cameraPosition); float far = length(vHere - cameraPosition), run = length(vFlow.xy); vec2 w = vHere.xz, s;
      if (run > .02) { // a stream carries its ripples along, two sets in turn, so that neither is ever drawn out
        float t = now * .45, a = fract(t), b = fract(t + .5); vec2 g = vFlow.xy / .45; s = mix(rip((w - g * a) / 1.7) + .7 * rip((w - g * a * 1.2).yx / .83), rip((w - g * b) / 1.7 + .37) + .7 * rip((w - g * b * 1.2).yx / .83 + .61), abs(a * 2. - 1.)) * (.05 + .1 * run);
      } else { // wind on a pond comes in patches
        float wind = smoothstep(-.25, .5, rip(w / 97. + now * .004).x + rip(w.yx / 61. - now * .003).y); s = (rip(w / 3.7 + now * vec2(.021, .013)) + rip(w.yx / 2.3 - now * vec2(.017, .024)) + .8 * rip(w / 9.1 - now * .008)) * mix(.009, .036, wind);
      }
      ${other?.waves ?? ''}
      swell = normalize(vec3(-s.x, 1. + far * .012, -s.y));
      vec3 down = refract(look, swell, .75); float deep = max(vFlow.z, 0.), way = deep / max(.3, -down.y); vec2 hit = w + down.xz * way; shore = deep;
      vec3 floor_ = mix(vec3(.105, .085, .055), vec3(.19, .165, .115), smoothstep(-.5, .7, rip(hit / 2.9).x + rip(hit.yx / 1.1).y * .6)); // mud and pebbles
      ${other?.floor ?? ''}
      float net = abs(rip(hit / 2.6 + now * .03).x + rip(hit.yx / 2.1 - now * .03).y); floor_ *= .85 + .5 * smoothstep(.16, 0., net) * smoothstep(0., .1, deep); // light that the waves gather on the floor
      vec3 clear = exp(-vec3(3.1, 2.1, 2.9) * (way + deep) * mix(1., .3, step(.02, run))); diffuseColor.rgb = mix(vec3(.022, .036, .02), floor_ * mix(.8, 1.5, step(.02, run)), clear); // a stream is clearer
      ${other?.clear ?? ''}
      float foam = run > .3 ? smoothstep(.55, 1.1, rip((w - vFlow.xy * now * .5) / 1.3).x + run * .5) * smoothstep(.16, .02, deep) : 0.; ${other?.foam ?? ''} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6), foam * .5);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(swell, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${other?.glow ?? ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      if (seen > .5) { vec3 r = reflect(look, normalize(swell * vec3(1., 1. + far * .02, 1.))); r.y = max(r.y, .012); vec4 c = again(vHere + vec3(0., .03, 0.), normalize(r)); radiance = mix(radiance, c.rgb, c.a); }`);
  };
  return m;
}

const reedShape = () => { // a clump: narrow blades that bend outward, and two brown heads
  const p = [], n = [], c = []; let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const blade = (x, z, a, h, w, lean, low, high) => { const s = [Math.cos(a), Math.sin(a)], rows = [[0, 1], [.5, .85], [1, 0]].map(([t, k]) => [x + s[0] * lean * t * t, h * t, z + s[1] * lean * t * t, w * k / 2, low.map((v, i) => v + (high[i] - v) * t)]);
    for (let i = 0; i < 2; i++) { const [A, B] = [rows[i], rows[i + 1]], q = (R, k) => [R[0] - s[1] * R[3] * k, R[1], R[2] + s[0] * R[3] * k]; for (const [R, k] of [[A, -1], [A, 1], [B, 1], [A, -1], [B, 1], [B, -1]]) { p.push(...q(R, k)); n.push(s[0] * .35, .9, s[1] * .35); c.push(...R[4]); } } };
  for (let i = 0; i < 15; i++) { const a = r() * 6.283, d = r() * .2; blade(Math.cos(a) * d, Math.sin(a) * d, a, .65 + r() * .5, .024, .1 + r() * .28, [.05, .075, .02], r() < .25 ? [.36, .3, .13] : [.17, .24, .07]); }
  for (let i = 0; i < 2; i++) { const a = r() * 6.283; blade(Math.cos(a) * .08, Math.sin(a) * .08, a, 1.12, .012, .04, [.1, .13, .04], [.2, .19, .08]); for (const t of [0, 1.57]) { const x = Math.cos(a) * .115, z = Math.sin(a) * .115, u = [Math.cos(t) * .016, Math.sin(t) * .016]; for (const [e, y] of [[-1, .92], [1, .92], [1, 1.08], [-1, .92], [1, 1.08], [-1, 1.08]]) { p.push(x + u[0] * e, y, z + u[1] * e); n.push(Math.cos(a), .4, Math.sin(a)); c.push(.13, .06, .03); } } }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); return g;
};
const stoneShape = () => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + .16 * Math.sin(x * 4 + z * 3) + .12 * Math.sin(y * 5 + x * 2); p.setXYZ(i, x * k, y * k * .55, z * k * .8); } g.computeVertexNormals(); return g; };
let shapes = null;

function many(list, geometry, material, far, place) {
  const m = new THREE.InstancedMesh(geometry, material, list.length / 4), at = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < list.length; i += 4) { const [x, z, y, k] = list.slice(i, i + 4).map((n) => n / 100); q.setFromAxisAngle(up, x * 7.3 + z * 3.1); m.setMatrixAt(i / 4, at.compose(v.set(x, y - SEA, z), q, s.setScalar(k))); if (place) m.setColorAt(i / 4, place(x, z)); }
  m.computeBoundingSphere(); m.receiveShadow = true; m.userData.far = far; return m;
}

export function* water(world, data) {
  const group = new THREE.Group(); if (!data) return group;
  const [x, z, y, deep, u, w, built] = data.v.map((l) => { let s = 0; return l.map((d) => (s += d) / 100); }); let s = 0; const t = data.t.map((d) => (s += d)), n = x.length;
  const bed = [], nor = new Array(n * 3).fill(0), top = [], uv = [], flow = [];
  for (let i = 0; i < n; i++) { bed.push(x[i], y[i] - SEA, z[i]); top.push(x[i], y[i] + deep[i] - SEA, z[i]); uv.push(...world.onPicture(x[i], z[i])); flow.push(u[i], w[i], deep[i]); if (i % 500 === 499) yield; }
  yield;
  for (let k = 0; k < t.length; k += 3) { const [a, b, c] = [t[k], t[k + 1], t[k + 2]], e = [x[b] - x[a], y[b] - y[a], z[b] - z[a]], f = [x[c] - x[a], y[c] - y[a], z[c] - z[a]], m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const i of [a, b, c]) for (let j = 0; j < 3; j++) nor[i * 3 + j] += m[j]; }
  yield;
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; for (let j = 0; j < 3; j++) nor[i + j] /= l; }
  const wet = []; for (let k = 0; k < t.length; k += 3) if (Math.max(deep[t[k]], deep[t[k + 1]], deep[t[k + 2]]) > -.02) wet.push(t[k], t[k + 1], t[k + 2]);
  const land = mesh(bed, nor, null, soil(world, true), t); land.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); land.geometry.setAttribute('deep', new THREE.Float32BufferAttribute(deep.flatMap((d, i) => [d, built[i] * 100]), 2)); land.receiveShadow = true; group.add(land); yield;
  const skin = mesh(top, new Array(n).fill([0, 1, 0]).flat(), null, world.mats.pond ??= surface(), wet); skin.geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3)); skin.receiveShadow = true; skin.onBeforeRender = flowing; group.add(skin); yield;
  shapes ??= { reed: reedShape(), stone: stoneShape() }; const green = new THREE.Color();
  if (data.reeds.length) group.add(many(data.reeds, shapes.reed.clone(), world.mats.reed ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide, userData: { shared: true } }), 130));
  if (data.stones.length) group.add(many(data.stones, shapes.stone.clone(), world.mats.pebble ??= new THREE.MeshStandardMaterial({ color: '#fff', roughness: .9, userData: { shared: true } }), 90, (x, z) => { const k = Math.abs(Math.sin(x * 12.99 + z * 78.2) * 43758.5) % 1; return green.setRGB(.2 + .16 * k, .19 + .15 * k, .165 + .12 * k); }));

  yield; // How high one stands in it, and how high the water is: the triangles by square of 4 m.
  const at = new Map(), key = (a, b) => a * 4096 + b;
  for (let k = 0; k < t.length; k += 3) { const q = [t[k], t[k + 1], t[k + 2]], X = q.map((i) => x[i] / 4), Z = q.map((i) => z[i] / 4); for (let a = Math.floor(Math.min(...X)); a <= Math.floor(Math.max(...X)); a++) for (let b = Math.floor(Math.min(...Z)); b <= Math.floor(Math.max(...Z)); b++) { const l = at.get(key(a, b)); if (l) l.push(k); else at.set(key(a, b), [k]); } }
  world.bed = (px, pz) => { // {y, top} or null
    for (const k of at.get(key(Math.floor(px / 4), Math.floor(pz / 4))) ?? []) {
      const [a, b, c] = [t[k], t[k + 1], t[k + 2]], D = (z[b] - z[c]) * (x[a] - x[c]) + (x[c] - x[b]) * (z[a] - z[c]), f = ((z[b] - z[c]) * (px - x[c]) + (x[c] - x[b]) * (pz - z[c])) / D, g = ((z[c] - z[a]) * (px - x[c]) + (x[a] - x[c]) * (pz - z[c])) / D, h = 1 - f - g;
      if (f > -1e-4 && g > -1e-4 && h > -1e-4) { const low = f * y[a] + g * y[b] + h * y[c] - SEA; return { y: low, top: low + f * deep[a] + g * deep[b] + h * deep[c] }; }
    }
    return null;
  };
  return group;
}
