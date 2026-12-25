// The way to a place: finds it over the streets and paths of the map, follows how far you are along it and says where to turn. It draws nothing (map.js does).
const PACE = [13, 11, 7.5, 2, 3.5, 2, 2], WALK = 2.1; // metres a second by class of street in a car; on foot
const TURN = 32 * Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Router {
  constructor(ways) { // [from, to, class, who, name, line], see tools/build_map.py
    this.out = []; const cells = this.cells = new Map(); this.ways = ways.map(([a, b, kind, who, name, l]) => {
      const q = new Float64Array(l.length); let x = 0, z = 0, long = 0; for (let i = 0; i < l.length; i += 2) { q[i] = (x += l[i]) / 10; q[i + 1] = (z += l[i + 1]) / 10; if (i) long += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]); } return { a, b, kind, who, name, q, long };
    });
    for (const w of this.ways) { (this.out[w.a] ??= []).push([w, w.b, true]); (this.out[w.b] ??= []).push([w, w.a, false]); for (let i = 0; i + 3 < w.q.length; i += 2) { const [ax, az, bx, bz] = w.q.subarray(i, i + 4); for (let c = Math.floor(Math.min(ax, bx) / 100); c <= Math.floor(Math.max(ax, bx) / 100); c++) for (let r = Math.floor(Math.min(az, bz) / 100); r <= Math.floor(Math.max(az, bz) / 100); r++) { const k = `${c},${r}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push([w, i]); } } }
  }

  #nearest(x, z, may) { // the closest point of a street: { way, s: metres from its beginning, x, z, d }
    let best = null; const c = Math.floor(x / 100), r = Math.floor(z / 100);
    for (let n = 0; n < 60 && !(best && best.d < (n - 1) * 100); n++) for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== n) continue; for (const [w, k] of this.cells.get(`${c + i},${r + j}`) ?? []) {
      if (!(w.who & may)) continue; const q = w.q, dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], t = Math.min(1, Math.max(0, ((x - q[k]) * dx + (z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1))), X = q[k] + dx * t, Z = q[k + 1] + dz * t, d = Math.hypot(x - X, z - Z); if (!best || d < best.d) best = { way: w, k, t, x: X, z: Z, d };
    } }
    if (best) { let s = 0; const q = best.way.q; for (let i = 0; i < best.k; i += 2) s += Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); best.s = s + best.t * Math.hypot(q[best.k + 2] - q[best.k], q[best.k + 3] - q[best.k + 1]); } return best;
  }

  // The quickest way from one point to another, or null. In a car it keeps to one-way streets.
  // from.heading: which way you face; in a car, turning round costs time.
  find(from, to, car) {
    const may = car ? 6 : 1, a = this.#nearest(from.x, from.z, may), b = this.#nearest(to.x, to.z, may); if (!a || !b) return null; const cost = (w, m) => m / (car ? PACE[w.kind] : w.kind === 0 ? WALK * .85 : WALK), pass = (w, ahead) => !car || w.who & (ahead ? 2 : 4);
    const h = from.heading, q = a.way.q, round = (ahead) => (car && h !== undefined && ((q[a.k + 2] - q[a.k]) * Math.sin(h) + (q[a.k + 3] - q[a.k + 1]) * Math.cos(h)) * (ahead ? 1 : -1) < 0 ? 25 : 0);
    const best = new Map(), came = new Map(), heap = [], push = (c, n, by) => { if (c >= (best.get(n) ?? Infinity)) return; best.set(n, c); came.set(n, by); let i = heap.push([c, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    if (pass(a.way, true)) push(cost(a.way, a.way.long - a.s) + round(true), a.way.b, { way: a.way, s0: a.s, s1: a.way.long }); if (pass(a.way, false)) push(cost(a.way, a.s) + round(false), a.way.a, { way: a.way, s0: a.s, s1: 0 });
    let end = Infinity, last = null; if (a.way === b.way && pass(a.way, b.s >= a.s)) { end = cost(a.way, Math.abs(b.s - a.s)) + round(b.s >= a.s); last = { way: a.way, s0: a.s, s1: b.s, only: true }; }
    while (heap.length) {
      const [c, n] = pop(); if (c >= end) break; if (c > best.get(n)) continue;
      for (const [w, m, ahead] of this.out[n]) { if (!(w.who & may) || !pass(w, ahead)) continue; if (w === b.way) { const s = ahead ? b.s : w.long - b.s, e = c + cost(w, s); if (e < end) { end = e; last = { way: w, s0: ahead ? 0 : w.long, s1: b.s, node: n }; } } push(c + cost(w, w.long), m, { way: w, s0: ahead ? 0 : w.long, s1: ahead ? w.long : 0, node: n }); }
    }
    if (!last) return null; const legs = [last]; for (let n = last.only ? undefined : last.node; n !== undefined;) { const l = came.get(n); legs.unshift({ ...l, end: n }); n = l.node; } return new Route(legs, end, car, from, to, this.out);
  }
}

class Route {
  constructor(legs, seconds, car, from, to, out) {
    this.car = car; this.to = to; this.seconds = seconds; this.p = []; this.s = []; this.at = 0; this.turns = []; const names = [], joints = [];
    const add = (x, z, name) => { const n = this.p.length, l = n ? Math.hypot(x - this.p[n - 1][0], z - this.p[n - 1][1]) : 0; if (n && l < .05) return; this.p.push([x, z]); this.s.push(n ? this.s[n - 1] + l : 0); names.push(name); };
    for (const { way, s0, s1, end } of legs) { const q = way.q, pts = []; let s = 0; const lo = Math.min(s0, s1), hi = Math.max(s0, s1); for (let i = 0; i + 3 < q.length; i += 2) { const l = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]), put = (m) => { const t = l ? (m - s) / l : 0; pts.push([q[i] + (q[i + 2] - q[i]) * t, q[i + 1] + (q[i + 3] - q[i + 1]) * t]); }; if (s <= hi && s + l >= lo) { put(Math.max(lo, s)); put(Math.min(hi, s + l)); } s += l; } if (s1 < s0) pts.reverse(); for (const [x, z] of pts) add(x, z, way.name); joints.push([this.s.at(-1), way, end === undefined ? 0 : out[end].filter(([w]) => w.who & (car ? 6 : 1)).length]); }
    this.long = this.s.at(-1); joints.pop(); let was = null;
    for (const [i, [s, way, ways]] of joints.entries()) { // a turn is worth saying where one could also go on another way
      const next = joints[i + 1]?.[1] ?? legs.at(-1).way, back = this.point(s - 14), here = this.point(s), on = this.point(s + 14), bend = wrap(Math.atan2(on.x - here.x, on.z - here.z) - Math.atan2(here.x - back.x, here.z - back.z)), changed = next.name && next.name !== way.name;
      if (ways < 3 || Math.abs(bend) < TURN * (changed ? .8 : 1.25)) continue; const turn = { s, bend, name: next.name, kind: next.kind }; if (was && s - was.s < 16) { was.bend = wrap(was.bend + bend); was.name = next.name || was.name; was.kind = next.kind; if (Math.abs(was.bend) < TURN * .7) { this.turns.pop(); was = null; } continue; } this.turns.push(was = turn);
    }
  }
  point(s) { const { p } = this; s = Math.min(this.long, Math.max(0, s)); let a = 0, b = p.length - 1; if (!b) return { x: p[0][0], z: p[0][1] }; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; } const t = (s - this.s[a]) / (this.s[b] - this.s[a] || 1); return { x: p[a][0] + (p[b][0] - p[a][0]) * t, z: p[a][1] + (p[b][1] - p[a][1]) * t }; }

  // Where you are along the way, never far from where you were. Returns { off: metres beside it, left: metres to go, seconds, turn, ahead: metres to the turn }.
  follow({ x, z }) {
    let best = null; for (let i = 0; i + 1 < this.p.length; i++) { if (this.s[i + 1] < this.at - 40) continue; if (this.s[i] > this.at + 250) break; const [ax, az] = this.p[i], [bx, bz] = this.p[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t), s = this.s[i] + (this.s[i + 1] - this.s[i]) * t, by = d + Math.abs(s - this.at) * .03; if (!best || by < best.by) best = { by, d, s }; }
    if (!best) return { off: Math.hypot(x - this.p[0][0], z - this.p[0][1]), left: this.long, seconds: this.seconds }; this.at = best.s; const turn = this.turns.find((t) => t.s > this.at + 3), left = this.long - this.at; return { off: best.d, left, seconds: this.seconds * left / (this.long || 1), turn, ahead: turn && turn.s - this.at };
  }
  rest() { const a = this.point(this.at), out = [[a.x, a.z]]; for (let i = 0; i < this.p.length; i++) if (this.s[i] > this.at) out.push(this.p[i]); return out; } // what is still ahead
}
