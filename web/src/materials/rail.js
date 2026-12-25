// The railway: painted steel and concrete, whose colour lies in the corners, the shining top of the rails, sleepers, and ballast with what traffic and years do to it.
import * as THREE from 'three';
import { rnd, between, sheet, speckle, maker } from './kit.js';
import { overgrown } from './lawn.js';

function stones() { // broken stone, seen from above: 2 m of it, its colour and its relief. Every stone is a block with five to seven sides, dropped onto the others at a slant of its own
  const S = 1024, col = sheet(S, S, '#1c1916'), rel = sheet(S, S, '#8080ff'), high = new Float32Array(S * S).fill(-9), pick = col.getImageData(0, 0, S, S), c = pick.data;
  for (let n = 0; n < 7600; n++) {
    const X = rnd() * S, Y = rnd() * S, small = n < 3000, r = small ? between(5, 10) : between(9, 19) * (rnd() < .1 ? 1.35 : 1), base = small ? rnd() * 5 : 3 + rnd() * 15, sides = 5 + Math.floor(rnd() * 3), turn = rnd() * 6.28, long = between(1, 1.6), u = (rnd() - .5) * .9, v = (rnd() - .5) * .9;
    const faces = Array.from({ length: sides }, (_, i) => { const a = turn + (i + (rnd() - .5) * .6) / sides * 6.28; return [Math.cos(a), Math.sin(a), r * between(.62, 1), between(.8, 2.4)]; }), co = Math.cos(turn), si = Math.sin(turn);
    const pale = rnd(), warm = rnd(), l = (70 + 92 * pale * pale + (rnd() < .05 ? 55 : 0)), tone = [l * (1 + .07 * warm), l * (.985 + .01 * warm), l * (.965 - .1 * warm)], R = Math.ceil(r * long);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const p = (x * co + y * si) / long, q = (y * co - x * si) * 1.12; let side = 99; for (const [i, j, far, steep] of faces) { const d = (far - p * i - q * j) * steep; if (d < side) side = d; if (d < 0) break; } if (side < 0) continue;
      const h = base + Math.min(side, r * .55 + p * u + q * v), k = ((Y + y + S) & (S - 1)) * S + ((X + x + S) & (S - 1)); if (h <= high[k]) continue; high[k] = h; const light = .42 + .58 * Math.min(1, Math.max(0, h) / 17); for (let i = 0; i < 3; i++) c[k * 4 + i] = tone[i] * light;
    }
  }
  col.putImageData(pick, 0, 0); speckle(col, 20);
  const out = rel.getImageData(0, 0, S, S), p = out.data, M = S - 1; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (u, v) => Math.max(-2, high[((y + v) & M) * S + ((x + u) & M)]), dx = (at(-1, 0) - at(1, 0)) * .42, dy = (at(0, -1) - at(0, 1)) * .42, l = Math.hypot(dx, dy, 1), k = (y * S + x) * 4; p[k] = 128 + dx / l * 127; p[k + 1] = 128 - dy / l * 127; p[k + 2] = 128 + 127 / l; }
  rel.putImageData(out, 0, 0); return { map: col, normalMap: rel };
}
const timber = () => { const c = sheet(512, 256, '#5e5044'); for (let i = 0; i < 420; i++) { const y = rnd() * 256, x = rnd() * 512, l = between(40, 420); c.fillStyle = rnd() < .55 ? `rgba(24,18,14,${between(.08, .4)})` : `rgba(150,134,116,${between(.05, .24)})`; for (const o of [0, -512]) c.fillRect(x + o, y, l, between(.6, 2.6)); } for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(12,9,7,.8)'; const x = rnd() * 512, l = between(60, 240), y = rnd() * 256; for (const o of [0, -512]) c.fillRect(x + o, y, l, 2.4); } speckle(c, 22); return { map: c }; }; // tarred beech, split along the grain

// lane: metres across and along the track, and how much it is used (track.js). Far away, where sleepers are no longer drawn, the ground takes on their colour.
// ragged: the strip beside it, which ends where it likes.
function trodden(material, ragged) {
  material.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lane; varying vec3 vLane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLane;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 at = (cameraPosition + vFar).xz; float a = abs(vLane.x), use = min(vLane.z, 1.), away = length(vFar);
        vec3 wide = texture2D(wearNoise, at / 71.).rgb, mid = texture2D(wearNoise, at.yx / 17. + .3).rgb, fine = texture2D(wearNoise, at / 2.7).rgb, run = texture2D(wearNoise, vec2(vLane.y / 43., vLane.x / 9. + .5)).rgb;
        vec3 c = diffuseColor.rgb; float gap = 1. - smoothstep(.0, .10, dot(c, vec3(.33))); // gap: between the stones, where dust stays
        c *= (.5 + 1.05 * mix(wide.r, mid.g, .4)) * mix(.88, 1.25, use);
        c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.42, 1.42, 1.4), smoothstep(.56, .68, wide.g) * .6 * use); // stretches with fresh stone
        float rails = exp(-pow((a - .75) / .34, 2.)), dust = (.35 + .65 * rails) * smoothstep(2.3, 1.2, a);
        c = mix(c, c * vec3(.86, .66, .50), dust * (.45 + .55 * run.g) * (.55 + .45 * use)); // iron worn off brakes and rails
        c *= 1. - .62 * use * smoothstep(.62, .1, a) * smoothstep(.45, .75, run.r) * (.6 + .4 * fine.g); // oil and grease
        float soil = smoothstep(.34, .66, mid.r * .5 + fine.g * .3 + wide.b * .2 + gap * .22) * mix(.95, .16, use) + smoothstep(1.7, 2.8, a) * (.3 + .6 * fine.r);
        ${ragged ? '' : '//'}if (a > 2.5 && (a - 2.4) / (abs(vLane.z - .5) < .1 ? 3.6 : 1.7) > .25 + mid.g * .6 + (fine.g - .5) * .9) discard; // the trodden strip beside the track ends where it likes
        c = mix(c, vec3(.108, .090, .068) * (.55 + .9 * fine.b), clamp(soil, 0., 1.) * mix(.68, .92, smoothstep(2.3, 3., a)));
        float moss = smoothstep(.55, .75, mid.b * .6 + fine.r * .4) * (1. - use) * .7; c = mix(c, vec3(.075, .095, .032) * (.6 + .8 * fine.b), moss);
        float bar = smoothstep(.18, .10, abs(fract(vLane.y / .6 + .5) - .5) * .6), blur = smoothstep(90., 170., away), there = vLane.z > 1.5 ? 1. : smoothstep(78., 96., away);
        c = mix(c, mix(vec3(.10, .078, .06), vec3(.27, .25, .22), step(.7, use)), mix(bar, .42, blur) * there * step(a, 1.3) * .8);
        diffuseColor.rgb = c; }`);
  };
  overgrown(material, .7); material.customProgramCacheKey = () => `ballast${ragged ? 1 : 0}`; return material;
}

export function rail(anisotropy, scans) {
  const { scan, std, tint, make } = maker(anisotropy, scans, 6), relief = (set) => { const t = make(set); if (t.normalMap) t.normalMap.colorSpace = THREE.NoColorSpace; return t; }, heap = relief(stones()), low = Object.fromEntries(Object.entries(heap).map(([k, v]) => { const t = v.clone(); t.repeat.set(1.6, 1.6); return [k, t]; }));
  return {
    railway: std({}, { ...tint, roughness: .72, metalness: .1 }),
    railtop: std({}, { color: '#b5b1aa', roughness: .3, metalness: .85 }),
    sleeper: std(scan('plaster', .8), { ...tint, color: '#a5a29c', roughness: .95 }),
    timber: std(make(timber()), { ...tint, color: '#c9bcae' }),
    ballast: trodden(std(heap, { color: '#c4bbb0' })), brim: trodden(std(heap, { color: '#c4bbb0' }), true),
    bed: overgrown(std(low, { color: new THREE.Color('#d2c6b4').multiplyScalar(1.15), side: THREE.DoubleSide }), .8), // the flat ground below a siding, seen where it crosses a street
    stones: std({}, { color: '#b9b1a6', flatShading: true }),
    growth: std({}, { ...tint, side: THREE.DoubleSide }),
    platform: std(scan('slabs', 1.78), { color: '#d3d1cb' }),
  };
}
