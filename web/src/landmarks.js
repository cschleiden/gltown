// The landmarks round the market square. Their walls and roofs are surveyed (houses.js); stone, colours, windows and
// ornaments are ours, made after photographs. Each has its own frame: x to the right along the front, y up, z out of the front.
import * as THREE from 'three';
import { mergeGeometries } from './merge.js';

const WHITE = '#f0ece3', STONE = '#b9b8b8', SAND = '#dccfb4', SLATE = '#3d4148', RED = '#8c4a34', COPPER = '#7fa893', OXIDE = '#813d35', YELLOW = '#dfb35c', GREY = '#54565b', INN = '#8a4b43', TIMBER = '#33261f';

const pictures = (tile) => [tile % 4 / 4 + .001, 1 - Math.floor(tile / 4) / 4 - .249];
// A picture from the sheet of openings on a wall that houses.js has just built.
function opening(ctx, side, tile, s, y, w, h, out = .06) {
  const o = ctx.bin.at(ctx.hx, ctx.hz, 'openings'), [u, v] = pictures(tile), n = side.n;
  for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = side.at(s + (i - .5) * w, ctx.base + y + j * h); ctx.bin.put(o, [p[0] + n[0] * out, p[1], p[2] + n[2] * out], n, u + i * .248, v + j * .248, ctx.white); }
}
const rows = (list, every) => (ctx) => { // the same windows all along each wall
  for (const side of ctx.sides) { const n = Math.floor((side.w - .5) / every); if (n < 1) continue; const step = side.w / n; for (let i = 0; i < n; i++) for (const [tile, y, w, h] of list) if (side.y0 < ctx.base + 2 && ctx.base + y + h < side.eave - .2) opening(ctx, side, tile, side.s0 + step * (i + .5), y, w, h); }
};
function modules(ctx) { // Böhm's facade: window boxes under metal awnings, over a tiled ground floor
  const o = ctx.bin.at(ctx.hx, ctx.hz, 'panel'), red = new THREE.Color(OXIDE), dark = new THREE.Color('#5f2d27'), brick = new THREE.Color('#a35f3f');
  const quad = (name, side, pts, n, c) => { const q = name === 'panel' ? o : ctx.bin.at(ctx.hx, ctx.hz, name); for (const i of [0, 1, 2, 0, 2, 3]) { const [s, y, z] = pts[i], p = side.at(s, ctx.base + y); ctx.bin.put(q, [p[0] + side.n[0] * z, p[1], p[2] + side.n[2] * z], n, s / 2.6, y / 2.6, c); } };
  for (const side of ctx.sides) {
    const m = side.at((side.s0 + side.s1) / 2, 0), u = (m[0] - 47) * .447 + (m[2] - 24.8) * .894;
    if (u < -3.3) { quad('render', side, [[side.s0, -.5, .04], [side.s1, -.5, .04], [side.s1, side.y1 - ctx.base, .04], [side.s0, side.y1 - ctx.base, .04]], side.n, new THREE.Color(INN)); continue; }
    if (u < 14.4 && side.y1 - ctx.base > 5) { // the old house: painted plaster with white windows
      quad('render', side, [[side.s0, -.5, .04], [side.s1, -.5, .04], [side.s1, side.y1 - ctx.base, .04], [side.s0, side.y1 - ctx.base, .04]], side.n, new THREE.Color(INN)); const k = Math.floor(side.w / 2.9), h = side.eave - ctx.base;
      for (let i = 0; i < k; i++) for (const [t, y, w, H] of [[1, 1, 1.5, 2.9], [0, 5.6, 1.4, 2.2], [0, 9.6, 1.4, 2]]) if (y + H < h - .3) opening(ctx, side, t, side.s0 + side.w * (i + .5) / k, y, w, H, .1); continue;
    }
    if (side.y1 - ctx.base < 9 || side.y0 > ctx.base + 2) continue; const { s0, s1, n, w } = side, t = [n[2], 0, -n[0]], back = t.map((v) => -v), up = [0, 1, 0], down = [0, -1, 0];
    if (w > 1) quad('render', side, [[s0, -.5, .05], [s1, -.5, .05], [s1, 3.5, .05], [s0, 3.5, .05]], n, brick);
    const k = Math.floor(w / 3.7); if (k < 1) continue; const step = w / k;
    for (let i = 0; i < k; i++) {
      const c = s0 + step * (i + .5); opening(ctx, side, (i + Math.round(w)) % 5 === 2 ? 10 : 7, c, .15, 2.5, 2.8, .1);
      for (const y of [4.1, 7.8]) { const a = c - 1.25, b = c + 1.25, d = .95;
        quad('panel', side, [[a, y, d], [b, y, d], [b, y + 3, d], [a, y + 3, d]], n, red); quad('panel', side, [[b, y, d], [b, y, 0], [b, y + 3, 0], [b, y + 3, d]], t, red); quad('panel', side, [[a, y, 0], [a, y, d], [a, y + 3, d], [a, y + 3, 0]], back, red);
        quad('panel', side, [[a, y, 0], [b, y, 0], [b, y, d], [a, y, d]], down, dark); quad('panel', side, [[a, y + 3, d], [b, y + 3, d], [b, y + 3, 0], [a, y + 3, 0]], up, red);
        const m = new THREE.Vector3(n[0], 1.2, n[2]).normalize().toArray(); quad('panel', side, [[a - .15, y + 2.35, d + .75], [b + .15, y + 2.35, d + .75], [b + .15, y + 3.05, d], [a - .15, y + 3.05, d]], m, dark); quad('panel', side, [[b + .15, y + 2.34, d + .75], [a - .15, y + 2.34, d + .75], [a - .15, y + 3, d], [b + .15, y + 3, d]], m.map((v) => -v), dark);
        opening(ctx, side, 7, c, y + 1, 2.2, 1.45, d + .03); }
    }
  }
}

const near = (x, z, X, Z) => Math.hypot(x - X, z - Z) < 1.5;
export const LOOKS = {
  'Altes Rathaus': (x, z) => ({ roof: RED, scale: 4, ...(near(x, z, -35, -51.9) ? { cloth: 'stone', wall: STONE } : { cloth: 'render', wall: WHITE }), details: near(x, z, -6.5, -40.3) || near(x, z, -21.4, -55.7) ? rows([[0, 1.4, 1.5, 1.6], [0, 5, 1.5, 1.8]], 3.4) : undefined }),
  'St. Laurentius': (x, z, h) => ({ bald: h > 30, roof: SLATE, cloth: 'stone', wall: '#d6d5d2', scale: 4 }),
  'Bergischer Löwe': (x, z) => ({ hidden: near(x, z, 53.3, 40.9), roof: '#a5806c', cloth: 'panel', wall: OXIDE, scale: 2.6, details: modules,
    lower: (X, Z) => { const [u, v] = [(X - 47) * .447 + (Z - 24.8) * .894, (X - 47) * -.894 + (Z - 24.8) * .447]; return u < -3.3 ? 4.6 : u < 6 && v < -20 ? 9.5 : 99; } }),
  'Villa Zanders': () => ({ roof: SLATE, cloth: 'band', wall: '#ffffff', scale: 4.6, details: rows([[2, 1.5, 1.5, 2.1], [2, 5.1, 1.8, 3.4], [2, 9.9, 1.6, 1.9]], 3.2) }),
  Gnadenkirche: (x, z, h) => ({ hidden: near(x, z, 333.7, 48), roof: '#5a5c60', cloth: 'render', wall: YELLOW, scale: 5, bald: h > 20, details: h > 20 ? rows([[14, 11.6, 1, 1.4]], 3) : rows([[5, 2.4, 1.9, 3.6]], 4.2) }),
  'Alter Wasserturm': () => ({ roof: '#77726a', cloth: 'stone', wall: '#8d877b', scale: 4 }),
};

function kit(world, origin, front, base) { // collects shapes in the frame of one landmark
  const v = new THREE.Vector3(front[0], 0, front[1]).normalize(), m = new THREE.Matrix4().makeBasis(new THREE.Vector3(v.z, 0, -v.x), new THREE.Vector3(0, 1, 0), v).setPosition(origin[0], base - 80, origin[1]), parts = new Map();
  const add = (mat, g, hex, scale = 4) => {
    g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (scale) { const p = g.attributes.position, q = g.attributes.normal, u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const ax = Math.abs(q.getX(i)), ay = Math.abs(q.getY(i)); u[i * 2] = (ax > .7 ? p.getZ(i) : p.getX(i)) / scale; u[i * 2 + 1] = (ay > .7 ? p.getZ(i) : p.getY(i)) / scale; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
    g.applyMatrix4(m); (parts.get(mat) ?? parts.set(mat, []).get(mat)).push(g);
  };
  const flat = (points) => { const g = new THREE.BufferGeometry(), p = []; for (let i = 1; i < points.length - 1; i++) p.push(...points[0], ...points[i], ...points[i + 1]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  return {
    add, face: (mat, hex, points, scale) => add(mat, flat(points), hex, scale),
    box: (mat, hex, x0, x1, y0, y1, z0, z1, scale) => add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex, scale),
    round: (mat, hex, x, z, profile, n = 20) => add(mat, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n).translate(x, 0, z), hex, 3),
    open: (tile, x, y, w, h, z, turn = 0) => { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, .05), [u, t] = pictures(tile), q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, u + q.getX(i) * .248, t + q.getY(i) * .248); add('openings', g.rotateY(turn).translate(x, y, z), '#fff', 0); },
    gable(mat, hex, x0, x1, y0, y1, z0, z1) { const c = (x0 + x1) / 2; this.face(mat, hex, [[x0, y0, z1], [x1, y0, z1], [c, y1, z1]]); this.face(mat, hex, [[x1, y0, z0], [x0, y0, z0], [c, y1, z0]]); },
    ridge(hex, x0, x1, y0, y1, z0, z1, mat = [SLATE, GREY].includes(hex) ? 'slates' : 'tiles') { const c = (x0 + x1) / 2; this.face(mat, hex, [[x0, y0, z0], [x0, y0, z1], [c, y1, z1], [c, y1, z0]], 3.4); this.face(mat, hex, [[x1, y0, z1], [x1, y0, z0], [c, y1, z0], [c, y1, z1]], 3.4); },
    post(x, z, r) { const p = new THREE.Vector3(x, 0, z).applyMatrix4(m); world.trunk(p.x, p.z, r); },
    done(mats) { const g = new THREE.Group(); for (const [k, l] of parts) { const o = new THREE.Mesh(mergeGeometries(l), mats[k]); o.castShadow = k !== 'openings'; o.receiveShadow = true; g.add(o); } return g; },
  };
}

function rathaus(world) {
  const k = kit(world, [-35.4, -33.6], [5, 17.9], 86), F = .1, flowers = (x, y, w, z) => k.open(9, x, y - .35, w, .75, z + .16);
  for (const x of [2.7, 7.1, 11.5, 15.9]) { k.open(1, x, 7.7, 2.1, 3.5, F); flowers(x, 7.6, 2.4, F); }
  for (const x of [2.7, 15.9]) { k.open(4, x, 4.1, 2.5, 2, F); flowers(x, 4.1, 2.6, F); } for (const x of [6, 12.6]) k.open(0, x, 4, 1.7, 2.1, F); for (const x of [2, 3.5, 15.1, 16.6]) k.open(14, x, .9, 1, 1, F);
  k.box('render', SAND, 7.2, 11.4, .2, 5.9, F, F + .22); k.face('render', SAND, [[7, 5.9, F + .24], [11.6, 5.9, F + .24], [9.3, 7.3, F + .24]]); k.open(3, 9.3, .4, 2.8, 4.8, F + .22); k.box('render', '#b5aa95', 7.4, 11.2, -.4, .4, F, F + 1.6);
  k.box('render', SAND, 0, 18.8, 11.9, 12.2, F, F + .32);
  for (const [a, b, tile] of [[.2, 9.35, 6], [9.35, 18.6, 12]]) { const c = (a + b) / 2; k.gable('stone', '#c6bfb2', a, b, 12.2, 19, F - .3, F + .2); k.ridge(RED, a + .1, b - .1, 12.1, 18.85, -7, F - .1); k.open(tile, c, 13.1, 2, 2, F + .2); k.open(4, c, 15.7, 1, 1.1, F + .2); k.round('render', SAND, c, F, [[.16, 18.8], [.16, 19.6], [.3, 19.75], [0, 20.4]], 8); for (const d of [-3, -1.6, 1.6, 3]) k.box('render', SAND, c + d - .12, c + d + .12, 12.2, 19 - Math.abs(d) * 1.47 - .25, F + .2, F + .3); }
  for (const x of [0, 18.7]) { k.round('stone', '#c6bfb2', x, F, [[.1, 9.4], [1.05, 11], [1.05, 16.4]], 8); k.round('slates', SLATE, x, F, [[1.3, 16.3], [.55, 17.6], [0, 19.3]], 8); for (const t of [-.8, 0, .8]) k.open(14, x + Math.sin(t) * 1.02, 14.6, .55, 1.1, F + Math.cos(t) * 1.02, t); }
  k.box('render', COPPER, 8.5, 11.7, 23.6, 24.9, -10.3, -7.1); k.round('render', '#dfe6df', 10.1, -8.7, [[1.15, 24.9], [1.15, 27.2]], 8); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; k.open(5, 10.1 + Math.sin(a) * 1.06, 25.1, .75, 1.9, -8.7 + Math.cos(a) * 1.06, a); } k.round('render', COPPER, 10.1, -8.7, [[1.5, 27.2], [1.35, 27.9], [.8, 28.7], [.25, 29.1], [.2, 29.8], [0, 31]], 12);
  const L = -3.1; for (const x of [-11, -5.7]) { k.open(0, x, 4.2, 3, 1.7, L); flowers(x, 4.2, 3.1, L); } for (const x of [-12.2, -10.5, -6.1, -4.4]) { k.open(0, x, 7.4, 1.4, 2.2, L); flowers(x, 7.4, 1.6, L); k.open(0, x, 11, 1.2, 1.5, L); flowers(x, 11, 1.4, L); k.open(14, x, 1.1, 1, 1, L); }
  k.open(11, -8.3, 6.6, 2.2, 4.4, L); k.box('render', TIMBER, -9.7, -6.9, 11.1, 11.35, L, L + .7);
  for (const z of [-5.4, -8.4, -11.4, -14.4]) for (const [y, h] of [[1.4, 1.8], [4.6, 2], [8, 2]]) k.open(0, -13.7, y, 1.5, h, z, -Math.PI / 2);
  const R = 2.3; for (const x of [21, 26.1]) { k.open(1, x, 1.7, 2.7, 2.8, R); flowers(x, 1.7, 2.8, R); }
  for (const y of [5, 8.1]) k.box('render', TIMBER, 18.9, 28.2, y, y + .28, R, R + .1); for (const x of [18.95, 19.6, 21.7, 22.2, 24.7, 25.2, 27.4, 27.95]) k.box('render', TIMBER, x, x + .22, 5, 8.2, R, R + .08); k.box('render', TIMBER, 18.9, 28.2, 5.95, 6.1, R, R + .07);
  for (const x of [20.75, 26.4]) { k.open(8, x, 6.1, 1.9, 1.9, R + .06); flowers(x, 6.1, 1.4, R); }
  k.box('render', TIMBER, 22.35, 24.75, 5, 8.3, R, R + 1); k.open(0, 23.55, 6.3, 2.1, 1.8, R + 1); k.open(9, 23.55, 5.5, 2.6, 1, R + 1.15); for (const s of [-1, 1]) k.open(0, 23.55 + s * 1.2, 6.3, .8, 1.8, R + .5, s * Math.PI / 2); k.round('render', TIMBER, 23.55, R + .3, [[.15, 3.6], [.9, 5]], 8); k.round('render', '#b5aa95', 23.55, R + .35, [[.25, 0], [.25, 3.8]], 10); k.ridge(RED, 22.1, 25, 8.25, 9.8, -1, R + 1.3); k.gable('tiles', RED, 22.1, 25, 8.25, 9.8, -1, R + 1.25);
  k.box('render', TIMBER, 20.2, 27, 10, 11.7, -3, .5); for (let i = 0; i < 5; i++) k.open(0, 21 + i * 1.3, 10.3, 1.15, 1.2, .5); k.face('tiles', RED, [[20, 11.65, .9], [27.2, 11.65, .9], [27.2, 13.6, -3.4], [20, 13.6, -3.4]], 3.4);
  return k;
}

function laurentius(world) {
  const k = kit(world, [31.6, -27.7], [1.4, 4.9], 85.9), c = [3.38, -3.55], H = Math.PI / 2;
  for (let i = 0; i < 4; i++) { // the four sides of the tower
    const a = i * H, s = Math.sin(a), q = Math.cos(a), at = (x, z) => [c[0] + x * q + z * s, c[1] - x * s + z * q], op = (t, x, y, w, h) => { const p = at(x, 3.47); k.open(t, p[0], y, w, h, p[1], a); }, P = (x, y, z) => { const p = at(x, z); return [p[0], y, p[1]]; };
    for (const x of [-1.45, 1.45]) { op(4, x, 20.6, 1.9, 2.9); op(5, x, 15.6, .9, 1.9); } op(4, 0, 26.6, 1.7, 2); op(5, 0, 7.6, 1.8, 4.6); if (i !== 1) op(5, 0, 2, 1, 2);
    k.face('stone', '#d6d5d2', [P(-3.45, 25.4, 3.5), P(3.45, 25.4, 3.5), P(0, 31.2, 3.5)]); k.face('slates', SLATE, [P(-3.7, 25.2, 3.7), P(0, 31.5, 3.7), P(0, 37.4, 0)], 3.4); k.face('slates', SLATE, [P(0, 31.5, 3.7), P(3.7, 25.2, 3.7), P(0, 37.4, 0)], 3.4);
    for (const x of [-3.2, 0, 3.2]) { const e = [at(x - .28, 3.4), at(x + .28, 3.62)]; if (x || i % 2 === 0) k.box('render', SAND, Math.min(e[0][0], e[1][0]), Math.max(e[0][0], e[1][0]), 14.9, 25.2, Math.min(e[0][1], e[1][1]), Math.max(e[0][1], e[1][1])); }
  }
  for (const y of [14.6, 19.6, 25.2]) k.box('render', SAND, c[0] - 3.72, c[0] + 3.72, y, y + .32, c[1] - 3.75, c[1] + 3.75);
  k.round('render', '#c9a24a', c[0], c[1], [[.1, 37], [.1, 38.2], [.3, 38.4], [.1, 38.7], [.05, 40], [0, 40]], 8);
  k.open(3, -.05, .1, 2.8, 4, c[1], -H);
  for (const x of [15.2, 18.6, 22, 25.4]) { k.open(5, x, 8.4, 1.5, 3.4, 4.3); k.open(5, x, 8.4, 1.5, 3.4, -11.5, Math.PI); k.open(5, x - 1, 1.1, 1, 2, 7.95); k.open(5, x - 1, 1.1, 1, 2, -15.4, Math.PI); }
  for (const x of [35.4, 40]) { k.open(5, x, 5.6, 1.5, 4, 7.45); k.open(5, x, 5.6, 1.5, 4, -15.5, Math.PI); } k.open(5, 37.7, 6.2, 2, 6, 7.45); k.open(5, 37.6, 6.2, 2, 6, -15.5, Math.PI);
  for (const t of [-1, -.35, .35, 1]) k.open(5, 47.6 + Math.cos(t) * 3.75, 5, 1.2, 3.4, -3.85 + Math.sin(t) * 3.95, H - t);
  k.box('stone', '#d6d5d2', 5, 5.2, -.4, 6, 3.4, 8.7); k.open(3, 5, .1, 2.2, 3.4, 6, -H); // the survey leaves this porch open
  k.box('render', '#b57a66', 28.6, 31.3, .1, 3.4, 10.35, 10.5); for (const x of [29.25, 30.65]) k.open(3, x, .1, 1.2, 2.9, 10.5);
  return k;
}

function loewe(world) {
  const k = kit(world, [47, 24.8], [-.9, .45], 86.1), X = 18, Z = .22, R = 1.6;
  k.round('panel', OXIDE, X, Z, [[R, -.5], [R, 15.4]], 28); k.round('panel', '#5f2d27', X, Z, [[R + .12, 15.4], [R + .12, 15.8], [0, 16.5]], 28); for (let f = 0; f < 4; f++) for (let i = 0; i < 9; i++) { const a = -1.9 + i * .47; k.open(7, X + Math.sin(a) * R, 2 + f * 3.4, .7, 1.9, Z + Math.cos(a) * R, a); }
  k.box('panel', OXIDE, X - .9, X + .9, 8, 10.6, -4, -1); // the bridge to the house
  for (let i = 0; i < 6; i++) { const x = 17.5 + i * 3.4; k.box('panel', OXIDE, x, x + 2.2, 12, 14.2, -6.5, -3.9); k.open(7, x + 1.1, 12.7, 1.9, 1.2, -3.9); }
  k.round('render', INN, 2.3, -3.7, [[4.7, -.5], [4.7, 9.6]], 32); k.round('render', WHITE, 2.3, -3.7, [[4.7, 9.5], [5, 9.7], [5, 10.1], [0, 10.1]], 32); k.round('render', COPPER, 2.3, -3.7, [[4.65, 10.1], [4, 11.2], [2.7, 12.3], [1, 13], [.4, 13.1], [.35, 13.9], [0, 14.4]], 28);
  for (let i = 0; i < 7; i++) { const a = -1.35 + i * .45, x = 2.3 + Math.sin(a) * 4.7, z = -3.7 + Math.cos(a) * 4.7; k.open(1, x, 1, 1.4, 2.9, z, a); k.open(0, x, 5.6, 1.3, 2.2, z, a); } // the round front of the old house
  const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 1024; c.canvas.height = 64; c.fillStyle = '#6d2a22'; c.fillRect(0, 0, 1024, 64); c.fillStyle = '#efe6dc'; c.font = '600 46px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BÜRGERHAUS BERGISCHER LÖWE', 512, 34, 980);
  k.sign = [c.canvas, 26.6, 3.45, 11, .69, -2.55]; return k;
}

// The old inn at the corner of the square: arcade, first floor behind a terrace, steep tiled roof between curved gables.
function inn(world) {
  const k = kit(world, [45.03, 11.81], [-.955, .295], 86.1), H = Math.PI / 2, TILE = '#8a4a33', half = [[5, 0], [5, .9], [4.5, 1.2], [4, 1.9], [3.75, 2.8], [3.7, 3.3], [3.1, 3.45], [2.6, 4.1], [2.25, 5], [2.15, 5.9], [1.7, 6.1], [1.3, 6.7], [.95, 7.4], [.8, 7.6], [.75, 8], [.4, 8.4], [0, 8.55]];
  const gable = (x, y, z, turn, size, windows) => { // a curved gable with a white edge; windows: [x, y, width, height]
    const outline = (grow) => new THREE.Shape([...half.map(([a, b]) => [a * size + grow, b * size + (b ? grow : 0)]), ...half.slice(0, -1).reverse().map(([a, b]) => [-a * size - grow, b * size + (b ? grow : 0)])].map((p) => new THREE.Vector2(...p)));
    const put = (mat, g, hex) => k.add(mat, g.rotateY(turn).translate(x, y, z), hex); put('render', new THREE.ExtrudeGeometry(outline(.2), { depth: .4, bevelEnabled: false }).translate(0, 0, -.42), WHITE); put('render', new THREE.ExtrudeGeometry(outline(0), { depth: .4, bevelEnabled: false }).translate(0, 0, -.34), INN);
    for (const [b, w] of [[0, 5.1], [3.3, 3.75], [5.95, 2.2]]) put('render', new THREE.BoxGeometry(w * 2 * size, .22, .3).translate(0, b * size + .05, .05), WHITE);
    for (const [a, b, w, h] of windows) k.open(2, x + Math.cos(turn) * a + Math.sin(turn) * .08, y + b, w, h, z - Math.sin(turn) * a + Math.cos(turn) * .08, turn);
  };
  const three = [[-2.6, .75, 1.5, 2.1], [0, .75, 1.5, 2.1], [2.6, .75, 1.5, 2.1], [-1.2, 3.75, 1.2, 1.7], [1.2, 3.75, 1.2, 1.7]];
  k.box('render', INN, 1.2, 10.6, 0, 9.9, -24, -2.2); k.box('render', WHITE, .85, 10.7, 9.6, 9.95, -24.1, -1.85);
  for (const [x, z] of [[1.2, -2.2], [1.2, -24], [1.2, -13]]) k.box('render', WHITE, x - .07, x + .75, 4.6, 9.6, z - .4, z + .07);
  k.ridge(TILE, .7, 11.1, 9.75, 17.3, -24, -2.5); for (const [z0, z1, e] of [[-24, -18.6, 0], [-13.2, -18.6, 1]]) k.face('tiles', TILE, e ? [[1, 9.75, z0], [5.9, 9.75, z0], [5.9, 17.2, z1], [1, 17.2, z1]] : [[5.9, 9.75, z0], [1, 9.75, z0], [1, 17.2, z1], [5.9, 17.2, z1]], 3.4);
  gable(5.9, 9.9, -2.2, 0, .95, three); gable(1.2, 9.9, -18.6, -H, 1, three);
  for (const x of [3, 5.9, 8.4]) k.open(2, x, 5.5, 1.7, 3.2, -2.2); for (let i = 0; i < 8; i++) k.open(i % 2 ? 8 : 2, 1.2, 5.6, 1.6, 2.9, -4 - i * 2.6, -H);
  for (const x of [1.7, 4.7, 7.6]) k.open(1, x, .4, 2.5, 3.3, .14); for (let i = 0; i < 7; i++) k.open(1, -.04, .4, 2.5, 3.3, -2 - i * 3.3, -H);
  k.box('render', WHITE, -.3, 9.3, 4.4, 4.75, -.4, .35); k.box('render', WHITE, -.35, .3, 4.4, 4.75, -24, 0); k.box('render', WHITE, -.05, 9.2, 5.45, 5.6, -.35, -.1); for (let i = 0; i < 21; i++) k.box('render', WHITE, i * .45, i * .45 + (i % 5 ? .14 : .3), 4.7, 5.5, -.32, -.14);
  k.box('render', INN, 9, 12.7, 0, 10, -3.5, 2.1); for (const x of [9, 12.15]) k.box('render', WHITE, x - .06, x + .6, 4.7, 10, -.5, 2.17); k.box('render', WHITE, 8.8, 12.9, 9.7, 10.05, -3.5, 2.35); gable(10.85, 10.05, 2, 0, .33, []); k.open(2, 10.85, 5.4, 1.9, 3.6, 2.1); k.open(1, 10.85, .4, 2.4, 3.3, 2.1); k.box('render', WHITE, 8.9, 12.8, 4.4, 4.75, -3, 2.3);
  for (const z of [-6, -9.5]) { k.box('render', WHITE, .9, 3, 10.3, 12.2, z - .8, z + .8); k.open(0, .9, 10.6, 1.2, 1.4, z, -H); k.face('render', COPPER, [[.7, 12.2, z - 1], [.7, 12.2, z + 1], [3.4, 12.7, z + 1], [3.4, 12.7, z - 1]]); }
  return k;
}

function villa(world) {
  const k = kit(world, [23.9, 74.7], [-4.2, -8.8], 86.1);
  const skirt = (a, b, z, top) => k.face('slates', SLATE, [[a, 13.2, z + .45], [b, 13.2, z + .45], [b, top, z + .05], [a, top, z + .05]], 3.4);
  skirt(-.1, 9.7, 0, 17.4); skirt(17.2, 27.1, 0, 17.4); k.face('slates', SLATE, [[27.35, 13.2, .45], [27.35, 13.2, -8.3], [26.95, 17.4, -8.3], [26.95, 17.4, .05]], 3.4); k.box('render', SAND, 26.8, 27.45, 12.8, 13.25, -8.3, .5);
  for (const [a, b] of [[-.2, 9.7], [17.2, 27.1]]) { // the two pavilions under their slate roofs
    const lo = [[a, 16.6, .1], [b, 16.6, .1], [b, 16.6, -8], [a, 16.6, -8]], hi = [[a + 1.2, 18.7, -1.1], [b - 1.2, 18.7, -1.1], [b - 1.2, 18.7, -6.8], [a + 1.2, 18.7, -6.8]]; for (let i = 0; i < 4; i++) k.face('slates', SLATE, [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], 3.4); k.face('render', '#55585e', hi);
    k.box('render', SAND, a - .1, b + .1, 12.8, 13.25, -.1, .6); for (const d of [-2.6, 0, 2.6]) { const c = (a + b) / 2 + d; k.box('render', SAND, c - .7, c + .7, 13.5, 15.6, -.5, .6); k.open(2, c, 13.7, 1.15, 1.7, .6); k.ridge(SLATE, c - .9, c + .9, 15.5, 16.3, -.6, .85); k.gable('render', SAND, c - .85, c + .85, 15.55, 16.25, -.6, .75); }
  }
  k.gable('band', '#ffffff', 9.7, 17.2, 16.9, 19.6, -2.5, 2.35); k.ridge(SLATE, 9.4, 17.5, 16.7, 19.8, -2.5, 2.6); k.open(1, 13.45, 13.6, 2, 2.6, 2.3); // the raised middle with its gable
  k.box('render', SAND, 9.6, 17.3, 12.8, 13.2, 1.5, 2.7); k.box('render', SAND, 10.3, 16.6, 0, 6.6, 2.3, 3.2); k.gable('render', SAND, 9.8, 17.1, 6.8, 8.6, 2.3, 3.5); k.ridge('#b9ad95', 9.7, 17.2, 6.75, 8.7, 2.3, 3.6, 'render'); k.box('render', '#c9bda4', 9.8, 17.1, 6.5, 6.85, 2.3, 3.5); k.open(3, 13.45, .5, 3.1, 5.6, 3.2); k.box('render', '#b5aa95', 11.4, 15.5, -.3, .5, 2.3, 4.6);
  return k;
}

function gnadenkirche(world) {
  const k = kit(world, [336.7, 50.4], [-.04, -1], 90.1);
  k.round('render', GREY, -.2, -21.8, [[3.7, 14.5], [2.7, 15.5], [1.9, 16], [2.35, 16.9], [2.45, 17.6], [1.9, 18.5], [1, 19.1], [.95, 19.3]], 16); k.round('render', '#efece4', -.2, -21.8, [[.8, 19.3], [.8, 20.6]], 8); k.round('render', GREY, -.2, -21.8, [[1.05, 20.6], [1.3, 21.1], [1, 21.7], [.5, 22], [.3, 23], [.08, 25.8], [0, 27]], 14);
  k.box('render', '#c9c6be', -3.2, 3.2, -.8, .3, -.4, 3.2); for (const x of [-2.6, -.95, .95, 2.6]) { k.round('render', '#f1eee6', x, 2.35, [[.36, .25], [.28, .5], [.24, 4.9], [.38, 5.2]], 14); k.post(x, 2.35, .3); } k.box('render', '#f1eee6', -3, 3, 5.2, 5.8, -.5, 2.8); k.gable('render', '#f1eee6', -3.1, 3.1, 5.8, 7.5, -2, 2.75); k.ridge(GREY, -3.4, 3.4, 5.7, 7.65, -3, 3.1); k.open(3, 0, .3, 1.8, 3.6, -.3); for (const x of [-5, 5]) k.open(5, x, 2.4, 1.7, 3.6, -.4);
  k.round('render', '#e9e6de', -.1, -7.6, [[.9, 13.2], [.9, 15.4]], 8); k.round('render', GREY, -.1, -7.6, [[1.15, 15.4], [.9, 16], [.3, 16.6], [0, 18]], 12); k.open(6, -.1, 14.1, 1.1, 1.1, -6.75);
  return k;
}

function turm(world) {
  const k = kit(world, [212, 165.8], [-1, -.6], world.height(212, 165.8) + 80);
  k.round('stone', '#8d877b', 0, 0, [[4.3, 11.8], [4.85, 12.8], [4.85, 15.3], [4.4, 15.3], [4.4, 14]], 28); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; k.add('stone', new THREE.BoxGeometry(1, .9, .45).translate(0, 15.7, 4.62).rotateY(a), '#8d877b'); k.add('stone', new THREE.BoxGeometry(.35, 1.2, .5).translate(0, 12.3, 4.6).rotateY(a), '#7c766b'); }
  k.round('render', '#a39c8e', 0, 0, [[4.4, 3.6], [4.62, 3.7], [4.62, 3.95], [4.4, 4.1]], 28); for (const [a, y] of [[0, 1.6], [.7, 5], [-.5, 7.6], [.35, 9.6], [-1, 4.8], [2.2, 6], [3.3, 8.6]]) k.open(14, Math.sin(a) * 4.42, y, .8, 1.1, Math.cos(a) * 4.42, a);
  return k;
}

// Each belongs to the tile it stands on.
const PLACES = [[rathaus, -35.4, -33.6], [laurentius, 31.6, -27.7], [loewe, 47, 24.8], [inn, 45, 11.8], [villa, 23.9, 74.7], [gnadenkirche, 336.7, 50.4], [turm, 212, 165.8]];
export function landmarks(world, mats) {
  const group = new THREE.Group();
  for (const [make, x, z] of PLACES) {
    if (!world.has(x, z)) continue;
    const k = make(world); if (k.sign) { const [canvas, x, y, w, h, z] = k.sign, t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, z); mats.sign = new THREE.MeshStandardMaterial({ map: t, roughness: .7, vertexColors: true }); k.add('sign', g, '#fff', 0); }
    group.add(k.done(mats));
  }
  return group;
}
