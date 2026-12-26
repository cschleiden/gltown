// What makes one plain house look unlike the next: how far apart its windows stand, shutters, painted borders and panels, two colours of plaster,
// glass bricks at the stairs, and what hangs beside the door. All by chance, from what was usual in a period; houses of a row share it.
import * as THREE from 'three';

const colours = (l) => l.map((c) => new THREE.Color(c)), SHUTTER = colours(['#3f5a45', '#5a4030', '#ece9df', '#4d5f70', '#6d7a6c', '#7a3a2e']), PANEL = colours(['#5d6468', '#6a574b', '#56666f', '#a08c66', '#8a8f88', '#3f4447']);
const ACCENT = colours(['#8d8f8f', '#b9a27c', '#a07c6a', '#77858c', '#c7b48f', '#6e6a64']), METAL = new THREE.Color('#a9adae'), LAMP = new THREE.Color('#f3ecd8'), PLATE = new THREE.Color('#24427c'), SLOT = new THREE.Color('#3c4042'), CLINKER = colours(['#7f655a', '#6b5a53', '#94766a']);
const WIDE = [null, [2.35, 2.85], [2.45, 3], [2.55, 3.05], [2.7, 3.3], [2.75, 3.5]]; // metres from window to window, by period

// alike(k): 0 to 1, the same for all houses of a row. storeys: of the street front. kind: 0 plaster, 1 brick, 2 slate; stately: with ledges of stone
export function character({ period, alike, storeys, kind, wall, pitched }) {
  const [a, b] = WIDE[period] ?? WIDE[3], luck = (k, shares) => alike(k) < (shares[period] ?? 0), one = (l, k) => l[Math.floor(alike(k) * l.length)], bay = a + (b - a) * alike(50), plaster = kind === 0;
  const wide = plaster && (period === 4 && alike(51) < .6 || period === 3 && storeys > 2 && alike(51) < .3), shutters = plaster && !wide && storeys < 4 && luck(52, [0, 0, .4, .32, .1]) ? one(SHUTTER, 53) : null;
  const light = wall.r * .3 + wall.g * .6 + wall.b * .1 > .45, border = plaster && !shutters && luck(54, [0, 0, .3, .32, .16, 0]) ? (light && alike(55) < .6 ? wall.clone().multiplyScalar(.72) : new THREE.Color('#f3f0e8')) : null;
  const panels = kind < 2 && !shutters && storeys > 1 && luck(56, [0, 0, 0, storeys > 2 ? .4 : .08, storeys > 2 ? .5 : .22, .22]) ? one(PANEL, 57) : null;
  const two = plaster && storeys > 1 && luck(58, [0, 0, .14, .28, .28, .4]) ? (period < 5 && alike(59) < .5 ? wall.clone().multiplyScalar(.68) : wall.clone().lerp(one(ACCENT, 60), .7)) : null; // the ground floor
  const gable = plaster && pitched && !two && luck(61, [0, .12, .14, .2, .28, .14]) ? (period < 4 ? wall.clone().multiplyScalar(.7) : new THREE.Color(alike(62) < .5 ? '#6f5644' : '#6b7074')) : null;
  return { bay: wide ? Math.max(bay, 2.75) : bay, wide, shutters, border, panels, two, gable, blocks: kind < 2 && luck(63, storeys > 2 ? [0, 0, 0, .6, .55] : [0, 0, 0, .22, .2]), portal: luck(64, [0, 0, .15, .35, .4, .3]) ? (period === 5 ? one(ACCENT, 65) : one(CLINKER, 65)) : null };
}

// Flat things on the wall round a window at [x, y, z], which is 2 * half wide and high metres tall. gap: free wall down to the window below, 0 if there is none.
export function trimmings({ put, look, at, n, half, high, gap, room = Infinity }) {
  const flat = (s0, s1, y0, y1, out, c) => put([[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => [at[0] + n[2] * s + n[0] * out, at[1] + y, at[2] - n[0] * s + n[2] * out]), n, c), T = .13;
  if (look.border) { flat(-half - T, -half, -.02, high + T, .012, look.border); flat(half, half + T, -.02, high + T, .012, look.border); flat(-half, half, high, high + T, .012, look.border); }
  const w = Math.min(half, .62, room - half - .08); if (look.shutters && w > .18) { for (const s of [-1, 1]) { const a = s < 0 ? -half - .05 - w : half + .05, b = a + w; flat(a, b, 0, high, .045, look.shutters); const dark = look.shutters.clone().multiplyScalar(.72); for (const [l, h] of [[.08, .46], [.54, .92]]) flat(a + .08, b - .08, high * l, high * h, .05, dark); } }
  if (look.panels && gap > .5) flat(-half, half, -gap + .02, -.06, .02, look.panels);
}

export const beside = (look) => (look?.portal ? 1.2 : .82); // how far from the middle of the door
// Beside the front door: a lamp, a number and boxes for letters; on some houses a frame of clinker or colour. at(s, y): a place on the wall
export function porch({ box, look, c, y, homes, side, number }) {
  const s = side, off = beside(look), plate = Math.max(.1, String(number ?? '').length * .0415 + .035); box(c + s * off - .07, c + s * off + .07, y + 1.88, y + 2.12, .1, LAMP); box(c + s * off - plate, c + s * off + plate, y + 1.6, y + 1.76, .015, PLATE);
  const wide = homes > 2 ? .62 : .34, high = homes > 2 ? .62 : .32; box(c + s * off - (s < 0 ? wide - .1 : .1), c + s * off + (s < 0 ? .1 : wide - .1), y + 1.42 - high, y + 1.42, .09, METAL); { const m = c + s * off + (s < 0 ? -1 : 1) * (wide / 2 - .1), n = homes > 2 ? 3 : 1; for (let i = 0; i < n; i++) box(m - wide * .4, m + wide * .4, y + 1.42 - high * (i + .3) / n, y + 1.42 - high * (i + .3) / n + .025, .094, SLOT); }
  if (look.portal) { box(c - .96, c - .64, y - .1, y + 2.62, .05, look.portal); box(c + .64, c + .96, y - .1, y + 2.62, .05, look.portal); box(c - .64, c + .64, y + 2.32, y + 2.62, .05, look.portal); }
}
