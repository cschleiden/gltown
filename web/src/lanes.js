// Where cars drive by themselves: lanes over the streets of the map (the stretches that web/src/route.js uses), and the path of one car, made of lanes and the curves between them.
const STEP = 2, HALF = 1.05, AIR = .25; // metres between the points of a lane; half a car; what it keeps from parked cars
const SPEED = [13.6, 12.5, 8.2, 4, 5.5], NARROW = 6.4, HOLD = 2.1; // metres a second by class of street, in narrow streets, and the pull to the side that people like in a bend
const NOSE = .8, KERB = 1.55, AXLE = 3.5; // at a bay of a bus station: how far before its end a bus halts, its middle from the edge, and where it may begin to steer out again
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Lanes {
  constructor(world, router) {
    this.world = world; this.walks = new WeakMap(); this.rims = new WeakMap(); const { ways, out } = router, [x0, z0, x1, z1] = world.city.bounds, edge = (x, z) => Math.min(x - x0, x1 - x, z - z0, z1 - z) < 40;
    this.ways = ways.filter((w) => w.kind <= 2 && w.who & 6 && w.a !== w.b);
    for (const w of this.ways) { const m = this.#middle(w), s = world.street(m[0], m[1], 5, (t) => !t.kind && (!w.name || t.name === w.name)) ?? world.street(m[0], m[1], 5, (t) => !t.kind); w.wide = s ? s.s.w : 0; w.deep = s?.s.level === 2; w.both = (w.who & 6) === 6; w.users = new Map(); w.slim = w.both && w.wide < 4.9; }
    const good = new Set(this.ways.filter((w) => w.wide >= 2.9)); this.out = out.map((l) => l?.filter(([w]) => good.has(w)) ?? []);
    this.#rings(good);
    // A street that leads nowhere is left out, unless it leads out of the city.
    const runs = []; for (const w of good) for (const ahead of [true, false]) if (w.who & (ahead ? 2 : 4)) { const n = ahead ? w.b : w.a, i = ahead ? w.q.length - 2 : 0; runs.push({ way: w, ahead, to: n, from: ahead ? w.a : w.b, exit: this.out[n].length === 1 && (w.kind < 2 || edge(w.q[i], w.q[i + 1])), x: w.q[i], z: w.q[i + 1] }); }
    this.next = []; for (const r of runs) (this.next[r.from] ??= []).push(r); let gone = true;
    while (gone) { gone = false; for (const r of runs) if (!r.dead && !r.exit && !(this.next[r.to] ?? []).some((n) => !n.dead && n.way !== r.way)) r.dead = gone = true; }
    this.runs = runs.filter((r) => !r.dead); this.next = this.next.map((l) => l.filter((r) => !r.dead));
    const up = [], top = (n) => { while (up[n] !== undefined) n = up[n]; return n; }; for (const w of good) if (w.long < 14 && !w.ring) { const a = top(w.a), b = top(w.b); if (a !== b) up[a] = b; } this.knot = top; // junctions a few metres apart are one
  }
  #middle({ q, long }) { let s = long / 2; for (let i = 0; i + 3 < q.length; i += 2) { const l = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); if (s <= l) return [q[i] + (q[i + 2] - q[i]) * s / (l || 1), q[i + 1] + (q[i + 3] - q[i + 1]) * s / (l || 1)]; s -= l; } return [q[0], q[1]]; }

  #rings(good) { // roundabouts, which the map neither marks nor always calls one-way: small loops, about as round as a circle. Cars go round with the island on their left.
    const far = (w, ahead) => { const { q } = w, i = ahead ? 0 : q.length - 2, j = ahead ? 2 : q.length - 4; return Math.atan2(q[j] - q[i], q[j + 1] - q[i + 1]); };
    for (const first of good) for (const way of [true, false]) {
      if (first.ring || first.long > 90 || first.kind > 1 && first.both) continue; const list = [[first, way]], home = way ? first.a : first.b; let n = way ? first.b : first.a, long = first.long;
      while (n !== home && list.length < 16 && long < 220) { // always the sharpest turn to the left
        const [w, ahead] = list.at(-1), back = far(w, !ahead); let best = null; for (const [v, m, on] of this.out[n]) { if (v === w) continue; const t = (back - far(v, on) + 4 * Math.PI) % (2 * Math.PI); if (!best || t < best.t) best = { t, v, m, on }; } if (!best || list.some(([v]) => v === best.v)) break; list.push([best.v, best.on]); long += best.v.long; n = best.m;
      }
      if (n !== home || long < 30 || long > 220) continue; let area = 0; for (const [w, ahead] of list) for (let i = 0; i + 3 < w.q.length; i += 2) area += (ahead ? 1 : -1) * (w.q[i] * w.q[i + 3] - w.q[i + 2] * w.q[i + 1]) / 2;
      const round = -4 * Math.PI * area / long ** 2; if (round < .72) continue; for (const [w, ahead] of list) { w.ring = true; w.who = ahead ? 2 : 4; w.both = w.slim = false; }
    }
  }
  #kerbs(x, z) { // the pieces of kerb around a place, by squares of 12 m
    const t = this.world.tileAt(x, z); if (!t?.edge) return []; let m = this.rims.get(t);
    if (!m) { this.rims.set(t, m = new Map()); for (const { p } of t.edge) for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], seg = [ax, az, bx, bz];
      for (let c = Math.floor((Math.min(ax, bx) - 6) / 12); c <= Math.floor((Math.max(ax, bx) + 6) / 12); c++) for (let r = Math.floor((Math.min(az, bz) - 6) / 12); r <= Math.floor((Math.max(az, bz) + 6) / 12); r++) { const k = c * 65536 + r, l = m.get(k); if (l) l.push(seg); else m.set(k, [seg]); } } }
    return m.get(Math.floor(x / 12) * 65536 + Math.floor(z / 12)) ?? [];
  }
  *#walksNear(x, z) { // where people cross, in squares of 50 m; they come with the squares of the city (world.js)
    const c = Math.floor(x / 50), r = Math.floor(z / 50);
    for (let i = c - 1; i <= c + 1; i++) for (let j = r - 1; j <= r + 1; j++) {
      const w = this.world.city.tiles[this.world.keyAt(i * 50 + 25, j * 50 + 25)]?.walks; if (!w) continue; let m = this.walks.get(w);
      if (!m) { this.walks.set(w, m = new Map()); for (const [p] of w.filter((w) => w[1] === 2)) { const l = { ax: p[0] / 10, az: p[1] / 10, bx: p.at(-2) / 10, bz: p.at(-1) / 10 }, k = `${Math.floor((l.ax + l.bx) / 100)},${Math.floor((l.az + l.bz) / 100)}`; (m.get(k) ?? m.set(k, []).get(k)).push(l); } }
      yield* m.get(`${i},${j}`) ?? [];
    }
  }

  // The points of a lane every two metres, and how far right of the middle a car drives there; what stands in the street pushes it over. free: whether a car gets through.
  lay(run, wide = HALF) {
    const { way: w, ahead } = run, q = w.q, n = q.length / 2, at = (i) => (ahead ? [q[i * 2], q[i * 2 + 1]] : [q[(n - 1 - i) * 2], q[(n - 1 - i) * 2 + 1]]), long = w.long, count = Math.max(2, Math.round(long / STEP) + 1), p = []; let i = 0, s = 0, [a, b] = [at(0), at(1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0; k < count; k++) { const t = long * k / (count - 1); while (t > s + l && i + 2 < n) { s += l; i++; a = b; b = at(i + 1); l = Math.hypot(b[0] - a[0], b[1] - a[1]); } const f = l ? Math.min(1, (t - s) / l) : 0; p.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, s: t }); }
    p.forEach((o, k) => { const u = p[Math.max(0, k - 1)], v = p[Math.min(count - 1, k + 1)], d = Math.hypot(v.x - u.x, v.z - u.z) || 1; o.dx = (v.x - u.x) / d; o.dz = (v.z - u.z) / d; });
    const half = w.wide / 2, plain = w.yard && run.keep !== undefined ? run.keep : wide < .5 ? half - .62 : w.both ? Math.max(Math.min(half / 2, 2), Math.min(half - wide - .15, half / 2), 0) : w.wide > 6 ? half / 2 : 0; let free = true, slim = w.slim;
    for (const o of p) { // right of the way (dx, dz) is (-dz, dx)
      let right = half, left = -half; const side = (x, z) => [(x - o.x) * -o.dz + (z - o.z) * o.dx, (x - o.x) * o.dx + (z - o.z) * o.dz];
      if (w.kind <= 1 && !w.yard && half > 2) for (const [ax, az, bx, bz] of this.#kerbs(o.x, o.z)) { // the kerbs as they were surveyed, where they are nearer than the width of the street says
        const [r, f] = side(ax, az), [q, g] = side(bx, bz); if (f > 0 === g > 0) continue; const u = r + (q - r) * f / (f - g); if (u > 1) right = Math.min(right, u); else if (u < -1) left = Math.max(left, u); }
      this.world.cars.solids.near(o.x, o.z, half + 3, ([ring]) => { let lo = 1e9, hi = -1e9, from = 1e9, to = -1e9; for (const [x, z] of ring) { const [r, f] = side(x, z); lo = Math.min(lo, r); hi = Math.max(hi, r); from = Math.min(from, f); to = Math.max(to, f); } if (from > 2.2 || to < -2.2) return; if (lo + hi > 0) right = Math.min(right, lo - AIR); else left = Math.max(left, hi + AIR); });
      this.world.tileAt(o.x, o.z)?.trunks.near(o.x, o.z, half + 1, (t) => { const [r, f] = side(t.x, t.z); if (Math.abs(f) > 1.5 || Math.abs(r) > half - .2) return; if (r > 0) right = Math.min(right, r - t.r); else left = Math.max(left, r + t.r); });
      if (right - left < wide * 2 - .15) free = false; if (w.both && right - left < 4.3) slim = true; o.off = Math.max(Math.min(plain, right - wide), Math.min(0, left + wide)); if (o.off < left + wide) o.off = (left + right) / 2;
    }
    const raw = p.map((o) => o.off); p.forEach((o, k) => { let m = 0, c = 0, low = 1e9; for (let j = -4; j <= 4; j++) { const v = raw[clamp(k + j, 0, count - 1)]; if (Math.abs(j) < 3) low = Math.min(low, v); m += v; c++; } o.off = Math.min(low + .25, m / c); o.X = o.x - o.dz * o.off; o.Z = o.z + o.dx * o.off; });
    w.slim ||= slim; return { ...run, p, long, free, speed: w.slim ? Math.min(NARROW, SPEED[w.kind]) : w.ring ? 7 : SPEED[w.kind] };
  }

  // The real bus lines (web/data/buses.json, tools/bus_ways.py) as runs over the streets. Buses may also go where cars may not: through the bus station and along the market square.
  lines(ways, list, bays = []) {
    this.bays = bays.map(([x, z, number, fx, fz, bx, bz]) => { const l = Math.hypot(fx - bx, fz - bz), dx = (fx - bx) / l, dz = (fz - bz) / l; return { number, fx, fz, bx, bz, dx, dz, stop: { x, z, loose: true, number, face: Math.atan2(-dx, -dz) } }; });
    const made = new Map(); this.onward = new Map(); // of the runs that buses use, those that follow at each junction
    const run = (n) => { const ahead = n >= 0, w = ways[ahead ? n : -n - 1]; if (made.has(n)) return made.get(n); if (!w.users) { const m = this.#middle(w), s = this.world.street(m[0], m[1], 5); w.wide = Math.max(5.6, s?.s.w ?? 0); w.both = (w.who & 6) === 6 || w.kind === 3; w.users = new Map(); w.slim = w.deep = false; } w.wide = Math.max(w.wide, 4.6);
      const i = ahead ? w.q.length - 2 : 0, r = this.runs.find((r) => r.way === w && r.ahead === ahead) ?? { way: w, ahead, to: ahead ? w.b : w.a, from: ahead ? w.a : w.b, x: w.q[i], z: w.q[i + 1], own: true }; made.set(n, r); return r; };
    const used = new Set(list.flatMap((l) => l[3])); for (const n of used) { const w = ways[n >= 0 ? n : -n - 1]; if (n >= 0 && used.has(-n - 1) && w.kind === 4 && !(w.who & 6)) { run(n); w.both = w.yard = true; w.wide = Math.max(w.wide, 8); } } // the lane of a bus station, wide enough for two
    const rings = new Map(); for (const r of this.runs) if (r.way.ring) rings.set(r.from, r);
    const round = (l) => { const out = []; for (let i = 0; i < l.length; i++) { const r = l[i]; if (!r.way.ring || r.ahead === (r.way.who === 2)) { out.push(r); continue; } let j = i; while (j + 1 < l.length && l[j + 1].way.ring) j++; for (let n = r.from, k = 0; n !== l[j].to && k < 20 && rings.has(n); k++) { const q = rings.get(n); out.push(q); n = q.to; } i = j; } return out; }; // a line drawn the wrong way round a roundabout
    this.signs = []; const lines = list.map(([name, to, trips, way, at]) => { let sign = this.signs.findIndex((s) => s[0] === name && s[1] === to); if (sign < 0) sign = this.signs.push([name, to]) - 1; return { name, to, trips, runs: round(way.map(run)), at, sign }; }).filter((l) => l.runs.every((r, i) => !i || l.runs[i - 1].to === r.from)); for (const l of lines) for (const r of l.runs) { const o = this.onward.get(r.from) ?? this.onward.set(r.from, new Set()).get(r.from); o.add(r); }
    for (const r of made.values()) if (r.way.yard) { let least = 14; const { q } = r.way; for (const b of this.bays) for (let i = 0; i + 3 < q.length; i += 2) { const k = r.ahead ? i : i + 2, n = r.ahead ? i + 2 : i, x = q[n] - q[k], z = q[n + 1] - q[k + 1], l = Math.hypot(x, z) || 1; if ((x * b.dx + z * b.dz) / l < .8) continue; for (const [px, pz] of [[b.fx, b.fz], [b.bx, b.bz]]) { const t = ((px - q[k]) * x + (pz - q[k + 1]) * z) / l, side = ((px - q[k]) * -z + (pz - q[k + 1]) * x) / l; if (t > -1 && t < l + 1 && side > 0) least = Math.min(least, side); } } for (const o of made.values()) if (least < 14 && o.way.yard && o.ahead === r.ahead) o.keep = Math.min(o.keep ?? 3, Math.max(.3, least - 4.6)); } // clear of the buses that stand at the bays
    return lines;
  }
  link(run, lines) { // from the end of a line to the beginning of another: { line, runs }, or nothing
    const here = lines.filter((l) => l.runs.length > 8 && l.runs.indexOf(run) >= 0 && l.runs.indexOf(run) < 4 && l.runs.at(-1) !== run), pick = (l) => { let x = Math.random() * l.reduce((s, o) => s + o.trips, 0); return l.find((o) => (x -= o.trips) < 0) ?? l[0]; }; if (here.length) { const line = pick(here); return { line, runs: line.runs.slice(line.runs.indexOf(run) + 1) }; } // sets off from where the other arrived
    const seen = new Set([run]), queue = [[run, []]]; for (let n = 0; n < queue.length && n < 300; n++) { const [r, by] = queue[n], fit = by.length ? lines.filter((l) => l.runs.length > 8 && l.runs.indexOf(r) >= 0 && l.runs.indexOf(r) < 7) : [];
      if (fit.length) { const line = pick(fit); return { line, runs: [...by.slice(0, -1), ...line.runs.slice(line.runs.indexOf(r))] }; } if (by.length > 14) continue;
      for (const o of this.onward.get(r.to) ?? []) if (o.way !== r.way && !seen.has(o)) { seen.add(o); queue.push([o, [...by, o]]); } } return null;
  }

  // What makes a car stop on this lane: { kind, s }, s in metres along it.
  marks(lane, at = []) { // at: where the bus line stops, x and z in turn
    const { p, way } = lane, out = [], half = way.wide / 2, find = (x, z) => { let best = null; for (const o of p) { const d = Math.hypot(x - o.x, z - o.z); if (!best || d < best.d) best = { d, o }; } const { o } = best; return { s: o.s + (x - o.x) * o.dx + (z - o.z) * o.dz, side: (x - o.x) * -o.dz + (z - o.z) * o.dx, o }; };
    const mid = p[p.length >> 1], reach = lane.long / 2 + 12;
    for (const t of this.world.tiles.values()) {
      if (mid.x < t.x0 - reach || mid.x > t.x1 + reach || mid.z < t.z0 - reach || mid.z > t.z1 + reach) continue;
      for (const g of t.signals?.list ?? []) { if (g.walk || Math.hypot(g.x - mid.x, g.z - mid.z) > reach) continue; const f = find(g.x, g.z), facing = Math.sin(g.a) * f.o.dx + Math.cos(g.a) * f.o.dz; if (facing < -.8 && f.s > 0 && f.s < lane.long + 1 && f.side > 0 && f.side < half + 2 && !out.some((m) => m.kind === 'light' && Math.abs(m.s - f.s) < 6)) out.push({ kind: 'light', s: f.s - 1, signal: g }); }
      for (const g of t.stops ?? []) { if (Math.hypot(g.x - mid.x, g.z - mid.z) > reach) continue; const f = find(g.x, g.z), facing = Math.sin(g.a) * f.o.dx + Math.cos(g.a) * f.o.dz; if (facing < -.8 && f.s > 8 && f.s < lane.long && f.side > 0 && f.side < half + 4 && at.some((_, i) => i % 2 === 0 && Math.hypot(at[i] - g.x, at[i + 1] - g.z) < 45)) out.push({ kind: 'stop', s: f.s + 1.3, stop: g }); }
    }
    for (let i = 0; i < at.length; i += 2) { const x = at[i], z = at[i + 1], bay = this.bays?.find((b) => b.stop.x === x && b.stop.z === z); if (bay) { const f = find(bay.fx, bay.fz); if (way.yard && f.s > 0 && f.s < lane.long && f.side > 0 && f.side < 14 && f.o.dx * bay.dx + f.o.dz * bay.dz > .8) out.push({ kind: 'stop', s: f.s - NOSE, stop: bay.stop, bay }); continue; } if (Math.hypot(x - mid.x, z - mid.z) > reach) continue; const f = find(x, z); if (f.s < 0 || lane.long < 12 || f.s > lane.long || Math.abs(f.side) > half + (way.yard ? 7 : 5) || f.side < -1.5 && way.kind < 3) continue; let near = false; for (const t of this.world.tiles.values()) near ||= (t.stops ?? []).some((g) => Math.hypot(g.x - x, g.z - z) < 45); if (!near) out.push({ kind: 'stop', s: Math.max(f.s, 8), stop: { x, z, a: 0 } }); } // where the game has no sign for a stop of the line
    const seen = new Set(); for (let k = 0; k < p.length; k += 10) for (const l of this.#walksNear(p[k].x, p[k].z)) { if (seen.has(l)) continue; seen.add(l); const f = find((l.ax + l.bx) / 2, (l.az + l.bz) / 2), dx = l.bx - l.ax, dz = l.bz - l.az; if (Math.abs(f.side) < half && f.s > 0 && f.s < lane.long && Math.abs(dx * f.o.dx + dz * f.o.dz) < .7 * Math.hypot(dx, dz)) out.push({ kind: 'walk', s: f.s - 2.8, over: f.s, line: l, lit: [...this.world.tiles.values()].some((t) => t.signals?.list.some((g) => g.walk && Math.min(Math.hypot(g.x - l.ax, g.z - l.az), Math.hypot(g.x - l.bx, g.z - l.bz)) < 6)) }); }
    for (const line of this.world.trains.lines) for (const c of line.crossings) { const f = find(c.x, c.z); if (Math.abs(f.side) < half + 2 && f.s > -4 && f.s < lane.long + 4) out.push({ kind: 'rail', s: f.s - c.half - 1.6, over: f.s + c.half, line, c }); }
    return out;
  }
}

export class Path { // of one car: points about every metre with the speed that the bend allows, and what it has to stop for
  constructor(lanes, run, from, bus = false, bike = false) {
    this.lanes = lanes; this.bus = bus; this.stops = bus ? bus.at : undefined; this.x = []; this.z = []; this.v = []; this.s = []; this.marks = []; this.spans = []; this.k = 0; this.end = false; this.wide = bus ? 1.3 : bike ? .32 : HALF; this.tail = this.#open(run, from);
  }
  get long() { return this.s.at(-1) ?? 0; }
  #open(run, from) { const lane = this.lanes.lay(run, this.wide); lane.run = run; lane.start = from; lane.marks = this.lanes.marks(lane, this.stops); return lane; }
  #put(x, z, v) { const n = this.x.length, d = n ? Math.hypot(x - this.x[n - 1], z - this.z[n - 1]) : 0; if (n && d < .25) return; this.x.push(x); this.z.push(z); this.v.push(v); this.s.push(n ? this.s[n - 1] + d : 0); }
  at(s, to) { // the point there; quick when asked again nearby
    const S = this.s, n = S.length; let k = Math.min(this.k, n - 2); while (k > 0 && S[k] > s) k--; while (k + 2 < n && S[k + 1] < s) k++; this.k = k; const d = S[k + 1] - S[k] || 1, t = (s - S[k]) / d; to.x = this.x[k] + (this.x[k + 1] - this.x[k]) * t; to.z = this.z[k] + (this.z[k + 1] - this.z[k]) * t; to.dx = (this.x[k + 1] - this.x[k]) / d; to.dz = (this.z[k + 1] - this.z[k]) / d; to.v = this.v[k]; return to;
  }

  // Goes on over another lane, or, without one, to the end of this one.
  add(run) {
    const a = this.tail, next = run && this.#open(run, 0), first = this.s.length, P = a.p.at(-1); let stop = a.long, begin = 0, turn = 0;
    if (next) {
      const b = next.p, Q = b[0], u = a.p[Math.max(0, a.p.length - 2)], v = b[Math.min(1, b.length - 1)]; turn = wrap(Math.atan2(v.dx, v.dz) - Math.atan2(u.dx, u.dz)); const t = Math.abs(turn), sharp = Math.min(t, 1.9);
      if (t < .3) { stop = a.long - Math.min(4, a.long * .4); begin = Math.min(4, next.long * .4); } else {
        const cross = u.dx * v.dz - u.dz * v.dx, ex = Q.X - P.X, ez = Q.Z - P.Z, i = Math.abs(cross) > .2 ? (ex * v.dz - ez * v.dx) / cross : 0, j = Math.abs(cross) > .2 ? (ex * u.dz - ez * u.dx) / cross : 0, d = (turn < 0 ? this.bus ? 9 : 5.6 : this.bus ? 11 : 7.5) * Math.tan(sharp / 2); // turn < 0 is to the right
        stop = clamp(a.long + clamp(i, -12, 12) - d, a.long * .35, a.long); begin = clamp(clamp(j, -12, 12) + d, 0, next.long * .55);
      }
      stop = Math.max(stop, a.start);
    }
    const from = this.long, to = (s) => from + s - a.start, spot = (l, s) => { const k = Math.min(l.p.length - 2, Math.floor(s / l.long * (l.p.length - 1))), A = l.p[k], B = l.p[k + 1], t = (s - A.s) / (B.s - A.s || 1); return { x: A.X + (B.X - A.X) * t, z: A.Z + (B.Z - A.Z) * t, dx: B.X - A.X, dz: B.Z - A.Z }; };
    for (let s = a.start; s < stop - .3; s += 1) { const o = spot(a, s); this.#put(o.x, o.z, a.speed); } const A = spot(a, stop); this.#put(A.x, A.z, a.speed); const enter = this.long;
    if (next) {
      const B = spot(next, begin), far = Math.hypot(B.x - A.x, B.z - A.z), h = far * .39, la = Math.hypot(A.dx, A.dz) || 1, lb = Math.hypot(B.dx, B.dz) || 1, c = [[A.x, A.z], [A.x + A.dx / la * h, A.z + A.dz / la * h], [B.x - B.dx / lb * h, B.z - B.dz / lb * h], [B.x, B.z]], n = Math.max(2, Math.ceil(far)), quick = Math.min(a.speed, next.speed);
      for (let i = 1; i <= n; i++) { const t = i / n, m = 1 - t, w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t]; this.#put(w.reduce((s, k, j) => s + k * c[j][0], 0), w.reduce((s, k, j) => s + k * c[j][1], 0), quick); } next.start = begin;
    }
    const { world } = this.lanes; for (let i = first; i < this.x.length; i++) if (world.inside(this.x[i], this.z[i])) { // the map leads a few streets over the corner of a house: round it
      let best = null; for (let r = .6; r < 4 && !best; r += .5) for (let d = 0; d < 8 && !best; d++) { const x = Math.sin(d * Math.PI / 4) * (r + 1.3), z = Math.cos(d * Math.PI / 4) * (r + 1.3); if (!world.inside(this.x[i] + x, this.z[i] + z) && !world.inside(this.x[i] + x * .5, this.z[i] + z * .5)) best = [x, z]; }
      if (best) for (let j = -6; j <= 6; j++) if (this.x[i + j] !== undefined && i + j >= first) { const k = .5 + .5 * Math.cos(j * Math.PI / 7); this.x[i + j] += best[0] * k; this.z[i + j] += best[1] * k; }
    }
    this.#berth(first); for (let i = Math.max(2, first); i < this.x.length - 2; i++) { // slower where it bends
      const ax = this.x[i] - this.x[i - 2], az = this.z[i] - this.z[i - 2], bx = this.x[i + 2] - this.x[i], bz = this.z[i + 2] - this.z[i], bend = Math.abs(wrap(Math.atan2(bx, bz) - Math.atan2(ax, az))), long = (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2; if (bend > .02) this.v[i] = Math.min(this.v[i], Math.max(2.6, Math.sqrt(HOLD * long / bend)));
    }
    for (const m of a.marks) if ((m.bay || (m.over ?? m.s) >= a.start - 1) && (m.kind === 'light' ? m.s < a.long + 2 : m.bay || (m.over ?? m.s) < stop + 3)) this.marks.push({ ...m, s: to(m.kind === 'light' ? Math.min(m.s, stop + .5) : m.s), over: to(m.over ?? m.s) });
    for (const m of this.marks) if (m.bay && !m.fits) { const { bay: b } = m, x = b.fx - b.dx * NOSE + b.dz * KERB, z = b.fz - b.dz * NOSE - b.dx * KERB; let best = 1.2; for (let i = Math.max(1, first - 12); i < this.x.length; i++) { const d = Math.hypot(this.x[i] - x, this.z[i] - z); if (d < best) { best = d; m.s = m.over = this.s[i]; m.fits = true; } } }
    this.spans.push({ way: a.way, until: to(a.long) });
    if (next) this.#junction(a, next, turn, to(a.long), enter, begin); else this.end = true; this.tail = next ?? a; return this;
  }

  #berth(first) { // at the bay of a bus station the way leads slanted to its edge and along it, and round the next one out again. u: metres along the edge from its front end; r: to the right of it
    if (!this.stops) return; let moved = false; for (const b of this.lanes.bays ?? []) { if (!this.stops.some((v, i) => i % 2 === 0 && v === b.stop.x && this.stops[i + 1] === b.stop.z)) continue; const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
      const old = this.x.slice(), was = this.z.slice(); for (let i = Math.max(1, first); i < old.length; i++) { const ex = old[i] - b.fx, ez = was[i] - b.fz, u = ex * b.dx + ez * b.dz, r = ez * b.dx - ex * b.dz, n = Math.min(i + 1, old.length - 1), l = Math.max(first, i - 1); if (u < -32 || u > 8 || r > 1 || r < -14 || (old[n] - old[l]) * b.dx + (was[n] - was[l]) * b.dz < .5 * Math.hypot(old[n] - old[l], was[n] - was[l])) continue;
        const on = u < -AXLE ? soft((u + 30) / 15) : 1 - soft((u + AXLE) / 11), to = r + (Math.max(r, -KERB) - r) * on; this.x[i] -= b.dz * (to - r); this.z[i] += b.dx * (to - r); moved = true; } }
    if (moved) for (let i = Math.max(1, first); i < this.x.length; i++) this.s[i] = this.s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]);
  }

  #junction(a, b, turn, node, enter, begin) {
    const { lanes } = this, arms = lanes.out[a.to] ?? [], knot = lanes.knot(a.to), entry = () => { let far = 0; const d = a.p[Math.max(0, a.p.length - 2)]; for (const [w, , ahead] of arms) { if (w === a.way) continue; const i = ahead ? 0 : w.q.length - 2, j = ahead ? 2 : w.q.length - 4, x = w.q[j] - w.q[i], z = w.q[j + 1] - w.q[i + 1], l = Math.hypot(x, z) || 1, sin = Math.abs(x * d.dz - z * d.dx) / l; if (sin > .3) far = Math.max(far, w.wide / 2 / sin); } return Math.min(11, far) + 1; };
    const far = arms.length > 2 ? entry() : 0, last = this.marks.findLast((m) => m.kind === 'junction'), hold = far ? node - far : enter;
    if (b.way.slim) this.marks.push({ kind: 'slim', s: hold, way: b.way, ahead: b.ahead });
    if (!far) return; const exit = this.long + Math.max(0, far - begin) + 1, end = b.p[Math.min(b.p.length - 1, 2)];
    if (last && last.knot === knot && last.exit > hold - 14) { Object.assign(last, { exit, turn: last.turn + turn, points: null }); return; } // still the same junction
    const d = a.p[Math.max(0, a.p.length - 3)]; this.marks.push({ kind: 'junction', s: hold, exit, knot, turn, rank: a.way.ring ? -1 : a.way.kind + (a.way.kind < 2 && !this.#goesOn(a) ? .5 : 0), dx: d.dx, dz: d.dz, out: [end.dx, end.dz], from: a.way });
  }

  #goesOn(a) { // through streets of one class: the one that goes straight on under its name comes first
    const d = a.p[Math.max(0, a.p.length - 2)]; return (this.lanes.next[a.to] ?? []).some((r) => { const { q, name } = r.way, i = r.ahead ? 0 : q.length - 2, j = r.ahead ? 2 : q.length - 4; return r.way !== a.way && name && name === a.way.name && Math.abs(wrap(Math.atan2(q[j] - q[i], q[j + 1] - q[i + 1]) - Math.atan2(d.dx, d.dz))) < .7; });
  }

  cut(s) { let n = 0; while (n + 30 < this.s.length && this.s[n] < s) n++; if (n < 60) return; for (const l of [this.x, this.z, this.v, this.s]) l.splice(0, n); this.k = 0; this.marks = this.marks.filter((m) => (m.exit ?? m.over ?? m.s) > s && m.s > s - 60); } // forgets what lies behind
}
