// Tools for walls built by hand after photographs: walls with real openings, glazing, grilles, flower boxes, pictures of ornaments. Used by rathaus.js, villa.js and loewe.js.
import * as THREE from 'three';
import { CELL, FITTING, ORNAMENT } from './materials/townhall.js';
import { kit, shapes } from './shapes.js';

export const rect = (x, y, w, h) => ({ x, y, w, h }), arch = (x, y, w, h, rise = w / 2) => ({ x, y, w, h, rise }); // openings: x their middle, y their lower edge

const WHITE = '#f1efe8';

// One stretch of building: a kit with its own frame, into which walls, windows and flowers are set.
export function builder(world, origin, front, height, cut) { const base = kit(world, origin, front, height); return tools(base, base.add, cut); }
const AGED = new Set(['rubble', 'roughcast', 'boards', 'render', 'tiles', 'slates', 'ashlar', 'brickwall', 'enamel', 'ceramic', 'steelwork', 'cladding']); // surfaces that know how the weather treated them (materials/weather.js)
export function tools(base, put, cut = new Set()) { // cut: colours of 'render' that are cut stone
  const wear = base.wear ??= { age: .75, under: 99 }, add = (mat, g, hex, scale = 4) => { if (mat === 'render' && cut.has(hex)) mat = 'ashlar'; // under: the height of the ledge above, from which rain runs down
    g = g.index ? g.toNonIndexed() : g; if (AGED.has(mat)) { const p = g.attributes.position, l = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { l[i * 2] = 1 + wear.age; l[i * 2 + 1] = wear.under < 99 ? Math.max(0, wear.under - p.getY(i)) : 99; } g.setAttribute('old', new THREE.BufferAttribute(l, 2)); } put(mat, g, hex, scale);
  }, k = { ...base, ...shapes(add), add }; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, tile = (name) => { const n = ORNAMENT[name] ?? FITTING[name]; return [n % CELL, Math.floor(n / CELL)]; };
  const outline = ({ x, y, w, h, rise = 0 }, less = 0, S = THREE.Shape) => { // an opening: straight, or with an arch that rises so far; less: smaller by that on every side
    const s = new S(), r = w / 2 - less, up = rise && Math.max(.05, rise - less); y += less; h -= 2 * less; const foot = y + h - up; s.moveTo(x - r, y); s.lineTo(x + r, y); s.lineTo(x + r, foot);
    if (up) for (let i = 1; i < 14; i++) { const a = i * Math.PI / 14; s.lineTo(x + Math.cos(a) * r, foot + Math.sin(a) * up); } s.lineTo(x - r, foot); s.closePath(); return s;
  };
  const oval = (x, y, a, b, S = THREE.Path) => { const s = new S(); for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; s[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * a, y + Math.sin(t) * b); } s.closePath(); return s; };
  const slab = (mat, hex, shape, z0, z1, scale = 4) => k.add(mat, new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, steps: 1 }).translate(0, 0, z0), hex, scale);
  const plate = (points) => { const s = new THREE.Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
  const wall = (mat, hex, points, holes, z0, z1, scale) => { const s = plate(points); for (const h of holes) s.holes.push(h.oval ? oval(h.x, h.y, h.w / 2, h.h / 2) : outline(h, 0, THREE.Path)); slab(mat, hex, s, z0, z1, scale); };
  const lay = (g, [u0, v0, u1, v1], x0, y0, w, h) => { const p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, u0 + (p.getX(i) - x0) / w * (u1 - u0), v0 + (p.getY(i) - y0) / h * (v1 - v0)); return g; };
  const picture = (name, x, y, w, h, z, { turn = 0, part = [0, 0, 1, 1], hex = '#fff', shape, tilt = 0 } = {}) => { // an ornament, y: its lower edge; part: which share of the picture
    const [c, r] = tile(name), e = .002, box = [(c + part[0]) / CELL + e, 1 - (r + 1 - part[1]) / CELL + e, (c + part[2]) / CELL - e, 1 - (r + 1 - part[3]) / CELL - e], g = shape ? new THREE.ShapeGeometry(shape) : new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
    k.add(name in ORNAMENT ? 'ornaments' : 'fittings', shape ? lay(g, box, x - w / 2, y, w, h).translate(0, 0, z) : lay(g, box, -w / 2, 0, w, h).rotateX(tilt).rotateY(turn).translate(x, y, z), hex, 0);
  };
  const bar = (x0, x1, y0, y1, z, hex = WHITE, thick = .05) => k.box('render', hex, x0, x1, y0, y1, z, z + thick);
  // A window in an opening of wall(): lights: number of casements side by side; panes: [columns, rows] in each; transom: height of the crossbar as a share; kind: which glass; sky: how bright a sky it mirrors, at most.
  const glaze = (o, z, { lights = 2, panes = [1, 3], transom, kind, hex = WHITE, frame = .07, sky = k.sky ?? 1 } = {}) => {
    const { x, y, w, h, rise = 0 } = o, r = w / 2, foot = y + h - rise, top = (X) => (rise ? foot + rise * Math.sqrt(Math.max(0, 1 - ((X - x) / r) ** 2)) : y + h), half = (Y) => (Y > foot && rise ? r * Math.sqrt(Math.max(0, 1 - ((Y - foot) / rise) ** 2)) : r), g = kind ?? [0, 0, 1, 1, 3, 0, 1][Math.floor(rnd() * 7)];
    const shape = o.oval ? oval(x, y, w / 2, h / 2, THREE.Shape) : outline(o), t = (.97 + rnd() * .06) * (sky > 1 ? 1 + (sky - 1) * rnd() : 1); k.add('panes', lay(new THREE.ShapeGeometry(shape), [g / 4 + .004, .01, g / 4 + .246, .99], x - r, o.oval ? y - h / 2 : y, w, h).translate(0, 0, z), new THREE.Color(t, t, t), 0);
    const ring = o.oval ? oval(x, y, w / 2, h / 2, THREE.Shape) : outline(o); ring.holes.push(o.oval ? oval(x, y, w / 2 - frame, h / 2 - frame) : outline(o, frame, THREE.Path)); slab('render', hex, ring, z, z + .08);
    if (o.oval) { bar(x - .035, x + .035, y - h / 2, y + h / 2, z, hex); return; }
    for (let i = 1; i < lights; i++) { const X = x - r + w * i / lights; bar(X - .05, X + .05, y, top(X), z, hex, .09); }
    if (transom) { const Y = y + h * transom, a = half(Y); bar(x - a, x + a, Y - .05, Y + .05, z, hex, .1); }
    for (let i = 0; i < lights; i++) for (let c = 1; c < panes[0]; c++) { const X = x - r + w * (i + c / panes[0]) / lights; bar(X - .014, X + .014, y, top(X), z, hex, .035); }
    for (let j = 1; j < panes[1]; j++) { const Y = y + h * j / panes[1], a = half(Y); if (transom && Math.abs(Y - y - h * transom) < .09) continue; bar(x - a, x + a, Y - .014, Y + .014, z, hex, .035); }
  };
  // Geraniums in a box under a window: cards all round a long bolster, that hang down unevenly in front.
  const flowers = (x, y, w, z, { deep = .3, fall = .62 } = {}) => {
    k.box('render', '#2f3a22', x - w / 2 + .08, x + w / 2 - .08, y - .24, y + .02, z, z + .24); const n = Math.round(w * 58), p = [], q = [], N = [], c = [], sway = rnd() * 9;
    for (let i = 0; i < n; i++) {
      const t = (i + rnd()) / n, a = -.5 + rnd() * 2.7, end = Math.min(1, Math.min(t, 1 - t) * 7 + .45), hang = fall * (.72 + .28 * Math.sin(t * w * 3.1 + sway) + .1 * Math.sin(t * w * 8.3)), r = (.72 + .32 * rnd()) * end, cx = x - w / 2 + t * w, dz = Math.cos(a - .4) * r, dy = Math.sin(a - .4) * r, C = [cx, y - .1 + dy * (dy > 0 ? .3 : hang), z + .1 + Math.max(0, dz) * deep];
      const m = new THREE.Vector3((rnd() - .5) * .9, .35 + dy * .6, .9).normalize(), s = .13 + rnd() * .1, turn = rnd() * 6.3, side = new THREE.Vector3(Math.cos(turn), Math.sin(turn), 0).cross(m).normalize(), up = new THREE.Vector3().crossVectors(m, side), leaf = dy < -.2 ? rnd() < .26 : rnd() < .13, f = leaf ? 3 : Math.floor(rnd() * 3), u = f % 2 / 2 + .004, v = 1 - (f >> 1) / 2 - .496, light = (.62 + .38 * Math.min(1, .55 + dy * .3 + dz * .5)) * (.82 + rnd() * .3);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(C[0] + (side.x * i + up.x * j) * s, C[1] + (side.y * i + up.y * j) * s, C[2] + (side.z * i + up.z * j) * s + rnd() * .004); q.push(u + (i + 1) / 2 * .492, v + (j + 1) / 2 * .492); N.push(m.x * .5, .45, .85); c.push(light, light, light); }
    }
    const g = new THREE.BufferGeometry(); for (const [name, l, d] of [['position', p, 3], ['normal', N, 3], ['uv', q, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(l, d)); g.normalizeNormals(); k.add('blooms', g, '#fff', 0); g.attributes.color.array.set(c);
  };
  const pipe = (x, z, y0, y1, hex = '#2e2f2d', r = .055) => { k.round('render', hex, x, z, [[r, y0], [r, y1]], 8); for (let y = y0 + 1.2; y < y1; y += 2.6) k.round('render', hex, x, z, [[r + .018, y], [r + .018, y + .07]], 8); };
  return { ...k, k, within: (add) => tools(base, add, cut), rnd, outline, slab, plate, wall, picture, bar, glaze, flowers, pipe };
}

// The same tools in a turned frame: x along one side of the bay, z out of it.
export function sub(b, matrix) {
  const add = (mat, g, hex, scale = 4) => { // the pattern follows the side before it is turned
    if (scale) { const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, q = n.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(q.getX(i)), ay = Math.abs(q.getY(i)); u[i * 2] = (ax > .7 ? p.getZ(i) : p.getX(i)) / scale; u[i * 2 + 1] = (ay > .7 ? p.getZ(i) : p.getY(i)) / scale; } n.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g = n; }
    b.k.add(mat, g.applyMatrix4(matrix), hex, 0);
  };
  return b.within(add);
}
// The same for one side of a building: x along it from the left as seen from outside, z out of it; turn: 0 front, 90 right side, 180 back, -90 left side.
export const side = (b, x, z, turn = 0) => sub(b, new THREE.Matrix4().makeRotationY(turn * Math.PI / 180).setPosition(x, 0, z));
