// Trees: every species grows from a few numbers into trunk, branches, twigs and leaves. Close ones are drawn in full, those further off with fewer and larger twigs, and the rest as a picture.
import * as THREE from 'three';
import { Hash } from './tile.js';
import { shadeOf } from './wind.js';
import { fine } from './settings.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TURN = 2.39996, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const chance = (s) => () => (s = s * 16807 % 2147483647) / 2147483647;

// Crown outlines: how wide (0 to 1) at a height between the crown's foot (0) and top (1).
const round = (low) => (t) => Math.sqrt(Math.max(0, t < low ? 1 - ((low - t) / (low + .12)) ** 2 : 1 - ((t - low) / (1.02 - low)) ** 2)), cone = (t) => Math.max(.03, (1 - t) ** .85 * Math.min(1, .75 + t * 3)), tall = (t) => Math.sin(Math.PI * clamp(t * .86 + .13, 0, 1)) ** .8;

// One line per square of trees/leaves.webp, in its order. wide: crown radius to height; clear: bare trunk, share of the height; clumps: how many clumps of leaves a full-grown crown has, clump: their radius to the crown's, flat: how flat they are, leaves: twigs in each; rise: how steeply branches grow; leader: how far up the trunk goes; card: size of a twig in metres on a tree of 17 m.
const SPECIES = [
  { name: 'linden', wide: [.2, .34], clear: .17, crown: round(.36), clumps: 46, card: 1.1, bark: '#8a8176' },
  { name: 'maple', wide: [.22, .38], clear: .19, crown: round(.45), clumps: 42, card: 1.15, bark: '#938b80' },
  { name: 'oak', wide: [.26, .44], clear: .2, crown: round(.5), clumps: 38, clump: .3, flat: .65, rise: .35, card: 1.1, bark: '#7c7265', crooked: 1.9 },
  { name: 'beech', wide: [.2, .36], clear: .22, crown: round(.46), clumps: 46, flat: .6, card: 1.1, bark: '#a5a39b', smooth: true },
  { name: 'birch', wide: [.15, .25], clear: .22, crown: tall, clumps: 34, leaves: 26, rise: 1, leader: .92, card: .95, bark: '#f4f1ea', white: true, hang: .6, thin: .7 },
  { name: 'ash', wide: [.18, .32], clear: .26, crown: round(.55), clumps: 34, clump: .34, rise: 1, card: 1.25, bark: '#8f8a7c' },
  { name: 'chestnut', wide: [.24, .38], clear: .16, crown: round(.4), clumps: 40, clump: .36, card: 1.2, bark: '#83786c' },
  { name: 'willow', wide: [.32, .5], clear: .2, crown: round(.6), clumps: 34, leaves: 16, rise: .8, card: 1.25, bark: '#7f7565', weep: 4 },
  { name: 'spruce', wide: [.12, .2], clear: .06, crown: cone, conifer: true, card: 1.7, bark: '#75594a' },
  { name: 'pine', wide: [.15, .27], clear: .48, crown: round(.5), clumps: 17, clump: .36, leaves: 40, flat: .5, rise: .3, leader: .85, card: 1.15, bark: '#a8755a', crooked: 1.5 },
  { name: 'fruit', wide: [.36, .52], clear: .24, crown: round(.45), clumps: 30, rise: .5, card: 1.1, bark: '#857b70', crooked: 1.6 },
  { name: 'shrub', wide: [.36, .55], clear: .02, crown: round(.4), clumps: 46, clump: .34, leaves: 30, rise: 1, card: 1.3, bark: '#8b7f70', stems: true },
];
const SIZES = [[7.5, 1], [17, 2], [17, 3]]; // each species is grown young once and full-grown twice

function grow(s, H, seed) { // returns wood: [points, first and last radius, level], twigs: [foot, direction, size, facing]
  const r = chance(seed), mid = (s.wide[0] + s.wide[1]) / 2, R = H * mid, foot = H * s.clear, span = H - foot, wood = [], twigs = [], big = H / 17, card = s.card * (.35 + .65 * big), dir = (a, e) => V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  const girth = H * .0165 * (s.thin ?? 1);
  const path = (a, d, l, n, lift, wild) => { const p = [a.clone()], way = d.clone(); for (let i = 0; i < n; i++) { way.y += lift / n; way.add(V(r() - .5, (r() - .5) * .6, r() - .5).multiplyScalar(wild * .55)).normalize(); p.push(p[i].clone().addScaledVector(way, l / n)); } return p; };
  const at = (p, f) => { const k = Math.min(p.length - 1.001, f * (p.length - 1)), i = Math.floor(k); return [p[i].clone().lerp(p[i + 1], k - i), p[i + 1].clone().sub(p[i]).normalize()]; };
  const wild = .22 * (s.crooked ?? 1);
  if (s.conifer) {
    const trunk = path(V(), UP, H * .99, 10, 0, .02); wood.push([trunk, girth, .02, 0]);
    const rows = Math.round(12 + 12 * big);
    for (let i = 0; i < rows; i++) for (let j = 0, n = 7; j < n; j++) {
      const t = (i + (j / n) * .8) / rows, [p] = at(trunk, s.clear + (.985 - s.clear) * t ** .92), l = R * s.crown(t) * (.8 + r() * .35) * 1.1, a = i * 1.3 + j * TAU / n + (r() - .5) * .4, b = path(p, dir(a, lerp(-.28, .5, t)), l, 4, .35, .06); if (l > .6) wood.push([b, girth * .16 * (1 - t) + .008, .005, 1]);
      const size = Math.max(.7, card), m = Math.max(1, Math.ceil(l / (size * .55)));
      for (let k = 0; k < m; k++) { const [q, d] = at(b, m === 1 ? 0 : k / m * .85); twigs.push([q, d, Math.min(size * (1.08 - .25 * k / m), Math.max(.5, l * 1.15)), .5 + ((j + k) % 2 ? .34 : -.34), true]); }
    }
    twigs.push([V(0, H * .95, 0), UP.clone(), H * .07, .3, true], [V(0, H * .95, 0), UP.clone(), H * .07, .8, true]);
    return { wood, twigs, R, H, foot };
  }
  // Leaves sit in clumps that fill an uneven outline; the wood then grows to them, each clump from the nearest branch, and is as thick as what it carries.
  const soft = [r(), r(), r(), r()].map((v) => v * TAU), shift = V(Math.cos(soft[3]), 0, Math.sin(soft[3])).multiplyScalar(R * .07), size = (s.clump ?? .33) * R, hearts = [];
  const edge = (a, t) => s.crown(clamp(t, 0, 1)) * (1 + .11 * Math.sin(2 * a + soft[0] + 3 * t) + .08 * Math.sin(3 * a + soft[1] - 6 * t) + .06 * Math.sin(5 * a + soft[2] + 9 * t));
  for (let i = 0, n = Math.round((s.clumps ?? 40) * (.45 + .55 * big)); i < n; i++) {
    let best, far = -1; for (let j = 0; j < 14; j++) {
      const a = r() * TAU, t = .04 + r() * .94, w = edge(a, t); if (r() > w + .15) continue;
      const k = Math.max(0, w * R - size * .55) * Math.sqrt(lerp(.12, 1, r())), c = V(Math.cos(a) * k, foot + size * .35 + (span - size * .95) * t, Math.sin(a) * k).addScaledVector(shift, t), d = hearts.reduce((m, o) => Math.min(m, o.distanceToSquared(c)), 1e9); if (d > far) { far = d; best = c; }
    }
    if (best) hearts.push(best);
  }
  const trunk = path(V(), UP, H * (s.stems ? .12 : s.leader ?? .74), 9, 0, .07 * (s.crooked ?? 1)), nodes = trunk.map((p, i) => ({ p, from: i - 1, way: UP, load: 0, long: 0 })).filter((q) => s.stems || q.p.y > foot * .8), low = trunk.length - nodes.length, limbs = [];
  nodes.forEach((q, i) => { q.from = i - 1; });
  for (const c of hearts.sort((a, b) => Math.hypot(a.x, a.z) + a.y * .3 - Math.hypot(b.x, b.z) - b.y * .3)) {
    let from = 0, least = 1e9; nodes.forEach((q, i) => { const across = Math.hypot(q.p.x - c.x, q.p.z - c.z), cost = q.p.distanceTo(c) + 1.3 * Math.max(0, q.p.y + across * (s.rise ?? .7) * .6 - c.y) + .22 * q.long; if (cost < least) { least = cost; from = i; } });
    const q = nodes[from], l = q.p.distanceTo(c), way = c.clone().sub(q.p).normalize(), bend = q.p.clone().addScaledVector(q.way, l * .28).addScaledVector(way, l * .25).add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(l * wild)), pts = [];
    for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push(V().addScaledVector(q.p, (1 - t) ** 2).addScaledVector(bend, 2 * t * (1 - t)).addScaledVector(c, t * t)); }
    let last = from; const mine = []; for (let i = 1; i <= 4; i++) { nodes.push({ p: pts[i], from: last, way: pts[i].clone().sub(pts[i - 1]).normalize(), load: 0, long: q.long + l * i / 4 }); last = nodes.length - 1; mine.push(last); }
    for (let i = last; i >= 0; i = nodes[i].from) nodes[i].load++;
    limbs.push([pts, from, mine, c]);
  }
  const all = hearts.length + 1, thick = (load) => girth * .82 * Math.sqrt((load + .15) / all);
  if (!s.stems) wood.push([trunk, girth, girth * .16, 0]);
  for (const [pts, from, mine, c] of limbs) {
    const first = Math.min(thick(nodes[mine[0]].load), from < 9 - low ? girth * .62 : 9); wood.push([pts, Math.max(.014, first * (s.stems ? .8 : 1)), Math.max(.007, thick(1) * .4), 1]);
    const out = V(c.x, (c.y - foot - span * .3) * .7, c.z).normalize(), tone = .9 + r() * .2, n = Math.round((s.leaves ?? 34) * (.55 + .45 * big));
    for (let k = 0; k < n; k++) {
      const z = 1 - 2 * (k + .5) / n, a = k * TURN + soft[0], u = V(Math.cos(a) * Math.sqrt(1 - z * z), z, Math.sin(a) * Math.sqrt(1 - z * z)).addScaledVector(out, .45).addScaledVector(UP, .2).normalize(), depth = s.flat ? V(1, s.flat, 1) : V(1, .8, 1);
      const p = c.clone().addScaledVector(u.clone().multiply(depth), size * (.12 + .62 * Math.sqrt(r()))), d = u.clone().multiplyScalar(.8).add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.5)); d.y -= (s.hang ?? .18) * 1.3;
      if (k % 9 === 0) wood.push([[c, c.clone().lerp(p, .5).addScaledVector(UP, size * .06), p], thick(1) * .4, .006, 2]);
      twigs.push([p, d.normalize(), card * (.8 + r() * .4), r(), false, c, tone]);
    }
    if (s.weep && Math.hypot(c.x, c.z) > R * .3) for (let j = 0; j < s.weep; j++) { const a = r() * TAU, w = size * (.2 + r()), u = c.clone().add(V(Math.cos(a) * w, 0, Math.sin(a) * w)), swing = V(u.x, 0, u.z).normalize().multiplyScalar(.12), end = H * (.06 + .5 * r() ** 2); for (let k = 0; k < 14 && u.y > end; k++) { const z = swing.clone().add(V((r() - .5) * .2, -1, (r() - .5) * .2)).normalize(); twigs.push([u.clone(), z, card * 1.05, r(), false, c, tone]); u.addScaledVector(z, card * .7); } }
  }
  return { wood, twigs, R, H, foot, size };
}

// How much of the sky each twig sees through the leaves around it, 0 to 1: leaves are counted in boxes, and looked through in some directions.
const LOOK = Array.from({ length: 16 }, (_, i) => { const y = 1 - (i + .5) / 16 * 1.25, a = i * TURN, w = Math.sqrt(1 - y * y); return [Math.cos(a) * w, y, Math.sin(a) * w, y > 0 ? .5 + y : .25]; });
function skyseen({ twigs, R, H }) {
  const n = 16, box = Math.max(R * 1.35 * 2, H * 1.05) / n, full = new Float32Array(n ** 3), at = (x, y, z) => { const i = Math.floor(x / box + n / 2), j = Math.floor(y / box), k = Math.floor(z / box + n / 2); return i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n ? -1 : (k * n + j) * n + i; };
  const middle = twigs.map(([p, d, l]) => { const q = p.clone().addScaledVector(d, l * .5), i = at(q.x, q.y, q.z); if (i >= 0) full[i] += l * l * .22 / box ** 2; return q; }), sum = LOOK.reduce((v, d) => v + d[3], 0); // .22: how much of a card is leaves, seen from any side
  return middle.map((q) => { let seen = 0; for (const [x, y, z, w] of LOOK) { let thick = 0; for (let k = 1; k < 9; k++) { const i = at(q.x + x * box * k, q.y + y * box * k, q.z + z * box * k); if (i < 0) break; thick += full[i]; } seen += w * Math.exp(-thick); } return seen / sum; });
}

// Corners take 24 bytes instead of 44: directions and colours in one byte each, places in the picture in two.
const packed = (a, n, m, T, top) => { const out = new T(a.length / n * m).fill(top); for (let i = 0; i < a.length; i++) out[Math.floor(i / n) * m + i % n] = Math.round(clamp(a[i], -1, 1) * top); return new THREE.BufferAttribute(out, m, true); };
const geometry = ({ pos, nor, uv, col, index }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', packed(nor, 3, 4, Int8Array, 127)); g.setAttribute('uv', uv.some((v) => Math.abs(v) > 1) ? new THREE.Float32BufferAttribute(uv, 2) : packed(uv, 2, 2, Uint16Array, 65535)); g.setAttribute('color', packed(col, 3, 4, Uint8Array, 255)); g.setIndex(index); return g; }, empty = () => ({ pos: [], nor: [], uv: [], col: [], index: [] });

function woodwork(s, tree, sides) { // sides: how many edges a trunk, a branch and a twig get; 0 leaves them out
  const o = empty(), c = new THREE.Color(s.bark).multiplyScalar(s.white ? 1 : 2.1), dark = new THREE.Color(s.white ? '#6e6258' : '#6f6557');
  for (const [p, r0, r1, level] of tree.wood) {
    const n = sides[level]; if (!n) continue; let along = 0; const base = o.pos.length / 3, step = level === 0 ? 1 : level === 2 || sides[1] < 4 ? 3 : 1, pts = p.filter((_, i) => i % step === 0 || i === p.length - 1).flatMap((q, i, l) => (level === 0 && n > 5 && i === 0 ? [q, q.clone().lerp(l[1], .22)] : [q])), side = V(), other = V(), turns = Math.max(1, Math.round(r0 * TAU / (s.white ? .5 : .7)));
    pts.forEach((q, i) => {
      const d = (pts[i + 1] ?? q).clone().sub(pts[Math.max(0, i - (i === pts.length - 1 ? 1 : 0))]).normalize(), f = pts.length > p.length ? Math.max(0, i - (i === 1 ? .78 : 1)) / (p.length - 1) : i / (pts.length - 1); if (i) along += q.distanceTo(pts[i - 1]);
      side.set(1, 0, .01).addScaledVector(d, -d.x).normalize(); if (level && Math.abs(d.x) > .9) side.set(0, 0, 1).addScaledVector(d, -d.z).normalize(); other.crossVectors(d, side);
      for (let k = 0; k <= n; k++) {
        const a = k / n * TAU, flare = level === 0 && i === 0 ? 1.32 + .2 * Math.sin(a * 3 + 1) : 1, w = lerp(r0, r1, level === 0 ? f ** .85 : f) * flare, x = side.x * Math.cos(a) + other.x * Math.sin(a), y = side.y * Math.cos(a) + other.y * Math.sin(a), z = side.z * Math.cos(a) + other.z * Math.sin(a);
        o.pos.push(q.x + x * w, q.y + y * w - (level === 0 && i === 0 ? .25 : 0), q.z + z * w); o.nor.push(x, y, z); o.uv.push(k / n * turns, along / (s.white ? 1.1 : .8));
        const m = level === 0 ? f * .6 : level === 1 ? .35 + f * .5 : .9, shade = level === 0 && f < .12 ? .75 + f * 2 : 1 - .3 * m; o.col.push(lerp(c.r, dark.r, m) * shade, lerp(c.g, dark.g, m) * shade, lerp(c.b, dark.b, m) * shade);
        if (i && k) { const v = base + i * (n + 1) + k, u = v - n - 1; o.index.push(u - 1, u, v - 1, v - 1, u, v); }
      }
    });
  }
  return geometry(o);
}

function foliage(square, tree, every, larger, folded) { // twigs as cards, darker where the crown hides the sky, and lit as clumps on one round body
  const o = empty(), x = V(), n = V(), p = V(), q = V(), c = V(), { R, H, foot, size: clump } = tree, u0 = square % 4 / 4, v0 = 1 - Math.floor(square / 4) / 3, heart = foot + (H - foot) * .35, sky = tree.sky ??= skyseen(tree);
  tree.twigs.forEach(([at, d, size, turn, flat, middle, tone = 1], i) => {
    if (i % every) return; const l = size * larger, w = l * .5;
    if (flat) { x.crossVectors(d, UP); if (x.lengthSq() < .05) x.set(1, 0, 0); x.normalize().applyAxisAngle(d, (turn - .5) * 1.7); } else { x.set(Math.sin(turn * 40), Math.cos(turn * 91) * .8, Math.cos(turn * 40)).addScaledVector(d, -x.dot(d)); if (x.lengthSq() < .02) x.crossVectors(d, V(1, 0, .3)); x.normalize(); }
    n.crossVectors(x, d).normalize(); const base = o.pos.length / 3;
    for (const v of [0, 1]) for (const u of folded ? [-1, 0, 1] : [-1, 1]) {
      p.copy(at).addScaledVector(d, l * (v - .04)).addScaledVector(x, u * w); if (folded) p.addScaledVector(n, (u ? .16 : -.1) * l * (.6 + .4 * v)); o.pos.push(p.x, p.y, p.z);
      const light = clamp(.4 + .75 * sky[i] ** .8, flat ? .55 : 0, 1) * (.86 + .14 * v) * tone; q.set(p.x / R, (p.y - heart) / (H - foot) * 1.7, p.z / R); if (q.lengthSq() < .01) q.y += .1; q.normalize();
      if (middle) q.multiplyScalar(.7).addScaledVector(c.copy(p).sub(middle).divideScalar(clump), .75); q.addScaledVector(n, n.dot(q) > 0 ? .4 : -.4); q.y += .3; q.normalize(); o.nor.push(q.x, q.y, q.z); o.uv.push(u0 + (.5 + u * .497) / 4, v0 - (1 - v * .994 - .003) / 3); o.col.push(light * (tone * .5 + .5), light, light * .96);
    }
    o.index.push(...(folded ? [0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5] : [0, 1, 2, 2, 1, 3]).map((k) => base + k));
  });
  return geometry(o);
}

export function trees(world, mats, most) { // the trees of the squares that are loaded (world.js); those of a tile are set down again when its real ground is there
  const { tiles, tile } = world.city, count = Object.entries(tiles).map(([k, t]) => [...k.split('_').map(Number), t.planted]), reach = (world.FAR + tile * 2) / tile; // on a phone some are left out, evenly, so many that the rest fits wherever you are
  const share = Math.min(1, most / Math.max(1, ...count.map(([i, j]) => count.reduce((s, [a, b, n]) => s + (Math.hypot(a - i, b - j) < reach ? n : 0), 0))));
  const group = new THREE.Group(), small = most < 20000, FULL = small ? [24, 12] : [42, 40], PLAIN = small ? [80, 70] : [150, 240], ROOM = 2; // up to how far, and how many at most
  const kinds = SPECIES.flatMap((s, k) => SIZES.map(([H, seed]) => { const t = grow(s, H, 7919 * (k + 1) + seed * 101); return { s, k, H, R: t.R, tree: t }; }));
  const squares = new Map(), m = new THREE.Matrix4(), turn = new THREE.Quaternion();
  const plant = (key, l, at, trunks) => { const [a, b] = key.split('_').map(Number), rnd = chance(((a * 73856093) ^ (b * 19349663)) & 0x3fffffff | 1); for (let q = 0; q < l.length / 5; q++) { // always the same tree in the same place
    if (Math.floor((q + 1) * share) === Math.floor(q * share)) continue; const [x, z, h, sort, r] = l.slice(q * 5, q * 5 + 5).map((v, j) => (j === 3 ? v : v / 10)), k = sort % 100, s = SPECIES[k], kind = k * 3 + (h < 10.5 ? 0 : 1 + (rnd() < .5)), g = kinds[kind], wide = clamp(r * .8, h * s.wide[0], h * s.wide[1]);
    const way = rnd() * TAU, light = .86 + rnd() * .28, y = (rnd() - .5) * .14, tone = sort < 100 ? new THREE.Color().setRGB(light * (1 + y), light, light * (1 - Math.abs(y))) : new THREE.Color().setRGB(light * .95, light * .24, light * .62); // 100 and more: with red leaves, such as a purple maple
    at.push({ x, z, y: world.height(x, z), h, r: wide, kind, turn: way, i: at.length, size: [wide / g.R, h / g.H], tone }); trunks.add(x, z, x, z, { x, z, r: s.stems ? .3 : clamp(h * .0165, .12, .45) });
  } };
  const place = (t) => m.compose(V(t.x, t.y, t.z), turn.setFromAxisAngle(UP, t.turn), V(t.size[0], t.size[1], t.size[0])), wood = (s) => (s.white ? mats.birch : mats.bark), plain = new THREE.Color('#fff');
  const shades = new Map(), layer = (most, make) => kinds.map((g) => make(g).map(([geo, mat, tinted]) => { const o = new THREE.InstancedMesh(geo, mat, most); o.castShadow = o.receiveShadow = true; o.frustumCulled = o.visible = false; o.count = 0; o.setColorAt(0, plain); o.userData.tinted = tinted; if (!small) o.customDepthMaterial = shades.get(mat) ?? (shades.set(mat, shadeOf(mat)), shades.get(mat)); group.add(o); return o; }));
  const full = layer(FULL[1] * ROOM, ({ s, k, tree }) => [[woodwork(s, tree, [9, 5, 3]), wood(s), false], [foliage(k, tree, 1, 1, true), mats.leaves, true]]);
  const less = layer(PLAIN[1] * ROOM, ({ s, k, tree }) => [[woodwork(s, tree, [5, s.conifer ? 0 : 3, 0]), wood(s), false], [foliage(k, tree, s.conifer ? 2 : 4, s.conifer ? 1.45 : 1.7, false), mats.leaves, true]]);

  // The pictures of all kinds on one sheet, taken when the first frame is drawn.
  const COLS = 6, side = small ? 128 : 256, sheet = new THREE.WebGLRenderTarget(COLS * side, COLS * side, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, depthBuffer: false }); mats.trees.far.map = mats.trees.shadow.map = sheet.texture;
  kinds.forEach((g, i) => { const all = new THREE.Box3(); for (const o of full[i]) { o.geometry.computeBoundingBox(); all.union(o.geometry.boundingBox); } g.half = Math.max(all.max.x, -all.min.x, all.max.z, -all.min.z) * 1.03; g.top = all.max.y * 1.02; g.foot = .35; }); // what a picture has to hold
  const plane = new THREE.PlaneGeometry(2, 1).translate(0, .5, 0);
  const stand = (far, t, i) => { const g = kinds[t.kind]; m.makeScale(t.size[0] * g.half, t.size[1] * (g.top + g.foot), t.size[0] * g.half).setPosition(t.x, t.y - t.size[1] * g.foot, t.z); far.setMatrixAt(i, m); };
  const field = (at) => { // the pictures of all trees of a square
    const card = new THREE.BufferGeometry(), kind = new Float32Array(at.length * 4); card.setIndex(plane.index.clone()); for (const k of ['position', 'normal', 'uv']) card.setAttribute(k, plane.attributes[k].clone());
    const far = new THREE.InstancedMesh(card, mats.trees.far, at.length); far.customDepthMaterial = mats.trees.shadow; at.forEach((t, i) => { stand(far, t, i); far.setColorAt(i, t.tone); kind.set([t.kind % COLS / COLS, Math.floor(t.kind / COLS) / COLS, (i % 2 ? 1 : -1) / COLS, 1], i * 4); });
    card.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 4).setUsage(THREE.DynamicDrawUsage)); far.castShadow = true; far.computeBoundingSphere(); far.boundingSphere.radius += 5; far.onBeforeRender = take; group.add(far); return far;
  };
  let taken = false; const take = (renderer) => {
    if (taken) return; taken = true; const scene = new THREE.Scene(), was = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), clear: renderer.autoClear, shadow: renderer.shadowMap.autoUpdate };
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.setClearColor(new THREE.Color().setRGB(.36, .43, .24), 0); const smooth = new THREE.WebGLRenderTarget(COLS * side, COLS * side, { samples: 4 }); renderer.setRenderTarget(smooth); renderer.clear(); // only needed here
    const eye = new THREE.OrthographicCamera(0, COLS, COLS, 0, .1, 10); eye.position.z = 5; // one unit of this scene is one picture
    kinds.forEach((g, i) => [g.s.white ? mats.trees.birch : mats.trees.bark, mats.trees.leaves].forEach((mat, j) => { const o = new THREE.Mesh(full[i][j].geometry, mat); o.scale.set(.5 / g.half, 1 / (g.top + g.foot), .5 / g.half); o.position.set(i % COLS + .5, Math.floor(i / COLS) + g.foot / (g.top + g.foot), 0); scene.add(o); }));
    renderer.render(scene, eye); const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { from: { value: smooth.texture } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D from; void main() { gl_FragColor = texelFetch(from, ivec2(gl_FragCoord.xy), 0); }' }));
    copy.frustumCulled = false; renderer.setRenderTarget(sheet); renderer.render(copy, eye); smooth.dispose(); copy.geometry.dispose(); copy.material.dispose();
    renderer.setRenderTarget(was.target); renderer.setClearColor(was.color, was.alpha); renderer.autoClear = was.clear; renderer.shadowMap.autoUpdate = was.shadow;
  };

  const last = V(1e9), near = [], drawn = new Set(); let stamp = -1;
  group.userData.add = function* (key, data) { // step by step, a tile each
    const s = { at: [], owner: new Map(), trunks: new Hash() }; for (const [k, t] of Object.entries(data)) { const from = s.at.length; plant(k, t.trees, s.at, s.trunks); s.owner.set(k, [from, s.at.length]); yield; }
    if (s.at.length) { for (const t of s.at) t.y = world.height(t.x, t.z); s.far = field(s.at); const kind = s.far.geometry.attributes.kind; for (const t of s.at) t.kinds = kind; } squares.set(key, s); last.set(1e9, 0, 0);
  };
  group.userData.remove = (key) => { const s = squares.get(key); if (!s) return; squares.delete(key); for (const t of s.at) drawn.delete(t); if (s.far) { group.remove(s.far); s.far.geometry.dispose(); s.far.dispose(); } last.set(1e9, 0, 0); };
  group.userData.crowns = (x, z, r, visit) => { for (const { at } of squares.values()) for (const t of at) if (Math.abs(t.x - x) < r && Math.abs(t.z - z) < r) visit(t); };
  group.userData.near = (x, z, r, visit) => { squares.get(world.squareOf(world.keyAt(x, z)))?.trunks.near(x, z, r, visit); };
  group.userData.settle = (key) => { const s = squares.get(world.squareOf(key)), [a, b] = s?.owner.get(key) ?? [0, 0]; for (let i = a; i < b; i++) { s.at[i].y = world.height(s.at[i].x, s.at[i].z); stand(s.far, s.at[i], i); } if (b > a) { s.far.instanceMatrix.addUpdateRange(a * 16, (b - a) * 16); s.far.instanceMatrix.needsUpdate = true; } last.set(1e9, 0, 0); };
  group.userData.look = (p) => { // called a few times a second with the viewer's place
    if (last.distanceTo(p) < 1.5 && stamp === fine.stamp) return; stamp = fine.stamp; last.copy(p); near.length = 0; const f = fine.k, room = Math.min(ROOM, f), [fullTo, fullMost, plainTo, plainMost] = [FULL[0] * f, FULL[1] * room, PLAIN[0] * f, PLAIN[1] * room]; // details of the settings
    for (const { at, far } of squares.values()) { if (!far || far.boundingSphere.center.distanceTo(p) - far.boundingSphere.radius > plainTo) continue; for (const t of at) { const d = Math.hypot(t.x - p.x, t.z - p.z) - t.r; if (d < plainTo) { t.d = d; near.push(t); } } }
    near.sort((a, b) => a.d - b.d); for (const l of [full, less]) for (const parts of l) for (const o of parts) o.count = 0;
    for (const t of drawn) { t.kinds.array[t.i * 4 + 3] = 1; t.kinds.needsUpdate = true; } drawn.clear(); let a = 0, b = 0;
    for (const t of near) {
      const l = a < fullMost && t.d < fullTo ? (a++, full) : b < plainMost ? (b++, less) : null; if (!l) break; place(t); t.kinds.array[t.i * 4 + 3] = 0; t.kinds.needsUpdate = true; drawn.add(t);
      for (const o of l[t.kind]) { o.setMatrixAt(o.count, m); o.setColorAt(o.count, o.userData.tinted ? t.tone : plain); o.count++; }
    }
    for (const l of [full, less]) for (const parts of l) for (const o of parts) { o.visible = o.count > 0; if (o.visible) { o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } }
  };
  group.userData.kinds = kinds; return group;
}
