// Evening and night: what the light is like at each time of day, and all the light that people make: street lamps, windows, shops, cars.
// The sun and the moon stand in the same place (SUN_AT), so that the shade worked out in advance (daylight.js) fits every time of day; only colour and strength change.
// Street lamps count exactly near the player (`lampAt`, the nearest ones, added up in every surface's shader). Farther away their light lies in the fourth channel of the light picture (daylight.js).
import * as THREE from 'three';

// sun: colour and strength of sun or moon; bounce: how much sunlight ground and walls send on; lamps: how much of it is lit; lit: share of windows with light; haze, glow: colour of the air, and toward the sun;
// eye: how far the eye still gets used to dark or bright; bloom: how far lights glow; env: strength of the sky's light
export const TIMES = {
  day: { name: 'Afternoon', sun: [1, .85, .67, 8.8], bounce: 1, lamps: 0, lit: 0, haze: [.5, .59, .72], glow: [1.25, .93, .6], eye: 1, bloom: .22, env: .88, stars: 0 },
  evening: { name: 'Evening', sun: [1, .62, .5, .9], bounce: .1, lamps: 1, lit: .46, haze: [.155, .165, .26], glow: [.95, .42, .19], eye: .25, bloom: .5, env: 1.9, stars: .15 },
  night: { name: 'Night', sun: [.55, .72, 1, 1.25], bounce: .05, lamps: 1.15, lit: .38, haze: [.028, .034, .056], glow: [.045, .046, .062], eye: .15, bloom: .55, env: 6, stars: 1 },
};
export const ORDER = Object.keys(TIMES);

const NEAR = 10, BEAMS = 4, WARM = 'vec3(1., .66, .36)', REACH = 19;
export const mood = new Float32Array([0, 0, 1, 0]), air = new Float32Array(TIMES.day.glow); // mood: lamps, share of lit windows, bounce, 1 when it is night
const lampAt = new Float32Array(NEAR * 4), lampNear = new Float32Array([0, 0, 0, 0]), beamAt = new Float32Array(BEAMS * 4), beamTo = new Float32Array(BEAMS * 4); // numbers in Float32Arrays are shared by all materials, others three.js would copy
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms?.fogColor) Object.assign(s.uniforms, { fogGlow: { value: air }, mood: { value: mood } });
Object.assign(THREE.ShaderLib.physical.uniforms, { lampAt: { value: lampAt }, lampNear: { value: lampNear }, beamAt: { value: beamAt }, beamTo: { value: beamTo } });

export const HOME = `
  float litHome(vec3 p) { // whether somebody is at home behind the window whose sill has its middle at p: a slow pattern without edges, so that a hair's breadth makes no difference and near and far windows agree
    float s = sin(dot(p, vec3(2.31, 1.13, 1.87))) + sin(dot(p, vec3(-1.43, 2.07, 2.71)) + 1.3) + .8 * sin(dot(p, vec3(.83, -1.61, -2.17)) + 4.) + .7 * sin(p.x * .13 + p.z * .17);
    return smoothstep(-.02, .02, mood.y - (.5 + s / 5.2)) * step(.001, mood.y); }
  vec3 lampOf(vec3 p) { // the colour of that light: mostly warm, some whiter, now and then a television
    float k = fract(sin(floor(p.x * .4 + .5) * 12.9 + floor(p.z * .4 + .5) * 78.2 + floor(p.y * .5) * 37.7) * 437.5); return k > .93 ? vec3(.42, .62, 1.1) : mix(vec3(1.25, .66, .27), vec3(1.15, .86, .56), smoothstep(.45, .8, k)) * (.65 + .7 * fract(k * 7.3)); }`;
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('uniform vec3 fogColor;', 'uniform vec3 fogColor, fogGlow;');
THREE.ShaderChunk.lights_physical_pars_fragment += `
  uniform vec4 mood; ${HOME}
  #ifdef USE_FOG
  uniform vec4 lampAt[${NEAR}], lampNear, beamAt[${BEAMS}], beamTo[${BEAMS}];
  // Light of the lamps on a surface at p that looks along n. shine: what a smooth surface mirrors of them.
  vec3 lampLight(vec3 p, vec3 n, vec3 toEye, float soft, float sharp, float far, inout vec3 shine) {
    vec3 sum = vec3(0.); float away = length(p - cameraPosition), close = 1. - smoothstep(lampNear.x * .75, lampNear.x, away);
    if (close > 0.) for (int i = 0; i < ${NEAR}; i++) {
      vec3 d = lampAt[i].xyz - p; float l2 = dot(d, d), w = lampAt[i].w; if (w == 0.) break; if (l2 > ${(REACH * REACH).toFixed(1)}) continue;
      vec3 to = d * inversesqrt(l2); float fade = 1. - l2 / ${(REACH * REACH).toFixed(1)}, down = w > 0. ? smoothstep(.02, .42, to.y) : .55 + .45 * smoothstep(-.4, .5, to.y), e = abs(w) * fade * fade / (l2 + 15.) * down;
      sum += e * mix(max(dot(n, to), 0.), .5 + .3 * dot(n, to), soft);
      if (sharp > 1.) shine += e * pow(max(dot(n, normalize(to + toEye)), 0.), sharp) * sharp * .0022;
    }
    sum = mix(vec3(far * mix(.35, 1., max(n.y, 0.))), sum, close); vec3 white = vec3(0.);
    for (int i = 0; i < ${BEAMS}; i++) { // headlights: wide to the sides, cut off above
      vec3 d = p - beamAt[i].xyz; float ahead = dot(d, beamTo[i].xyz); if (beamAt[i].w == 0.) break; if (ahead < .15 || ahead > 60.) continue;
      vec3 side = d - beamTo[i].xyz * ahead; float up = side.y / ahead, wide = length(side.xz) / ahead, l2 = dot(d, d);
      float e = beamAt[i].w * exp(-wide * wide * 3.5) * (1. - smoothstep(-.02, .03, up)) * smoothstep(-.75, -.05, up) / (l2 * .1 + 30.) * (1. - ahead / 60.);
      white += e * (.45 + .55 * max(dot(n, normalize(-d)), 0.)); }
    shine *= ${WARM}; return sum * ${WARM} + white * vec3(1., .95, .86);
  }
  #endif`;
// Windows that are only a picture on a wall: where: which part of the picture is glass, in terms of sampledDiffuseColor and vMapUv
export const glazed = (m, where, much = .8) => {
  const was = m.onBeforeCompile; m.customProgramCacheKey = () => `glazed ${where} ${much}`;
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    #ifdef USE_FOG
    if (mood.x > 0. && (${where})) { vec3 at_ = floor((cameraPosition + vFar) / vec3(2.2, 2.9, 2.2)) * vec3(2.2, 2.9, 2.2); totalEmissiveRadiance += mood.x * mix(.12, 1., litHome(at_ * vec3(.6, 1., .6))) * vec3(1.2, .74, .36) * (.45 + .8 * dot(sampledDiffuseColor.rgb, vec3(.33))) * ${much.toFixed(2)}; }
    #endif`); }; return m;
};
// Taken in by lights_fragment_begin in sky.js, after the sun
export const LAMPS = `
    #if defined(STANDARD) && defined(USE_FOG)
    if (mood.x > 0.) {
      vec3 at_ = cameraPosition + vFar, n_ = inverseTransformDirection(geometryNormal, viewMatrix), shine_ = vec3(0.); if (!(dot(n_, n_) > .5)) n_ = vec3(0., 1., 0.);
      #ifdef USE_ENVMAP
      vec2 far_ = lampFar(at_);
      #else
      vec2 far_ = vec2(0.);
      #endif
      #ifdef LEAFY
      float soft_ = 1.;
      #else
      float soft_ = 0.;
      #endif
      vec3 e_ = lampLight(at_, n_, normalize(-vFar), soft_, material.roughness < .6 ? 2. / max(material.roughness * material.roughness, .006) * smoothstep(.6, .5, material.roughness) : 0., far_.x, shine_) + far_.y * vec3(1., .74, .46) * mix(.7, 1., max(n_.y, 0.)) * (1. - max(-n_.y, 0.));
      reflectedLight.directDiffuse += e_ * mood.x * BRDF_Lambert(material.diffuseColor); reflectedLight.directSpecular += shine_ * mood.x;
    }
    #endif`;

// What shines in a tile: street lamps from its furniture, and the light that shop windows throw on the pavement.
const KINDS = { lamp: [[0, 7.5, 1.05, 640]], homelamp: [[0, 4.15, 0, 230]], globe: [[0, 3.75, 0, -170]] }; // name: [x, y, z, strength], less than 0 for lamps that shine all ways
const tiles = new Map(); let points = null, all = [];
export function lampsOf(items) { return items.flatMap(([n, x, y, z, a]) => (KINDS[n] ?? []).map(([u, v, w, e]) => { const s = Math.sin(a), k = Math.cos(a); return { x: x + k * u + s * w, y: y + v, z: z - s * u + k * w, e }; })); }
export function shine(key, lamps) { if (lamps) tiles.set(key, lamps); else tiles.delete(key); all = [...tiles.values()].flat(); points?.fill(all); }

// The light of a tile's lamps and shops on its ground, a point every `cell` metres, for daylight.js: two layers, each a byte per point
export const GLOWS = 1; // the layer of the points of light: the camera sees it, the pictures for windows and paint (reflections.js) do not
export const FARMOST = 9, SPILL = 2.2; // how much light 255 stands for
export function cast(x0, z0, w, h, cell, lamps, shops, lie) {
  const a = new Float32Array(w * h), b = new Float32Array(w * h), each = (x, z, r, f) => { for (let j = Math.max(0, Math.floor((z - r - z0) / cell)); j < Math.min(h, (z + r - z0) / cell); j++) for (let i = Math.max(0, Math.floor((x - r - x0) / cell)); i < Math.min(w, (x + r - x0) / cell); i++) f(j * w + i, x0 + (i + .5) * cell - x, z0 + (j + .5) * cell - z); };
  for (const l of lamps) { const high = Math.max(2, l.y - lie(l.x, l.z)); each(l.x, l.z, 16, (k, dx, dz) => { const l2 = dx * dx + dz * dz + high * high, f = Math.max(0, 1 - l2 / REACH ** 2); a[k] += Math.abs(l.e) * f * f / (l2 + 15) * (high / Math.sqrt(l2)) * (l.e < 0 ? .8 : 1); }); }
  for (const [x, z, nx, nz, wide] of shops) each(x + nx * 3, z + nz * 3, 8 + wide / 2, (k, dx, dz) => { const d = dx * nx + dz * nz + 3, s = Math.max(0, Math.abs(dx * nz - dz * nx) - wide / 2); if (d < -.8) return; const o = Math.max(0, d); b[k] = Math.max(b[k], 1.5 * Math.exp(-o * o / 14 - s * s / 5)); });
  return [Uint8Array.from(a, (v) => Math.min(255, v / FARMOST * 255)), Uint8Array.from(b, (v) => Math.min(255, v / SPILL * 255))];
}

// Every lamp in sight as a point of light with a halo, down to the last one at the end of the street; and the lights of moving cars.
class Glows {
  constructor(most) { // lamps and cars each have their own: a part of one would be sent in place of the whole, and old lights would stay
    const g = this.g = new THREE.BufferGeometry(); this.most = most; for (const [k, n] of [['position', 3], ['hue', 3], ['wide', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.high = { value: 500 }; this.much = { value: 1 }; this.o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { high: this.high, much: this.much },
      vertexShader: 'attribute vec3 hue; attribute float wide; uniform float high; varying vec3 c; varying float small; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float s = wide * projectionMatrix[1][1] * high / -p.z; gl_PointSize = clamp(s, 4., 220.); small = clamp(s / 4., 0., 1.); c = hue * exp(-.0009 * -p.z) * smoothstep(.0, .02, small) * mix(.45, 1., small) * smoothstep(1., 4., -p.z); gl_Position.z -= .0004 * gl_Position.w / max(1., -p.z * .05); }',
      fragmentShader: 'uniform float much; varying vec3 c; varying float small; void main() { float r = length(gl_PointCoord - .5) * 2., k = max(0., 1. - r); k *= k; float halo = k * k * .22, core = exp(-r * r * 90.); gl_FragColor = vec4(c * much * mix(exp(-r * r * 5.), halo + core * 1.5, small), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.o.frustumCulled = false; this.o.renderOrder = 5; this.o.visible = false;
  }
  put(i, x, y, z, r, g, b, wide) { const { position: p, hue: h, wide: w } = this.g.attributes; p.setXYZ(i, x, y, z); h.setXYZ(i, r, g, b); w.setX(i, wide); }
  fill(l) { const n = Math.min(l.length, this.most); for (let i = 0; i < n; i++) { const { x, y, z, e } = l[i]; this.put(i, x, y - .06, z, 4.4, 2.75, 1.35, e < 0 ? 1.5 : 2.4); } this.sent(n); }
  sent(n) { this.g.setDrawRange(0, n); for (const a of Object.values(this.g.attributes)) a.needsUpdate = true; }
}

export class Night {
  constructor(renderer, scene, heaven, picture, small) {
    Object.assign(this, { renderer, scene, heaven, picture, small, now: 'day', next: null, dim: 0, X: 1e9, Z: 1e9 }); points = this.glows = new Glows(small ? 1500 : 4000); points.fill(all); this.moving = new Glows(300); this.moving.high = points.high; this.moving.o.material.uniforms.high = points.high; for (const g of [points, this.moving]) { g.o.layers.set(GLOWS); scene.add(g.o); } this.veil = document.getElementById('veil');
  }
  set(name) { // all at once; the player sees it behind a short blink (turn)
    const t = TIMES[name]; if (!t) return; this.now = name; mood.set([t.lamps, t.lit, t.bounce, name === 'night' ? 1 : 0]); air.set(t.glow); this.heaven.dress(t); this.picture?.mood(t); this.scene.environmentIntensity = t.env; points.o.visible = this.moving.o.visible = t.lamps > 0; this.X = 1e9; this.fresh = true;
  }
  turn(name = ORDER[(ORDER.indexOf(this.next ?? this.now) + 1) % ORDER.length]) { this.next = name; return TIMES[name].name; }
  step(dt, eye, high, cars, own) { // eye: the camera; high: pixels of the picture from top to bottom; cars: [x, y, z, heading, long, brakes] of those that drive; own: the player's
    if (this.next) { this.dim = Math.min(1, this.dim + dt / .28); if (this.dim === 1) { this.set(this.next); this.next = null; } } else if (this.dim) this.dim = Math.max(0, this.dim - dt / .5); if (this.veil && this.shown !== this.dim) this.veil.style.opacity = this.shown = this.dim;
    if (!mood[0]) return; points.high.value = high / 2;
    if (Math.hypot(eye.x - this.X, eye.z - this.Z) > 1.5 || this.count !== all.length) { // the nearest lamps
      this.X = eye.x; this.Z = eye.z; this.count = all.length; const most = this.small ? 8 : NEAR, l = all.map((o) => [Math.hypot(o.x - eye.x, o.z - eye.z), o]).filter(([d]) => d < 110).sort((a, b) => a[0] - b[0]), edge = l[most]?.[0] ?? 110; lampAt.fill(0);
      l.slice(0, most).forEach(([, o], i) => lampAt.set([o.x, o.y, o.z, o.e], i * 4)); lampNear[0] = Math.max(8, Math.min(80, edge - REACH * .75)); // a surface nearer than this has all its lamps in the list
    }
    const near = cars.map((c) => [Math.hypot(c.x - eye.x, c.z - eye.z), c]).filter(([d]) => d < 420).sort((a, b) => a[0] - b[0]); if (own) near.unshift([0, own]); beamAt.fill(0); let n = 0; const { moving } = this;
    near.slice(0, this.small ? 2 : BEAMS).forEach(([d, c], i) => { const s = Math.sin(c.heading), k = Math.cos(c.heading); beamAt.set([c.x + s * c.long * .48, c.y + .68, c.z + k * c.long * .48, 950 * (1 - THREE.MathUtils.smoothstep(d, 60, 90))], i * 4); beamTo.set([s, -.015, k, 0], i * 4); });
    for (const [, c] of near.slice(0, 70)) { const s = Math.sin(c.heading), k = Math.cos(c.heading), to = ((eye.x - c.x) * s + (eye.z - c.z) * k) / (Math.hypot(eye.x - c.x, eye.z - c.z) || 1), front = to > 0, much = Math.min(1, Math.abs(to) * 1.6), { lamps } = c, at_ = lamps ? front ? lamps.head : lamps.tail : [.66, front ? .66 : .92, (front ? .5 : -.5) * c.long]; if (much < .15) continue;
      for (const q of c.bike ? [0] : [-1, 1]) { const [wide, y, e] = at_, x = c.x + s * e + k * q * wide, z = c.z + k * e - s * q * wide; if (front) moving.put(n++, x, c.y + y, z, 4 * much, 3.8 * much, 3.3 * much, .9 + 1.4 * to ** 6); else { const b = (c.brake ? 3.4 : 1.1) * much; moving.put(n++, x, c.y + y, z, b, .05 * b, .03 * b, c.brake ? .85 : .6); } } }
    moving.sent(n);
  }
}
