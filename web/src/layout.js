// Which windows a wall gets besides the even rows: street fronts, sides and garden walls of lived-in houses differ.
// All of it is a guess from the period and the shape of a house. Cells are counted from the left (i) and from the ground floor up (k); a cell's number is k * 100 + i.
const HIGH = 2.15; // metres, a door to a garden or balcony

// The rest of a shape around holes, each given by its middle c, half its width h and its lower and upper edge a, b.
export function pierce(shape, holes) {
  const cut = (p, k, v, keep) => { const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], x = (a[k] - v) * keep, y = (b[k] - v) * keep; if (x >= 0) out.push(a); if (x > 0 && y < 0 || x < 0 && y > 0) { const t = x / (x - y); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  if (shape.length < 3) return [];
  let l = Infinity, r = -Infinity, d = Infinity, u = -Infinity; for (const [s, y] of shape) { l = Math.min(l, s); r = Math.max(r, s); d = Math.min(d, y); u = Math.max(u, y); }
  const near = holes.filter((o) => o.c - o.h < r - 1e-3 && o.c + o.h > l + 1e-3 && o.a < u - 1e-3 && o.b > d + 1e-3), [o, ...rest] = near; if (!o) return [shape];
  const L = o.c - o.h, R = o.c + o.h, mid = cut(cut(shape, 0, L, 1), 0, R, -1);
  return [cut(shape, 0, L, -1), cut(shape, 0, R, 1), cut(mid, 1, o.a, -1), cut(mid, 1, o.b, 1)].flatMap((p) => pierce(p, rest));
}

// free: cells without a window of the usual kind. holes: other openings, each with the cell it takes the place of.
export function layout({ f, front, door, period, bays, cw, tall, ground, earth, storeys, shop, street, hung, rnd }) {
  const free = [], holes = [], facing = f.n[0] * front.s.n[0] + f.n[2] * front.s.n[2], mid = (i) => f.s0 + (i + .5) * cw, floor = (k) => ground + k * tall;
  const small = (i, k, x = 0) => holes.push({ cell: k * 100 + i, c: mid(i) + x, h: .32, a: floor(k) + 1.35, b: floor(k) + Math.min(2.1, tall - .35) });
  const glazed = (i, k) => holes.push({ cell: k * 100 + i, c: mid(i), h: Math.min(cw / 2 - .3, period > 3 ? 1.2 : .95), a: floor(k) + (k ? .13 : 0), b: floor(k) + Math.min(HIGH, tall - .3), patio: true, high: k > 0 });
  const long = Math.abs(facing) < .7 && (bays > 4 || bays > 2 && f.w > front.s.w * 1.15); // where a house stands with its narrow end to the street, its long walls are no mere sides
  if (f === front.s) {
    if (door && storeys > 1 && (storeys > 2 || period > 2 && rnd(1) < .4)) for (let k = 1; k < storeys; k++) { // the stairs are behind the door: their windows sit between the floors
      const a = Math.max(floor(k - .5) + .85, ground + 2.75), b = Math.min(floor(k - .5) + 2.1, floor(k + .5) + .5, f.eave - .3); free.push(k * 100 + door.way); if (b - a > .6) holes.push({ cell: k * 100 + door.way, c: mid(door.way), h: period < 3 ? .42 : .55, a, b, stairs: true });
    }
    if (door && period > 2 && storeys < 3 && bays > 2 && rnd(2) < .6) small(door.way + (door.way + 1 < bays && (rnd(3) < .5 || !door.way) ? 1 : -1), 0); // the guests' toilet beside the door
  } else if (facing < -.7 || long && !street()) {
    const wide = cw > 2.1 && !shop && rnd(1) < (period > 2 ? .85 : .4) ? Math.max(1, Math.floor(bays / 4)) : 0; // doors to the garden
    for (let n = 0; n < wide; n++) { const i = Math.min(bays - 1, Math.floor((n + .25 + rnd(2 + n) * .6) * bays / wide)); if (earth[i] > ground - 1.1 && earth[i] < ground + .05) glazed(i, 0); }
    if (hung) for (const { way } of hung.places) for (let k = 1; k < storeys; k++) glazed(way, k);
    if (bays > 3 && rnd(6) < .6) { const i = rnd(7) < .5 ? 0 : bays - 1; if (!hung?.places.some((p) => p.way === i)) for (let k = 0; k < storeys; k++) if (!holes.some((o) => o.cell === k * 100 + i)) small(i, k); } // a column of bathrooms
  } else if (facing < .7) {
    if (hung) for (const { way } of hung.places) for (let k = 1; k < storeys; k++) glazed(way, k);
    if (bays > 1 && (long || street())) return { free, holes }; // a corner house shows its windows to both streets
    const kept = Math.floor(rnd(1) * bays);
    for (let i = 0; i < bays; i++) { if (hung?.places.some((p) => p.way === i) || (bays > 1 && i === kept)) continue; const luck = rnd(2 + i); for (let k = 0; k < storeys; k++) if (bays > 2 && luck < .3) free.push(k * 100 + i); else if (luck < (bays > 1 ? .75 : .55)) small(i, k); } // few windows, many of them small
  }
  return { free, holes };
}
