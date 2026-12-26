// Ordinary houses that follow a photograph. Walls and roofs are surveyed; the fronts are written out in facades/*.json, in the steps listed in facades/README.md.
import * as THREE from 'three';
import { tower } from './towers.js';

const WHITE = '#f4f1ea', GREEN = '#2c5b4d', LINE = 64, PANES = 128, LINES = 62, signs = new Map(), fresh = []; let sheet, used = 0;
export const signboard = () => sheet ??= newSheet(LINES); // one for the whole city; the oldest names go when it is full
export function sendNames(map, renderer) { // new names go to the graphics card line by line, since the whole sheet takes 20 ms
  const c = signboard().canvas; if (fresh.length > 20 || !renderer) map.needsUpdate = true; else for (const y of fresh) {
    const o = document.createElement('canvas'); o.width = 1024; o.height = LINE; o.getContext('2d').drawImage(c, 0, y, 1024, LINE, 0, 0, 1024, LINE); const line = new THREE.CanvasTexture(o); line.colorSpace = map.colorSpace; renderer.copyTextureToTexture(line, map, null, new THREE.Vector2(0, c.height - y - LINE));
  }
  fresh.length = 0;
}
function newSheet(lines) { // on top four kinds of window glass of 256 by 128, below the boards of 1024 by 64
  const c = document.createElement('canvas').getContext('2d'); c.canvas.width = 1024; c.canvas.height = 2 ** Math.ceil(Math.log2(PANES + lines * LINE));
  for (let i = 0; i < 4; i++) {
    const x = i * 256, q = c.createLinearGradient(0, 0, 0, PANES); q.addColorStop(0, '#60768a'); q.addColorStop(.45, '#33424f'); q.addColorStop(1, '#1a2229'); c.fillStyle = q; c.fillRect(x, 0, 256, PANES);
    if (i === 1) for (const s of [0, 1]) { c.fillStyle = 'rgba(236,230,216,.8)'; c.beginPath(); c.moveTo(x + s * 256, 0); c.lineTo(x + (s ? 176 : 80), 0); c.quadraticCurveTo(x + (s ? 196 : 60), 70, x + (s ? 204 : 52), PANES); c.lineTo(x + s * 256, PANES); c.fill(); }
    if (i === 2) { c.fillStyle = 'rgba(232,228,218,.72)'; c.fillRect(x, 64, 256, 64); } if (i === 3) { c.fillStyle = 'rgba(226,222,210,.75)'; c.fillRect(x, 0, 256, 42); }
  }
  return c;
}
function lettering(text, back, ink, font) {
  const k = [text, back, ink, font].join('|'); if (signs.has(k)) return signs.get(k); const c = signboard(), y = PANES + used++ % LINES * LINE; for (const [o, at] of signs) if (at === y) signs.delete(o); c.fillStyle = back; c.fillRect(0, y, 1024, LINE); c.fillStyle = ink; c.font = font === 'serif' ? '700 46px Georgia, serif' : font === 'script' ? 'italic 600 44px Georgia, serif' : '600 44px Barlow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 512, y + 34, 980); signs.set(k, y); fresh.push(y); return y;
}

// The survey cuts a wall into pieces where its height changes: pieces in one plane are one wall again.
function whole(all, base, join) {
  const out = all.filter((s) => s.y0 < base + 2).map((p) => { const a = p.at(p.s0, 0), b = p.at(p.s1, 0), n = p.n; return { n, s0: a[0] * n[2] - a[2] * n[0], s1: b[0] * n[2] - b[2] * n[0], d: a[0] * n[0] + a[2] * n[2], out: 0, w: p.w, y0: p.y0, y1: p.y1, eave: p.eave }; }).sort((a, b) => b.w - a.w);
  const place = (g, s, d) => [g.n[0] * d + g.n[2] * s, g.n[2] * d - g.n[0] * s];
  for (let again = true; again;) { again = false; for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const g = out[i], p = out[j]; if (p.n[0] * g.n[0] + p.n[2] * g.n[2] < .985 || Math.abs(p.eave - g.eave) > join) continue;
    const q = [place(p, p.s0, p.d + p.out), place(p, p.s1, p.d + p.out)], s = q.map((v) => v[0] * g.n[2] - v[1] * g.n[0]), off = q.reduce((t, v) => t + (v[0] * g.n[0] + v[1] * g.n[2]) / 2, 0) - g.d;
    if (Math.abs(off) > .45 || Math.min(...s) > g.s1 + 1.2 || Math.max(...s) < g.s0 - 1.2) continue;
    Object.assign(g, { s0: Math.min(g.s0, ...s), s1: Math.max(g.s1, ...s), out: Math.max(g.out, off), y0: Math.min(g.y0, p.y0), y1: Math.max(g.y1, p.y1), eave: Math.min(g.eave, p.eave) }); g.w = g.s1 - g.s0; out.splice(j--, 1); again = true;
  } }
  for (const p of all.filter((s) => s.y0 >= base + 2 && s.w > 1.5).sort((a, b) => a.y0 - b.y0)) { // what stands on top of a wall, often its gable, belongs to it
    const c = p.at((p.s0 + p.s1) / 2, 0), g = out.find((g) => p.n[0] * g.n[0] + p.n[2] * g.n[2] > .985 && Math.abs(c[0] * g.n[0] + c[2] * g.n[2] - g.d - g.out) < .45 && c[0] * g.n[2] - c[2] * g.n[0] > g.s0 && c[0] * g.n[2] - c[2] * g.n[0] < g.s1 && Math.abs(p.y0 - g.y1) < .4); if (!g) continue;
    const ends = [p.s0, p.s1].map((s) => Math.max(...p.q.filter((v) => { const a = p.at(s, 0); return Math.hypot(v[0] - a[0], v[2] - a[2]) < .2; }).map((v) => v[1]))); g.y1 = Math.max(g.y1, p.y1); if (Math.min(...ends) > p.y0 + .3 && p.w > g.w * .6) g.eave = Math.min(...ends);
  }
  for (const g of out) g.at = (s, y) => { const d = g.d + g.out; return [g.n[0] * d + g.n[2] * s, y, g.n[2] * d - g.n[0] * s]; };
  return out;
}
// The walls of a house as seen from its street: the front, and what lies to the left, right and back of it.
function around(ctx, street, { facing, near, join = 1.7, least = 2.8 }) {
  const low = whole(ctx.sides, ctx.base, join).filter((s) => s.w > least), views = {}; let best = null;
  for (const side of low) {
    const m = side.at((side.s0 + side.s1) / 2, 0), size = Math.min(side.w, 14), toward = (r, k) => { if (!r) return -99; const x = r.x - m[0], z = r.z - m[2]; return (side.n[0] * x + side.n[2] * z) / (Math.hypot(x, z) || 1) * size * k - Math.max(0, r.d) * .6; };
    const d = near ? -Math.hypot(m[0] - near[0], m[2] - near[1]) : facing ? (side.n[0] * facing[0] + side.n[2] * facing[1]) * size * 1.6 - (ctx.world.street(m[0], m[2], 70, (s) => s.name === street)?.d ?? 60) * .4 : Math.max(toward(ctx.world.street(m[0], m[2], 70, (s) => s.name === street), 1), toward(ctx.world.street(m[0], m[2], 40), .8)); if (!best || d > best.d) best = { d, side };
  }
  if (!best) return views; const f = best.side.n; views.front = best.side;
  for (const side of low) { if (side === best.side) continue; const ahead = side.n[0] * f[0] + side.n[2] * f[2], right = side.n[0] * f[2] - side.n[2] * f[0], mid = side.at((side.s0 + side.s1) / 2, 0), here = best.side.at((best.side.s0 + best.side.s1) / 2, 0), name = right > .7 ? 'right' : right < -.7 ? 'left' : ahead < -.7 ? 'back' : (mid[0] - here[0]) * f[2] - (mid[2] - here[2]) * f[0] < 0 ? 'frontleft' : 'frontright'; if (name && (views[name]?.w ?? 0) < side.w) views[name] = side; }
  return views;
}

// Tools for one wall. Points are [along the wall from left to right, height above the ground, distance out of the wall].
function tools(ctx, side, main) {
  const { n, s0, s1, w } = side, base = ctx.ground, H = Math.min(side.eave, side.y1) - base, top = side.y1 - base, right = [n[2], 0, -n[0]], left = right.map((v) => -v), up = [0, 1, 0], down = [0, -1, 0], color = new THREE.Color(); let lift = 0;
  const x = (f) => s0 + w * f, inset = (y) => (y <= H + .02 || top - H < 1.2 ? 0 : Math.min(.499, (y - H) / (top - H) / 2) * w); // how far a gable has drawn in at this height
  const tri = (name, pts, m, hex, uv, bright = 1) => { const o = ctx.bin.at(ctx.hx, ctx.hz, name), r = name === 'render' ? 3 : name === 'tiles' || name === 'slates' ? 3.4 : 4.5; color.set(hex).multiplyScalar(bright); pts.forEach(([s, y, z], i) => { const p = side.at(s, base + y); ctx.bin.put(o, [p[0] + n[0] * (z + lift), p[1], p[2] + n[2] * (z + lift)], m, ...(uv ? uv[i] : [(s + z) / r, y / r]), color); }); };
  const fan = (name, pts, m, hex, uv, bright) => { for (let i = 1; i < pts.length - 1; i++) tri(name, [pts[0], pts[i], pts[i + 1]], m, hex, uv && [uv[0], uv[i], uv[i + 1]], bright); };
  const slope = (name, pts, hex, bright) => { const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((k, i) => k - a[i]); let q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...q) || 1; q = q.map((k) => k / l * (q[1] < 0 ? -1 : 1)); fan(name, pts, [right[0] * q[0] + n[0] * q[2], q[1], right[2] * q[0] + n[2] * q[2]], hex, null, bright); }; // a slanted face, lit from above
  const flat = (hex, a, b, y0, y1, z, name = 'render') => fan(name, [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], n, hex);
  const slab = (hex, a, b, y0, y1, z, name = 'render', z0 = 0) => { flat(hex, a, b, y0, y1, z, name); fan(name, [[a, y1, z], [b, y1, z], [b, y1, z0], [a, y1, z0]], up, hex); fan(name, [[a, y0, z0], [b, y0, z0], [b, y0, z], [a, y0, z]], down, hex); fan(name, [[b, y0, z], [b, y0, z0], [b, y1, z0], [b, y1, z]], right, hex); fan(name, [[a, y0, z0], [a, y0, z], [a, y1, z], [a, y1, z0]], left, hex); };
  const face = (hex, a, b, y0, y1, z, name) => { const cuts = [y0, ...(y0 < H && y1 > H ? [H] : []), y1]; for (let i = 0; i < cuts.length - 1; i++) { const [p, q] = [cuts[i], cuts[i + 1]], e = (y) => [Math.max(a, s0 + inset(y)), Math.min(b, s1 - inset(y))], [l0, r0] = e(p), [l1, r1] = e(q); fan(name, [[l0, p, z], [r0, p, z], [r1, q, z], [l1, q, z]], n, hex); } }; // follows a gable
  const beam = (hex, a, y0, b, y1, t, z = .05) => { const l = Math.hypot(b - a, y1 - y0) || 1, p = -(y1 - y0) / l * t / 2, q = (b - a) / l * t / 2; fan('render', [[a - p, y0 - q, z], [b - p, y1 - q, z], [b + p, y1 + q, z], [a + p, y0 + q, z]], n, hex); };
  const picture = (t, c, y, a, b, z = .06) => { const u = t % 4 / 4 + .001, v = 1 - Math.floor(t / 4) / 4 - .249; fan('openings', [[c - a / 2, y, z], [c + a / 2, y, z], [c + a / 2, y + b, z], [c - a / 2, y + b, z]], n, '#fff', [[u, v], [u + .248, v], [u + .248, v + .248], [u, v + .248]]); };
  const outline = (c, y, a, b, arch) => { const o = [[c - a / 2, y], [c + a / 2, y]]; if (!arch) return [...o, [c + a / 2, y + b], [c - a / 2, y + b]]; const rise = arch === true ? a / 2 : a * arch, r = (a * a / 4 + rise * rise) / 2 / rise, cy = y + b - r, w0 = Math.asin(Math.min(1, a / 2 / r)) * (rise > r ? -1 : 1), from = rise > r ? Math.PI - w0 : w0; for (let i = 0; i <= 8; i++) { const g = from - from * 2 * i / 8; o.push([c + Math.sin(g) * r, cy + Math.cos(g) * r]); } return o; };
  const ring = (hex, c, y, a, b, arch, t, z, z0) => { // a frame around an opening, with its inner and outer edges
    const p = outline(c, y, a, b, arch), q = outline(c, y - t, a + t * 2, b + t * 2, arch && (arch === true ? true : arch * a / (a + 2 * t))), l = p.length;
    for (let i = 0; i < l; i++) { const j = (i + 1) % l, e = [q[j][0] - q[i][0], q[j][1] - q[i][1]], k = Math.hypot(...e) || 1, m = [right[0] * e[1] / k, -e[0] / k, right[2] * e[1] / k]; fan('render', [[...q[i], z], [...q[j], z], [...p[j], z], [...p[i], z]], n, hex); fan('render', [[...q[i], z0], [...q[j], z0], [...q[j], z], [...q[i], z]], m, hex); fan('render', [[...p[i], z], [...p[j], z], [...p[j], z0], [...p[i], z0]], m.map((v) => -v), hex); }
  };
  const glass = (c, y, a, b, arch, z, kind) => { const p = outline(c, y, a, b, arch), k = kind ?? [0, 1, 0, a > 1.6 ? 0 : 2, 3, 1, 0][Math.abs(Math.round(c * 7 + y * 3)) % 7], h = signboard().canvas.height; fan('boards', p.map(([s, t]) => [s, t, z]), n, '#fff', p.map(([s, t]) => [(k + .02 + (s - c + a / 2) / a * .96) / 4, 1 - (PANES - 2 - (t - y) / b * (PANES - 4)) / h])); };
  return { w, H, top, main, x, s0, s1, inset, tri, fan, slope, flat, slab, face, beam, picture, outline, ring, glass, n, right, raise(z) { lift = z; },
    window(f, y, a, b, t) { // panes: [across, down]; transom: share of the height at which a thicker bar sits
      const c = x(f), frame = t.frame ?? WHITE, [cols, rows] = t.panes ?? [2, 1], bar = t.bar ?? .05, width = t.surround === false ? .05 : t.width ?? .11, rise = t.arch ? (t.arch === true ? a / 2 : a * t.arch) : 0;
      ring(t.surround || frame, c, y, a, b, t.arch, width, .1, 0); glass(c, y, a, b, t.arch, .03, t.metal ? 0 : t.glass);
      const line = (p, q, r, s) => flat(frame, p, q, r, s, .06); line(c - a / 2, c - a / 2 + bar, y, y + b - rise); line(c + a / 2 - bar, c + a / 2, y, y + b - rise); line(c - a / 2, c + a / 2, y, y + bar * 1.3); if (!t.arch) line(c - a / 2, c + a / 2, y + b - bar, y + b);
      const split = t.transom ? y + b * t.transom : 0, curve = (s) => { if (!rise) return b; const d = Math.abs(s - c), r = (a * a / 4 + rise * rise) / 2 / rise; return b - r + Math.sqrt(Math.max(0, r * r - d * d)); };
      for (let i = 1; i < cols; i++) { const s = c - a / 2 + a * i / cols, thick = (cols % 2 === 0 && i === cols / 2) || cols === 3 ? bar * 1.4 : bar * .6; line(s - thick / 2, s + thick / 2, y, y + curve(s)); }
      for (let i = 1; i < rows; i++) line(c - a / 2, c + a / 2, y + (split ? b * t.transom : b) * i / rows - bar * .3, y + (split ? b * t.transom : b) * i / rows + bar * .3); if (split) line(c - a / 2, c + a / 2, split - bar * .7, split + bar * .7);
      if (t.sill !== false) slab(t.sill ?? t.surround ?? frame, c - a / 2 - width - .05, c + a / 2 + width + .05, y - width - .06, y - width + .02, .19);
      if (t.lintel) slab(t.lintel, c - a / 2 - width - .06, c + a / 2 + width + .06, y + b + width, y + b + width + .14, .2);
      if (t.shutters) { const hex = t.shutters === true ? GREEN : t.shutters, k = t.leaf ?? Math.min(.6, a / 2); for (const d of [-1, 1]) { const m = c + d * (a / 2 + width + k / 2 + .02), dark = new THREE.Color(hex).multiplyScalar(.72); slab(hex, m - k / 2, m + k / 2, y - .04, y + b - rise * .4 + .04, .06); for (const [p, q] of [[.06, .47], [.53, .94]]) flat(dark, m - k * .36, m + k * .36, y + (b - rise * .4) * p, y + (b - rise * .4) * q, .066); } }
      if (t.flowers) picture(9, c, y - width - .3, a + .2, .55, .26);
      if (t.grille) for (let i = 0; i <= 6; i++) line2(c - a / 2 + a * i / 6, y, b);
      function line2(s, p, q) { flat('#23262a', s - .012, s + .012, p, p + q, .16); }
    },
    door(f, y, a, b, t) { const c = x(f), hex = t.color ?? '#4a2f22', dark = new THREE.Color(hex).multiplyScalar(.7); ring(t.surround ?? WHITE, c, y, a, b, t.arch, t.width ?? .16, t.out ?? .14, 0); const p = outline(c, y, a, b, t.arch); fan('render', p.map(([s, h]) => [s, h, .02]), n, hex); const light = t.light ?? .22, k = b * (1 - light), rise = t.arch ? b - (t.arch === true ? a / 2 : a * t.arch) : b;
      if (light) glass(c, y + k, a - .16, Math.max(.1, (t.arch ? b : rise) - k - .08), t.arch, .035, 0); const m = t.leaves ?? (a > 1.3 ? 2 : 1); for (let i = 0; i < m; i++) { const q = c - a / 2 + a * (i + .5) / m, h = a / m * .33; for (const [r, s] of [[.08, .42], [.5, .93]]) flat(dark, q - h, q + h, y + k * r, y + k * s, .03); if (i) flat('#1c1512', c - .012, c + .012, y, y + k, .035); } },
    shop(a, b, h, hex = '#2b3033') { const p = x(a), q = x(b), k = Math.max(1, Math.round((q - p) / 1.7)), t = (q - p) / k; slab(hex, p, q, .02, .35, .1); slab(hex, p, q, h - .3, h, .1); for (let i = 0; i < k; i++) glass(p + t * (i + .5), .35, t, h - .65, false, .03, 0); for (let i = 0; i <= k; i++) { const s = Math.min(q - .09, Math.max(p, p + t * i - .045)); slab(hex, s, s + .09, .35, h - .3, .09); } },
    sign(text, a, b, y, h, back, ink, z = .3, font) { const H = signboard().canvas.height, v = 1 - lettering(text, back, ink, font) / H, p = x(a), q = x(b), e = z + .02; slab(back, p, q, y, y + h, z); fan('boards', [[p, y, e], [q, y, e], [q, y + h, e], [p, y + h, e]], n, '#fff', [[0, v - (LINE - 2) / H], [1, v - (LINE - 2) / H], [1, v - 1 / H], [0, v - 1 / H]]); },
  };
}

const spread = (v, w) => (Array.isArray(v) ? v : Array.from({ length: Math.max(1, Math.round(w / v)) }, (_, i, n = Math.max(1, Math.round(w / v))) => (i + .5) / n)); // places as given, or one every v metres

// A wall that stands in front of, or above, another one, with steps of its own: heights count from its foot.
function wing(ctx, side, f, [a, za], [b, zb], y0, y1, steps, rise = 0) {
  const p = side.at(a, 0), q = side.at(b, 0), P = [p[0] + side.n[0] * za, p[2] + side.n[2] * za], Q = [q[0] + side.n[0] * zb, q[2] + side.n[2] * zb], l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), u = [(Q[0] - P[0]) / l, (Q[1] - P[1]) / l], g = ctx.ground + y0;
  const wall = { n: [-u[1], 0, u[0]], s0: 0, s1: l, w: l, y0: g, y1: g + y1 - y0 + rise, eave: g + y1 - y0, at: (s, y) => [P[0] + u[0] * s, y, P[1] + u[1] * s] }, c = { ...ctx, ground: g };
  return { f: tools(c, wall, f.main), lay: () => steps && layOut(tools(c, wall, f.main), steps, c, wall) };
}
function bay(f, t, m, ctx, side) { // an oriel: three sides, or a rounded one
  const [a, b] = t.bay.map(f.x), y0 = m([t.y].flat()[0]), y1 = m([t.y].flat()[1]), out = t.out ?? .8, cut = t.slant ?? 0, plan = t.round ? Array.from({ length: 7 }, (_, i) => [(a + b) / 2 - Math.cos(i * Math.PI / 6) * (b - a) / 2, Math.sin(i * Math.PI / 6) * out]) : [[a, 0], [a + cut, out], [b - cut, out], [b, 0]], wall = t.wall ?? '#ece7dc', mid = plan.length / 2 - 1;
  for (let i = 0; i < plan.length - 1; i++) { const front = t.round || i === mid, { f: g, lay } = wing(ctx, side, f, plan[i], plan[i + 1], y0, y1, t.round ? t.front : front ? t.front : t.flank); g.flat(wall, 0, g.w, 0, y1 - y0, 0, t.cloth ?? 'render'); if (t.trim) for (const [p, q] of [[0, .14], [y1 - y0 - .18, y1 - y0]]) g.slab(t.trim, -.03, g.w + .03, p, q, .06); lay(); }
  f.fan('render', plan.map(([s, z]) => [s, y0, z]), [0, -1, 0], wall); const hat = t.hat ?? .5, over = plan.map(([s, z], i) => [(a + b) / 2 + (s - (a + b) / 2) * 1.12, y1 - .05, z ? z + .15 : 0]), roof = t.roof ?? '#56565b', name = t.tiled ? 'tiles' : t.metal ? 'render' : 'slates', peak = [(a + b) / 2, y1 + hat, t.lean ? 0 : out * .35];
  if (t.lean) f.slope(name, [over[1], over.at(-2), [b, y1 + hat, 0], [a, y1 + hat, 0]], roof, 1.4); for (let i = 0; i < over.length - 1; i++) if (!t.lean || i !== mid) f.slope(name, [over[i], over[i + 1], t.lean ? [i < mid ? a : b, y1 + hat, 0] : peak], roof, 1.4);
}
function crown(f, t, m, ctx, side, a, b) { // a gable or dormer that rises from the wall, or stands back from it on the roof
  const y0 = m(t.y ?? '100%'), h = t.h ?? 1.6, rise = t.rise ?? 1.2, z = t.out ?? .03, back = z - (t.deep ?? 4), w = b - a, c = (a + b) / 2, wall = t.wall, roof = t.roof ?? '#56565b', name = t.tiled ? 'tiles' : 'slates';
  const round = (k) => Array.from({ length: k + 1 }, (_, i) => [c + Math.cos(i * Math.PI / k) * w / 2, h + Math.sin(i * Math.PI / k) * rise]);
  const shape = { point: [[b, h], [c, h + rise], [a, h]], round: round(10), flat: [[b, h], [a, h]], clipped: [[b, h], [c + w * .22, h + rise * .8], [c, h + rise], [c - w * .22, h + rise * .8], [a, h]], mansard: [[b, h], [b - w * .13, h + rise * .55], [c, h + rise], [a + w * .13, h + rise * .55], [a, h]], curved: [[0, 0], [.06, .1], [.09, .3], [.18, .46], [.3, .55], [.36, .7], [.37, .84], [.43, .96], [.5, 1]].flatMap(([p, q]) => [[b - p * w, h + q * rise]]).concat([[.43, .96], [.37, .84], [.36, .7], [.3, .55], [.18, .46], [.09, .3], [.06, .1], [0, 0]].map(([p, q]) => [a + p * w, h + q * rise])) }[t.shape ?? 'point'];
  const { f: g, lay } = wing(ctx, side, f, [a, z], [b, z], y0, y0 + h, t.front, rise), pts = shape.map(([s, y]) => [s - a, y]);
  const rim = [[0, 0], [w, 0], ...pts]; for (let i = 0; i < rim.length; i++) { const p = rim[i], q = rim[(i + 1) % rim.length]; g.tri(t.cloth ?? 'render', [[w / 2, Math.min(h, .3), 0], [...p, 0], [...q, 0]], g.n, wall); }
  for (const [s, d] of [[w, 1], [0, -1]]) g.fan(t.cloth && t.cloth !== 'slatewall' ? 'render' : t.cloth ?? 'render', d > 0 ? [[s, 0, 0], [s, 0, back - z], [s, h, back - z], [s, h, 0]] : [[s, 0, back - z], [s, 0, 0], [s, h, 0], [s, h, back - z]], g.right.map((v) => v * d), wall);
  const wide = (s) => w / 2 + (s - w / 2) * (1 + .2 / w), e = t.eaves ?? .15; for (let i = 0; i < pts.length - 1; i++) { const [p, q] = [pts[i], pts[i + 1]]; g.slope(name, [[wide(p[0]), p[1] + .06, e], [wide(p[0]), p[1] + .06, back - z], [wide(q[0]), q[1] + .06, back - z], [wide(q[0]), q[1] + .06, e]], roof, 1.4); if (t.trim) { const dy = -.1; g.beam(t.trim, wide(p[0]), p[1] + dy, wide(q[0]), q[1] + dy, .24, e + .01); } }
  if (t.trim && t.shape !== 'flat' && t.base !== false && h > .3) g.slab(t.trim, -.08, w + .08, h - .1, h + .06, .14); lay();
}
function timber(f, t, m) { // half-timbering: posts, rails, braces; the panels between them in t.fill
  const hex = t.timber, k = t.w ?? .17, [a, b] = (t.x ?? [0, 1]).map(f.x), [y0, y1] = (t.y ?? [0, '100%']).map(m), rails = [y0 + k / 2, ...(t.rails ?? []).map(m), y1 - k / 2]; if (t.fill) f.face(t.fill, a, b, y0, y1, .025, 'render');
  const ends = (y) => [Math.max(a, f.s0 + f.inset(y)), Math.min(b, f.s1 - f.inset(y))], ceiling = (s) => { let y = y1; if (f.top - f.H > 1.2) y = Math.min(y, f.H + (1 - Math.abs(s - (f.s0 + f.s1) / 2) / (f.w / 2)) * (f.top - f.H)); return y; };
  const posts = (Array.isArray(t.posts) ? t.posts : Array.from({ length: Math.max(1, Math.round((b - a) / (t.posts ?? 1.5))) + 1 }, (_, i, n = Math.max(1, Math.round((b - a) / (t.posts ?? 1.5)))) => i / n)).map((p) => Math.min(b - k / 2, Math.max(a + k / 2, a + (b - a) * p)));
  for (const s of posts) { const y = ceiling(s); if (y > y0 + .2) f.beam(hex, s, y0, s, y, k); } for (const y of rails) { const [p, q] = ends(y); if (q - p > .4) f.beam(hex, p, y, q, y, k, .052); }
  if (f.top - f.H > 1.2 && y1 > f.H + .3) for (const d of [-1, 1]) { const s = d < 0 ? f.s0 : f.s1, q = d < 0 ? f.s0 + f.inset(y1) : f.s1 - f.inset(y1); f.beam(hex, s, Math.max(y0, f.H), q, y1, k * 1.3, .054); }
  const brace = (i, r, way) => { const [p, q] = [posts[i], posts[i + 1]], [u, v] = [rails[r], rails[r + 1]]; if (q === undefined || v === undefined || v > Math.min(ceiling(p), ceiling(q))) return; if (way !== '\\') f.beam(hex, p, u, q, v, k * .85, .048); if (way !== '/') f.beam(hex, p, v, q, u, k * .85, .046); };
  if (t.braces === 'ends') for (let r = 0; r < rails.length - 1; r++) { brace(0, r, '/'); brace(posts.length - 2, r, '\\'); } else if (t.braces === 'crosses') for (let i = 0; i < posts.length - 1; i++) for (let r = 0; r < rails.length - 1; r++) brace(i, r, (i + r) % 2 ? '/' : 'x'); else for (const [i, r, way] of t.braces ?? []) brace(i, r, way);
}

// One written-out wall: heights are metres, or a share of the wall ("37%"), or both ("37%+0.55"); x runs from 0 (left) to 1 (right).
function layOut(f, steps, ctx, side) {
  const m = (v) => { if (typeof v === 'number') return v; const [, share, more] = /^(-?[\d.]+)%([+-][\d.]+)?$/.exec(v); return f.H * share / 100 + +(more ?? 0); };
  const before = (p, y) => Math.max(0, ...steps.filter((t) => (t.band && (t.out ?? .1) < .35) || t.timber).filter((t) => { const [a, b] = t.x ?? [0, 1], [q, r] = t.y ?? [0, '100%']; return p > a && p < b && y > m(q) && y < m(r); }).map((t) => t.timber ? .05 : t.out ?? .1)); // openings sit in front of the bands and beams they cut through
  for (const t of steps) {
    const [a, b] = t.x ?? [0, 1], ys = [t.y ?? 0].flat();
    if (t.band) f.slab(t.band, f.x(a), f.x(b), m(ys[0]), m(ys[1]), t.out ?? .1, t.cloth);
    else if (t.face) f.face(t.face, f.x(a), f.x(b), m(ys[0]), m(ys[1]), t.out ?? .02, t.cloth ?? 'render');
    else if (t.windows) { for (const y of ys) if (m(y) + m(t.h) < f.top + .1) for (const p of spread(t.windows, f.w)) { f.raise(before(p, m(y) + m(t.h) / 2)); f.window(p, m(y), t.w, m(t.h), t.metal ? { frame: '#5c2a24', panes: [3, 1], surround: t.frame, ...t } : t); f.raise(0); } }
    else if (t.door !== undefined) { f.raise(before(t.door, m(ys[0]) + m(t.h) / 2)); if (t.color || t.light !== undefined) f.door(t.door, m(ys[0]), t.w, m(t.h), t); else f.picture(3, f.x(t.door), m(ys[0]), t.w, m(t.h), t.out ?? .08); f.raise(0); }
    else if (t.shop) f.shop(...t.shop, m(t.h), t.color);
    else if (t.sign) { if (f.main) f.sign(t.sign, a, b, m(ys[0]), t.h, t.back, t.ink, t.out, t.font); }
    else if (t.quoins) { for (let y = .9; y < f.H - .8; y += .75) for (const [p, q] of [[0, t.width], [1 - t.width, 1]]) f.slab(t.quoins, f.x(p), f.x(q), y, y + .66, .05); }
    else if (t.ribs) for (let i = 1; i < t.ribs; i++) f.slab(t.color, f.x(i / t.ribs) - .12, f.x(i / t.ribs) + .12, 0, f.H, t.out);
    else if (t.timber) timber(f, t, m);
    else if (t.bay) bay(f, t, m, ctx, side);
    else if (t.crown) crown(f, t, m, ctx, side, ...t.crown.map(f.x));
    else if (t.dormers) for (const p of t.dormers) crown(f, { out: -.5, deep: 2.6, y: '100%+0.7', h: 1.3, rise: .5, ...t }, m, ctx, side, f.x(p) - t.w / 2, f.x(p) + t.w / 2);
    else if (t.awning) { const [p, q] = t.awning.map(f.x), y = m(ys[0]), o = t.out ?? 1, h = t.h ?? .7; f.slope('render', [[p, y, o], [q, y, o], [q, y + h, 0], [p, y + h, 0]], t.color); f.flat(t.color, p, q, y - .25, y, o); }
    else if (t.balcony) { const [p, q] = t.balcony.map(f.x), y = m(ys[0]), o = t.out ?? 1, h = t.h ?? 1; f.slab(t.floor ?? t.color, p, q, y - .22, y, o); f.slab(t.color, p, q, y, y + h, o, 'render', o - .12); for (const s of [p, q - .12]) f.slab(t.color, s, s + .12, y, y + h, o - .12); }
    else if (t.stairs !== undefined) for (let i = 0, k = t.n ?? 3; i < k; i++) f.slab(t.color ?? '#8b8880', f.x(t.stairs) - t.w / 2, f.x(t.stairs) + t.w / 2, -.3, (k - i) * .16, .35 + i * .3);
  }
}
export const plans = new Map(); // where each house stands and what walls it has, for tests/fronts.mjs
const VIEWS = ['front', 'frontleft', 'frontright', 'left', 'right', 'back'];
function details(name, o, steps) {
  return (ctx) => { const views = around(ctx, name.replace(/ [^ ]+$/, ''), o); if (o !== steps) { if (!Object.keys(views).length) return; } else plans.set(name, { ground: ctx.ground, views }); for (const [k, side] of Object.entries(views)) { const list = steps[k] ?? (o.all && steps.front); if (list) layOut(tools(ctx, side, k === 'front' && o === steps), typeof list === 'string' ? steps[list] : list, ctx, side); } };
}
export function photographed(facades) {
  const list = Object.entries(facades);
  return Object.fromEntries(list.flatMap(([name, o]) => { if (o.tower) return tower(name, o); const look = { scale: 5, ...Object.fromEntries(Object.entries(o).filter(([k]) => !VIEWS.includes(k) && k !== 'annex')) }; return [[name, () => ({ ...look, details: details(name, o, o) })], [`${name}~`, () => ({ ...look, details: o.annex && details(name, o, o.annex) })]]; })); // the second: lesser parts of the same house, which share its colours and what "annex" lists
}
