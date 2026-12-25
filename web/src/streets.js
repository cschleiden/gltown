// Everything flat: the ground itself, lawns, paving, water, streets, paths and rails.
import * as THREE from 'three';
import { mesh, SEA } from './pieces.js';

export function ground(world, anisotropy, cut) { // cut: the triangles that surfaces.py has cut around the carriageways
  ['grass', 'water', 'town', 'parking', 'square', 'bed', 'path', 'lane', 'walk', 'zone', 'band_', 'kerb', 'line', 'steel'].forEach((n, i) => Object.assign(world.mats[n], { polygonOffset: true, polygonOffsetFactor: -.25 * i - .5, polygonOffsetUnits: -4 * i - 6 })); world.mats.street.polygonOffset = false; // which one shows where two lie together
  const c = document.createElement('canvas'); c.width = world.image.width; c.height = world.image.height;
  c.getContext('2d').drawImage(world.image, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const material = world.soil = new THREE.MeshStandardMaterial({ map, roughness: 1 }), noise = world.mats.noise;
  material.onBeforeCompile = (p) => { // the picture is coarse close up: ragged edges and fine grain hide it
    p.uniforms.grain = { value: noise }; p.uniforms.lawn = { value: world.mats.grass.map }; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position.xz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 at; uniform sampler2D grain, lawn;').replace('#include <map_fragment>', `vec3 g1 = texture2D(grain, at / 5.).rgb, g2 = texture2D(grain, at / 61.).rgb; vec2 off = (texture2D(grain, at / 2.3).rg - texture2D(grain, at.yx / 3.1).rg) * vec2(${(2.4 / 3000).toFixed(6)}, ${(2.4 / 2300).toFixed(6)});
      diffuseColor *= texture2D(map, vMapUv + off); float green = smoothstep(1.02, 1.12, diffuseColor.g / diffuseColor.r); vec3 blades = texture2D(lawn, at / 3.7).rgb * 4.6; diffuseColor.rgb *= mix(.62 + .3 * g1, blades * vec3(.98, .72, 1.9) , green * .75) * (.72 + .36 * g2);`);
  };
  const { x0, z0, step, cols, rows, cm } = world.t, N = 50, open = new Set(); let last = 0; for (const v of cut) open.add(last += v); // in squares, so that what is behind you is not drawn
  const at = (i, j) => cm[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))] / 100;
  for (let J = 0; J < rows - 1; J += N) for (let I = 0; I < cols - 1; I += N) {
    const w = Math.min(N, cols - 1 - I), d = Math.min(N, rows - 1 - J), pos = [], nor = [], uv = [], index = [];
    for (let j = J; j <= J + d; j++) for (let i = I; i <= I + w; i++) {
      const dx = (at(i - 1, j) - at(i + 1, j)) / 2 / step, dz = (at(i, j - 1) - at(i, j + 1)) / 2 / step, l = Math.hypot(dx, 1, dz);
      pos.push(x0 + i * step, at(i, j) - SEA, z0 + j * step); nor.push(dx / l, 1 / l, dz / l); uv.push(i / (cols - 1), 1 - j / (rows - 1));
      if (i < I + w && j < J + d) { const k = (j - J) * (w + 1) + i - I; const t = (j * (cols - 1) + i) * 2; if (!open.has(t)) index.push(k, k + w + 1, k + 1); if (!open.has(t + 1)) index.push(k + 1, k + w + 1, k + w + 2); }
    }
    const m = mesh(pos, nor, null, material, index);
    m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.receiveShadow = true; world.group.add(m);
  }
  world.picture = c;
}

// How high each surface lies over the ground, how large its picture is, and how far it is drawn. No two of them overlap (tools/world/surfaces.py).
const TOP = .1, ROAD = -.02, LOW = .012; // sidewalks, carriageways, dropped kerbs
const SURFACE = { street: [ROAD, 8], drop: [TOP, 3.2, 'walk'], stair: [.14, 1.6, 'walk'], bed: [.08, 4], band_: [TOP, 1.6], zone: [TOP, 2], square: [TOP, 2.6], walk: [TOP, 3.2], lane: [TOP, 8], drive: [TOP, 2.4, 'town'], path: [TOP, 5], parking: [TOP, 7], water: [.05, 1], grass: [.04, 7], town: [TOP, 2], earth: [0, 0] };
const BLOCK = 750;

function* pieces({ n, d }) { // small polygons: corners, then triangles as numbers of corners
  let x = 0, z = 0, at = 0;
  for (let i = 0; i < n.length;) {
    let c = n[i++], t; if (c < 0) { c = -c; t = n.slice(i + 1, i + 1 + n[i] * 3); i += 1 + n[i] * 3; } else { t = []; for (let k = 2; k < c; k++) t.push(0, k - 1, k); }
    const p = []; for (let k = 0; k < c; k++) { x += d[at++]; z += d[at++]; p.push([x / 100, z / 100]); }
    for (let k = 0; k < t.length; k += 3) { const [a, b, e] = [p[t[k]], p[t[k + 1]], p[t[k + 2]]]; if ((b[1] - a[1]) * (e[0] - a[0]) < (b[0] - a[0]) * (e[1] - a[1])) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]]; } // all face up
    yield [p, t];
  }
}

const slope = (world, x, z) => { const a = (world.lie(x - 2.5, z) - world.lie(x + 2.5, z)) / 5, b = (world.lie(x, z - 2.5) - world.lie(x, z + 2.5)) / 5, l = Math.hypot(a, 1, b); return [a / l, 1 / l, b / l]; };

export function areas(world, data) {
  const { x0, z0, step, cols, rows } = world.t, edge = kerbLine(data.edge), near = edgeFinder(edge), floor = new Map(); // floor: the triangles of what lies lower, by square of 5 m
  world.dip = (x, z) => {
    for (const [a, b, c, la, lb, lc] of floor.get(Math.floor(x / 5) * 4096 + Math.floor(z / 5)) ?? []) {
      const D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / D;
      if (u > -1e-3 && v > -1e-3 && u + v < 1.001) return u * la + v * lb + (1 - u - v) * lc - TOP;
    }
    return 0;
  };
  for (const [name, [lift, scale, look = name]] of Object.entries(SURFACE)) {
    const blocks = new Map(), whole = data[name].d.length < 3e4;
    for (const [p, t] of pieces(data[name])) {
      const k = whole ? 0 : Math.floor(p[0][0] / BLOCK) * 4096 + Math.floor(p[0][1] / BLOCK), o = blocks.get(k) ?? blocks.set(k, { p: [], n: [], u: [], i: [] }).get(k), base = o.p.length / 3;
      const up = p.map(([x, z]) => (name === 'drop' ? LOW + (TOP - LOW) * Math.min(1, near(x, z)) : lift));
      p.forEach(([x, z], c) => { o.p.push(x, world.lie(x, z) + up[c], z); o.n.push(...slope(world, x, z)); o.u.push(...(scale ? [x / scale, z / scale] : [(x - x0) / step / (cols - 1), 1 - (z - z0) / step / (rows - 1)])); });
      for (const c of t) o.i.push(base + c);
      if (name === 'street' || name === 'drop') for (let c = 0; c < t.length; c += 3) {
        const q = [t[c], t[c + 1], t[c + 2]], item = [...q.map((e) => p[e]), ...q.map((e) => up[e])], X = q.map((e) => p[e][0] / 5), Z = q.map((e) => p[e][1] / 5);
        for (let a = Math.floor(Math.min(...X)); a <= Math.floor(Math.max(...X)); a++) for (let b = Math.floor(Math.min(...Z)); b <= Math.floor(Math.max(...Z)); b++) { const s = a * 4096 + b, l = floor.get(s); if (l) l.push(item); else floor.set(s, [item]); }
      }
    }
    for (const o of blocks.values()) add(world, o, name === 'earth' ? world.soil : world.mats[look]);
  }
  kerbs(world, edge, data.flank);
}

function add(world, o, material, far) {
  const m = mesh(o.p, o.n, null, material, o.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); m.receiveShadow = true; world.group.add(m);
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

function kerbs(world, edge, flank) { // along the carriageway: a row of setts, the face of the kerb, and its top
  const stones = new Map(), rows = new Map(), blank = () => ({ p: [], n: [], u: [], i: [] }), of = (m, x, z) => { const k = Math.floor(x / 160) * 4096 + Math.floor(z / 160); return m.get(k) ?? m.set(k, blank()).get(k); };
  const put = (o, x, y, z, n, u, v) => { o.p.push(x, y, z); o.n.push(...n); o.u.push(u, v); };
  for (const { p, low } of edge) {
    const c = low.length, side = low.map((_, i) => { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l, l]; }); let run = 0, last = null;
    const row = (i, s, down, o, g) => { // the cross-section at a corner
      const a = side[(i + c - 1) % c], b = side[i % c], mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1, k = 1 / Math.max(.5, (mx * b[0] + mz * b[1]) / l), nx = mx / l * k, nz = mz / l * k, [x, z] = p[i], y = world.lie(x, z), h = down ? LOW + .003 : TOP + .006, up = slope(world, x, z);
      put(o, x, y - .08, z, [-nx / k, 0, -nz / k], run / 4, 0); put(o, x, y + h, z, [-nx / k, 0, -nz / k], run / 4, .55);
      put(o, x, y + h, z, up, run / 4, .55); put(o, x + nx * .14, y + h + (down ? .012 : 0), z + nz * .14, up, run / 4, 1);
      put(g, x - nx * .3, y + ROAD + .004, z - nz * .3, up, run / 1.1, 0); put(g, x, y + ROAD + .008, z, up, run / 1.1, .3 / 1.1);
    };
    for (let i = 0; i < c; i++) {
      const [x, z] = p[i], o = of(stones, x, z), g = of(rows, x, z); if (last?.o !== o || last.low !== low[i]) row(i, 0, low[i], o, g);
      run += side[i][2]; row(i + 1 === c ? c : i + 1, 1, low[i], o, g); last = { o, low: low[i] };
      const A = o.p.length / 3 - 8, G = g.p.length / 3 - 4; for (const k of [A, A + 2]) o.i.push(k, k + 4, k + 1, k + 4, k + 5, k + 1); g.i.push(G, G + 2, G + 1, G + 2, G + 3, G + 1);
    }
  }
  let x = 0, z = 0; for (let i = 0; i < flank.length; i += 4) { // the cheeks of a dropped kerb
    const ax = (x += flank[i]) / 100, az = (z += flank[i + 1]) / 100, bx = (x += flank[i + 2]) / 100, bz = (z += flank[i + 3]) / 100, l = Math.hypot(bx - ax, bz - az); if (!l) continue;
    const o = of(stones, ax, az), n = [(bz - az) / l, 0, (ax - bx) / l], k = o.p.length / 3; for (const [X, Z, u] of [[ax, az, .02], [bx, bz, .02 + l / 4]]) { put(o, X, world.lie(X, Z) - .02, Z, n, u, 0); put(o, X, world.lie(X, Z) + TOP, Z, n, u, .5); } o.i.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
  }
  for (const o of stones.values()) add(world, o, world.mats.kerb, 170); for (const o of rows.values()) add(world, o, world.mats.gutter, 110);
}

function ribbon(world, o, pts, width, lift, square) {
  const up = typeof lift === 'function' ? lift : () => lift; // a strip laid on the ground, cut fine enough to follow it
  const cut = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5));
    for (let k = i ? 1 : 0; k <= n; k++) cut.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  const base = o.p.length / 3, last = cut.length - 1, across = width > 7 ? 5 : width > 4 ? 3 : 2;
  cut.forEach(([x, z], i) => {
    const a = cut[Math.max(0, i - 1)], b = cut[Math.min(last, i + 1)]; let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const e = Math.hypot(b[0] - x, b[1] - z) || 1, wide = i && i < last ? Math.min(1.5, 1 / Math.max(.1, Math.abs(((b[0] - x) * nz - (b[1] - z) * nx) / e))) : 1; // full width round a bend
    for (let s = 0; s < across; s++) { const w = (s / (across - 1) - .5) * width * wide, X = x + nx * w, Z = z + nz * w; o.p.push(X, world.height(X, Z) + up(X, Z), Z); }
    if (i < last) for (let s = 0; s < across - 1; s++) { const k = base + i * across + s; o.i.push(k, k + 1, k + across, k + 1, k + across + 1, k + across); }
  });
  for (const [x, z] of square ? [] : [cut[0], cut[last]]) { // round ends close the gaps at crossings
    const k = o.p.length / 3, N = 10; o.p.push(x, world.height(x, z) + up(x, z), z);
    for (let s = 0; s < N; s++) { const a = s / N * Math.PI * 2, X = x + Math.cos(a) * width / 2, Z = z + Math.sin(a) * width / 2; o.p.push(X, world.height(X, Z) + up(X, Z), Z); o.i.push(k, k + 1 + (s + 1) % N, k + 1 + s); }
  }
}

function meeting(world, x, z, dx, dz) { // is this where another street comes in
  let yes = false;
  world.streets.near(x, z, 8, (s) => { const ex = s.bx - s.ax, ez = s.bz - s.az, l = Math.hypot(ex, ez) || 1; if (yes || s.kind !== 0 || s.w < 5 || Math.abs(ex * dx + ez * dz) / l > .9) return; const t = Math.min(1, Math.max(0, ((x - s.ax) * ex + (z - s.az) * ez) / l / l)); yes = Math.hypot(x - s.ax - ex * t, z - s.az - ez * t) < s.w / 2 + 2.5; });
  return yes;
}

function dashes(world, o, pts) { // the broken line down the middle of a main road
  let run = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), at = (d) => [ax + (bx - ax) * d / l, az + (bz - az) * d / l];
    for (let d = -run; d < l; d += 9) { const a = Math.max(0, d), b = Math.min(l, d + 3.5); if (b - a > .4 && !meeting(world, ...at((a + b) / 2), (bx - ax) / l, (bz - az) / l)) ribbon(world, o, [...at(a), ...at(b)], .16, TOP + .012, true); }
    run = (run + l) % 9;
  }
}

export function roads(world, { roads: list, rails }) {
  const steel = { p: [], i: [] }, paint = { p: [], i: [] };
  world.names = new Map();
  for (const r of list) {
    const [q, w, kind, name] = r, pts = q.map((v) => v / 10);
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = { ax: pts[i], az: pts[i + 1], bx: pts[i + 2], bz: pts[i + 3], w, kind, name };
      world.streets.add(s.ax, s.az, s.bx, s.bz, s);
      if (name) { const l = world.names.get(name) ?? []; l.push(s); world.names.set(name, l); }
    }
  }
  for (const [q, w, kind] of list) if (kind === 0 && w > 6.5) dashes(world, paint, q.map((v) => v / 10));
  for (const q of rails) {
    const pts = q.map((v) => v / 10);
    for (const off of [-.72, .72]) {
      const o = []; for (let i = 0; i < pts.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2), dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], l = Math.hypot(dx, dz) || 1; o.push(pts[i] - dz / l * off, pts[i + 1] + dx / l * off); }
      ribbon(world, steel, o, .16, (x, z) => (world.dip(x, z) < 0 ? TOP + .01 : .2));
    }
  }
  for (const [o, name, scale] of [[steel, 'steel', 1], [paint, 'line', 1]]) {
    const n = [], u = []; for (let i = 0; i < o.p.length; i += 3) { n.push(0, 1, 0); u.push(o.p[i] / scale, o.p[i + 2] / scale); }
    const m = mesh(o.p, n, null, world.mats[name], o.i); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); m.receiveShadow = true; world.group.add(m);
  }
}
