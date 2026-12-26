// Gardens: hedges, fences and walls along the plots, shrubs, flower beds, and paths to the front doors. Where everything stands comes from tools/world/gardens.py.
// The plain shape of hedges, fences and walls is always there. Leaves, boards and flowers are only added around the player, over the plain shape, so nothing jumps.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';
import { bins } from './houses.js';
import { FENCES } from './materials/gardens.js';
import { box, tint } from './pieces.js';
import { LAYER } from './lawn.js';
import { fine } from './settings.js';

const [HEDGE, BARS, LATTICE, PICKETS, SCREEN, WALL] = [0, 1, 2, 3, 4, 5], TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), CELL = 12, PATCH = 250, LOT = 80; // LOT: how many hedges and fences are built in one go
const chance = (s) => () => (s = s * 16807 % 2147483647) / 2147483647, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const GREENS = [ // one line per kind of hedge: square of the leaf sheet, size of its twigs in metres, how wide it is cut, its colour near and from afar, conifer or not
  { square: 3, card: .3, wide: .62, tone: '#bcd8c0' }, { square: 10, card: .24, wide: .55, tone: '#b0cbb4' }, { square: 6, card: .36, wide: .8, tone: '#bcd4ba' }, { square: 8, card: .27, wide: .7, tone: '#c0d8b8', conifer: true }, { square: 11, card: .3, wide: .62, tone: '#bccbb4' }];
const WOOD = ['#9a7650', '#7d5a3c', '#b89b78', '#8d8a82', '#e9e6de', '#6b4a35', '#a58a68', '#5d6b52'], STEEL = ['#3f4a45', '#4c5054', '#2f5a41', '#8b9194'], STONES = [['stone', '#d8d0c2', 2.4], ['brickwall', '#c08a74', 5], ['render', '#e6e1d6', 2], ['stone', '#b9b4aa', 2.4], ['render', '#cfcac0', 2]];
const SHRUBS = [ // leaves, how round, blossoms: picture and colours
  { square: 11, tall: .95 }, { square: 10, tall: .85, bloom: 6, colours: ['#d9629a', '#b04a8c', '#e8a6c4', '#d84a5a'] }, { square: 3, tall: 1 }, { square: 8, tall: 1.45, conifer: true },
  { square: 11, tall: .8, bloom: 6, colours: ['#8fa6dc', '#e9e6f0', '#d99ac0', '#7c86cc'] }, { square: 4, tall: .9, bloom: 7, colours: ['#d23b4a', '#f2dfe0', '#eeb14a', '#e77a94'] }, { square: 6, tall: .9 }, { square: 7, tall: 1.05, bloom: 5, colours: ['#7a5cb0', '#a06cc0', '#e8e2f2'] }];
const BEDS = [[5, ['#7f68b8', '#9a86cc']], [4, ['#ffffff', '#f6f0ff', '#ffe27a']], [7, ['#d8434f', '#f0a3b4', '#f4e6d8']], [6, ['#8ea4dc', '#dba0c4']], [4, ['#f2a13a', '#e8604a', '#f6d04e']], [5, ['#c0508c', '#e9e0ee', '#6f7ec8']]];

const tones = new Map(), toneOf = (hex) => tones.get(hex) ?? tones.set(hex, new THREE.Color(hex)).get(hex);
const wave = (x, z) => Math.sin(x * 1.9 + z * .7) * .5 + Math.sin(z * 2.7 - x * 1.3) * .5; // no hedge is cut quite straight

const shape = ({ p, n, u, c, i }) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) if (a) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); if (i) g.setIndex(i); return g; };
const steps = (d) => { const o = []; let x = 0, z = 0; for (let i = 0; i < d.length; i += 2) o.push([(x += d[i]) / 100, (z += d[i + 1]) / 100]); return o; };

function cards(list, square, cols, rows) { // [middle, up along the card, facing, size, light]
  const o = { p: [], n: [], u: [], c: [], i: [] }, x = new THREE.Vector3(), u0 = square % cols / cols, v0 = 1 - Math.floor(square / cols) / rows;
  for (const [at, up, face, size, light, lit = face] of list) {
    const b = o.p.length / 3; x.crossVectors(up, face).normalize();
    for (const v of [0, 1]) for (const s of [-1, 1]) { o.p.push(at.x + x.x * s * size / 2 + up.x * (v - .5) * size, at.y + x.y * s * size / 2 + up.y * (v - .5) * size, at.z + x.z * s * size / 2 + up.z * (v - .5) * size); o.n.push(lit.x, lit.y, lit.z); o.u.push(u0 + (.5 + s * .49) / cols, v0 - (1 - v * .98 - .01) / rows); o.c.push(light, light, light); }
    o.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  return shape(o);
}

function metre({ square, card, conifer }, n, larger, seed) { // twigs on a metre of hedge that is one high and one wide; the pieces are stretched to fit
  const r = chance(seed), l = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let k = 0; k < n; k++) {
    const z = (k + r()) / n - .5, t = k * .618 % 1 * 2.55, top = t > 1.0 && t < 1.55, side = t < 1 ? -1 : 1, y = t < 1 ? t : t - 1.55, across = top ? (t - 1.275) / .55 : side * .5;
    const out = top ? V(across * .5, 1, 0) : V(side, .15 + .3 * y, 0), up = V((r() - .5) * .9, top ? .35 : 1, (r() - .5) * (conifer ? 3.4 : 1.8)), face = out.clone().add(V((r() - .5) * .7, (r() - .5) * .5, (r() - .5) * .9)).normalize(); up.addScaledVector(face, -up.dot(face)).normalize();
    const deep = r(); l.push([V(across * (.94 + .2 * deep), top ? .94 + .12 * deep : .04 + y * .95, z), up, face, card * larger * lerp(.6, 1.15, r()), lerp(larger > 1.5 ? .5 : conifer ? .3 : .16, 1.05, (top ? 1 : .62 + .33 * y) * deep ** 1.3), out.normalize().addScaledVector(face, .8).normalize()]); // deep: how far out a twig reaches; those behind get little light, and each is turned a little differently
  }
  return cards(l, square, 4, 3);
}

const LOBES = [[0, .5, 0, .36], [.21, .34, .08, .27], [-.2, .37, .12, .27], [.04, .33, -.23, .26], [-.12, .3, -.2, .24], [.1, .3, .25, .24], [.1, .7, -.05, .23], [-.13, .64, .06, .23]]; // a shrub is several round clumps grown into each other: middle and radius of each, in a shrub one metre wide and high
const buried = (p, but) => LOBES.some(([x, y, z, r], i) => i !== but && Math.hypot(p.x - x, p.y - y, p.z - z) < r * .8);
function bush({ square, bloom }, n) { // a shrub, one metre across and one high
  const r = chance(square * 31 + 7), leaves = [], flowers = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let k = 0, tries = 0; k < n && tries < n * 9; tries++) { // twigs all over the clumps, the lower and the deeper the darker
    const i = tries % LOBES.length, [x, y, z, R] = LOBES[i], v = r() * 1.7 - .7, a = r() * TAU, q = Math.sqrt(Math.max(0, 1 - v * v)), o = V(Math.cos(a) * q, v, Math.sin(a) * q), out = r() ** .7, p = o.clone().multiplyScalar(R * (.78 + .36 * out)).add(V(x, y, z)); if (p.y < .05 || buried(p, i)) continue; k++;
    const face = o.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(1.7)).normalize(), up = o.clone().multiplyScalar(.7).add(V(r() - .5, 1, r() - .5)), whole = V(p.x, p.y - .3, p.z).normalize(); up.addScaledVector(face, -up.dot(face)).normalize();
    leaves.push([p, up, face, lerp(.2, .34, r()), clamp((.3 + .7 * out) * (.4 + .4 * p.y + .25 * v) + .1, .28, 1), o.clone().multiplyScalar(.8).add(whole).add(V(0, .2, 0)).addScaledVector(face, .6).normalize()]);
  }
  if (bloom) for (let k = 0, tries = 0; k < 18 && tries < 200; tries++) { // blossoms on the sunny skin of the clumps
    const i = tries % LOBES.length, [x, y, z, R] = LOBES[i], v = r() * 1.1 - .1, a = r() * TAU, q = Math.sqrt(Math.max(0, 1 - v * v)), o = V(Math.cos(a) * q, v, Math.sin(a) * q), p = o.clone().multiplyScalar(R * 1.12).add(V(x, y, z)); if (p.y < .3 || buried(p, i)) continue; k++;
    flowers.push([p, V(0, 1, 0).addScaledVector(o, -o.y * .9).normalize(), o, lerp(.18, .28, r()), .95]);
  }
  return [cards(leaves, square, 4, 3), flowers.length ? cards(flowers, bloom, 4, 2) : null];
}

function lump(fine) { // the dark body inside a shrub
  const g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, c = [], u = [], o = new THREE.Vector3(), to = new THREE.Vector3(), n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { // from the middle out to the skin of the clumps
    o.fromBufferAttribute(p, i).normalize(); let far = .1; for (const [x, y, z, r] of LOBES) { to.set(x, y - .4, z); const b = to.dot(o), d = b * b - to.lengthSq() + r * r * .55; if (d > 0) far = Math.max(far, b + Math.sqrt(d)); }
    n.setXYZ(i, o.x, o.y, o.z); p.setXYZ(i, o.x * far, Math.max(-.1, o.y * far + .4), o.z * far); const v = .35 + .6 * clamp(p.getY(i) / .9, 0, 1) * clamp(far / .42, .5, 1); c.push(v, v, v); u.push((Math.atan2(o.z, o.x) / TAU) * 3, p.getY(i) * 1.4);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}

const PANELS = { // a metre of fence with real depth, one high; laid over the flat one
  [BARS]: () => [box(.05, 1.06, .06, 0, .5, -.5, '#ffffff'), box(.022, .012, 1, 0, .985, 0, '#ffffff')],
  [LATTICE]: () => { const l = []; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const v = s > 0 ? '#f2f2f2' : '#d4d4d4', g = new THREE.CylinderGeometry(.033, .033, 1.16, 6, 1, false).rotateX(s * .62).translate(s * .025, .5, i * .25 - .375); l.push(tint(g, v)); } l.push(box(.09, .95, .09, -.07, .47, -.5, '#c8c8c8')); return l; },
  [PICKETS]: () => [...Array.from({ length: 6 }, (_, i) => box(.022, .98, .11, .012, .505, (i + .5) / 6 - .5, i % 2 ? '#f4f4f4' : '#e2e2e2')), box(.035, .1, 1, -.022, .76, 0, '#c4c4c4'), box(.035, .1, 1, -.022, .24, 0, '#c4c4c4'), box(.08, 1, .08, -.07, .5, -.5, '#cfcfcf')],
  [SCREEN]: () => [...Array.from({ length: 12 }, (_, i) => box(i % 2 ? .02 : .032, .076, 1, 0, .045 + i * .0828, 0, i % 2 ? '#dedede' : '#f2f2f2')), box(.09, 1.03, .09, 0, .515, -.5, '#d0d0d0')],
};

// What stands in the gardens of one tile, as steps of some milliseconds each. The last one hands over to greenery (below) what is only drawn around the player.
export function gardens(world, data, mats, greenery, garages) {
  const { group } = world, walls = bins(PATCH), patches = new Map(), near = new Map(), y = (x, z) => world.lie(x, z);
  const cell = (x, z) => { const k = Math.floor(x / CELL) * 8192 + Math.floor(z / CELL); return near.get(k) ?? near.set(k, { units: [], shrubs: [], plants: [] }).get(k); };
  const patch = (name, x, z, shadow = true) => { const k = `${name}${shadow ? '' : '-'},${Math.floor(x / PATCH)},${Math.floor(z / PATCH)}`; return patches.get(k) ?? patches.set(k, { name, shadow, p: [], n: [], u: [], c: name === 'walk' || name === 'earth' ? null : [], i: [] }).get(k); };
  const runs = [], colour = new THREE.Color(), other = new THREE.Color();

  function hedge(pts, look, high) {
    const kind = GREENS[Math.floor(look / 100)], half = kind.wide / 2 * .92, o = patch(kind.conifer ? 'conifer' : 'hedge', ...pts[0]), t = .88 + look % 100 / 100 * .22; colour.copy(toneOf(kind.tone)).multiplyScalar(t * (kind.conifer ? 2 : .95)); let run = look % 7;
    const row = []; pts.forEach((a, i) => { const b = pts[i + 1]; if (!b) { row.push([...a, 1]); return; } const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.6)); for (let k = 0; k < n; k++) row.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), k ? 0 : 1]); });
    const base = o.p.length / 3, last = row.length - 1;
    row.forEach(([x, z], i) => {
      const a = row[Math.max(0, i - 1)], b = row[Math.min(last, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, g = y(x, z), w = half * (1 + .1 * wave(z, x)), h = high * (1 + .045 * wave(x, z)); if (i) run += Math.hypot(x - row[i - 1][0], z - row[i - 1][1]);
      for (const [s, v, up, light] of [[-1, 0, .1, .42], [-.9, 1, .6, 1], [.9, 1, .6, 1], [1, 0, .1, .42]]) { const e = i === 0 || i === last ? .8 : 1; o.p.push(x + nx * w * s * e, g + v * h * .97 - (v ? 0 : .12), z + nz * w * s * e); const m = Math.sign(s) * Math.sqrt(1 - up * up); o.n.push(nx * m, up, nz * m); o.u.push(run / 1.3, (v * h + (v ? s * w * .3 : 0)) / 1.3); o.c.push(colour.r * light, colour.g * light, colour.b * light); }
      if (i) for (let k = 0; k < 3; k++) { const q = base + i * 4 + k, p = q - 4; o.i.push(p, q, p + 1, p + 1, q, q + 1); }
    });
    for (const [i, turn] of [[0, 1], [last, 0]]) { // the ends, with corners of their own: they face along the hedge
      const q = o.p.length / 3, from = (base + i * 4) * 3, [x, z] = row[i], [X, Z] = row[turn ? 1 : last - 1], l = Math.hypot(X - x, Z - z) || 1;
      for (let k = 0; k < 4; k++) { const f = from + k * 3; o.p.push(o.p[f], o.p[f + 1], o.p[f + 2]); o.n.push((x - X) / l * .9, .4, (z - Z) / l * .9); o.c.push(o.c[f], o.c[f + 1], o.c[f + 2]); o.u.push((k < 2 ? -half : half) / 1.3, (k === 1 || k === 2 ? high : 0) / 1.3); }
      for (const [a, b, c] of [[0, 1, 3], [1, 2, 3]]) o.i.push(q + a, q + (turn ? b : c), q + (turn ? c : b));
    }
  }

  function fence(pts, what, look, high) {
    const o = patch('fence', ...pts[0], what !== BARS), v = 1 - FENCES[['', 'bars', 'lattice', 'pickets', 'screen'][what]] / 4; colour.copy(toneOf(what === BARS ? STEEL[look % 100 % 4] : WOOD[look % 100 % 8])); let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.5)), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, base = o.p.length / 3;
      for (let k = 0; k <= n; k++) { const x = lerp(a[0], b[0], k / n), z = lerp(a[1], b[1], k / n), g = y(x, z) + .03, u = Math.round(l) * k / n; for (const t of [0, 1]) { o.p.push(x, g + t * high, z); o.n.push(nx, .3, nz); o.u.push(run + u, v - .25 + .002 + t * .246); o.c.push(colour.r, colour.g, colour.b); } if (k) { const q = base + k * 2; o.i.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
      run += Math.round(l);
    }
  }

  function wall(pts, look, high) { // small steps up the hill, and a stone on top that stands out a little
    const [name, hex, scale] = STONES[look % 100 % 5]; colour.copy(toneOf(hex)); other.copy(toneOf(name === 'brickwall' ? '#b9b2a6' : hex)).multiplyScalar(.92); let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.5)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      const block = (o, from, to, w, y0, y1, c, ends) => { const P = (s, e, h) => [a[0] + dx * s + dz * w * e, h, a[1] + dz * s - dx * w * e], face = (q, m, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) walls.put(o, q[k], m, uv[k][0] / scale, uv[k][1] / scale, c); }, s0 = run + from, s1 = run + to;
        for (const e of [1, -1]) face([P(e > 0 ? from : to, e, y0(e > 0 ? from : to)), P(e > 0 ? to : from, e, y0(e > 0 ? to : from)), P(e > 0 ? to : from, e, y1(e > 0 ? to : from)), P(e > 0 ? from : to, e, y1(e > 0 ? from : to))].reverse(), [dz * e, 0, -dx * e], [[s0, y1(from)], [s1, y1(to)], [s1, y0(to)], [s0, y0(from)]]);
        face([P(from, 1, y1(from)), P(from, -1, y1(from)), P(to, -1, y1(to)), P(to, 1, y1(to))].reverse(), [0, 1, 0], [[s1, 0], [s1, w * 2], [s0, w * 2], [s0, 0]]);
        for (const [s, e] of ends) face([P(s, -e, y0(s)), P(s, e, y0(s)), P(s, e, y1(s)), P(s, -e, y1(s))].reverse(), [dx * e, 0, dz * e], [[0, y1(s)], [w * 2, y1(s)], [w * 2, y0(s)], [0, y0(s)]]); };
      const g = (s) => y(a[0] + dx * s, a[1] + dz * s);
      for (let k = 0; k < n; k++) { const s = l * k / n, e = l * (k + 1) / n, ends = [...(k === 0 ? [[s, -1]] : []), ...(k === n - 1 ? [[e, 1]] : [])]; block(walls.at(a[0], a[1], name), s, e, .12, (q) => g(q) - .3, (q) => g(q) + high - .06, colour, ends); block(walls.at(a[0], a[1], name === 'brickwall' ? 'render' : name), s - (k ? 0 : .03), e + (k === n - 1 ? .03 : 0), .16, (q) => g(q) + high - .06, (q) => g(q) + high, other, ends); }
      run += l;
    }
  }

  // Hedges, fences and walls leave a way open from each front door to the street (gates, from homely.js).
  const GAP = .7, opened = (pts) => {
    let parts = [pts];
    for (const [g, h] of world.gates ?? []) parts = parts.flatMap((l) => {
      for (let i = 0; i + 1 < l.length; i++) { const [a, b] = [l[i], l[i + 1]], ux = b[0] - a[0], uz = b[1] - a[1], vx = h[0] - g[0], vz = h[1] - g[1], D = ux * vz - uz * vx; if (Math.abs(D) < 1e-6) continue; const t = ((g[0] - a[0]) * vz - (g[1] - a[1]) * vx) / D, k = ((g[0] - a[0]) * uz - (g[1] - a[1]) * ux) / D; if (t < 0 || t > 1 || k < 0 || k > 1) continue;
        const at = [a[0] + ux * t, a[1] + uz * t], cut = (line) => { const out = [line[0]]; let run = 0; const all = line.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - line[j][0], p[1] - line[j][1]), 0), keep = all - GAP; if (keep < .5) return null; for (let j = 1; j < line.length; j++) { const p = line[j - 1], q = line[j], w = Math.hypot(q[0] - p[0], q[1] - p[1]); if (run + w >= keep) { const f = (keep - run) / (w || 1); out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); break; } out.push(q); run += w; } return out; };
        const first = cut([...l.slice(0, i + 1), at]), last = cut([at, ...l.slice(i + 1)].reverse()); return [first, last?.reverse()].filter(Boolean); }
      return [l]; });
    return parts;
  };
  const lengthOf = (l) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0), edge = ([what, look, cm, d]) => opened(steps(d)).forEach((pts, k, all) => {
    const l = lengthOf(pts); if (all.length > 1 && l < 1.6) return; // no stumps beside a gate
    const low = what === HEDGE && (all.length > 1 || l < 4.5 && world.doorsteps?.some(([x, z]) => pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 6)));
    const high = low ? Math.min(cm / 100, 1.05) : what === HEDGE && l < 4 ? Math.min(cm / 100, 1.2) : cm / 100; // a hedge that a way leads through, or a short one by a front door, is one to look over
    if (what === HEDGE) hedge(pts, look, high); else if (what === WALL) wall(pts, look, high); else fence(pts, what, look, high);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) continue;
      const w = what === HEDGE ? .24 : .02, nx = (b[1] - a[1]) / l * w, nz = -(b[0] - a[0]) / l * w, top = Math.max(y(...a), y(...b)) + high, q = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]; if (what === HEDGE) q.forEach((e, k) => world.wall(e, q[(k + 1) % 4], top)); else world.wall(a, b, top);
      if (what === WALL) continue; const n = Math.max(1, Math.round(l)); // one number for each metre: which stretch, and how far along
      for (let k = 0; k < n; k++) cell(lerp(a[0], b[0], (k + .5) / n), lerp(a[1], b[1], (k + .5) / n)).units.push(runs.length * 256 + k);
      if (what === HEDGE) { if (!i) cell(...a).units.push(runs.length * 256 + 254); if (i + 2 === pts.length) cell(...b).units.push(runs.length * 256 + 255); } // leaves on its two ends
      runs.push([what, look, high, n, ...a, ...b]);
    }
  });

  // Paths and beds lie just over the ground
  const strip = (name, pts, wide, lift, scale, round) => {
    const o = patch(name, ...pts[0]); let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 2.5)), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, base = o.p.length / 3, R = round ? [-1, 0, 1] : [-1, 1];
      for (let k = 0; k <= n; k++) for (const s of R) { const e = round && (k === 0 || k === n) ? .55 : 1, x = lerp(a[0], b[0], k / n) + nx * s * wide / 2 * e, z = lerp(a[1], b[1], k / n) + nz * s * wide / 2 * e; o.p.push(x, y(x, z) + (round ? s ? .005 : .09 : lift), z); o.n.push(nx * s * (round ? .35 : 0), 1, nz * s * (round ? .35 : 0)); o.u.push((run + l * k / n) / scale, s * wide / 2 / scale); }
      for (let k = 0; k < n; k++) for (let j = 0; j < R.length - 1; j++) { const q = base + k * R.length + j; o.i.push(q, q + 1, q + R.length, q + 1, q + R.length + 1, q + R.length); }
      run += l; }
  };
  const doors = []; for (let g = garages ?? [], i = 0; i < g.length; i += 6) doors.push([g[i] / 100, g[i + 1] / 100, Math.sin(g[i + 2] / 1000), Math.cos(g[i + 2] / 1000), g[i + 3] / 200]);
  const blocks = (x, z, r) => doors.some(([a, b, nx, nz, half]) => { const u = x - a, v = z - b, out = u * nx + v * nz; return out > -.5 && out < 5.5 && Math.abs(u * nz - v * nx) < half + r; }); // a car has to get out
  const grow = () => {
    for (const d of data.paths) strip('walk', steps(d), 1.15, .06, 3.2); for (const [a, b, wide] of world.terraces ?? []) strip('walk', [a, b].map((p) => [p[0], p[1]]), wide, .07, 3.2); // terraces, from homely.js
    const r = chance(77);
    for (const [k, d] of data.beds) { const pts = steps(d); strip('earth', pts, .85, 0, 1.4, true);
      for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), hues = BEDS[k][1]; for (let s = .15; s < l; s += .24) { const e = (r() - .5) * .55, x = lerp(a[0], b[0], s / l) + (b[1] - a[1]) / l * e, z = lerp(a[1], b[1], s / l) - (b[0] - a[0]) / l * e; cell(x, z).plants.push({ x, z, kind: k, size: lerp(.28, .6, r()), turn: r() * TAU, tone: toneOf(hues[Math.floor(r() * hues.length)]) }); } } }
    for (let i = 0; i < data.shrubs.length; i += 5) { const [x, z, size] = data.shrubs.slice(i, i + 3); if (blocks(x / 10, z / 10, size / 20)) continue; cell(x / 10, z / 10).shrubs.push(i); if (size > 9) world.trunk(x / 10, z / 10, size / 10 * .3); }
  };

  const plain = () => { for (const o of patches.values()) { const m = new THREE.Mesh(shape(o), mats[o.name]); m.castShadow = o.shadow && o.name !== 'walk' && o.name !== 'earth'; m.receiveShadow = true; group.add(m); } group.add(walls.meshes(mats)); };
  { const { x0, z0, cols, fine, bits } = data.cover, row = Math.ceil(cols / 4); world.covers = (x, z) => { const i = Math.floor((x - x0) * fine), j = Math.floor((z - z0) * fine); return bits[j * row + (i >> 2)] >> (i & 3) * 2 & 3; }; } // 0 nothing that grows, 1 lawn, 2 tall grass, 3 the floor of a wood
  return [...Array.from({ length: Math.ceil(data.edges.length / LOT) }, (_, k) => () => data.edges.slice(k * LOT, k * LOT + LOT).forEach(edge)), grow, plain, () => greenery.add(world, { near, runs, shrubs: data.shrubs, cover: data.cover })];
}

// Leaves, boards and flowers around the player, from all tiles that are there. The tiles add what they have and take it away again.
export function greenery(mats, small) {
  const group = new THREE.Group(), lots = new Map(), colour = new THREE.Color(), last = new THREE.Vector3(1e9, 0, 0); let stamp = -1;
  const BASE = small ? { full: 9, less: 24, panel: 14, shrub: 20, lump: 90, plant: 14 } : { full: 17, less: 48, panel: 30, shrub: 34, lump: 140, plant: 32 };
  const copies = (geo, mat, most, { shadow = false, tinted = true } = {}) => { const o = new THREE.InstancedMesh(geo, mat, most); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true; if (!shadow) o.layers.set(LAYER); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tinted) o.setColorAt(0, new THREE.Color('#fff')); group.add(o); return o; };
  const full = GREENS.map((g, k) => copies(metre(g, (small ? 60 : 110) * (g.conifer ? 1.45 : 1), 1.08, 11 + k), mats.leaves, 480)), less = GREENS.map((g, k) => copies(metre(g, 24, 2, 31 + k), mats.leaves, 1300));
  const panels = Object.fromEntries(Object.entries(PANELS).map(([k, f]) => [k, copies(mergeGeometries(f().map((g) => (g.index ? g.toNonIndexed() : g))), mats.laths, 260)]));
  const bushes = SHRUBS.map((s) => bush(s, small ? 60 : 150)), leafy = bushes.map(([g]) => copies(g, mats.leaves, 160)), blooms = bushes.map(([, g]) => g && copies(g, mats.flora, 160)), body = [lump(2), lump(1)], lumps = [0, 1, 2, 3].map((k) => copies(body[k >> 1], mats[k & 1 ? 'conifer' : 'hedge'], k > 1 ? 2600 : 400, { shadow: true })) /* near ones, and with fewer corners those further off: there are hundreds */;
  const quad = (square, n, wide, lift = 0) => cards(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI; return [new THREE.Vector3(0, .5 + lift, 0), UP, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 1, 1, new THREE.Vector3(Math.sin(a) * .3, 1, Math.cos(a) * .3).normalize()]; }), square, 4, 2);
  const plants = [4, 5, 6, 7].map((q) => copies(mergeGeometries([quad(3, 2), quad(q, 2, 1, .06)]), mats.flora, 420)), wild = [1, 2].map((q) => copies(quad(q, 2), mats.flora, 900));

  const m = new THREE.Matrix4(), white = toneOf('#ffffff'), dim = new THREE.Color(), all = [...full, ...less, ...Object.values(panels), ...leafy, ...blooms.filter(Boolean), ...lumps, ...plants, ...wild];
  const put = (o, tone) => { if (o.count >= o.instanceMatrix.count) return; o.setMatrixAt(o.count, m); if (tone) o.setColorAt(o.count, tone); o.count++; }, spin = (x, h, z, turn, w, t) => { const c = Math.cos(turn) * w, s = Math.sin(turn) * w; m.set(c, 0, s, x, 0, t, 0, h, -s, 0, c, z, 0, 0, 0, 1); }, dice = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  group.userData.look = (p) => { // called a few times a second with the viewer's place
    if (last.distanceTo(p) < 1 && stamp === fine.stamp) return; stamp = fine.stamp; last.copy(p); for (const o of all) o.count = 0; const REACH = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v * fine.k])); const c = new THREE.Color(), R = REACH.lump, by = [...lots].filter(([t]) => p.x + R > t.x0 && p.x - R < t.x1 && p.z + R > t.z0 && p.z - R < t.z1);
    const cells = []; for (const [t, { near, ...o }] of by) for (let i = Math.floor((p.x - R) / CELL); i <= (p.x + R) / CELL; i++) for (let j = Math.floor((p.z - R) / CELL); j <= (p.z + R) / CELL; j++) { const q = near.get(i * 8192 + j); if (q) cells.push([Math.hypot((i + .5) * CELL - p.x, (j + .5) * CELL - p.z), q, t, o]); }
    cells.sort((a, b) => a[0] - b[0]); // the nearest first, should there be more than there is room for
    for (const [far, { units, shrubs, plants: grown }, t, { runs, shrubs: q }] of cells) {
      const reach = far - CELL * .71, y = (x, z) => t.lie(x, z);
      if (reach < REACH.less) for (const u of units) {
        const [what, look, high, n, ax, az, bx, bz] = runs[Math.floor(u / 256)], end = u % 256 - 254, k = end < 0 ? u % 256 : end * (n - 1), hedge = what === HEDGE, x = lerp(ax, bx, (k + .5) / n), z = lerp(az, bz, (k + .5) / n), d = Math.hypot(x - p.x, z - p.z); if (d > (hedge ? REACH.less : REACH.panel)) continue;
        const dx = (bx - ax) / n, dz = (bz - az) / n, l = Math.hypot(dx, dz), g0 = y(ax + dx * k, az + dz * k), g1 = y(ax + dx * (k + 1), az + dz * (k + 1)), kind = Math.floor(look / 100), w = hedge ? GREENS[kind].wide : 1, h = high * (hedge ? 1 + .045 * wave(x, z) : 1);
        const rows = hedge ? Math.max(1, Math.round(h / 1.15)) : 1; for (let row = 0; row < rows; row++) { const low = h * row / rows, tall = h / rows; // a high hedge is several rows of twigs, or they would be drawn out into stripes
        if (end >= 0) { const [X, Z, g] = end ? [bx, bz, g1] : [ax, az, g0], e = w * .74; m.set(-dx / l * .16, 0, dz / l * e, X, 0, tall, 0, g + low, -dz / l * .16, 0, -dx / l * e, Z, 0, 0, 0, 1); } else { const v = hedge ? (k * 7 + row * 3 + (look % 5)) % 4 : 0, a = v & 1 ? -1 : 1, b = v & 2 ? -1 : 1; m.set(dz / l * w * a, 0, dx * b, x, 0, tall, (g1 - g0) * b, (g0 + g1) / 2 + low + (hedge ? 0 : .03), -dx / l * w * a, 0, dz * b, z, 0, 0, 0, 1); } // the same metre turned and mirrored, so that it doesn't show that it repeats
        
        if (hedge) put((d < REACH.full ? full : less)[kind], c.copy(toneOf(GREENS[kind].tone)).multiplyScalar((.82 + look % 100 / 100 * .28) * (GREENS[kind].conifer ? 1.3 : 1))); else put(panels[what], toneOf(what === BARS ? STEEL[look % 100 % 4] : WOOD[look % 100 % 8])); }
      }
      if (reach < REACH.lump) for (const i of shrubs) {
        const x = q[i] / 10, z = q[i + 1] / 10, size = q[i + 2] / 10, k = SHRUBS[q[i + 3]], tone = q[i + 4], d = Math.hypot(x - p.x, z - p.z), v = .85 + tone / 100 * .25; if (d > REACH.lump) continue;
        spin(x, y(x, z) - .04, z, tone, size, size * k.tall); c.setRGB(v * .74, v * .86, v); const bare = d > REACH.shrub ? 1 : lerp(.55, 1, clamp(d / REACH.shrub * 2 - 1, 0, 1)); put(lumps[(d > REACH.shrub ? 2 : 0) + (k.conifer ? 1 : 0)], dim.copy(c).multiplyScalar(bare * (k.conifer ? 2 : 1))); if (d < REACH.shrub) { put(leafy[q[i + 3]], c); if (k.bloom) put(blooms[q[i + 3]], toneOf(k.colours[tone % k.colours.length])); }
      }
      if (reach < REACH.plant) for (const f of grown) { if (Math.hypot(f.x - p.x, f.z - p.z) > REACH.plant) continue; f.y ??= y(f.x, f.z); spin(f.x, f.y + .04, f.z, f.turn, f.size * .8, f.size); put(plants[BEDS[f.kind][0] - 4], f.tone); }
    }
    for (const [t, { cover: { x0, z0, cols, rows, fine: F, bits }}] of by) {
      const wide = Math.ceil(cols / 4), covered = (i, j) => bits[j * wide + (i >> 2)] >> (i & 3) * 2 & 3, I = Math.floor((p.x - x0) * F), J = Math.floor((p.z - z0) * F), y = (x, z) => t.lie(x, z);
      const around = (r, step, visit) => { const n = Math.ceil(r * F); for (let j = Math.max(0, J - n & -step); j <= Math.min(rows - 1, J + n); j += step) for (let i = Math.max(0, I - n & -step); i <= Math.min(cols - 1, I + n); i += step) if ((i - I) ** 2 + (j - J) ** 2 <= n * n) visit(i, j, x0 + i / F, z0 + j / F); };
      around(REACH.plant, 2, (i, j, x, z) => { const d = dice(i, j, 2); if (d > .3) return; const kind = covered(i, j); if (kind < 2 || kind === 3 && d > .15) return; x += dice(i, j, 3) * .9; z += dice(i, j, 4) * .9; const s = lerp(.35, .7, dice(i, j, 5)); spin(x, y(x, z), z, d * 90, s * 1.2, kind === 2 ? s : s * .8); put(wild[kind - 2], white); });
    }
    for (const o of all) { o.visible = o.count > 0; if (o.visible) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } }
  };
  const anew = () => last.set(1e9, 0, 0);
  return { group, add(tile, lot) { lots.set(tile, lot); anew(); }, remove(tile) { if (lots.delete(tile)) anew(); } };
}
