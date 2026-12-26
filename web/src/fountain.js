// Fountains: jets that rise, break up and fall back, and water in the basin that carries their rings. The water is that of ponds (water.js), clear and over pale stone.
// Everything moves in the shaders and costs two draw calls. The jets, their heights and the lamps under water in the evening follow no plan, only photographs.
import * as THREE from 'three';
import { mesh } from './pieces.js';
import { flowing, surface } from './water.js';

const MOST = 12, DROPS = 120, HOPS = 34, STEPS = 10;

// at: middle [x, z]; y: level of the water; r: radius of the water; jets: [x, z, height] from the middle
export function fountain(world, { at: [X, Z], y, r, jets }) {
  const group = new THREE.Group(), list = new Float32Array(MOST * 4); jets.forEach(([x, z, h], i) => list.set([X + x, Z + z, h, .16 + h * .1], i * 4));
  const p = [X, y, Z], flow = [0, 0, .32], index = [], N = 40; for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI; p.push(X + Math.cos(a) * r, y, Z + Math.sin(a) * r); flow.push(0, 0, .32); index.push(0, 1 + (i + 1) % N, 1 + i); }
  const pool = mesh(p, new Array(N + 1).fill([0, 1, 0]).flat(), null, basin(list, jets.length), index); pool.geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3)); pool.receiveShadow = true; pool.onBeforeRender = flowing; group.add(pool);
  const spray = new THREE.Mesh(sprayOf(X, y, Z, jets), water()); spray.receiveShadow = true; spray.renderOrder = 3; spray.userData.far = 170; spray.boundingSphere = spray.geometry.boundingSphere; spray.onBeforeRender = flowing; group.add(spray);
  (world.fountains ??= []).push([X, Z]); return group;
}

const basins = new Map(); // kept when a tile goes, so that it is not made again when it comes back
function basin(list, n) { // rings run out from every jet, foam where the drops come down
  const key = list.join(); if (!basins.has(key)) basins.set(key, surface({
    common: `uniform vec4 jets[${MOST}]; float froth, under;`, uniforms: { jets: { value: list } },
    waves: `froth = 0.; under = 0.; s = (rip(w / 1.3 + now * .05) + rip(w.yx / .9 - now * .06)) * .035;
      for (int i = 0; i < ${n}; i++) { vec2 q = w - jets[i].xy; float d = length(q) + .001, a = d * 21. - now * 9. + float(i) * 2.4; s += q / d * sin(a + 1.2 * sin(d * 5. - now * 2.)) * .13 * exp(-d * 1.35) * smoothstep(.02, .2, d); froth += exp(-d * d / (jets[i].w * jets[i].w)); under += (.75 * exp(-d * d * 30.) + .22 * exp(-d * d * 3.)) * min(1.5, jets[i].z); }
      s *= 1. / (1. + far * .03);`,
    floor: `floor_ = vec3(.4, .38, .34) * (.86 + .14 * rip(hit / 1.7).x); { vec2 j = abs(fract(hit / .62) - .5); floor_ *= 1. - .3 * smoothstep(.47, .49, max(j.x, j.y)) * smoothstep(30., 8., far); }`,
    clear: 'clear = exp(-vec3(1.1, .62, .6) * (way + deep)); diffuseColor.rgb = mix(vec3(.07, .1, .11), floor_, clear);',
    foam: `foam = clamp(froth, 0., 1.) * smoothstep(-.35, .5, rip(w / .7 + vec2(now * .31, -now * .23)).x + rip(w.yx / .43 - now * .37).y + froth - .7);`,
    glow: 'totalEmissiveRadiance += mood.x * under * vec3(.85, .55, .26) * (.25 + diffuseColor.rgb) * (1. + 2.5 * (swell.x + swell.z));',
  })); return basins.get(key);
}

// One shape for all jets of a fountain: a ribbon for the stream that turns to the eye, drops that fly up and fall down, and small ones that hop off the water.
function sprayOf(X, y, Z, jets) {
  const pos = [], who = [], way = [], index = []; let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, corner = (x, z, a, b) => { pos.push(x, y, z); who.push(...a); way.push(...b); };
  const quads = (n) => { for (let i = 0; i < n; i++) { const k = pos.length / 3 - 4 * (n - i); index.push(k, k + 1, k + 3, k, k + 3, k + 2); } };
  for (const [jx, jz, h] of jets) { // who: side, along, height of the jet, kind; way: phase, direction, how far it strays, size
    const x = X + jx, z = Z + jz, own = rnd(), big = Math.sqrt(h / 1.4); for (let i = 0; i < STEPS; i++) for (const t of [i / STEPS, (i + 1) / STEPS]) for (const s of [-1, 1]) corner(x, z, [s, t, h, 0], [own, 0, 0, big]); quads(STEPS);
    const n = Math.round(DROPS * big); for (let i = 0; i < n; i++) { const b = [rnd(), rnd() * 6.283, rnd() ** .7, .5 + rnd()], k = h * (.72 + .3 * rnd()); for (const t of [-1, 1]) for (const s of [-1, 1]) corner(x, z, [s, t, k, 1], b); } quads(n);
    for (let i = 0; i < HOPS; i++) { const b = [rnd(), rnd() * 6.283, .1 + (.14 + h * .11) * Math.sqrt(rnd()), .4 + rnd() * .6], k = .03 + .1 * rnd() ** 2; for (const t of [-1, 1]) for (const s of [-1, 1]) corner(x, z, [s, t, k, 2], b); } quads(HOPS);
  }
  const g = new THREE.BufferGeometry(), up = new Float32Array(pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('who', new THREE.Float32BufferAttribute(who, 4)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 4)); g.setIndex(index);
  const high = Math.max(...jets.map((j) => j[2])), wide = Math.max(...jets.map((j) => Math.hypot(j[0], j[1]))) + 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X, y + high / 2, Z), Math.hypot(high / 2, wide)); g.boundingBox = new THREE.Box3(new THREE.Vector3(X - wide, y, Z - wide), new THREE.Vector3(X + wide, y + high, Z + wide)); return g;
}

let drops = null;
function water() {
  if (drops) return drops; const m = drops = new THREE.MeshStandardMaterial({ color: '#e9f1f4', roughness: .6, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, userData: { shared: true } });
  m.onBeforeCompile = (p) => {
    p.uniforms.now = flowing.now;
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 who, way; uniform float now; varying vec4 vDrop; varying float vHigh;').replace('#include <begin_vertex>', `
      vec3 at = position, transformed, toEye = normalize(cameraPosition - position); float h = who.z, alpha = 1.;
      if (who.w < .5) { // the stream: narrow and smooth below, wider and torn above
        float t = who.y, sway = sin(now * 1.7 + way.x * 40.) * .02 + sin(now * 4.1 + way.x * 90. + t * 5.) * .008; at.y += h * t * (.97 + .03 * sin(now * 5. + way.x * 60.)); at.xz += vec2(sway, sway * .6) * t * t * h;
        vec3 side = normalize(vec3(toEye.z, 0., -toEye.x)); transformed = at + side * who.x * (.022 + .075 * t * t) * way.w; alpha = 1. - smoothstep(.6, 1., t);
      } else {
        float v = sqrt(19.62 * h), T = v / 4.905, n = now / T + way.x, t = fract(n) * T, turn = way.y + floor(n) * 2.4; vec2 out_ = vec2(cos(turn), sin(turn)); vec3 go;
        if (who.w < 1.5) { float s = way.z * (.2 + .1 * h); go = vec3(out_.x * s, v - 9.81 * t, out_.y * s); at.xz += out_ * s * t + vec2(.02, .008) * t * t; }
        else { go = vec3(out_.x * .3, v - 9.81 * t, out_.y * .3); at.xz += out_ * (way.z + .3 * t); }
        at.y += v * t - 4.905 * t * t; float far = distance(cameraPosition, at), r = .0105 * way.w, wide = max(r, far * .001); alpha = r / wide * (who.w < 1.5 ? smoothstep(.0, .3, t / T) : 1.);
        vec3 side = cross(go, toEye); side = length(side) > .01 ? normalize(side) : vec3(1., 0., 0.); vec3 along = normalize(cross(toEye, side)); if (dot(along, go) < 0.) along = -along;
        transformed = at + side * who.x * wide + along * who.y * (wide * 1.3 + length(go) * .0075);
      }
      vDrop = vec4(who.xy, who.w, alpha); vHigh = at.y - position.y;`);
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vDrop; varying float vHigh; uniform float now;\nfloat torn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); vec4 a = fract(sin(vec4(0., 1., 57., 58.) + dot(i, vec2(1., 57.))) * 437.585); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }')
      .replace('#include <map_fragment>', `
        if (vDrop.z < .5) { float t = vDrop.y, n = torn(vec2(vDrop.x * 2.2 + 7., vHigh * 7. - now * 13.)) * .6 + torn(vec2(vDrop.x * 4.5, vHigh * 17. - now * 25.)) * .4; diffuseColor.a = vDrop.w * (1. - vDrop.x * vDrop.x) * mix(.75, smoothstep(.3, .75, n), smoothstep(.05, .55, t)); diffuseColor.rgb *= .8 + .35 * n; }
        else diffuseColor.a = vDrop.w * .8 * max(0., 1. - dot(vDrop.xy, vDrop.xy)) * 1.4;
        diffuseColor.a = min(diffuseColor.a, 1.); if (diffuseColor.a < .01) discard;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + normalize(vViewPosition) * .8);') // light goes through water: no dark side
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mood.x * vec3(.62, .46, .27) * (.12 + .88 * exp(-vHigh * .9));');
  };
  return m;
}
