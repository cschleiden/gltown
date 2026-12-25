// Streets above or below the ground: bridges, and road tunnels with the cuttings in front of them. tools/world/levels.py finds them and their heights, decks.py cuts their surfaces.
// A level is laid like the ground (areas in streets.js), only that its own height takes the place of the ground's. Everything else about it is built here.
import * as THREE from 'three';
import { areas, pieces, rails } from './streets.js';
import { lieOn, mesh, SEA, unstep } from './pieces.js';

const TOP = .1, STEP_UP = 1.2; // sidewalks lie this high over their level; and what a person counts as being on it
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const path = (l) => { let x = 0, z = 0; const o = []; for (let i = 0; i < l.length; i += 2) o.push([(x += l[i]) / 100, (z += l[i + 1]) / 100]); return o; };
const within = (rings, x, z) => { let odd = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
const blank = () => ({ p: [], n: [], u: [], c: [], i: [] });

class Level {
  constructor(d) {
    const points = unstep(d.ground); this.d = d; this.tunnel = d.sort === 'tunnel'; this.ground = (x, z) => lieOn(points, x, z); // it may reach over the edge of its tile, so it brings the ground around it along
    this.shape = d.shape.map(path); this.hole = d.hole.map(path);
    const xs = this.shape[0].map((p) => p[0]), zs = this.shape[0].map((p) => p[1]); this.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  }
  has(x, z) { const [a, b, c, e] = this.box; return x >= a && x <= c && z >= b && z <= e && within(this.shape, x, z); }
  open(x, z) { return this.hole.some((h) => within([h], x, z)); } // the ground is taken away here
  lie(x, z) { // the nearest lines decide; at its ends the level grows out of the ground. decks.py works with the same sum
    let a = 0, b = 0, c = 0;
    for (const { p, own } of this.d.lines) {
      let near = 1e9, y = 0, o = 0;
      for (let i = 0, k = 0; i + 3 < p.length; i += 3, k++) { const dx = p[i + 3] - p[i], dz = p[i + 4] - p[i + 1], t = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))), d = (p[i] + dx * t - x) ** 2 + (p[i + 1] + dz * t - z) ** 2; if (d < near) { near = d; y = p[i + 2] + (p[i + 5] - p[i + 2]) * t; o = own[k] + (own[k + 1] - own[k]) * t; } }
      const w = 1 / (near * near + .01); a += w; b += w * y; c += w * o;
    }
    const g = this.ground(x, z), y = g + (b / a - SEA - g) * smooth(c / a); return this.tunnel ? y : Math.max(y, g);
  }
}

// Tells whether a stretch of kerb, from p to q, lies where a street goes on onto a bridge or into a tunnel. There is no kerb there.
export const joints = (caps) => ([px, pz], [qx, qz]) => {
  const x = (px + qx) / 2, z = (pz + qz) / 2, l = Math.hypot(qx - px, qz - pz);
  return caps.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, q = dx * dx + dz * dz, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / q)); return Math.hypot(ax + dx * t - x, az + dz * t - z) < .25 && Math.abs((qx - px) * dx + (qz - pz) * dz) > .8 * l * Math.sqrt(q); });
};

export class Levels { // all bridges and tunnels in the tiles that are loaded
  constructor() { this.list = []; }
  add(tile, data) { for (const d of data) { const l = new Level(d); l.tile = tile; this.list.push(l); this.#build(tile, l); } }
  remove(tile) { this.list = this.list.filter((l) => l.tile !== tile); }
  at(x, z) { return this.list.filter((l) => l.has(x, z)); }
  // The height of the level that someone at height y walks on, or null for the ground. Without y: the ground, except where it is taken away.
  height(x, z, y) {
    let best = null;
    for (const l of this.at(x, z)) { const h = l.lie(x, z) + (l.world?.dip(x, z) ?? 0); if (l.open(x, z) || (y !== undefined && (l.tunnel ? y < l.ground(x, z) - 1.5 : y > h - STEP_UP))) best = Math.max(best ?? -1e9, h); }
    return best;
  }
  under(p) { return p.y !== undefined && this.list.some((l) => l.tunnel && l.has(p.x, p.z) && !l.open(p.x, p.z) && p.y < l.ground(p.x, p.z) - 1.5); } // in a tunnel
  ceiling(x, z, y) { let c = 1e9; for (const l of this.at(x, z)) if (!l.open(x, z)) { const h = l.lie(x, z); if (l.tunnel ? y < h + l.d.head : y < h - l.d.thick) c = Math.min(c, l.tunnel ? h + l.d.head : h - l.d.thick); } return c; }

  #build(world, level) {
    const concrete = world.mats.concrete, parts = { concrete: blank(), dark: blank(), railing: blank(), bars: blank(), lamp: blank() }, dim = world.city.dim ??= new Map();
    const dimmed = (m) => { let c = dim.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = () => `${m.customProgramCacheKey()}dim`; c.vertexColors = true; c.userData.shared = true; dim.set(m, c); } return c; };
    const quad = (o, a, b, c, d, n, light) => { const k = o.p.length / 3, l = Math.hypot(b[0] - a[0], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); o.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) o.n.push(...n); o.u.push(0, 0, l / 3, 0, l / 3, h / 3, 0, h / 3); for (const q of [a, b, c, d]) o.c.push(...(light ? light(q[0], q[2]) : [1, 1, 1])); const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], face = (p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2]; o.i.push(...(face > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2])); }; // seen from the side to which n points
    const wall = (o, a, b, n, light) => quad(o, a.slice(0, 3), b.slice(0, 3), [b[0], b[3], b[2]], [a[0], a[3], a[2]], n, light); // a, b: x, lower y, z, upper y
    const block = (o, x, y, z, u, l, w, h) => { const v = [-u[1], u[0]], at = (f, s, t) => [x + u[0] * l * f + v[0] * w * s, y + h * t, z + u[1] * l * f + v[1] * w * s]; for (const [f, s, g, r, n] of [[-.5, .5, .5, .5, [v[0], 0, v[1]]], [.5, -.5, -.5, -.5, [-v[0], 0, -v[1]]], [.5, .5, .5, -.5, [u[0], 0, u[1]]], [-.5, -.5, -.5, .5, [-u[0], 0, -u[1]]]]) quad(o, at(f, s, 0), at(g, r, 0), at(g, r, 1), at(f, s, 1), n); quad(o, at(-.5, .5, 1), at(.5, .5, 1), at(.5, -.5, 1), at(-.5, -.5, 1), [0, 1, 0]); };
    {
      const { d, tunnel } = level, lie = (x, z) => level.lie(x, z), { ground } = level, sheets = (data, up, light, flip) => { for (const [p, t] of pieces(data)) { const o = parts[tunnel ? 'dark' : 'concrete'], k = o.p.length / 3; for (const [x, z] of p) { o.p.push(x, up(x, z), z); o.n.push(0, -1, 0); o.u.push(x / 3, z / 3); o.c.push(...(light ? light(x, z) : [1, 1, 1])); } for (let i = 0; i < t.length; i += 3) o.i.push(k + t[i], k + t[i + 2], k + t[i + 1]); } };
      const mouths = d.mouths, light = tunnel ? (x, z) => { if (level.open(x, z)) return [1, 1, 1]; let s = 1e9; for (const [a, b, ux, uz, h] of mouths) s = Math.min(s, Math.hypot(x - a, z - b)); const k = .24 + .76 * Math.exp(-Math.max(0, s - 2) / 7); return [k, k * .97, k * .9]; } : null;
      const own = level.world = Object.assign(Object.create(world), { lie, tint: light, dip: null, mats: tunnel ? new Proxy(world.mats, { get: (m, k) => dimmed(m[k]) }) : world.mats, open: joints(d.caps) });
      areas(own, d.flats); rails(own, d.rails.map((q) => path(q).flat()));
      const eachStep = (list, f) => { for (const q of list) { const p = path(q); for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l > .01) f(ax, az, bx, bz, [(bz - az) / l, 0, (ax - bx) / l], l, i, p); } } }; // the level on the left, n points away from it
      const clear = (x, z) => lie(x, z) - d.thick - ground(x, z);
      if (tunnel) {
        const tall = (x, z) => (level.open(x, z) ? Math.max(ground(x, z), lie(x, z)) + TOP + .06 : lie(x, z) + d.head);
        eachStep(d.rim, (ax, az, bx, bz, n) => {
          const m = [(ax + bx) / 2 - n[0] * .05, (az + bz) / 2 - n[2] * .05], top = level.open(...m) ? (x, z) => Math.max(ground(x, z), lie(x, z)) + TOP + .06 : (x, z) => lie(x, z) + d.head + .03, ya = top(ax, az), yb = top(bx, bz), into = [-n[0], 0, -n[2]], o = parts.dark;
          wall(o, [ax, lie(ax, az) - .1, az, ya], [bx, lie(bx, bz) - .1, bz, yb], into, light);
          if (level.open(...m)) { const e = .3; quad(o, [ax, ya, az], [bx, yb, bz], [bx + n[0] * e, yb, bz + n[2] * e], [ax + n[0] * e, ya, az + n[2] * e], [0, 1, 0]); wall(o, [ax + n[0] * e, ya - .5, az + n[2] * e, ya], [bx + n[0] * e, yb - .5, bz + n[2] * e, yb], n); }
          // Buried behind the wall, and over the edge of the ceiling: shadows are a little thinner than what casts them, so the sun came in along the joints.
          const open = level.open(...m), at = (x, z, o, y) => [x + n[0] * o, y, z + n[2] * o], up = (x, z) => Math.min(open ? 1e9 : lie(x, z) + d.head + .25, Math.max(lie(x, z), ground(x + n[0] * .6, z + n[2] * .6) - .15)), ha = up(ax, az), hb = up(bx, bz);
          for (const s of [1, -1]) { quad(o, at(ax, az, .6, lie(ax, az) - .8), at(bx, bz, .6, lie(bx, bz) - .8), at(bx, bz, .6, hb), at(ax, az, .6, ha), [n[0] * s, 0, n[2] * s]); if (!open && ha > lie(ax, az) + d.head + .05 && hb > lie(bx, bz) + d.head + .05) quad(o, at(ax, az, -1, ha), at(bx, bz, -1, hb), at(bx, bz, .6, hb), at(ax, az, .6, ha), [0, s, 0]); }
          const deep = ground(...m) - lie(...m); if (deep > .3) world.block([ax, az], [bx, bz], lie(...m) - 1, Math.min(deep, d.head) + lie(...m) + (deep > 1 && level.open(...m) ? 3 : 0), ground(...m));
        });
        sheets(d.roof, (x, z) => lie(x, z) + d.head, light);
        for (const [x, z, ux, uz, h] of mouths) { // the front, with a coping
          const v = [-uz, ux], a = [x + v[0] * (h + .3), z + v[1] * (h + .3)], b = [x - v[0] * (h + .3), z - v[1] * (h + .3)], low = lie(x, z) + d.head, high = Math.max(ground(...a), ground(...b), ground(x, z), low) + .35, back = .35, o = parts.concrete;
          wall(o, [a[0], low, a[1], high], [b[0], low, b[1], high], [ux, 0, uz]); wall(o, [b[0] - ux * back, low, b[1] - uz * back, high], [a[0] - ux * back, low, a[1] - uz * back, high], [-ux, 0, -uz]);
          quad(o, [a[0], high, a[1]], [b[0], high, b[1]], [b[0] - ux * back, high, b[1] - uz * back], [a[0] - ux * back, high, a[1] - uz * back], [0, 1, 0]); quad(o, [b[0], low, b[1]], [a[0], low, a[1]], [a[0] - ux * back, low, a[1] - uz * back], [b[0] - ux * back, low, b[1] - uz * back], [0, -1, 0]);
          this.#fence(parts, [a, b], () => high, block, world);
        }
        for (const { p } of d.lines) for (let i = 0, run = 0; i + 3 < p.length; i += 3) { // lamps along the ceiling
          const dx = p[i + 3] - p[i], dz = p[i + 4] - p[i + 1], l = Math.hypot(dx, dz) || 1, x = (p[i] + p[i + 3]) / 2, z = (p[i + 1] + p[i + 4]) / 2; if ((run += l) < 9 || level.open(x, z)) continue; run = 0;
          const u = [dx / l, dz / l], y = lie(x, z) + d.head - .04, q = (f, s) => [x + u[0] * f - u[1] * s, y, z + u[1] * f + u[0] * s]; quad(parts.lamp, q(-.6, -.12), q(.6, -.12), q(.6, .12), q(-.6, .12), [0, -1, 0]);
        }
        for (const q of d.fence) this.#fence(parts, path(q), (x, z) => ground(x, z) + TOP + .06, block, world, .15);
      } else {
        const under = (x, z) => (clear(x, z) < .5 ? Math.min(ground(x, z), lie(x, z)) - .5 : lie(x, z) - d.thick);
        eachStep(d.rim, (ax, az, bx, bz, n, l, i, p) => {
          const o = parts.concrete, ya = lie(ax, az), yb = lie(bx, bz), x = (ax + bx) / 2, z = (az + bz) / 2, free = lie(x, z) - ground(x + n[0] * .3, z + n[2] * .3) > .3, h = TOP + (free ? .07 : -.005); // the face, and a low curb along the edge
          wall(o, [ax, under(ax, az), az, ya + h], [bx, under(bx, bz), bz, yb + h], n); if (!free) return; quad(o, [ax, ya + h, az], [ax - n[0] * .22, ya + h, az - n[2] * .22], [bx - n[0] * .22, yb + h, bz - n[2] * .22], [bx, yb + h, bz], [0, 1, 0]); wall(o, [bx - n[0] * .22, yb, bz - n[2] * .22, yb + h], [ax - n[0] * .22, ya, az - n[2] * .22, ya + h], [-n[0], 0, -n[2]]);
          if (clear(x, z) < 1.95 && lie(x, z) - ground(x, z) > .5) world.block([ax, az], [bx, bz], ground(x, z) - .1, lie(x, z) + 3, lie(x, z) + .2);
        });
        sheets(d.under, (x, z) => lie(x, z) - d.thick);
        for (const q of d.fence) this.#fence(parts, path(q), (x, z) => lie(x, z) + TOP + .07, block, world, -.11);
        for (const [x, z, ux, uz, h] of d.piers) { const y = ground(x, z) - .6, t = lie(x, z) - d.thick + .02 - y, w = h < .4 ? .5 : .8; block(parts.concrete, x, y, z, [-uz, ux], h * 2, w, t); const c = [[-h, -w / 2], [h, -w / 2], [h, w / 2], [-h, w / 2]].map(([f, s]) => [x - uz * f + ux * s, z + ux * f + uz * s]); c.forEach((a, i) => world.block(a, c[(i + 1) % 4], y, y + t, y + t)); }
        for (const q of d.low) { const p = path(q); for (let i = 0; i + 1 < p.length; i++) world.block(p[i], p[i + 1], ground(...p[i]) - 1, lie(...p[i]) - .6, -1e9); }
      }
    }
    const put = (o, m, far, shadow = true) => { if (!o.p.length) return; const q = mesh(o.p, o.n, m.vertexColors ? o.c : null, m, o.i); q.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); q.castShadow = shadow; q.receiveShadow = true; if (far) { q.geometry.computeBoundingSphere(); q.boundingSphere = q.geometry.boundingSphere; q.userData.far = far; } world.group.add(q); };
    put(parts.concrete, concrete); put(parts.dark, dimmed(concrete)); put(parts.railing, world.mats.railing); put(parts.lamp, new THREE.MeshBasicMaterial({ color: '#fff3d6' }), 0, false);
    const near = new Map(), { bars } = parts; // the many bars, in patches, only near the player
    for (let i = 0; i < bars.i.length; i += 24) { const a = bars.i[i], x = bars.p[a * 3], z = bars.p[a * 3 + 2], k = `${Math.floor(x / 60)},${Math.floor(z / 60)}`, o = near.get(k) ?? near.set(k, blank()).get(k), base = o.p.length / 3; for (let v = a; v < a + 16; v++) { o.p.push(bars.p[v * 3], bars.p[v * 3 + 1], bars.p[v * 3 + 2]); o.n.push(bars.n[v * 3], bars.n[v * 3 + 1], bars.n[v * 3 + 2]); o.u.push(0, 0); } for (let e = 0; e < 24; e++) o.i.push(bars.i[i + e] - a + base); }
    for (const o of near.values()) put(o, world.mats.railing, 90);
  }

  #fence(parts, p, foot, block, world, off = 0) { // a railing of upright bars along a line, a metre and ten high
    const H = 1.1, at = []; for (let i = 0; i < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; at.push([p[i][0] + (b[1] - a[1]) / l * off, p[i][1] - (b[0] - a[0]) / l * off]); }
    let due = 0;
    for (let i = 0; i + 1 < at.length; i++) {
      const [ax, az] = at[i], [bx, bz] = at[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < .02) continue; const u = [(bx - ax) / l, (bz - az) / l], ya = foot(ax, az), yb = foot(bx, bz), o = parts.railing, y = (t) => ya + (yb - ya) * t, n = [-u[1], 0, u[0]];
      for (const [h, r, w] of [[H, .05, .06], [.12, .03, .04]]) for (const [s, m] of [[1, n], [-1, [-n[0], 0, -n[2]]]]) { // handrail and lower rail
        const q = (x, z, yy, k) => [x + n[0] * w / 2 * s, yy + h + k, z + n[2] * w / 2 * s], c = [q(ax, az, ya, -r), q(bx, bz, yb, -r), q(bx, bz, yb, 0), q(ax, az, ya, 0)], k = o.p.length / 3; o.p.push(...c.flat()); for (let e = 0; e < 4; e++) { o.n.push(...m); o.u.push(0, 0); o.c.push(1, 1, 1); } o.i.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
        if (s > 0) { const t = [q(ax, az, ya, 0), q(bx, bz, yb, 0), [bx - n[0] * w / 2, yb + h, bz - n[2] * w / 2], [ax - n[0] * w / 2, ya + h, az - n[2] * w / 2]], e = o.p.length / 3; o.p.push(...t.flat()); for (let g = 0; g < 4; g++) { o.n.push(0, 1, 0); o.u.push(0, 0); o.c.push(1, 1, 1); } o.i.push(e, e + 1, e + 2, e, e + 2, e + 3); }
      }
      const posts = Math.max(1, Math.round(l / 2)); for (let k = 0; k < posts + (i + 2 === at.length ? 1 : 0); k++) { const t = k / posts; block(o, ax + (bx - ax) * t, y(t) - .1, az + (bz - az) * t, u, .06, .06, H + .08); }
      for (; due < l; due += .135) { const t = due / l, b = parts.bars, k = b.p.length / 3, r = .009, x = ax + (bx - ax) * t, z = az + (bz - az) * t, v = [-u[1], u[0]], low = y(t) + .1, high = y(t) + H - .04;
        for (const [f, s, m] of [[-1, 1, v], [1, -1, [-v[0], -v[1]]], [1, 1, u], [-1, -1, [-u[0], -u[1]]]]) { const c = m === v ? [[-1, 1], [1, 1]] : m === u ? [[1, 1], [1, -1]] : f > 0 ? [[1, -1], [-1, -1]] : [[-1, -1], [-1, 1]], g = b.p.length / 3; for (const [e, yy] of [[0, low], [1, low], [1, high], [0, high]]) b.p.push(x + (u[0] * c[e][0] + v[0] * c[e][1]) * r, yy, z + (u[1] * c[e][0] + v[1] * c[e][1]) * r), b.n.push(m[0], 0, m[1]); b.i.push(g, g + 1, g + 2, g, g + 2, g + 3); }
      } due -= l;
      const h = foot((ax + bx) / 2, (az + bz) / 2); world.block([ax, az], [bx, bz], h, h + 3, h + .2);
    }
  }
}
