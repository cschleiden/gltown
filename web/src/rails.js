// The railway in one tile: the S-Bahn's tracks (drawn by track.js), the overhead line, platforms and the stairs up to them. tools/world/rails.py says where they are; the trains are in trains.js.
import * as THREE from 'three';
import { SEA } from './pieces.js';
import { atStation, covered } from './station.js';
import { Shape, placed } from './shape.js';
import { BED, HALF, Tracks } from './track.js';

const m = (v) => v / 100, groups = (l, n) => { const out = []; for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n)); return out; };

function mast(o, at, off, high, zig) { // off: how far from the track it stands; a steel post, two arms, the wire's holder
  const side = Math.sign(off), post = '#8a918f', arm = '#7b8180', clay = '#5d3a2a', w = Math.abs(off), P = (d, y, e = 0) => at(-side * (w - d), y, e); // d: from the post toward the track
  o.box(at, -off - .35, -off + .35, -1.1, -.12, -.35, .35, '#a8a49b');
  o.box(at, -off - .11, -off + .11, -.12, 7.7, -.02, .02, post); for (const e of [-.11, .11]) o.box(at, -off - .1, -off + .1, -.12, 7.7, e - .012, e + .012, post);
  const reach = w + side * zig, top = high + 1.3; // the wire's place, seen from the post
  o.bar(P(.12, top + .75), P(.5, top + .67), .05, clay, 6); o.bar(P(.5, top + .67), P(reach, top + .02), .028, arm); o.bar(P(.12, high + .35), P(.55, high + .47), .05, clay, 6); o.bar(P(.55, high + .47), P(reach, top), .032, arm);
  o.bar(P(Math.max(.9, reach - 1.6), high + .33), P(reach + .5, high + .4), .022, arm); o.bar(P(reach + .45, high + .38), P(reach, high + .02), .014, arm);
}

export function sag(a, b, lift0, lift1, t) { return a + (b - a) * t + (lift0 + (lift1 - lift0) * t) - Math.min(lift0, lift1) * .72 * 4 * t * (1 - t); } // how high the carrying wire hangs over the contact wire

export function* rails(world, data, city) { // a little at a time
  const group = new THREE.Group(), { mats } = world, tracks = new Tracks(world), paint = new Shape(), floor = new Shape(), top = new Shape(), lie = (x, z) => world.lie(x, z), wire = [];
  for (const r of data.runs) { let s = r.s, was; const pts = groups(r.p, 4).map(([x, z, y, h]) => { const p = { x: m(x), z: m(z), y: m(y) - SEA, h: h / 1000 }; if (was) { s += Math.hypot(p.x - was.x, p.z - was.z); while (p.h - was.h > Math.PI) p.h -= 2 * Math.PI; while (was.h - p.h > Math.PI) p.h += 2 * Math.PI; } p.s = s; return was = p; }); tracks.add(pts, { flush: r.flush, lie, use: r.own ? 1 : .5 });
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], e = (p, o, y) => [p.x - Math.cos(p.h) * o, y, p.z + Math.sin(p.h) * o]; world.deck([e(a, -1.6, a.y - BED), e(b, -1.6, b.y - BED), e(b, 1.6, b.y - BED), e(a, 1.6, a.y - BED)]); } yield; }
  yield; tracks.draw(group); yield;
  for (const [x, z, y, h, off, high, zig] of data.posts) { const at = placed(m(x), m(y) - SEA, m(z), h / 1000), a = at(-m(off), 0, 0); mast(paint, at, m(off), m(high), m(zig)); world.trunk(a[0], a[2], .22); yield; }
  for (const w of data.wires) {
    const [ax, az, ay, bx, bz, by, l0, l1] = w.map(m), n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 6)), at = (t, up) => [ax + (bx - ax) * t, (up ? sag(ay, by, l0, l1, t) : ay + (by - ay) * t) - SEA, az + (bz - az) * t];
    wire.push(...at(0), ...at(1)); for (let i = 0; i < n; i++) { wire.push(...at(i / n, true), ...at((i + 1) / n, true)); if (i) wire.push(...at(i / n), ...at(i / n, true)); }
  }
  for (const [x, z, y, h] of data.buffers) { // where a track ends
    const at = placed(m(x), m(y) - SEA, m(z), h / 1000); for (const o of [-HALF, HALF]) { paint.bar(at(o, 0, -2.6), at(o, 1.05, -.5), .06, '#7a2c22'); paint.box(at, o - .06, o + .06, 0, 1.15, -.55, -.43, '#7a2c22'); }
    for (let i = 0; i < 6; i++) paint.box(at, -1.2 + i * .4, -.8 + i * .4, .82, 1.18, -.72, -.55, i % 2 ? '#f1efe8' : '#c0271d'); const c = at(0, 0, -.6); world.trunk(c[0], c[2], .9);
  }
  for (const [x, z, y0, y1] of groups(data.columns, 4)) { if (atStation(m(x), m(z))) continue; const at = placed(m(x), 0, m(z), 0); for (const d of [-.09, .09]) paint.box(at, d - .05, d + .05, m(y0) - SEA - .2, m(y1) - SEA, -.05, .05, '#5c6668'); world.trunk(m(x), m(z), .16); } // under the station's roofs
  const ceiling = (x, y, z) => { const t = world.city.levels.at(x, z).find((l) => l.tunnel); return t ? Math.min(y - .3, t.lie(x, z) + t.d.head) : null; };
  const heads = data.stairs.map((s) => [m(s.p[0]), m(s.p[1])]);
  for (const f of data.platforms) {
    const rows = groups(f.rows, 5).map(([ax, az, bx, bz, y]) => ({ a: [m(ax), m(az)], b: [m(bx), m(bz)], y: m(y) - SEA })), at = (r, t, dy = 0) => [r.a[0] + (r.b[0] - r.a[0]) * t, r.y + dy, r.a[1] + (r.b[1] - r.a[1]) * t], wide = (r) => Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    const down = (p, by) => [p[0], by, p[2]], stone = '#a19d95';
    const border = (p, q, out) => { // the back and the ends: a slope where the ground is near, otherwise a wall with a railing
      const low = [p, q].map((c) => world.lie(c[0], c[2]) + .1), drop = Math.max(p[1] - low[0], q[1] - low[1]), l = Math.hypot(q[0] - p[0], q[2] - p[2]); if (l < .05) return;
      const n = Math.ceil(l / .3), step = (i) => p.map((v, k) => v + (q[k] - v) * i / n), under = Array.from({ length: n }, (_, i) => ceiling(...step(i + .5))), wall = (each) => { // a footpath below the platform comes out through an opening in its wall
        for (let i = 0, j; i < n; i = j) { for (j = i + 1; j < n && (under[j] === null) === (under[i] === null); j++); each(step(i), step(j), under[i]); }
      };
      wall((p, q, c) => { const y = (e) => c ?? world.lie(e[0], e[2]) - .6, face = [[p[0], y(p), p[2]], [q[0], y(q), q[2]], q, p]; paint.quad(...face, stone); paint.quad(...face.reverse(), stone); });
      if (drop < .95) { const k = Math.max(.8, drop * 3), e = [p, q].map((c) => { const x = c[0] + out[0] * k, z = c[2] + out[1] * k; return [x, world.lie(x, z) + .09, z]; }); if (drop > .03) { floor.up(p, q, e[1], e[0]); world.deck([p, q, e[1], e[0]]); } return; }
      const mid = [(p[0] + q[0]) / 2, (p[2] + q[2]) / 2]; if (heads.some((h) => Math.hypot(h[0] - mid[0], h[1] - mid[1]) < l / 2 + .7)) { world.walls.add(p[0], p[2], q[0], q[2], { ax: p[0], az: p[2], bx: q[0], bz: q[2], top: Math.min(p[1], q[1]), low: true }); return; }
      const rise = (c, y) => [c[0], c[1] + y, c[2]]; for (const y of [.35, .7, 1.05]) paint.bar(rise(p, y), rise(q, y), .018, '#8f9695'); paint.bar(p, rise(p, 1.05), .025, '#8f9695'); paint.bar(q, rise(q, 1.05), .025, '#8f9695'); wall((p, q, c) => { const top = Math.min(p[1], q[1]) + 1.05; c === null ? world.wall([p[0], p[2]], [q[0], q[2]], top) : world.block([p[0], p[2]], [q[0], q[2]], c, top, top); });
    };
    let run = f.s;
    for (let i = 1; i < rows.length; i++) { // the picture of the paving lies along the edge, 4 metres of it (materials/station.js)
      const r = rows[i - 1], s = rows[i], quad = [at(r, 0), at(s, 0), at(s, 1), at(r, 1)], u = run / 4; run += Math.hypot(s.a[0] - r.a[0], s.a[1] - r.a[1]); top.up(...quad, '#ffffff', [[u, 1], [run / 4, 1], [run / 4, 1 - wide(s) / 4], [u, 1 - wide(r) / 4]]); world.deck(quad);
      const face = [down(quad[0], r.y - 1.5), down(quad[1], s.y - 1.5), quad[1], quad[0]]; paint.quad(...face, stone); paint.quad(...face.reverse(), stone); world.walls.add(...r.a, ...s.a, { ax: r.a[0], az: r.a[1], bx: s.a[0], bz: s.a[1], top: Math.min(r.y, s.y), low: true });
      const w = wide(r) || 1; border(quad[3], quad[2], [(r.b[0] - r.a[0]) / w, (r.b[1] - r.a[1]) / w]);
    }
    for (const [is, r, s] of [[f.first, rows[0], rows[1]], [f.last, rows.at(-1), rows.at(-2)]]) if (is) { const dx = r.a[0] - s.a[0], dz = r.a[1] - s.a[1], l = Math.hypot(dx, dz); border(at(r, 0), at(r, 1), [dx / l, dz / l]); }
    yield; equip(f, rows, at, wide, group, paint, world, city); yield;
  }
  for (const s of data.stairs) { // from the platform down to the street
    const pts = groups(s.p, 2).map(([x, z]) => [m(x), m(z)]), long = pts.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0), top = m(s.top) - SEA, low = m(s.low) - SEA; let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az); if (l < .05) continue; const nx = -(bz - az) / l * 1.1, nz = (bx - ax) / l * 1.1, n = Math.max(1, Math.round((top - low) * l / long / (s.steps ? .16 : 9))), y = (d) => top + (low - top) * (run + d) / long, e = (d, o, h) => [ax + (bx - ax) * d / l + nx * o, h, az + (bz - az) * d / l + nz * o];
      world.deck([e(0, -1, y(0)), e(l, -1, y(l)), e(l, 1, y(l)), e(0, 1, y(0))]);
      for (let k = 0; k < n; k++) { const d0 = l * k / n, d1 = l * (k + 1) / n, h = s.steps ? y(d1) : null; floor.up(e(d0, -1, h ?? y(d0)), e(d1, -1, h ?? y(d1)), e(d1, 1, h ?? y(d1)), e(d0, 1, h ?? y(d0))); if (s.steps) { const q = [e(d0, -1, h), e(d0, 1, h), e(d0, 1, y(d0)), e(d0, -1, y(d0))]; paint.quad(...q, '#b5b1a8'); paint.quad(...q.reverse(), '#b5b1a8'); } }
      for (const o of [-1, 1]) { const g = (d) => world.lie(e(d, o, 0)[0], e(d, o, 0)[2]) - .3, q = [e(0, o, Math.min(g(0), y(0) - .1)), e(l, o, Math.min(g(l), y(l) - .1)), e(l, o, y(l)), e(0, o, y(0))]; paint.quad(...q, stoneOf); paint.quad(...q.reverse(), stoneOf); paint.bar(e(0, o, y(0) + .95), e(l, o, y(l) + .95), .022, '#8f9695'); for (let d = 0; d <= l; d += Math.max(1, l / Math.max(1, Math.round(l / 2)))) paint.bar(e(d, o, y(d)), e(d, o, y(d) + .95), .02, '#8f9695'); const a = e(.4, o, 0), b = e(l, o, 0); world.wall([a[0], a[2]], [b[0], b[2]], y(l) + .9); }
      run += l;
    }
  }
  for (const [o, name, colour] of [[paint, 'railway', true], [floor, 'platform'], [top, 'platformtop']]) if (o.p.length) { const k = o.mesh(mats[name], colour); k.castShadow = name === 'railway' || name === 'platform'; group.add(k); yield; }
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); group.add(new THREE.LineSegments(g, WIRE)); }
  return group;
}
const stoneOf = '#a19d95';
export const WIRE = new THREE.LineBasicMaterial({ color: '#33393a', transparent: true, opacity: .8 }); WIRE.userData.shared = true;

// What stands on a platform: the station's name, lamps, benches, and the boards with the next train (their picture belongs to trains.js).
function equip(f, rows, at, wide, group, paint, world, city) {
  const signs = city.signs(f.name), h = f.h / 1000 + (f.side > 0 ? -1 : 1) * Math.PI / 2, metal = '#6f7678'; // h: looking from the platform to the track
  const pics = [new Shape(), new Shape()], picture = (o, P, w, y0, y1, z, back) => { const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; o.quad(P(-w / 2, y0, z), P(w / 2, y0, z), P(w / 2, y1, z), P(-w / 2, y1, z), '#ffffff', uv); if (back) o.quad(P(w / 2, y0, -z), P(-w / 2, y0, -z), P(-w / 2, y1, -z), P(w / 2, y1, -z), '#ffffff', uv); };
  let s = f.s; rows.forEach((r, i) => {
    if (i) s += Math.hypot(r.a[0] - rows[i - 1].a[0], r.a[1] - rows[i - 1].a[1]); const k = Math.round(s / 4.1), w = wide(r); if (w < 3 || i < 1 || i > rows.length - 2) return; const back = at(r, 1 - .7 / w), P = placed(back[0], back[1], back[2], h);
    if (k % 10 === 2 && !covered(back[0], back[2])) { for (const x of [-1.35, 1.35]) { paint.bar(P(x, 0, 0), P(x, 2.86, 0), .038, '#9ba0a1', 8); paint.bar(P(x, -.05, 0), P(x, .1, 0), .1, '#aba79d', 8); } paint.box(P, -1.53, 1.53, 2.17, 2.2, -.06, .06, '#8d9192'); paint.box(P, -1.53, 1.53, 2.78, 2.81, -.06, .06, '#8d9192'); paint.box(P, -1.5, 1.5, 2.2, 2.78, -.05, .05, '#14357e'); picture(pics[0], P, 3, 2.2, 2.78, .056, true); world.trunk(back[0], back[2], .1); }
    if (k % 6 === 4 && !covered(back[0], back[2])) { // a galvanised pole in a concrete socket, its lantern tilted over the platform
      const zinc = '#9ba0a1'; paint.bar(P(0, -.05, 0), P(0, .24, 0), .17, '#aba79d', 10); paint.bar(P(0, .2, 0), P(0, 1.1, 0), .075, zinc, 8); paint.bar(P(0, 1.1, 0), P(0, 5.6, 0), .05, zinc, 8); paint.box(P, -.055, .055, .55, .85, .06, .085, '#7f8586'); paint.bar(P(0, 5.58, -.03), P(0, 5.72, .3), .035, zinc, 6);
      const e = (x, y, z) => P(x, 5.72 + y + (z - .25) * .16, z); paint.box(e, -.12, .12, 0, .13, .25, .9, '#83898b'); paint.box(e, -.1, .1, -.04, 0, .32, .84, '#f2ecd8'); const [x, y, z] = e(0, -.05, .6); (world.lanterns ??= []).push({ x, y, z, e: 360 }); world.trunk(back[0], back[2], .15); }
    if (k % 10 === 7 && !covered(back[0], back[2])) { // a bench of steel mesh
      const dark = '#43474d'; for (const x of [-.8, .8]) { paint.box(P, x - .025, x + .025, 0, .44, -.2, .2, dark); paint.box(P, x - .02, x + .02, .4, .88, -.26, -.22, dark); } for (let i = 0; i < 9; i++) paint.box(P, -.93, .93, .44, .46, -.21 + i * .05, -.183 + i * .05, dark); for (let i = 0; i < 6; i++) paint.box(P, -.93, .93, .58 + i * .05, .607 + i * .05, -.235, -.215, dark); world.trunk(back[0], back[2], .4); }
    if (k % 20 === 15) { paint.box(P, -.06, .06, 0, 2.5, -.06, .06, metal); const T = placed(...at(r, 1 - .7 / w), h + Math.PI / 2); paint.box(T, -.85, .85, 2.25, 2.95, -.07, .07, '#1a2a52'); picture(pics[1], T, 1.64, 2.28, 2.92, .076, true); world.trunk(back[0], back[2], .12); }
  });
  pics.forEach((o, i) => { if (o.p.length) group.add(o.mesh(signs[i])); });
}
