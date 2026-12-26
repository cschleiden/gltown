// Pannenberg 68 and 68a: a plastered house with a steep tiled roof, and beside it a house of weathered boards with grass on its roof.
// Walls, roofs, dormer and chimneys are measured in the survey, its height map and the aerial photo (sites/pannenberg-68.json). Windows and colours are set by eye; the sides towards the gardens are assumed.
// Frame: x to the right along the front seen from the street, y in metres above the sea, z out of the front. The other sides have frames of their own around the same corner.
import * as THREE from 'three';
import { timber } from './materials/timber.js';
import { builder } from './masonry.js';

const PLASTER = '#a89a85', CREAM = '#e9e1c9', TILE = '#3b3336', DARK = '#352c27', BROWN = '#5d3825', ORANGE = '#8a4d2b', SLATE = '#59655f', ZINC = '#9ea2a1', STEEL = '#b4b9ba', WHITE = '#eeece6', BRICK = '#54403a', WOOD = '#ffffff', STONE = '#a8a49a';
const R = { x: 4.16, y: 105.08, slope: 1.163, z0: -9.36, z1: .32, edge: 8.8 }; // the roof of 68: ridge, fall, gable ends, lower edge
const G = { x: 11.6, y: 102.08, left: .302, right: .279, x0: 7.3, x1: 15.9 }; // and the one of 68a
const BINS = [[15.35, 2.95, '#34363a', '#2a2c2f', .2], [14.7, 3.2, '#d9b417', '#e3c022', .05]]; // place, colours, turn
const steep = (x) => R.y - Math.abs(x - R.x) * R.slope, green = (x) => G.y - (x < G.x ? (G.x - x) * G.left : (x - G.x) * G.right);
const rect = (x, y, w, h) => ({ x, y, w, h }), between = (x0, x1, y0, y1) => rect((x0 + x1) / 2, y0, x1 - x0, y1 - y0);

export function pannenberg(world, site) {
  const [X, Z, a] = site.at, c = Math.cos(a), s = Math.sin(a), at = (x, z) => [X + x * c + z * s, Z - x * s + z * c], mats = world.mats; if (!mats.planks) Object.assign(mats, timber(world.city.anisotropy));
  const side = (n) => { const p = at(...n), b = builder(world, [X, Z], [p[0] - X, p[1] - Z], 0); return extend(b); };
  const front = side([0, 1]), west = side([1, 0]), rear = side([0, -1]), east = side([-1, 0]); // west: x runs from the street to the garden, z is x of the front
  plaster(front, west, rear, east); wooden(front, west, rear, east); outside(front);
  const edge = (P, top) => { const q = P.map((p) => at(...p)); world.solid([q]); q.forEach((p, i) => world.wall(p, q[(i + 1) % q.length], top - 80)); };
  edge([[0, 0], [8.32, 0], [8.32, -9.04], [0, -9.04]], 104); edge([[0, -9.04], [7.6, -9.04], [7.6, -17.5], [0, -17.5]], 99.5); edge([[7.6, -9.04], [15.2, -9.04], [15.2, -17.55], [7.6, -17.55]], 101.5);
  for (const [x, z] of BINS) edge([[x - .3, z - .3], [x + .3, z - .3], [x + .3, z + .3], [x - .3, z + .3]], 97.1);
  const floor = (x0, x1, z0, z1, y0, y1 = y0, y2 = y1, y3 = y0) => world.deck([[x0, z0, y0], [x1, z0, y1], [x1, z1, y2], [x0, z1, y3]].map(([x, z, y]) => { const [p, q] = at(x, z); return [p, y - 80 + .1, q]; })); // corners: left and right at the back, right and left in front
  floor(4.2, 5.95, 0, 1.3, 96.6); floor(2.9, 4.2, 0, 1.3, 95.95, 96.6, 96.6, 95.95); floor(10, 12, -9.04, -7.85, 96.05); floor(10.2, 11.8, -7.85, -6.25, 96.05, 96.05, 95.25, 95.25);
  const all = new THREE.Group(); for (const b of [front, west, rear, east]) all.add(...b.k.done(mats).children); return all;
}

// What a builder needs besides for these two: rods, slabs that lie on a slope, windows with a slanted top, plants.
export function extend(b) {
  const { k, rnd } = b, V = (p) => new THREE.Vector3(...p);
  const rod = (p, q, r, hex, mat = 'render') => { const A = V(p), D = V(q).sub(A), l = D.length(), g = new THREE.CylinderGeometry(r, r, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(...p); k.add(mat, g, hex); };
  const lay = (P, thick, top, under, scale = 4) => { // four corners or more, counter-clockwise seen from outside; top and under: [material, colour]
    const n = new THREE.Vector3().crossVectors(V(P[1]).sub(V(P[0])), V(P[2]).sub(V(P[1]))).normalize().multiplyScalar(-thick), Q = P.map((p) => [p[0] + n.x, p[1] + n.y, p[2] + n.z]);
    k.face(...top, P, scale); k.face(...under, [...Q].reverse(), scale); P.forEach((p, i) => { const j = (i + 1) % P.length; k.face(...under, [p, Q[i], Q[j], P[j]], scale); });
  };
  const glass = (P, kind = 0) => { // a pane of any shape in an upright wall or on a roof; it shows one of the four rooms in the picture (materials/townhall.js)
    const o = V(P[0]), u = V(P[1]).sub(o), v = V(P[P.length - 1]).sub(o), U = u.lengthSq(), W = v.lengthSq(), uv = [], g = new THREE.BufferGeometry(), p = []; for (let i = 1; i < P.length - 1; i++) for (const j of [0, i, i + 1]) { const d = V(P[j]).sub(o); p.push(...P[j]); uv.push(kind / 4 + .006 + .238 * Math.min(1, Math.max(0, d.dot(u) / U)), .01 + .98 * Math.min(1, Math.max(0, d.dot(v) / W))); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); k.add('panes', g, '#fff', 0);
  };
  const cards = (mat, list) => { // leaves, flowers or grass: [x, y, z, half the size, cell of the picture or -1 for all of it, light, upright]
    const p = [], q = [], N = [], c = []; for (const [x, y, z, r, cell, light, upright] of list) { const t = rnd() * 6.3, side = upright ? [Math.cos(t), 0, Math.sin(t)] : [Math.cos(t), Math.sin(t) * .9, Math.sin(t) * .4], up = upright ? [0, 1, 0] : [-Math.sin(t), Math.cos(t), .3], [u, v, w] = cell < 0 ? [0, 0, 1] : [cell % 2 / 2 + .004, 1 - (cell >> 1) / 2 - .496, .492];
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(x + (side[0] * i + up[0] * j) * r, y + (side[1] * i + up[1] * j) * r, z + (side[2] * i + up[2] * j) * r); q.push(u + (i + 1) / 2 * w, v + (j + 1) / 2 * w); N.push(0, .8, .6); c.push(light, light, light); } }
    const g = new THREE.BufferGeometry(); for (const [n, l, d] of [['position', p, 3], ['normal', N, 3], ['uv', q, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, d)); k.add(mat, g, '#fff', 0); g.attributes.color.array.set(c);
  };
  // An opening's frame of wood with a window in it, a sill below; z is the face of the wall, the window lies deep behind it.
  const window = (o, z, { hex = BROWN, lights = 1, transom, kind = 0, deep = .16, rim, sill = rim, blind = 0 } = {}) => {
    b.glaze(o, z - deep, { hex, lights, panes: [1, 1], transom, kind, frame: .075 }); const { x, y, w, h } = o;
    if (blind) k.box('render', '#dfe1de', x - w / 2 + .08, x + w / 2 - .08, y + .08, y + h * blind, z - deep + .01, z - deep + .03);
    if (rim) { b.wall('render', rim, [[x - w / 2 - .09, y - .02], [x + w / 2 + .09, y - .02], [x + w / 2 + .09, y + h + .09], [x - w / 2 - .09, y + h + .09]], [{ ...o, y: y - .02 + 1e-3, h: h + .02 }], z - .02, z + .025); }
    if (sill) k.box('render', sill, x - w / 2 - .13, x + w / 2 + .13, y - .07, y, z - deep, z + .1);
  };
  return { ...b, rod, lay, glass, cards, window };
}

function plaster(f, w, r, e) { // number 68
  const under = .2, H = steep(0) - under, wall = (b, P, holes, z) => { b.k.wear.under = H; b.wall('roughcast', PLASTER, P, holes, z - .3, z); b.k.wear.under = 99; };
  const low = between(1.4, 3.42, 97.7, 98.85), up = [between(2.85, 3.95, 100.05, 101.3), between(5.2, 6.3, 100.05, 101.3)], top = between(4.36, 4.84, 102.75, 103.35), door = between(4.65, 5.65, 96.6, 98.75);
  const gable = (x) => [[0, 94], [8.32, 94], [8.32, H], [R.x, R.y - under], [0, H]].map(([p, y]) => [x * p, y]);
  wall(f, gable(1), [low, ...up, top, door], 0); wall(w, [[.3, 94], [8.74, 94], [8.74, H], [.3, H]], [], 8.32); wall(e, [[-8.74, 94], [-.3, 94], [-.3, H], [-8.74, H]], [between(-3.2, -2, 97.7, 98.9), between(-6.8, -5.6, 97.7, 98.9)], 0);
  const back = [between(-3.4, -2.2, 100.3, 101.5), between(-6.1, -4.9, 100.3, 101.5)]; wall(r, gable(-1).reverse(), back, 9.04);
  f.window(low, 0, { rim: CREAM, lights: 2, kind: 3 }); for (const o of up) f.window(o, 0, { rim: CREAM, kind: 1 }); f.window(top, 0, { rim: CREAM }); for (const [b, z, l] of [[e, 0, [between(-3.2, -2, 97.7, 98.9), between(-6.8, -5.6, 97.7, 98.9)]], [r, 9.04, back]]) for (const o of l) b.window(o, z, { rim: CREAM, lights: 2, kind: 1 });
  // the door, with a light beside its handle, a step and a stair down to the left
  f.box('render', '#e3d9bd', 4.65, 5.65, 96.6, 98.75, -.2, -.14); f.box('render', BROWN, 4.75, 5.55, 96.62, 98.66, -.15, -.1); f.glass([[4.98, 97.6, -.09], [5.32, 97.6, -.09], [5.32, 98.45, -.09], [4.98, 98.45, -.09]]); f.box('render', STEEL, 5.42, 5.45, 97.5, 97.7, -.1, -.05);
  f.wall('render', '#e3d9bd', [[4.5, 96.6], [5.8, 96.6], [5.8, 98.9], [4.5, 98.9]], [{ ...door, y: 96.601 }], -.02, .035);
  f.box('render', STONE, 4.2, 5.95, 94.5, 96.6, 0, 1.3); for (let i = 0; i < 4; i++) f.box('render', i % 2 ? '#9d998f' : STONE, 4.2 - (i + 1) * .32, 4.2 - i * .32, 94.5, 96.44 - i * .16, 0, 1.3);
  const rail = [[2.75, 96.75], [4.2, 97.5], [5.9, 97.5]]; for (let i = 0; i < 2; i++) f.rod([...rail[i], 1.22], [...rail[i + 1], 1.22], .022, STEEL); for (const [x, y, g] of [[2.95, 96.86, 95.6], [4.2, 97.5, 96.6], [5.9, 97.5, 96.6]]) f.rod([x, g, 1.22], [x, y, 1.22], .02, STEEL);
  for (const [x, z, hex] of [[4.4, .25, '#8c4a32'], [5.75, .3, '#8c4a32'], [4.42, .95, '#d6d2c8']]) { f.k.round('render', hex, x, z, [[.1, 96.6], [.15, 96.86], [.16, 96.88], [.13, 96.86], [0, 96.84]], 12); f.cards('blooms', Array.from({ length: 16 }, () => [x + (f.rnd() - .5) * .26, 96.95 + f.rnd() * .2, z + (f.rnd() - .5) * .26, .09, f.rnd() < .5 ? 3 : 0, .9])); }
  // the roof: tiles, those at the gable ends hanging over a dark board, half-round ones on the ridge
  const { z0, z1, edge } = R, foot = steep(edge), tiles = ['tiles', TILE], beam = ['render', DARK]; f.lay([[edge, foot, z1], [edge, foot, z0], [R.x, R.y, z0], [R.x, R.y, z1]], .14, tiles, beam, 3.4); f.lay([[2 * R.x - edge, foot, z0], [2 * R.x - edge, foot, z1], [R.x, R.y, z1], [R.x, R.y, z0]], .14, tiles, beam, 3.4);
  const run = Math.hypot(edge - R.x, R.y - foot), n = 17, tilt = Math.atan(R.slope); for (const z of [z0, z1]) for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + .5) / n, g = new THREE.BoxGeometry(run / n + .05, .2, .05).rotateZ(-s * (tilt - .05)).translate(R.x + s * (edge - R.x) * t, R.y - (R.y - foot) * t - .05, z); f.k.add('render', g, i % 3 ? '#4b3f3b' : '#544743'); }
  for (let i = 0; i < 25; i++) { const l = (z1 - z0) / 25, g = new THREE.CylinderGeometry(.13, .115, l + .04, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(R.x, R.y - .02, z0 + (i + .5) * l); f.k.add('render', g, i % 4 ? '#4b403c' : '#57493f'); }
  for (const s of [-1, 1]) { const x = R.x + s * (edge - R.x + .05); f.rod([x, foot - .06, z0], [x, foot - .06, z1], .07, '#77746e'); } f.pipe(8.42, -.2, 95.3, foot - .06, '#77746e', .045); f.pipe(-.1, -.2, 95.3, foot - .06, '#77746e', .045);
  // the dormer towards the west
  const D = { z0: -6.4, z1: -3.1, x: 7.95, y0: steep(7.95), y1: 101.78, X: 5.15 }, Y = steep(D.X); w.wall('slates', SLATE, [[-D.z1, D.y0 - .1], [-D.z0, D.y0 - .1], [-D.z0, D.y1], [-D.z1, D.y1]], [between(3.5, 4.3, 100.66, 101.6), between(5.3, 6.1, 100.66, 101.6)], D.x - .2, D.x, 3.4);
  for (const o of [between(3.5, 4.3, 100.66, 101.6), between(5.3, 6.1, 100.66, 101.6)]) w.window(o, D.x, { hex: BROWN, sill: ZINC, deep: .1 });
  f.face('slates', SLATE, [[D.X, Y - .15, D.z1], [D.x, D.y0 - .1, D.z1], [D.x, D.y1, D.z1]], 3.4); f.face('slates', SLATE, [[D.x, D.y0 - .1, D.z0], [D.X, Y - .15, D.z0], [D.x, D.y1, D.z0]], 3.4);
  f.lay([[8.33, D.y1 - .24, D.z1 + .16], [8.33, D.y1 - .24, D.z0 - .16], [D.X, Y + .03, D.z0 - .16], [D.X, Y + .03, D.z1 + .16]], .1, ['tiles', '#64503f'], beam, 3.4); f.rod([8.36, D.y1 - .3, D.z0 - .16], [8.36, D.y1 - .3, D.z1 + .16], .05, '#77746e'); f.box('render', ZINC, D.x - .1, 8.12, D.y0 - .17, D.y0 - .08, D.z0 - .05, D.z1 + .05);
  // windows in the roof, one above the other, and two chimneys
  const on = (z0, z1, x0, x1, h, hex, thick) => f.lay([[x1, steep(x1) + h, z1], [x1, steep(x1) + h, z0], [x0, steep(x0) + h, z0], [x0, steep(x0) + h, z1]], thick, ['render', hex], ['render', hex]);
  for (const [z0, z1] of [[-2.15, -1.25], [-7.65, -6.75]]) for (const [x0, x1] of [[4.85, 5.44], [5.52, 6.11]]) { on(z0, z1, x0, x1, .12, '#4a4744', .12); const i = .07, h = .128; f.glass([[x1 - i, steep(x1 - i) + h, z1 - i], [x1 - i, steep(x1 - i) + h, z0 + i], [x0 + i, steep(x0 + i) + h, z0 + i], [x0 + i, steep(x0 + i) + h, z1 - i]], 2); }
  f.box('brickwall', BRICK, 5.05, 5.65, 102.8, 105.95, -4.9, -4.3); f.box('render', '#6d6660', 5, 5.7, 105.95, 106.03, -4.95, -4.25); f.k.round('render', '#3a3a39', 5.35, -4.6, [[.13, 106], [.13, 106.2], [.17, 106.22], [.17, 106.27], [.03, 106.3], [.02, 106.62], [0, 106.62]], 12); f.box('render', ZINC, 4.98, 5.95, steep(5.95) + .02, steep(5.95) + .14, -4.98, -4.22);
  f.box('brickwall', BRICK, 3.25, 3.75, 104, 105.3, -3.75, -3.25); f.box('render', '#6d6660', 3.2, 3.8, 105.3, 105.37, -3.8, -3.2);
  // the low part behind, with a flat roof
  const F = 99.35, back2 = [between(-3.2, -1.2, 96.6, 98.6), between(-6.4, -4.8, 97, 98.6)], beside = [between(-12.6, -11, 97, 98.4), between(-16, -14.4, 97, 98.4)]; wall(r, [[-7.6, 93], [0, 93], [0, F], [-7.6, F]], back2, 17.5); wall(e, [[-17.2, 93], [-9.04, 93], [-9.04, F], [-17.2, F]], beside, 0); for (const o of back2) r.window(o, 17.5, { hex: WHITE, lights: 2, sill: STONE }); for (const o of beside) e.window(o, 0, { hex: WHITE, lights: 2, kind: 1, sill: STONE });
  f.box('gravel', '#a9a69e', 0, 7.6, F - .2, F, -17.5, -9.04, 4); for (const [x0, x1, za, zb] of [[-.12, 7.7, -17.62, -17.4], [-.12, .1, -17.62, -9.04]]) f.box('render', WHITE, x0, x1, F - .16, F + .1, za, zb);
}

function wooden(f, w, r, e) { // number 68a
  const Z = -9.04, thick = .16, eave = (x) => green(x) - thick - .02, wood = (b, P, holes, z, low) => { const s = b.plate(P); for (const h of holes) s.holes.push(h.path ?? b.outline(h, 0, THREE.Path)); b.slab('planks', WOOD, s, z - .1, z + .05); };
  const slim = between(9.14, 9.56, 99.6, 100.75), tall = between(10.3, 10.74, 99.6, 101.2), low = between(12.35, 13.6, 96.8, 98.05), door = between(10.1, 11.55, 96.05, 98.12), T = 100.72, wide = { x0: 12.35, x1: 13.6, y0: 99.72, y1: 101.36, y2: 101.04 };
  const path = new THREE.Path(); path.moveTo(wide.x0, wide.y0); path.lineTo(wide.x1, wide.y0); path.lineTo(wide.x1, wide.y2); path.lineTo(wide.x0, wide.y1); path.closePath();
  f.k.wear.under = 101; f.wall('roughcast', WHITE, [[8.32, 93.5], [15.2, 93.5], [15.2, 98.2], [12.4, 98.2], [12.4, 99.6], [8.32, 99.6]], [low, door], Z - .3, Z);
  wood(f, [[8.32, 99.5], [12.3, 99.5], [12.3, 98.06], [15.2, 98.06], [15.2, eave(15.2)], [G.x, eave(G.x)], [8.32, eave(8.32)]], [slim, tall, { path }], Z);
  f.window(slim, Z + .05, { hex: ORANGE, sill: '#c9cac6', blind: .5 }); f.window(tall, Z + .05, { hex: ORANGE, sill: '#c9cac6', transom: .65, blind: .42 }); f.window(low, Z, { hex: ORANGE, lights: 2, kind: 0, sill: ORANGE }); f.flowers(12.97, 96.9, 1.15, Z - .12, { deep: .22, fall: .2 });
  { const z = Z - .1, { x0, x1, y0, y1, y2 } = wide, bar = (a, c, d, g, t = .05) => f.box('render', ORANGE, a, c, d, g, z, z + t), m = (x0 + x1) / 2; f.glass([[x0, y0, z], [x1, y0, z], [x1, y2, z], [x0, y1, z]], 0); bar(x0, x0 + .07, y0, y1, .09); bar(x1 - .07, x1, y0, y2, .09); bar(x0, x1, y0, y0 + .07, .09); bar(x0, x1, T - .06, T + .06, .11); bar(m - .06, m + .06, y0, T, .1); for (const a of [x0 + .07, m + .06]) { bar(a, a + .05, y0, T, .1); bar(a + .44, a + .5, y0, T, .1); }
    f.lay([[x0, y1 - .08, z + .09], [x1, y2 - .08, z + .09], [x1, y2, z + .09], [x0, y1, z + .09]], .09, ['render', ORANGE], ['render', ORANGE]); for (const a of [x0 + .12, m + .11]) f.box('render', '#e2e4e2', a, a + .4, y0 + .07, y0 + .5, z + .01, z + .03); f.box('render', '#c9cac6', x0 - .06, x1 + .06, y0 - .06, y0, z, Z + .13); }
  // the way in: a light and a door of glass, number, letter box, a lamp, a glass roof on a frame of steel
  { const z = Z - .16; f.window({ ...door }, Z, { hex: ORANGE, sill: 0 }); for (const x of [10.55, 10.62, 11.4]) f.box('render', ORANGE, x, x + .09, 96.05, 98.12, z, z + .09); f.box('render', ORANGE, 10.62, 11.49, 96.05, 96.3, z, z + .08); f.box('render', STEEL, 10.76, 10.79, 96.75, 97.5, z + .07, z + .12); }
  f.box('render', '#26282b', 11.84, 12.16, 97.55, 97.69, Z, Z + .025); f.box('render', '#aeb3b5', 11.8, 12.2, 97, 97.32, Z, Z + .13); f.box('render', '#8f9496', 11.8, 12.2, 97.2, 97.215, Z, Z + .137); f.box('render', '#5d5f60', 11.68, 11.8, 97.72, 97.95, Z, Z + .12);
  { const y = 98.4, o = Z + 1.35, h = 98.72; for (const x of [9, 10.95, 12.9]) f.rod([x, h, Z], [x, y, o], .03, STEEL); f.rod([9, y, o], [12.9, y, o], .035, STEEL); f.rod([9, h, Z + .03], [12.9, h, Z + .03], .03, STEEL); for (const x of [9, 12.9]) f.rod([x, 97.75, Z], [x, y + .02, o - .08], .02, STEEL); f.face('awning', '#fff', [[8.95, y + .05, o + .05], [12.95, y + .05, o + .05], [12.95, h + .05, Z], [8.95, h + .05, Z]]); }
  f.box('render', STONE, 10, 12, 94, 96.05, Z, -7.85); for (let i = 0; i < 5; i++) f.box('render', i % 2 ? STONE : '#99958b', 10.2, 11.8, 94, 95.89 - i * .16, -7.85 + i * .32, -7.53 + i * .32);
  for (const x of [10.15, 11.85]) { f.rod([x, 96.95, Z + .2], [x, 96.95, -7.85], .02, STEEL); f.rod([x, 96.95, -7.85], [x, 96.15, -6.2], .02, STEEL); f.rod([x, 96.15, -6.2], [x, 95.75, -6.2], .02, STEEL); f.rod([x, 95.75, -6.2], [x, 96.55, -7.85], .014, STEEL); for (const [z, g, y] of [[-7.85, 96.0, 96.95], [-6.35, 95.1, 96.2]]) f.rod([x, g, z], [x, y, z], .018, STEEL); }
  // the other sides
  const wall = (b, x0, x1, z, holes) => b.wall('roughcast', WHITE, [[x0, 92], [x1, 92], [x1, 98.2], [x0, 98.2]], holes, z - .3, z), pick = (b, z, l) => { for (const o of l) b.window(o, z + (o.y > 98 ? .05 : 0), { hex: ORANGE, lights: o.w > 1 ? 2 : 1, sill: '#c9cac6', kind: o.w > 1 ? 0 : 1 }); };
  { const up = [between(10.4, 11.6, 99.3, 100.5), between(14.6, 15.8, 99.3, 100.5)], down = [between(10.4, 11.6, 96.2, 97.5), between(14.4, 16, 96.2, 97.5)]; wall(w, 9.34, 17.25, 15.2, down); wood(w, [[9.0, 98.06], [17.59, 98.06], [17.59, eave(15.2)], [9.0, eave(15.2)]], up, 15.2); pick(w, 15.2, [...up, ...down]); }
  { const up = [between(-14, -12.4, 99, 100.6), between(-10.6, -9.4, 99.3, 100.6)], down = [between(-14.2, -11.8, 94.95, 97.2), between(-10.6, -9.2, 95.9, 97.2)]; wall(r, -15.2, -7.6, 17.55, down); wood(r, [[-15.2, 98.06], [-7.6, 98.06], [-7.6, eave(7.6)], [-G.x, eave(G.x)], [-15.2, eave(15.2)]], up, 17.55); pick(r, 17.55, [...up, ...down]); }
  wood(e, [[-17.55, 98.9], [-9.04, 98.9], [-9.04, eave(7.6)], [-17.55, eave(7.6)]], [], -7.6);
  // the roof: grass between edges of sheet metal, tufts of it standing up along the ridge and the west side
  const { x0, x1 } = G, back = -18.2, out = -8.4, up = (x, z) => [x, green(x), z], roof = ['sedum', '#fff'], below = ['render', '#7d7f7e']; f.lay([up(8.85, out), up(G.x, out), up(G.x, back), up(8.85, back)], thick, roof, below); f.lay([up(x0, -9.42), up(8.85, -9.42), up(8.85, back), up(x0, back)], thick, roof, below); f.lay([up(G.x, out), up(x1, out), up(x1, back), up(G.x, back)], thick, roof, below);
  const trim = (p, q, z) => { const g = new THREE.BoxGeometry(Math.hypot(q - p, green(q) - green(p)), .24, .05).rotateZ(Math.atan2(green(q) - green(p), q - p)).translate((p + q) / 2, (green(p) + green(q)) / 2 - .06, z); f.k.add('render', g, ZINC); }; trim(8.85, G.x, out); trim(G.x, x1, out); trim(x0, G.x, back); trim(G.x, x1, back);
  for (const [x, z] of [[x0, -9.42], [x1, out]]) { f.box('render', ZINC, x - .03, x + .03, green(x) - .19, green(x) + .06, back, z); f.rod([x + (x > 9 ? .07 : -.07), green(x) - .16, back], [x + (x > 9 ? .07 : -.07), green(x) - .16, z], .06, ZINC); }
  f.cards('stalks', Array.from({ length: 520 }, () => { const x = G.x - 2.2 + f.rnd() ** 1.1 * 6.2, z = out - .25 - f.rnd() * 9.4, h = (.1 + f.rnd() ** 2 * .2) * (x > 11 ? 1 : .6); return [x, green(x) + h * .9, z, h, -1, 1.5 + f.rnd() * .8, true]; }));
  // a climbing rose at the corner
  const vine = [[14.35, 94.6], [14.2, 97], [14.5, 98.6], [14, 99.7], [13.75, 100.2]], limb = [[14.35, 97.4], [14.8, 98.6], [14.95, 99.4]]; for (const P of [vine, limb]) for (let i = 1; i < P.length; i++) f.rod([...P[i - 1], Z + .16], [...P[i], Z + .16], .022, '#5b4a35');
  const leaves = []; for (const [P, n] of [[vine.slice(1), 170], [limb, 100]]) for (let i = 0; i < n; i++) { const t = f.rnd() * (P.length - 1), j = Math.floor(t), q = t - j, d = .22 + .2 * f.rnd(); leaves.push([P[j][0] + (P[j + 1][0] - P[j][0]) * q + (f.rnd() - .5) * 2 * d, P[j][1] + (P[j + 1][1] - P[j][1]) * q + (f.rnd() - .5) * 2 * d, Z + .12 + f.rnd() * .34, .07 + f.rnd() * .06, f.rnd() < .13 ? 1 : 3, .8 + f.rnd() * .4]); } f.cards('blooms', leaves);
}

function outside(f) { // two bins put out for the lorry
  for (const [x, z, body, lid, t] of BINS) {
    const set = (g, hex) => f.k.add('render', g.rotateY(t).translate(x, 95.98, z), hex), b = new THREE.BoxGeometry(.52, .9, .56, 1, 1, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) * .82); p.setZ(i, p.getZ(i) * .8); } b.computeVertexNormals(); set(b.translate(0, .52, 0), body);
    set(new THREE.BoxGeometry(.58, .06, .62).rotateX(.06).translate(0, 1.0, .01), lid); set(new THREE.BoxGeometry(.46, .05, .4).translate(0, 1.04, .04), lid); set(new THREE.CylinderGeometry(.018, .018, .5, 8).rotateZ(Math.PI / 2).translate(0, 1, -.36), body); for (const s of [-1, 1]) set(new THREE.CylinderGeometry(.1, .1, .05, 14).rotateZ(Math.PI / 2).translate(s * .24, .1, -.24), '#1c1c1d');
  }
}
