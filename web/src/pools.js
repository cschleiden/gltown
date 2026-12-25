// Swimming pools: water one can look into, down to the tiles and the lines of the lanes, with a rim of stone around it.
import * as THREE from 'three';
import { mesh } from './pieces.js';

const now = { value: 0 };
function water(noise) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .13, metalness: 0, userData: { shared: true } });
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { now, waves: { value: noise } });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 basin; varying vec4 vBasin; varying vec3 vPool; varying vec2 vLane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBasin = basin; vLane = uv; vPool = position;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vBasin; varying vec3 vPool; varying vec2 vLane; uniform float now; uniform sampler2D waves; vec3 swell;
      float wave(vec2 q) { return texture2D(waves, q).r; }`) // vBasin: how the lanes run (cosine, sine), whether there are any, and the depth
      .replace('#include <map_fragment>', `vec3 look = normalize(vPool - cameraPosition); vec2 w = vPool.xz; float t = now * .018;
      swell = normalize(vec3((wave(w / 6.1 + t) - wave(w.yx / 5.3 - t)) * .22, 1., (wave(w / 4.7 - t * 1.3) - wave(w.yx / 6.7 + t)) * .22));
      vec3 down = refract(look, swell, .75); float deep = vBasin.w, way = deep / max(.2, -down.y); vec2 off = down.xz * way, hit = vLane + vec2(off.x * vBasin.x - off.y * vBasin.y, off.x * vBasin.y + off.y * vBasin.x), at = vPool.xz + off;
      vec3 floor_ = vec3(.62, .82, .84); vec2 joint = abs(fract(hit * 2.) - .5); floor_ *= 1. - .1 * smoothstep(.46, .49, max(joint.x, joint.y)) * smoothstep(40., 12., length(vPool - cameraPosition));
      float lane = abs(fract((hit.y - .3) / 2.5) - .5) * 2.5; if (vBasin.z > .5) floor_ = mix(floor_, vec3(.03, .12, .22), smoothstep(.16, .12, lane) * step(1.8, hit.x));
      float net = abs(wave(at / 1.9 + t * 2.) - wave(at.yx / 2.3 - t * 2.)); floor_ *= .93 + .24 * smoothstep(.09, 0., net); // light that the waves gather on the floor
      diffuseColor.rgb = floor_ * exp(-vec3(.42, .075, .06) * (way + deep)) * 1.1;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(swell, 0.)).xyz);');
  };
  return m;
}

export function pools(world, list) {
  const group = new THREE.Group(), surface = { p: [], n: [], u: [], b: [], i: [] }, stone = { p: [], u: [], n: [] };
  for (const { ring, turn, lanes, depth } of list) {
    let P = []; for (let i = 0; i < ring.length; i += 2) P.push(new THREE.Vector2(ring[i], ring[i + 1])); if (THREE.ShapeUtils.area(P) < 0) P.reverse();
    const c = Math.cos(turn), s = Math.sin(turn), own = (p) => [p.x * c - p.y * s, p.x * s + p.y * c], Q = P.map(own), u0 = Math.min(...Q.map((q) => q[0])), v0 = Math.min(...Q.map((q) => q[1]));
    const y = Math.max(...P.map((p) => world.lie(p.x, p.y))) + .07, base = surface.p.length / 3;
    P.forEach((p, i) => { surface.p.push(p.x, y, p.y); surface.n.push(0, 1, 0); surface.u.push(Q[i][0] - u0, Q[i][1] - v0); surface.b.push(c, s, lanes, depth); });
    for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(P, [])) surface.i.push(base + a, base + d, base + b);
    const out = P.map((p, i) => { // the rim: corners moved outward
      const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], e = p.clone().sub(a).normalize(), f = b.clone().sub(p).normalize(), n = new THREE.Vector2(e.y + f.y, -e.x - f.x).normalize(), k = Math.max(.5, n.x * f.y - n.y * f.x); return p.clone().addScaledVector(n, .38 / k); });
    let run = 0; P.forEach((p, i) => {
      const j = (i + 1) % P.length, q = P[j], l = p.distanceTo(q), top = y + .07, dx = (q.x - p.x) / l, dz = (q.y - p.y) / l, quad = (pts, n, uv) => { const [e, f, g] = pts, turn = ((f[1] - e[1]) * (g[2] - e[2]) - (f[2] - e[2]) * (g[1] - e[1])) * n[0] + ((f[2] - e[2]) * (g[0] - e[0]) - (f[0] - e[0]) * (g[2] - e[2])) * n[1] + ((f[0] - e[0]) * (g[1] - e[1]) - (f[1] - e[1]) * (g[0] - e[0])) * n[2]; for (const k of turn > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { stone.p.push(...pts[k]); stone.n.push(...n); stone.u.push(...uv[k]); } };
      quad([[p.x, top, p.y], [q.x, top, q.y], [out[j].x, top, out[j].y], [out[i].x, top, out[i].y]], [0, 1, 0], [[run, .4], [run + l, .4], [run + l, 0], [run, 0]].map((v) => v.map((w) => w / 1.78)));
      quad([[p.x, top, p.y], [p.x, y - .3, p.y], [q.x, y - .3, q.y], [q.x, top, q.y]], [-dz, 0, dx], [[0, .1], [0, 0], [l, 0], [l, .1]]); quad([[out[j].x, top, out[j].y], [out[j].x, y - .4, out[j].y], [out[i].x, y - .4, out[i].y], [out[i].x, top, out[i].y]], [dz, 0, -dx], [[0, .1], [0, 0], [l, 0], [l, .1]]);
      world.wall([p.x, p.y], [q.x, q.y], y + .1); run += l;
    });
    world.solid([P.map((p) => [p.x, p.y])]); // nobody swims yet
  }
  if (!list.length) return group;
  const m = mesh(surface.p, surface.n, null, world.mats.pool ??= water(world.mats.noise), surface.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(surface.u, 2)); m.geometry.setAttribute('basin', new THREE.Float32BufferAttribute(surface.b, 4)); m.receiveShadow = true;
  m.onBeforeRender = () => { now.value = performance.now() / 1000 % 3600; }; group.add(m);
  const r = mesh(stone.p, stone.n, null, world.mats.rim ??= Object.assign(world.mats.walk.clone(), { polygonOffset: false, userData: { shared: true } })); r.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(stone.u, 2)); r.receiveShadow = true; group.add(r);
  return group;
}
