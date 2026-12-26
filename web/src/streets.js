// Everything flat in one tile: the ground itself, lawns, paving, water, streets, paths and rails.
import * as THREE from 'three';
import { GROWN, lawn } from './materials/lawn.js';
import { mesh, SEA } from './pieces.js';
import { BED, Tracks } from './track.js';
import { press } from './press.js';

export function soil(world, bank) { // the painted ground; bank: also how it goes down into the water
  const material = new THREE.MeshStandardMaterial({ map: world.picture, roughness: 1, userData: { own: true, painted: true } }), blur = world.blur;
  material.onBeforeCompile = (p) => { // the picture is coarse close up: ragged edges and fine grain hide it
    Object.assign(p.uniforms, lawn); p.uniforms.stones = { value: world.mats.town.map }; p.uniforms.stonesUp = { value: world.mats.town.normalMap }; p.uniforms.litter = { value: world.mats.litter.map };
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position.xz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 at; uniform sampler2D stones, stonesUp, litter; vec2 joint; float flags, paves; ${GROWN}`).replace('#include <map_fragment>', `
      vec3 a1 = texture2D(lawnNoise, at / 1.9).rgb, a2 = texture2D(lawnNoise, at / 23.).rgb; vec2 off = (a1.bg - .5) * ${blur};
      vec3 c = texture2D(map, vMapUv + off).rgb; vec2 kind = kindOf(c, at); vec4 plan = planOf(at); float rag = ragged(at);
      vec3 leaves = mix(texture2D(litter, at / 2.1).rgb, texture2D(litter, at.yx / 3.3 + .4).rgb, smoothstep(.4, .6, a2.b)), woods = mix(vec3(dot(leaves, vec3(.3, .6, .1))), leaves, .55) * (.5 + .7 * a2.g), earth = vec3(.15, .115, .075) * (.55 + .9 * a1.b);
      woods = mix(woods, vec3(.045, .06, .018) * (.6 + a1.b), smoothstep(.56, .72, texture2D(lawnNoise, at / 6.1).g) * .75); // moss
      vec3 green = lawnTone(c, at) * turfAt(at); float worn = planAt.z > 0. ? smoothstep(.09, -.02, grown(plan.r, plan, rag)) * step(.02, plan.r) : 0.; green = mix(green, earth, worn * .85 * step(plan.g, .3)); // trodden along paths
      vec3 paved; { // which stones, by the hue (ground.py gives every plot its own): red ones small and askew, sandy ones large, blue-grey is asphalt
        float hue = c.r / max(c.b, .001), tar = 1. - smoothstep(.95, 1.0, hue), red = smoothstep(1.38, 1.5, hue); joint = hue > 1.44 ? vec2(at.x + at.y, at.y - at.x) * .52 : hue > 1.27 ? at.yx * .30 : hue > 1.1 ? at * .36 : at / 1.9;
        flags = 1. - tar; vec3 s = texture2D(stones, joint).rgb; paved = c * mix(vec3(.80 + .34 * a1.b + .22 * (texture2D(lawnNoise, at * 2.3).b - .5)), s * 3., flags) * (.72 + .5 * a2.g);
        paved = mix(vec3(dot(paved, vec3(.3, .6, .1))), paved, .82) * (1. - .2 * smoothstep(.58, .85, texture2D(lawnNoise, at / 6.7).g) * (.4 + a1.g)); } // oil, tyres and wet leaves leave their marks
      paves = 1. - kind.x - kind.y; diffuseColor.rgb *= green * kind.x + woods * kind.y + paved * (1. - kind.x - kind.y);${bank ? `
      float wet = smoothstep(-.2, -.03, vDeep.x + (a1.r - .5) * .12), mud = smoothstep(-.32, -.1, vDeep.x + (a1.g - .5) * .3); // the bank: turf, then bare earth, dark where the water wets it
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, earth * .8, mud), vec3(.42, .41, .385) * (.75 + .5 * a1.r), smoothstep(.3, .7, vDeep.y)) * mix(1., .5, wet); // vDeep.y: a tank of concrete` : ''}`);
    p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 r = texture2D(stonesUp, joint).xyz * 2. - 1.; normal = normalize(normal + (viewMatrix * vec4(r.x, 0., -r.y, 0.)).xyz * .9 * flags * paves); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(1., .80 + .16 * texture2D(lawnNoise, at / 5.1).g, paves);');
    if (bank) { p.vertexShader = p.vertexShader.replace('varying vec2 at;', 'varying vec2 at; attribute vec2 deep; varying vec2 vDeep;').replace('at = position.xz;', 'at = position.xz; vDeep = deep;'); p.fragmentShader = p.fragmentShader.replace('varying vec2 at;', 'varying vec2 at; varying vec2 vDeep;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, smoothstep(-.2, -.03, vDeep.x));'); }
  };
  material.customProgramCacheKey = () => `soil${bank ? 1 : 0}${blur}`; return material;
}

export function* ground(world, anisotropy, cut) { // one square at a time; cut: the triangles that surfaces.py has cut around the carriageways
  ['grass', 'water', 'town', 'parking', 'square', 'path', 'lane', 'walk', 'zone', 'band_', 'kerb', 'setts_', 'guide', 'mended', 'line'].forEach((n, i) => Object.assign(world.mats[n], { polygonOffset: true, polygonOffsetFactor: -.25 * i - .5, polygonOffsetUnits: -4 * i - 6 })); world.mats.street.polygonOffset = false; Object.assign(world.mats.town, { polygonOffsetFactor: -.2, polygonOffsetUnits: -3 }); // which one shows where two lie together; the paving of yards reaches below the railway's ballast and must not shine through it
  const map = press(Object.assign(new THREE.Texture(world.image), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true }), { own: true }); if (map.isExternalTexture) { world.image.close(); world.image = {}; } // the picture itself is not needed again
  const wide = world.x1 - world.x0 + 2 * world.rim, blur = (1.5 / wide).toFixed(6), at2 = world.onPicture = (x, z) => [(x - world.x0 + world.rim) / wide, (z - world.z0 + world.rim) / wide]; // the picture shows a little more than the tile
  world.picture = map; world.blur = blur; const material = world.soil = soil(world);
  const { x0, z0, step, cols, rows, cm } = world.t, N = 50, open = new Set(); let last = 0; for (const v of cut) open.add(last += v); // in squares, so that what is behind you is not drawn
  const at = (i, j) => cm[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))] / 100;
  for (let J = 1; J < rows - 2; J += N) for (let I = 1; I < cols - 2; I += N) { // the outermost points only tell how the slope goes on
    const w = Math.min(N, cols - 2 - I), d = Math.min(N, rows - 2 - J), pos = [], nor = [], uv = [], index = [];
    for (let j = J; j <= J + d; j++) for (let i = I; i <= I + w; i++) {
      const dx = (at(i - 1, j) - at(i + 1, j)) / 2 / step, dz = (at(i, j - 1) - at(i, j + 1)) / 2 / step, l = Math.hypot(dx, 1, dz);
      pos.push(x0 + i * step, at(i, j) - SEA, z0 + j * step); nor.push(dx / l, 1 / l, dz / l); uv.push(...at2(x0 + i * step, z0 + j * step));
      if (i < I + w && j < J + d) { const k = (j - J) * (w + 1) + i - I; const t = ((j - 1) * (cols - 3) + i - 1) * 2; if (!open.has(t)) index.push(k, k + w + 1, k + 1); if (!open.has(t + 1)) index.push(k + 1, k + w + 1, k + w + 2); }
    }
    const m = mesh(pos, nor, null, material, index);
    m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.receiveShadow = true; world.group.add(m); yield;
  }
}

// How high each surface lies over the ground, how large its picture is, and how far it is drawn. No two of them overlap (tools/world/surfaces.py).
const TOP = .1, ROAD = -.02, LOW = .012; // sidewalks, carriageways, dropped kerbs
const SURFACE = { street: [ROAD, 8], drop: [TOP, 3.2, 'walk'], ramp: [TOP, 7, 'parking'], beside: [TOP, 7, 'parking'], stair: [.14, 1.6, 'walk'], bed: [.05, 4], band_: [TOP, 1.6], zone: [TOP, 2], square: [TOP, 2.6], walk: [TOP, 3.2], lane: [TOP, 8], drive: [TOP, 2.4, 'town'], path: [TOP, 5], parking: [TOP, 7], grass: [.04, 0], town: [TOP, 2], earth: [0, 0], line: [TOP, 1], curb_: [.105, 1], pebble: [.075, 1.1, 'loose'], basalt: [.075, 1.1, 'loose'], mulch: [.07, 1.5, 'loose'],
  hem: [TOP, 1.25, 'setts_'], bank: [TOP, 1.8, 'stone'], setts_: [TOP, 2, 'zone'], guide: [TOP + .004, .6], mend: [ROAD, 5, 'mended'], worn: [ROAD, 6, 'mended'], seam: [ROAD, 2, 'mended'] };
const OVER = { mend: .004, worn: .004, seam: .006, line: .012 }, SHADE = { pebble: [.62, .60, .56], basalt: [.30, .32, .36], mulch: [.155, .118, .088], mend: [.70, .70, .72], worn: [1.20, 1.19, 1.16], seam: [.52, .52, .53], bank: [.46, .48, .52] }; // what lies on another surface, how far above it, and what mends the asphalt
const BLOCK = 750;

export function* pieces({ n, d }) { // small polygons: corners, then triangles as numbers of corners
  let x = 0, z = 0, at = 0;
  for (let i = 0; i < n.length;) {
    let c = n[i++], t; if (c < 0) { c = -c; t = n.slice(i + 1, i + 1 + n[i] * 3); i += 1 + n[i] * 3; } else { t = []; for (let k = 2; k < c; k++) t.push(0, k - 1, k); }
    const p = []; for (let k = 0; k < c; k++) { x += d[at++]; z += d[at++]; p.push([x / 100, z / 100]); }
    for (let k = 0; k < t.length; k += 3) { const [a, b, e] = [p[t[k]], p[t[k + 1]], p[t[k + 2]]]; if ((b[1] - a[1]) * (e[0] - a[0]) < (b[0] - a[0]) * (e[1] - a[1])) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]]; } // all face up
    yield [p, t];
  }
}

export const slope = (world, x, z) => { const a = (world.lie(x - 1, z) - world.lie(x + 1, z)) / 2, b = (world.lie(x, z - 1) - world.lie(x, z + 1)) / 2, l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; };

export function areas(world, data) { for (const _ of areasBy(world, data)); } // all at once
export function* areasBy(world, data) { // a little at a time; world: a tile, or a bridge or tunnel that lies on another height (levels.js)
  const edge = world.edge = kerbLine(data.edge), near = edgeFinder(edge), floor = new Map(); // floor: the triangles of what lies lower, by square of 5 m
  world.dip = (x, z) => {
    for (const [a, b, c, la, lb, lc] of floor.get(Math.floor(x / 5) * 4096 + Math.floor(z / 5)) ?? []) {
      const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / D;
      if (u > -1e-3 && v > -1e-3 && u + v < 1.001) return u * la + v * lb + (1 - u - v) * lc - TOP;
    }
    return 0;
  };
  for (const [name, [lift, scale, look = name]] of Object.entries(SURFACE)) {
    if (!data[name]) continue; // a bridge has only some
    const blocks = new Map(), whole = data[name].d.length < 3e4;
    for (const [p, t] of pieces(data[name])) {
      const k = whole ? 0 : Math.floor(p[0][0] / BLOCK) * 4096 + Math.floor(p[0][1] / BLOCK), o = blocks.get(k) ?? blocks.set(k, { p: [], n: [], u: [], i: [] }).get(k), base = o.p.length / 3;
      const up = p.map(([x, z]) => (name in OVER ? world.dip(x, z) + TOP + OVER[name] : name === 'drop' || name === 'ramp' ? LOW + (TOP - LOW) * Math.min(1, near(x, z)) : lift));
      p.forEach(([x, z], c) => { o.p.push(x, world.lie(x, z) + up[c], z); o.n.push(...slope(world, x, z)); o.u.push(...(name === 'bank' ? [(x * .8 + z * .6) / scale, (world.lie(x, z) + (z * .8 - x * .6) * .5) / scale] : scale ? [x / scale, z / scale] : world.onPicture(x, z))); });
      for (const c of t) o.i.push(base + c);
      if (name === 'street' || name === 'drop' || name === 'ramp') for (let c = 0; c < t.length; c += 3) {
        const q = [t[c], t[c + 1], t[c + 2]], item = [...q.map((e) => p[e]), ...q.map((e) => up[e])], X = q.map((e) => p[e][0] / 5), Z = q.map((e) => p[e][1] / 5);
        for (let a = Math.floor(Math.min(...X)); a <= Math.floor(Math.max(...X)); a++) for (let b = Math.floor(Math.min(...Z)); b <= Math.floor(Math.max(...Z)); b++) { const s = a * 4096 + b, l = floor.get(s); if (l) l.push(item); else floor.set(s, [item]); }
      }
      yield;
    }
    for (const o of blocks.values()) { add(world, o, name === 'earth' || name === 'grass' ? world.soil : world.mats[look], 0, SHADE[name]); yield; }
  }
  yield* kerbs(world, edge, data.flank);
}

function add(world, o, material, far, shade) {
  const light = world.tint ?? (shade && (() => [1, 1, 1])), m = mesh(o.p, o.n, light ? Array.from({ length: o.p.length / 3 }, (_, i) => light(o.p[i * 3], o.p[i * 3 + 2]).map((v, k) => v * (shade?.[k] ?? 1))).flat() : null, material, o.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); m.receiveShadow = true; if (material === world.mats.bed) m.renderOrder = 1; world.group.add(m); // mostly below the ballast, so drawn after it
  if (far) { m.geometry.computeBoundingSphere(); m.boundingSphere = m.geometry.boundingSphere; m.userData.far = far; }
}

function kerbLine({ n, d, flip }) { // the edges of the carriageways as closed lines, the road on the left, and which stretches are dropped
  const out = [], turns = new Set(); let x = 0, z = 0, at = 0, step = 0, f = 0, low = false; for (const v of flip) turns.add(f += v);
  for (const c of n) { const p = [], l = []; for (let k = 0; k < c; k++) { x += d[at++]; z += d[at++]; p.push([x / 100, z / 100]); if (k < c - 1) { if (turns.has(step++)) low = !low; l.push(low); } } out.push({ p, low: l }); }
  return out;
}

function edgeFinder(edge) { // how far a point beside a dropped kerb is from the carriageway
  const at = new Map(), key = (x, z) => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
  for (const { p, low } of edge) low.forEach((_, i) => { const a = p[i], b = p[i + 1]; for (let x = Math.floor(Math.min(a[0], b[0]) / 4); x <= Math.max(a[0], b[0]) / 4; x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 4); z <= Math.max(a[1], b[1]) / 4; z++) { const k = x * 4096 + z, l = at.get(k); if (l) l.push([a, b]); else at.set(k, [[a, b]]); } });
  return (x, z) => {
    let best = 1; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const [a, b] of at.get(key(x + i * 4, z + j * 4)) ?? []) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); }
    return best;
  };
}

function* kerbs(world, edge, flank) { // along the carriageway: a row of setts, the face of the kerb, and its top
  const stones = new Map(), rows = new Map(), blank = () => ({ p: [], n: [], u: [], i: [] }), of = (m, x, z) => { const k = Math.floor(x / 160) * 4096 + Math.floor(z / 160); return m.get(k) ?? m.set(k, blank()).get(k); };
  const put = (o, x, y, z, n, u, v) => { o.p.push(x, y, z); o.n.push(...n); o.u.push(u, v); };
  for (const { p, low } of edge) {
    const c = low.length, open = p[0][0] !== p[c][0] || p[0][1] !== p[c][1], side = low.map((_, i) => { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l, l]; }); let run = 0, last = null;
    const row = (i, s, down, o, g) => { // the cross-section at a corner
      const a = side[open ? Math.max(0, i - 1) : (i + c - 1) % c], b = side[open ? Math.min(c - 1, i) : i % c], // an open line ends where the next tile goes on
        mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1, k = 1 / Math.max(.5, (mx * b[0] + mz * b[1]) / l), nx = mx / l * k, nz = mz / l * k, [x, z] = p[i], y = world.lie(x, z), h = down ? LOW + .003 : TOP + .006, up = slope(world, x, z);
      put(o, x, y - .08, z, [-nx / k, 0, -nz / k], run / 4, 0); put(o, x, y + h, z, [-nx / k, 0, -nz / k], run / 4, .55);
      put(o, x, y + h, z, up, run / 4, .55); put(o, x + nx * .14, y + h + (down ? .012 : 0), z + nz * .14, up, run / 4, 1);
      put(g, x - nx * .3, y + ROAD + .004, z - nz * .3, up, run / 1.1, 0); put(g, x, y + ROAD + .008, z, up, run / 1.1, .3 / 1.1);
    };
    for (let i = 0; i < c; i++) {
      const [x, z] = p[i], o = of(stones, x, z), g = of(rows, x, z); if (world.open?.(p[i], p[i + 1])) { run += side[i][2]; last = null; continue; } if (last?.o !== o || last.low !== low[i]) row(i, 0, low[i], o, g);
      run += side[i][2]; row(i + 1 === c ? c : i + 1, 1, low[i], o, g); last = { o, low: low[i] };
      const A = o.p.length / 3 - 8, G = g.p.length / 3 - 4; for (const k of [A, A + 2]) o.i.push(k, k + 4, k + 1, k + 4, k + 5, k + 1); g.i.push(G, G + 2, G + 1, G + 2, G + 3, G + 1);
    }
    yield;
  }
  let x = 0, z = 0; for (let i = 0; i < flank.length; i += 4) { // the cheeks of a dropped kerb
    const ax = (x += flank[i]) / 100, az = (z += flank[i + 1]) / 100, bx = (x += flank[i + 2]) / 100, bz = (z += flank[i + 3]) / 100, l = Math.hypot(bx - ax, bz - az); if (!l) continue;
    const o = of(stones, ax, az), n = [(bz - az) / l, 0, (ax - bx) / l], k = o.p.length / 3; for (const [X, Z, u] of [[ax, az, .02], [bx, bz, .02 + l / 4]]) { put(o, X, world.lie(X, Z) - .02, Z, n, u, 0); put(o, X, world.lie(X, Z) + TOP, Z, n, u, .5); } o.i.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
  }
  for (const o of stones.values()) { add(world, o, world.mats.kerb, 170); yield; } for (const o of rows.values()) { add(world, o, world.mats.gutter, 110); yield; }
}

export function rails(world, lines) { for (const _ of railsBy(world, lines)); } // all at once
export function* railsBy(world, lines) { // a little at a time; the tracks beside the S-Bahn's own: sidings and the freight line, each as x, z, x, z ... They follow the ground, and lie in the carriageway where a street crosses
  const tracks = new Tracks(world), LIFT = .36, STEP = 1.6, RAMP = 4.5, tile = Object.hasOwn(world, 'decks');
  for (const l of lines) {
    const pts = []; let s = 0;
    for (let i = 0; i + 3 < l.length; i += 2) { const [ax, az, bx, bz] = l.slice(i, i + 4), d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(d / STEP)); for (let k = i ? 1 : 0; k <= n; k++) pts.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, s: s + d * k / n }); s += d; }
    if (s < 3) continue; const last = pts.length - 1, wide = (i, r) => Math.min(r, i, last - i);
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(last, i + 2)]; p.h = Math.atan2(b.x - a.x, b.z - a.z); const u = Math.cos(p.h), v = -Math.sin(p.h); p.sunk = world.dip?.(p.x, p.z) ?? 0; p.lie = Math.max(...[-1.4, 0, 1.4].map((o) => world.lie(p.x + u * o, p.z + v * o))); });
    let far = 1e9; const near = pts.map((p) => (far = p.sunk < 0 ? 0 : far + STEP)); far = 1e9; for (let i = last; i >= 0; i--) near[i] = Math.min(near[i], far = pts[i].sunk < 0 ? 0 : far + STEP); // how far the next street is
    const y = pts.map((p, i) => { if (p.sunk < 0) return world.lie(p.x, p.z) + p.sunk + TOP + .012; const r = wide(i, Math.min(5, Math.floor(near[i] / STEP))); let sum = 0; for (let k = i - r; k <= i + r; k++) sum += pts[k].lie; return sum / (2 * r + 1) + .1 + (LIFT - .1) * Math.min(1, near[i] / RAMP); });
    const flush = []; pts.forEach((p, i) => { p.y = y[i]; if (p.sunk < 0) { if (!i || pts[i - 1].sunk >= 0) flush.push(Math.max(0, p.s - STEP / 2)); if (i === last || pts[i + 1].sunk >= 0) flush.push(p.s + STEP / 2); } });
    const ends = [0, last].map((i) => !tile || (Math.min(pts[i].x - world.x0, world.x1 - pts[i].x, pts[i].z - world.z0, world.z1 - pts[i].z) > .6)); // elsewhere the next tile goes on
    tracks.add(pts, { flush, lie: (x, z) => world.lie(x, z), deep: .3, use: 0, ends });
    if (tile) for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (a.sunk < 0 || b.sunk < 0) continue; const e = (p, o) => [p.x - Math.cos(p.h) * o, p.y - BED, p.z + Math.sin(p.h) * o]; world.deck([e(a, -1.6), e(b, -1.6), e(b, 1.6), e(a, 1.6)]); }
    yield;
  }
  tracks.draw(world.group);
}
