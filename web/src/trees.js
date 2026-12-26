// Trees: every species grows from a few numbers into trunk, branches, twigs and leaves. Close ones are drawn in full, those further off with fewer and larger twigs, and the rest as a picture.
import * as THREE from 'three';
import { Hash } from './tile.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TURN = 2.39996, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const chance = (s) => () => (s = s * 16807 % 2147483647) / 2147483647;

// Crown outlines: how wide (0 to 1) at a height between the crown's foot (0) and top (1).
const round = (low) => (t) => Math.sqrt(Math.max(0, t < low ? 1 - ((low - t) / (low + .12)) ** 2 : 1 - ((t - low) / (1.02 - low)) ** 2)), cone = (t) => Math.max(.03, (1 - t) ** .85 * Math.min(1, .75 + t * 3)), tall = (t) => Math.sin(Math.PI * clamp(t * .86 + .13, 0, 1)) ** .8;

// One line per square of trees/leaves.webp, in its order. wide: crown radius to height; clear: bare trunk, share of the height; rise: how steeply branches leave the trunk; card: size of a twig in metres on a tree of 17 m.
const SPECIES = [
  { name: 'linden', wide: [.2, .34], clear: .17, crown: round(.36), arms: 21, rise: .75, card: 1.5, bark: '#8a8176' },
  { name: 'maple', wide: [.22, .38], clear: .19, crown: round(.45), arms: 21, rise: .8, card: 1.6, bark: '#938b80' },
  { name: 'oak', wide: [.26, .44], clear: .2, crown: round(.5), arms: 18, rise: .45, card: 1.5, bark: '#7c7265', crooked: 1.9 },
  { name: 'beech', wide: [.2, .36], clear: .22, crown: round(.46), arms: 22, rise: .85, card: 1.55, bark: '#a5a39b', smooth: true },
  { name: 'birch', wide: [.15, .25], clear: .22, crown: tall, arms: 20, rise: .95, card: 1.35, bark: '#f4f1ea', white: true, hang: .75, thin: .7 },
  { name: 'ash', wide: [.18, .32], clear: .26, crown: round(.55), arms: 18, rise: 1, card: 1.7, bark: '#8f8a7c' },
  { name: 'chestnut', wide: [.24, .38], clear: .16, crown: round(.4), arms: 21, rise: .65, card: 1.6, bark: '#83786c' },
  { name: 'willow', wide: [.32, .5], clear: .2, crown: round(.6), arms: 14, rise: .8, card: 1.6, bark: '#7f7565', weep: 4 },
  { name: 'spruce', wide: [.12, .2], clear: .06, crown: cone, conifer: true, card: 1.7, bark: '#75594a' },
  { name: 'pine', wide: [.15, .27], clear: .48, crown: round(.5), arms: 14, rise: .5, card: 1.5, bark: '#a8755a', crooked: 1.5, tufts: true },
  { name: 'fruit', wide: [.36, .52], clear: .24, crown: round(.45), arms: 15, rise: .6, card: 1.5, bark: '#857b70', crooked: 1.6 },
  { name: 'shrub', wide: [.36, .55], clear: .02, crown: round(.4), arms: 14, rise: 1.1, card: 1.7, bark: '#8b7f70', stems: true },
];
const SIZES = [[7.5, 1], [17, 2], [17, 3]]; // each species is grown young once and full-grown twice

function grow(s, H, seed) { // returns wood: [points, first and last radius, level], twigs: [foot, direction, size, facing]
  const r = chance(seed), mid = (s.wide[0] + s.wide[1]) / 2, R = H * mid, foot = H * s.clear, span = H - foot, wood = [], twigs = [], big = H / 17, card = s.card * (.3 + .7 * big), dir = (a, e) => V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  const within = (p) => { const t = (p.y - foot) / span; return Math.hypot(p.x, p.z) / (R * s.crown(clamp(t, 0, 1)) + .01); }, girth = H * .0165 * (s.thin ?? 1);
  const path = (a, d, l, n, lift, wild) => { const p = [a.clone()], way = d.clone(); for (let i = 0; i < n; i++) { way.y += lift / n; way.add(V(r() - .5, (r() - .5) * .6, r() - .5).multiplyScalar(wild * .55)).normalize(); p.push(p[i].clone().addScaledVector(way, l / n)); } return p; };
  const at = (p, f) => { const k = Math.min(p.length - 1.001, f * (p.length - 1)), i = Math.floor(k); return [p[i].clone().lerp(p[i + 1], k - i), p[i + 1].clone().sub(p[i]).normalize()]; };
  const twig = (p, d, k = 1) => twigs.push([p, d.clone().normalize(), card * k * (.82 + r() * .4), r()]);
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
  const trunk = path(V(), UP, H * (s.stems ? .3 : .86), 9, 0, .05 * (s.crooked ?? 1)), reachOf = (y, a, e) => { let l = .3; const d = dir(a, e); while (l < H) { const q = V(0, y, 0).addScaledVector(d, l), t = (q.y - foot) / span; if (t > 1 || t < -.05 || Math.hypot(q.x, q.z) > R * s.crown(clamp(t, 0, 1))) break; l += H * .02; } return l; };
  if (!s.stems) wood.push([trunk, girth, girth * .12, 0]);
  const arms = Math.round(s.arms * (.55 + .45 * big));
  for (let i = 0; i <= arms; i++) {
    const t = i / arms, y = s.stems ? .05 : lerp(foot * .92, H * .84, t ** .9), a = i * TURN + (r() - .5) * .5, e = s.stems ? lerp(.35, 1.45, r()) : lerp(s.rise * .45, Math.min(1.45, s.rise + .5), t), [p] = s.stems ? [V(Math.cos(a) * .15, 0, Math.sin(a) * .15)] : at(trunk, y / (H * .86)), l = reachOf(y, a, e) * (.8 + r() * .2);
    const w = Math.max(.012, girth * (s.stems ? .35 : .5) * (1 - t * .55)), arm = path(p, dir(a, e), l, 6, s.hang ? -.25 : .3, wild); wood.push([arm, w, w * .25, 1]);
    const n = Math.max(3, Math.round((s.tufts ? 6 : 7) * Math.min(1.2, l / (R * .8)) * (.7 + .3 * big)));
    for (let j = 0; j <= n; j++) {
      const f = lerp(s.tufts ? .5 : .22, 1, (j + r() * .5) / (n + .5)), [q, d] = at(arm, Math.min(1, f)), sd = j % 2 ? 1 : -1, out = V(q.x, (q.y - foot - span * .35) * .7, q.z).normalize(), across = V().crossVectors(d, UP).normalize();
      const way = d.clone().multiplyScalar(.75).addScaledVector(across, sd * (.55 + r() * .5)).addScaledVector(out, .45).addScaledVector(UP, (r() - .35) * .7).normalize(), m = (s.tufts ? .18 : .31) * R * (1.25 - f * .6) + card * .15, b = path(q, j === n ? d : way, m, 3, s.hang ? -.6 : .15, wild); wood.push([b, w * .3, .006, 2]);
      const c = s.tufts ? 4 : 5;
      for (let k = 0; k < c; k++) {
        const g = c === 1 ? 1 : .15 + .85 * k / (c - 1), [u, v] = at(b, g), z = way.clone().multiplyScalar(.6).add(V(r() - .5, r() - .3, r() - .5).multiplyScalar(1.5)).addScaledVector(v, .5); z.addScaledVector(V(u.x, (u.y - foot - span * .4) * .8, u.z).normalize(), .6); if (s.hang) z.y -= s.hang * 1.4;
        if (within(u) < 1.2) twig(u, z, s.tufts ? .9 : 1);
      }
      if (s.weep && f > .45) { let u = b[b.length - 1].clone(); const swing = V(u.x, 0, u.z).normalize().multiplyScalar(.14); for (let k = 0; k < s.weep * (1 + big) && u.y > H * .1; k++) { const z = swing.clone().add(V((r() - .5) * .2, -1, (r() - .5) * .2)); twig(u.clone(), z, 1.05); u.addScaledVector(z.normalize(), card * .75); } }
    }
  }
  return { wood, twigs, R, H, foot };
}

const geometry = ({ pos, nor, uv, col, index }) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(index); return g; }, empty = () => ({ pos: [], nor: [], uv: [], col: [], index: [] });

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

function foliage(square, tree, every, larger, folded) { // twigs as cards, shaded darker inside the crown and lit as one round body
  const o = empty(), x = V(), n = V(), p = V(), q = V(), { R, H, foot } = tree, u0 = square % 4 / 4, v0 = 1 - Math.floor(square / 4) / 3, heart = foot + (H - foot) * .4;
  tree.twigs.forEach(([at, d, size, turn, flat], i) => {
    if (i % every) return; const l = size * larger, w = l * .5;
    if (flat) { x.crossVectors(d, UP); if (x.lengthSq() < .05) x.set(1, 0, 0); x.normalize().applyAxisAngle(d, (turn - .5) * 1.7); } else { x.set(Math.sin(turn * 40), Math.cos(turn * 91) * .8, Math.cos(turn * 40)).addScaledVector(d, -x.dot(d)); if (x.lengthSq() < .02) x.crossVectors(d, V(1, 0, .3)); x.normalize(); }
    n.crossVectors(x, d).normalize(); const base = o.pos.length / 3;
    for (const v of [0, 1]) for (const u of folded ? [-1, 0, 1] : [-1, 1]) {
      p.copy(at).addScaledVector(d, l * (v - .04)).addScaledVector(x, u * w); if (folded) p.addScaledVector(n, (u ? .16 : -.1) * l * (.6 + .4 * v)); o.pos.push(p.x, p.y, p.z);
      q.set(p.x / R, (p.y - heart) / (H - foot) * 1.7, p.z / R); const deep = Math.min(1.15, q.length()), light = clamp(.4 + .45 * deep ** 1.4 + .16 * clamp((p.y - foot) / (H - foot), 0, 1), .3, 1); if (q.lengthSq() < .01) q.y += .1;
      q.normalize().multiplyScalar(1.1).addScaledVector(n, n.dot(q) > 0 ? .45 : -.45); q.y += .15; q.normalize(); o.nor.push(q.x, q.y, q.z); o.uv.push(u0 + (.5 + u * .497) / 4, v0 - (1 - v * .994 - .003) / 3); o.col.push(light, light, light * .97);
    }
    o.index.push(...(folded ? [0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5] : [0, 1, 2, 2, 1, 3]).map((k) => base + k));
  });
  return geometry(o);
}

export function trees(world, mats, most) { // the trees of the squares that are loaded (world.js); those of a tile are set down again when its real ground is there
  const { tiles, tile } = world.city, count = Object.entries(tiles).map(([k, t]) => [...k.split('_').map(Number), t.planted]), reach = (world.FAR + tile * 2) / tile; // on a phone some are left out, evenly, so many that the rest fits wherever you are
  const share = Math.min(1, most / Math.max(1, ...count.map(([i, j]) => count.reduce((s, [a, b, n]) => s + (Math.hypot(a - i, b - j) < reach ? n : 0), 0))));
  const group = new THREE.Group(), small = most < 20000, FULL = small ? [24, 12] : [42, 40], PLAIN = small ? [80, 70] : [150, 240]; // up to how far, and how many at most
  const kinds = SPECIES.flatMap((s, k) => SIZES.map(([H, seed]) => { const t = grow(s, H, 7919 * (k + 1) + seed * 101); return { s, k, H, R: t.R, tree: t }; }));
  const squares = new Map(), m = new THREE.Matrix4(), turn = new THREE.Quaternion();
  const plant = (key, l, at, trunks) => { const [a, b] = key.split('_').map(Number), rnd = chance(((a * 73856093) ^ (b * 19349663)) & 0x3fffffff | 1); for (let q = 0; q < l.length / 5; q++) { // always the same tree in the same place
    if (Math.floor((q + 1) * share) === Math.floor(q * share)) continue; const [x, z, h, sort, r] = l.slice(q * 5, q * 5 + 5).map((v, j) => (j === 3 ? v : v / 10)), k = sort % 100, s = SPECIES[k], kind = k * 3 + (h < 10.5 ? 0 : 1 + (rnd() < .5)), g = kinds[kind], wide = clamp(r * .8, h * s.wide[0], h * s.wide[1]);
    const way = rnd() * TAU, light = .86 + rnd() * .28, y = (rnd() - .5) * .14, tone = sort < 100 ? new THREE.Color().setRGB(light * (1 + y), light, light * (1 - Math.abs(y))) : new THREE.Color().setRGB(light * .95, light * .24, light * .62); // 100 and more: with red leaves, such as a purple maple
    at.push({ x, z, y: world.height(x, z), h, r: wide, kind, turn: way, i: at.length, size: [wide / g.R, h / g.H], tone }); trunks.add(x, z, x, z, { x, z, r: s.stems ? .3 : clamp(h * .0165, .12, .45) });
  } };
  const place = (t) => m.compose(V(t.x, t.y, t.z), turn.setFromAxisAngle(UP, t.turn), V(t.size[0], t.size[1], t.size[0])), wood = (s) => (s.white ? mats.birch : mats.bark), plain = new THREE.Color('#fff');
  const layer = (most, make) => kinds.map((g) => make(g).map(([geo, mat, tinted]) => { const o = new THREE.InstancedMesh(geo, mat, most); o.castShadow = o.receiveShadow = true; o.frustumCulled = o.visible = false; o.count = 0; o.setColorAt(0, plain); o.userData.tinted = tinted; if (tinted) o.onBeforeRender = mats.trees.tick; group.add(o); return o; }));
  const full = layer(FULL[1], ({ s, k, tree }) => [[woodwork(s, tree, [9, 5, 3]), wood(s), false], [foliage(k, tree, 1, 1, true), mats.leaves, true]]);
  const less = layer(PLAIN[1], ({ s, k, tree }) => [[woodwork(s, tree, [5, s.conifer ? 0 : 3, 0]), wood(s), false], [foliage(k, tree, s.conifer ? 2 : 4, s.conifer ? 1.45 : 1.85, false), mats.leaves, true]]);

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

  const last = V(1e9), near = [], drawn = new Set();
  group.userData.add = function* (key, data) { // step by step, a tile each
    const s = { at: [], owner: new Map(), trunks: new Hash() }; for (const [k, t] of Object.entries(data)) { const from = s.at.length; plant(k, t.trees, s.at, s.trunks); s.owner.set(k, [from, s.at.length]); yield; }
    if (s.at.length) { for (const t of s.at) t.y = world.height(t.x, t.z); s.far = field(s.at); const kind = s.far.geometry.attributes.kind; for (const t of s.at) t.kinds = kind; } squares.set(key, s); last.set(1e9, 0, 0);
  };
  group.userData.remove = (key) => { const s = squares.get(key); if (!s) return; squares.delete(key); for (const t of s.at) drawn.delete(t); if (s.far) { group.remove(s.far); s.far.geometry.dispose(); s.far.dispose(); } last.set(1e9, 0, 0); };
  group.userData.near = (x, z, r, visit) => { squares.get(world.squareOf(world.keyAt(x, z)))?.trunks.near(x, z, r, visit); };
  group.userData.settle = (key) => { const s = squares.get(world.squareOf(key)), [a, b] = s?.owner.get(key) ?? [0, 0]; for (let i = a; i < b; i++) { s.at[i].y = world.height(s.at[i].x, s.at[i].z); stand(s.far, s.at[i], i); } if (b > a) { s.far.instanceMatrix.addUpdateRange(a * 16, (b - a) * 16); s.far.instanceMatrix.needsUpdate = true; } last.set(1e9, 0, 0); };
  group.userData.look = (p) => { // called a few times a second with the viewer's place
    if (last.distanceTo(p) < 1.5) return; last.copy(p); near.length = 0;
    for (const { at, far } of squares.values()) { if (!far || far.boundingSphere.center.distanceTo(p) - far.boundingSphere.radius > PLAIN[0]) continue; for (const t of at) { const d = Math.hypot(t.x - p.x, t.z - p.z) - t.r; if (d < PLAIN[0]) { t.d = d; near.push(t); } } }
    near.sort((a, b) => a.d - b.d); for (const l of [full, less]) for (const parts of l) for (const o of parts) o.count = 0;
    for (const t of drawn) { t.kinds.array[t.i * 4 + 3] = 1; t.kinds.needsUpdate = true; } drawn.clear(); let a = 0, b = 0;
    for (const t of near) {
      const l = a < FULL[1] && t.d < FULL[0] ? (a++, full) : b < PLAIN[1] ? (b++, less) : null; if (!l) break; place(t); t.kinds.array[t.i * 4 + 3] = 0; t.kinds.needsUpdate = true; drawn.add(t);
      for (const o of l[t.kind]) { o.setMatrixAt(o.count, m); o.setColorAt(o.count, o.userData.tinted ? t.tone : plain); o.count++; }
    }
    for (const l of [full, less]) for (const parts of l) for (const o of parts) { o.visible = o.count > 0; if (o.visible) { o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; } }
  };
  group.userData.kinds = kinds; return group;
}
