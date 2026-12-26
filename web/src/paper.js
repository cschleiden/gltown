// The map as a drawing that is sharp at every zoom: cut into squares of 512 pixels, drawn from outlines when they are first seen and kept for a while.
// data/map.json (tools/build_map.py) has the outlines that show on the whole city; houses and small things come in squares of 1 km (data/map/) once one looks closer. Both the large map and the small one in the corner take their squares from here. Names and symbols are not in it (map.js).
const SIDE = 512, RIM = 2, LOW = -3, HIGH = 4, CLOSE = -1; // pixels of a square, a little more around it so that no gaps show; zoom steps: 2^n pixels a metre; from CLOSE on with houses
export const PALE = '#f0eadc';
// Two looks: DAY for the large map, NIGHT for the small one over the picture, which must not outshine it.
// houses: a house, public, trade, a garage, a landmark. streets by class: fill, edge.
const DAY = {
  land: '#f3eee1', pale: PALE, areas: { built: '#ece4d4', works: '#e5dfd8', civic: '#efe0c8', field: '#e1e8c8', soil: '#e6d9bd', park: '#cfe2b3', wood: '#bfd4a5', pitch: '#b9d9a4', square: '#f3dfc6', parking: '#e4e1dc', water: '#9fcbe0' }, shore: '#7fb3cd', stream: '#9fcbe0',
  houses: [['#d8cbb8', '#c0b09a'], ['#d9b795', '#bd9871'], ['#cfc6c0', '#b3a8a0'], ['#e0d6c6', '#cfc2ae'], ['#c9714c', '#97492a']], streets: [['#fbd76e', '#d3a03c'], ['#fdeaa9', '#d2b063'], ['#ffffff', '#cdbfa9'], ['#f9e6d2', '#d0b598'], ['#ffffff', '#d6cab8'], ['#b08d67'], ['#a5764c']], bridge: '#8f8069', rail: ['#6f6a66', '#fff'], border: '#a5917a',
};
export const NIGHT = {
  land: '#23292d', pale: '#181d20', areas: { built: '#23292d', works: '#282d30', civic: '#2c2f30', field: '#273029', soil: '#2c2e2b', park: '#28392c', wood: '#243527', pitch: '#2c4030', square: '#34383a', parking: '#2b3135', water: '#2b5266' }, shore: '#376a82', stream: '#2b5266',
  houses: [['#363e43', '#424b51'], ['#40474b', '#4c555a'], ['#3a4146', '#464f55'], ['#30373b', '#394146'], ['#a35a3f', '#c4785a']], streets: [['#e3b75c', '#1a1e21'], ['#bda673', '#1a1e21'], ['#949da2', '#1a1e21'], ['#857c72', '#1a1e21'], ['#6a7378', '#1a1e21'], ['#565d5f'], ['#565d5f']], bridge: '#0f1214', rail: ['#5a6166', '#23292d'], border: '#59626a',
};
// Streets by class: metres wide, pixels at least, from which zoom step on
const STREETS = [[10, 2.4, LOW], [8.5, 1.9, LOW], [6.2, .9, LOW], [6, 1, LOW], [3.6, .5, -1], [1.5, .9, -1], [2.4, 1.4, 0]];

const open = (l) => { const q = new Float32Array(l.length); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, x = 0, z = 0; for (let i = 0; i < l.length; i += 2) { q[i] = (x += l[i]) / 10; q[i + 1] = (z += l[i + 1]) / 10; x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); } return { q, x0, z0, x1, z1 }; };
const shape = (rings) => { const all = rings.map(open), { x0, z0, x1, z1 } = all[0]; return { rings: all.map((r) => r.q), x0, z0, x1, z1 }; };

export class Paper {
  #kept = new Map(); #most;
  #squares; #coming = new Map(); #fetch; #more;
  constructor(data, city, small, fetch, more) { // fetch: gets a square; more: called when one has come, so that the map is drawn again
    this.whole = this.#read(data); this.parts = [this.whole]; this.#squares = new Map(data.squares.map((k) => [k, null])); this.side = data.square; this.reach = data.reach; this.#fetch = fetch; this.#more = more;
    this.city = city; this.#most = small ? 56 : 150; this.pixels = Math.min(2, globalThis.devicePixelRatio || 1);
  }
  #read(d) {
    const houses = DAY.houses.map(() => []); for (const [use, ...rings] of d.houses) houses[use].push(shape(rings));
    return { areas: Object.fromEntries(Object.keys(DAY.areas).map((k) => [k, (d.areas[k] ?? []).map(shape)])), streams: d.streams.map(open), rails: d.rails.map(open), roads: d.roads.map(([kind, name, level, l]) => ({ kind, name, level, ...open(l) })), houses };
  }
  #near(x0, z0, x1, z1) { // the squares that reach into this box: those that are there, and the names of those that have to come first
    const { side: s, reach: r } = this, there = [], lacks = [], now = performance.now(); for (let i = Math.floor((x0 - r) / s); i <= Math.floor((x1 + r) / s); i++) for (let j = Math.floor((z0 - r - this.city.off) / s); j <= Math.floor((z1 + r - this.city.off) / s); j++) {
      const k = `${i}_${j}`, p = this.#squares.get(k); if (p) { p.seen = now; there.push(p); } else if (p === null) { lacks.push(k); if (!this.#coming.has(k)) this.#coming.set(k, this.#fetch(k).then((d) => { this.#squares.set(k, Object.assign(this.#read(d), { seen: performance.now() })); this.#coming.delete(k); this.#tidy(); this.#more(); }).catch((e) => { console.warn('map', k, e); setTimeout(() => { this.#coming.delete(k); this.#more(); }, 5000); })); }
    } return [there, lacks];
  }
  #tidy() { const now = performance.now(), l = [...this.#squares].filter(([, p]) => p); if (l.length > 30) for (const [k, p] of l.sort((a, b) => a[1].seen - b[1].seen).slice(0, l.length - 30)) if (now - p.seen > 6e4) this.#squares.set(k, null); this.parts = [this.whole, ...[...this.#squares.values()].filter(Boolean)]; }
  arrived() { return Promise.all(this.#coming.values()); }
  built(x, z) { return !!this.city.tiles[`${Math.floor(x / this.city.tile)}_${Math.floor((z - this.city.off) / this.city.tile)}`]; } // whether one can walk there

  #paint(n, i, j, look) {
    const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }), s = 2 ** n, d = this.pixels, m = SIDE / s, e = RIM / s, X = i * m - e, Z = j * m - e; c.width = c.height = SIDE + 2 * RIM;
    const [there, lacks] = n < CLOSE ? [[], []] : this.#near(X, Z, X + m + 2 * e, Z + m + 2 * e), parts = [this.whole, ...there]; if (lacks.length) c.lacks = lacks;
    const near = (get, r = 0) => parts.flatMap(get).filter((o) => o.x1 + r > X && o.x0 - r < X + m + 2 * e && o.z1 + r > Z && o.z0 - r < Z + m + 2 * e);
    const trace = (q, close) => { g.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) g.lineTo(q[k], q[k + 1]); if (close) g.closePath(); };
    const fill = (list, colour) => { if (!list.length) return false; g.beginPath(); for (const o of list) for (const q of o.rings) trace(q, true); g.fillStyle = colour; g.fill(); return true; };
    const edge = (colour, px) => { g.strokeStyle = colour; g.lineWidth = px * d / s; g.stroke(); };
    const lines = (list, colour, w, dash = []) => { if (!list.length) return; g.beginPath(); for (const o of list) trace(o.q); g.setLineDash(dash.map((v) => v * d / s)); g.strokeStyle = colour; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
    g.fillStyle = look.land; g.fillRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, -X * s, -Z * s); g.lineJoin = g.lineCap = 'round';
    for (const [k, colour] of Object.entries(look.areas)) if (k !== 'parking' || n >= -1) if (fill(near((p) => p.areas[k], 1), colour) && k === 'water') edge(look.shore, .8);
    lines(near((p) => p.streams, 3), look.stream, Math.max(2.2, 1.1 * d / s));
    const streets = near((p) => p.roads, 12), px = d / s, wide = (k) => Math.max(STREETS[k][0], STREETS[k][1] * px), rim = Math.max(.35, .75 * px);
    const under = streets.filter((r) => r.level < 0), over = streets.filter((r) => r.level > 0), on = streets.filter((r) => !r.level);
    const paths = (list) => { g.lineCap = 'butt'; for (const k of [5, 6]) if (n >= STREETS[k][2]) { const w = k === 6 ? Math.max(1.8, 2.2 * px) : Math.max(.55, 1.1 * px); lines(list.filter((r) => r.kind === k), look.streets[k][0], w, (k === 6 ? [.5, .4] : [3.6, 2.2]).map((v) => v * w / px)); } };
    paths(on);
    for (const [use, [colour, line]] of look.houses.entries()) if ((use !== 3 || n >= -1) && fill(near((p) => p.houses[use], 1), colour) && (n >= 0 || use === 4)) edge(line, use === 4 ? 1.2 : .7);
    const pave = (list) => { g.lineCap = 'round'; for (const pass of [0, 1]) for (const k of [4, 3, 2, 1, 0]) if (n >= STREETS[k][2]) lines(list.filter((r) => r.kind === k), look.streets[k][pass ? 0 : 1], wide(k) + (pass ? 0 : 2 * rim)); };
    g.globalAlpha = .55; for (const k of [4, 2, 1, 0]) if (n >= STREETS[k][2]) { g.lineCap = 'butt'; lines(under.filter((r) => r.kind === k), look.streets[k][1], wide(k) + 2 * rim, [4, 3]); lines(under.filter((r) => r.kind === k), look.streets[k][0], wide(k)); } g.globalAlpha = 1; // in a tunnel
    pave(on);
    const track = near((p) => p.rails, 4); g.lineCap = 'butt'; lines(track, look.rail[0], Math.max(1.5, 1.7 * px)); if (n >= -1) lines(track, look.rail[1], Math.max(.9, .9 * px), [5, 5]);
    if (over.length) { g.lineCap = 'butt'; for (const k of [6, 5, 4, 3, 2, 1, 0]) if (n >= STREETS[k][2]) lines(over.filter((r) => r.kind === k), look.bridge, wide(k) + 3.6 * rim); pave(over); paths(over); } // on a bridge
    const { tile, off, tiles } = this.city, a0 = Math.floor(X / tile), b0 = Math.floor((Z - off) / tile), far = (v) => Math.floor(v / tile); // beyond the built city
    for (let a = a0; a <= far(X + m + 2 * e); a++) for (let b = b0; b <= far(Z + m + 2 * e - off); b++) {
      const x = a * tile, z = b * tile + off, ours = tiles[`${a}_${b}`]; if (!ours) { g.globalAlpha = .68; g.fillStyle = look.pale; g.fillRect(x, z, tile, tile); g.globalAlpha = 1; }
      g.beginPath(); if (!ours !== !tiles[`${a - 1}_${b}`]) { g.moveTo(x, z); g.lineTo(x, z + tile); } if (!ours !== !tiles[`${a}_${b - 1}`]) { g.moveTo(x, z); g.lineTo(x + tile, z); }
      g.setLineDash([7 * px, 5 * px]); edge(look.border, 1.4); g.setLineDash([]);
    }
    return c;
  }

  // Draws the map around (x, z) with k pixels a metre, turned by `turn`, so that this point lies at (cx, cy) of a canvas of w by h pixels.
  // It spends about `ms` on new squares; until they are there, larger or smaller ones stand in. Returns whether all were there.
  draw(g, { x, z, k, turn = 0 }, w, h, ms, cx = w / 2, cy = h / 2, look = DAY) {
    const n = Math.max(LOW, Math.min(HIGH, Math.ceil(Math.log2(k) - .35))), end = performance.now() + ms, m = SIDE / 2 ** n, c = Math.cos(turn), s = Math.sin(turn); const dark = look === DAY ? '' : 'n'; let done = true;
    const xs = [], zs = []; for (const [a, b] of [[0, 0], [w, 0], [0, h], [w, h]]) { const u = (a - cx) / k, v = (b - cy) / k; xs.push(x + c * u + s * v); zs.push(z - s * u + c * v); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = look.pale; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    if (turn) g.setTransform(c * k, s * k, -s * k, c * k, cx - (c * x - s * z) * k, cy - (s * x + c * z) * k); else g.setTransform(k, 0, 0, k, Math.round(cx - x * k), Math.round(cy - z * k));
    const span = (l) => [Math.floor(Math.min(...l) / m), Math.floor(Math.max(...l) / m)], [i0, i1] = span(xs), [j0, j1] = span(zs), wanted = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) wanted.push([Math.hypot((i + .5) * m - x, (j + .5) * m - z), i, j]);
    const put = (t, l, i, j) => { const S = SIDE / 2 ** l, e = RIM / 2 ** l; g.drawImage(t, i * S - e, j * S - e, S + 2 * e, S + 2 * e); }, late = [];
    for (const [, i, j] of wanted.sort((a, b) => a[0] - b[0])) {
      const key = `${dark}${n}/${i}/${j}`; let t = this.#kept.get(key);
      if ((!t || t.lacks?.some((k) => this.#squares.get(k))) && performance.now() < end) t = this.#paint(n, i, j, look); // again when something was missing and has come
      if (t) { this.#kept.delete(key); this.#kept.set(key, t); late.push([t, n, i, j]); continue; }
      done = false; for (let l = n - 1; l >= LOW; l--) { const f = 2 ** (n - l), a = Math.floor(i / f), b = Math.floor(j / f), p = this.#kept.get(`${dark}${l}/${a}/${b}`); if (p) { const S = SIDE / f, r = RIM; g.drawImage(p, r + (i - a * f) * S, r + (j - b * f) * S, S, S, i * m, j * m, m, m); break; } }
      for (const a of [0, 1]) for (const b of [0, 1]) { const p = this.#kept.get(`${dark}${n + 1}/${i * 2 + a}/${j * 2 + b}`); if (p) put(p, n + 1, i * 2 + a, j * 2 + b); }
    }
    for (const t of late) put(...t);
    for (const key of this.#kept.keys()) { if (this.#kept.size <= this.#most) break; if (!key.startsWith(`${LOW}/`)) this.#kept.delete(key); } // the oldest go first
    return done;
  }
}
