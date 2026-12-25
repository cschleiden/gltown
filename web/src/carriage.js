// The inside of an S-Bahn car, seen by whoever rides in it and through open doors: floor, walls with real window openings, seats, poles, doors. Lies along z like the shell in trains.js, with the floor at FLOOR.
// Layout after the class 423: open from one end of a unit to the other, seats in groups of four, three doors on each side. Colours and small parts are made up.
import * as THREE from 'three';
import { Shape } from './shape.js';

const at = (x, y, z) => [x, y, z], SIDE = 1.4, TOP = 3.26, LOW = 1.76, HIGH = 2.86, HEAD = 3.02, WIDE = 1.3, LINTEL = 3;
const SKIN = [[1, 1.51], [2.1, 1.51], [2.6, 1.485], [LINTEL, 1.441]]; // the shell's outer side at the doors, as in PROFILE (trains.js): height, half width
const WALL = '#d9dad4', FRAME = '#33393c', FLOORING = '#565c60', SEAT = '#24408f', PALE = '#8f979b', POLE = '#e3b41c';
export const CAB = 5.85; // where the driver's cab begins in an end car

// long: the car; doors: where they are; cab: it has one, at the end where z is greatest. floor: height of the floor over the rail
export function carriage(long, doors, floor, cab) {
  const o = new Shape(), glow = new Shape(), a = -long / 2, b = cab ? CAB : long / 2, inner = (x, y0, y1, z0, z1, hex) => { const s = Math.sign(x), q = [at(x, y0, z0), at(x, y0, z1), at(x, y1, z1), at(x, y1, z0)]; o.quad(...(s > 0 ? q : q.reverse()), hex); };
  o.quad(at(-SIDE, floor, b), at(SIDE, floor, b), at(SIDE, floor, a), at(-SIDE, floor, a), FLOORING); o.quad(at(-SIDE, TOP, a), at(SIDE, TOP, a), at(SIDE, TOP, b), at(-SIDE, TOP, b), '#e9e9e4');
  for (const s of [-1, 1]) {
    const cuts = [a + .4, ...doors.flatMap((d) => [d - WIDE / 2, d + WIDE / 2]), b];
    for (let i = 0; i < cuts.length; i += 2) { // between two doors: windows
      const z0 = cuts[i], z1 = cuts[i + 1], l = z1 - z0, n = Math.max(0, Math.round((l - .3) / 1.75)), w = n ? (l - .16) / n : 0; if (l < .02) continue; inner(s * SIDE, floor, LOW, z0, z1, WALL); inner(s * SIDE, HIGH, TOP, z0, z1, WALL); if (!n) { inner(s * SIDE, LOW, HIGH, z0, z1, WALL); continue; }
      for (let k = 0; k <= n; k++) inner(s * SIDE, LOW, HIGH, k ? z0 + .08 + k * w - .07 : z0, k < n ? z0 + .08 + k * w + .07 : z1, WALL);
      for (let k = 0; k < n; k++) { const p = z0 + .15 + k * w, q = p + w - .14, x0 = s > 0 ? SIDE - .02 : -SIDE - .07, x1 = x0 + (s > 0 ? .06 : .09); o.box(at, x0, x1, LOW - .02, LOW + .03, p, q, FRAME); o.box(at, x0, x1, HIGH - .03, HIGH + .02, p, q, FRAME); for (const e of [p, q - .04]) o.box(at, x0, x1, LOW, HIGH, e, e + .04, FRAME); }
      o.box(at, s > 0 ? SIDE - .12 : -SIDE, s > 0 ? SIDE : -SIDE + .12, floor, floor + .16, z0, z1, PALE); // heating
    }
    for (const d of doors) { // the entrance: a header, the step's yellow edge, screens and poles
      inner(s * SIDE, HEAD, TOP, d - WIDE / 2, d + WIDE / 2, FRAME); for (const e of [-1, 1]) { const z = d + e * WIDE / 2; for (let i = 1; i < SKIN.length; i++) { const [y0, x0] = SKIN[i - 1], [y1, x1] = SKIN[i], q = [at(s * (SIDE - .03), y0, z), at(s * x0, y0, z), at(s * x1, y1, z), at(s * (SIDE - .03), y1, z)]; o.quad(...(s * e < 0 ? q : q.reverse()), FRAME); } o.box(at, s > 0 ? SIDE - .03 : -SIDE, s > 0 ? SIDE : -SIDE + .03, floor, HEAD, Math.min(z, z + e * .05), Math.max(z, z + e * .05), FRAME); }
      { const x = SKIN.at(-1)[1], q = [at(s * (SIDE - .03), LINTEL, d - WIDE / 2), at(s * x, LINTEL, d - WIDE / 2), at(s * x, LINTEL, d + WIDE / 2), at(s * (SIDE - .03), LINTEL, d + WIDE / 2)]; o.quad(...(s > 0 ? q : q.reverse()), FRAME); }
      o.box(at, s > 0 ? SIDE - .1 : -SIDE - .11, s > 0 ? SIDE + .11 : -SIDE + .1, floor - .02, floor + .012, d - WIDE / 2, d + WIDE / 2, '#d9b21f');
      for (const e of [-1, 1]) { const z = d + e * (WIDE / 2 + .13); if (z > b - .1 || z < a + .5) continue; o.box(at, s > 0 ? .56 : -SIDE, s > 0 ? SIDE : -.56, floor, floor + 1.05, z - .018, z + .018, PALE); o.bar(at(s * .56, floor, z), at(s * .56, TOP, z), .02, POLE, 8); }
    }
    for (const x of [.56]) o.bar(at(s * x, 3, a + .5), at(s * x, 3, b - .1), .017, POLE, 6);
    glow.quad(at(s * .8 - .09, TOP - .012, a + .5), at(s * .8 + .09, TOP - .012, a + .5), at(s * .8 + .09, TOP - .012, b - .15), at(s * .8 - .09, TOP - .012, b - .15), '#fffbee');
    // Seats: a pair on each side of the aisle, looking at each other
    const spans = [[a + .55, doors[0] - WIDE / 2 - .16], ...doors.slice(1).map((d, i) => [doors[i] + WIDE / 2 + .16, d - WIDE / 2 - .16]), [doors.at(-1) + WIDE / 2 + .16, b - .05]];
    for (const [z0, z1] of spans) { const l = z1 - z0, bays = Math.max(0, Math.floor(l / 1.6)); if (!bays) { if (l > .75) seat(o, s, z0 + .05, 1, floor); continue; } const w = l / bays; for (let k = 0; k < bays; k++) { seat(o, s, z0 + k * w + .05, 1, floor); seat(o, s, z0 + (k + 1) * w - .05, -1, floor); } }
  }
  const wall = (z, half, top, turn) => { for (const [x0, x1, y0, y1] of [[-SIDE, -half, floor, TOP - .01], [half, SIDE, floor, TOP - .01], [-half, half, top, TOP]]) o.box(at, x0, x1, y0, y1, z - .03, z + .03, turn ? '#c9cbc6' : WALL); };
  const joint = (z, e) => { wall(z, .72, 3.06); const f = z + e * .42; for (const s of [-1, 1]) { const q = [at(s * .74, floor, z), at(s * .74, floor, f), at(s * .74, 3.08, f), at(s * .74, 3.08, z)]; o.quad(...q, '#4a4f52'); o.quad(...q.reverse(), '#4a4f52'); } const q = [at(-.76, 3.07, z), at(.76, 3.07, z), at(.76, 3.07, f), at(-.76, 3.07, f)]; o.quad(...q, '#4a4f52'); o.quad(...q.reverse(), '#4a4f52'); }; // the bellows to the next car
  joint(a + .4, -1);
  if (!cab) joint(b - .4, 1);
  else { // a pane between the passengers and the driver: from the first car you see the line ahead
    for (const [x0, x1, y0, y1] of [[-SIDE, SIDE, floor, 1.95], [-SIDE, SIDE, 2.95, TOP - .01], [-SIDE, -1.22, 1.95, 2.95], [1.22, SIDE, 1.95, 2.95], [-.05, .05, 1.95, 2.95]]) o.box(at, x0, x1, y0, y1, b - .03, b + .03, '#c9cbc6');
    o.quad(at(-SIDE, floor, long / 2 - .7), at(SIDE, floor, long / 2 - .7), at(SIDE, floor, b), at(-SIDE, floor, b), '#2b2f31'); o.box(at, -1.15, 1.15, floor, 1.72, long / 2 - 1.55, long / 2 - 1, '#26292b'); o.box(at, .1, .6, floor + .4, 1.9, b + .7, b + .82, '#1d2022'); o.box(at, .1, .6, floor + .4, floor + .52, b + .8, b + 1.2, '#1d2022');
  }
  return { body: o.mesh(null, true).geometry, light: glow.mesh(null, true).geometry };
}
function seat(o, s, z, way, floor) { // for two; its back at z, looking along way
  const x0 = s > 0 ? .47 : -SIDE + .03, x1 = s > 0 ? SIDE - .03 : -.47, lie = (y0, y1, u, v, hex, d = 0) => o.box(at, x0 + d, x1 - d, floor + y0, floor + y1, Math.min(z + way * u, z + way * v), Math.max(z + way * u, z + way * v), hex);
  lie(.34, .47, .02, .52, SEAT); lie(.44, 1.12, 0, .1, SEAT); lie(1.12, 1.17, -.01, .11, PALE); lie(.05, .34, .08, .34, PALE, .16); lie(.45, 1.1, .1, .104, '#1b3277', .43); // a seam between both places
  o.bar(at(s * .49, floor + 1.1, z + way * .05), at(s * .49, floor + 1.24, z + way * .05), .02, POLE, 6);
}

// One half of a door with its pane, x = 0 on the outside
export function leaf(floor) {
  const o = new Shape(), w = WIDE / 4 + .005, box = (y0, y1, z0, z1, hex) => o.box(at, -.02, .02, y0, y1, z0, z1, hex); box(floor, 1.55, -w, w, WALL); box(2.82, 3.03, -w, w, WALL); for (const e of [-1, 1]) box(1.55, 2.82, e > 0 ? w - .09 : -w, e > 0 ? w : -w + .09, WALL); box(1.52, 1.57, -w + .05, w - .05, FRAME); for (const e of [-1, 1]) o.box(at, -.026, .026, floor, 3.03, e * w - .008, e * w + .008, '#1f2325');
  return o.mesh(null, true).geometry;
}
export const lining = () => [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, emissive: '#5a5852', emissiveIntensity: .32 }), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })];
