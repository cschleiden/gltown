// Railway track: the ballast in its uneven heap, sleepers of concrete or wood, rails with what holds them, and what grows there where few trains come by.
// Used by the S-Bahn (rails.js, trains.js) and by the sidings and the freight line beside it (streets.js). What is chance follows the place, so tiles agree at their edges.
import * as THREE from 'three';
import { spread } from './pieces.js';
import { Shape, placed } from './shape.js';

export const HALF = .7175 + .036, BED = .19; // from the middle of the track to the middle of a rail; how far below the top of the rails the ballast lies
const HEAD = .036, FOOT = .15, APART = .6, RAIL = 30, NEAR = 44; // half a rail's head; where it stands on the sleepers; from sleeper to sleeper; how long the rails of a siding are; the patches in which small things are drawn
const PROFILE = [-1.62, -1.3, -1, -.62, 0, .62, 1, 1.3, 1.62]; // where the ballast has its corners, across the track

const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }, soft = (t) => t * t * (3 - 2 * t);
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = soft(x - i), v = soft(z - j), a = hash(i, j), b = hash(i, j + 1); return (a + (hash(i + 1, j) - a) * u) * (1 - v) + (b + (hash(i + 1, j + 1) - b) * u) * v; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const RUST = ['#7a5a42', '#5a4335', '#8a5d3c', '#6b5a4c'].map((c) => new THREE.Color(c)), rust = (x, z) => { const a = noise(x / 6.3, z / 6.3), b = noise(x / 1.7 + 9, z / 1.7); return RUST[1].clone().lerp(RUST[0], a).lerp(RUST[b > .6 ? 2 : 3], .6 * b).multiplyScalar(.75 + .4 * b); };

// A sleeper of prestressed concrete is slimmer in the middle, and brown where the rail lies on it.
function concrete() {
  const o = new Shape(), rows = [[-1.3, -.17, .085], [-1.24, -.152, .095], [-.98, -.15, .1], [-.5, -.15, .1], [-.36, -.176, .082], [0, -.18, .08], [.36, -.176, .082], [.5, -.15, .1], [.98, -.15, .1], [1.24, -.152, .095], [1.3, -.17, .085]], low = -.3;
  const tone = (x) => { const d = Math.abs(Math.abs(x) - HALF); return d < .3 ? '#c9b8a8' : Math.abs(x) < .4 ? '#d6d2cb' : '#f4f2ee'; };
  for (let i = 1; i < rows.length; i++) { const [a, ya, wa] = rows[i - 1], [b, yb, wb] = rows[i], t = [tone(a), tone(b), tone(b), tone(a)], uv = (w) => [[a, w], [b, w], [b, w + .2], [a, w + .2]];
    o.up([a, ya, wa], [b, yb, wb], [b, yb, -wb], [a, ya, -wa], t, uv(0)); for (const e of [1, -1]) { const q = [[a, low, e * (wa + .05)], [b, low, e * (wb + .05)], [b, yb, e * wb], [a, ya, e * wa]]; e > 0 ? o.quad(...q, t, uv(.2)) : o.quad(q[1], q[0], q[3], q[2], [t[1], t[0], t[0], t[1]], uv(.4)); } }
  for (const e of [-1, 1]) { const q = [[e * 1.33, low, e * .13], [e * 1.33, low, -e * .13], [e * 1.3, -.17, -e * .085], [e * 1.3, -.17, e * .085]]; o.quad(...q, '#e6e1d8', [[0, 0], [.2, 0], [.2, .13], [0, .13]]); }
  return o.geometry(true);
}
function wooden() { const o = new Shape(), at = (x, y, z) => [x, y, z], y = -.15, t = '#ffffff', uv = (w) => [[0, w], [1, w], [1, w + .3], [0, w + .3]]; o.quad([-1.3, y, .13], [1.3, y, .13], [1.3, y, -.13], [-1.3, y, -.13], t, uv(0)); o.quad([-1.3, -.31, .13], [1.3, -.31, .13], [1.3, y, .13], [-1.3, y, .13], t, uv(.35)); o.quad([1.3, -.31, -.13], [-1.3, -.31, -.13], [-1.3, y, -.13], [1.3, y, -.13], t, uv(.65)); for (const e of [-1, 1]) o.quad(at(e * 1.3, -.31, e * .13), at(e * 1.3, -.31, -e * .13), at(e * 1.3, y, -e * .13), at(e * 1.3, y, e * .13), '#cdbfae', [[.4, 0], [.5, 0], [.5, .3], [.4, .3]]); return o.geometry(true); }

// What holds the rails: a plate under each, and a clip with its bolt on both sides.
function fastenings(old) {
  const o = new Shape(), lid = (x0, x1, y0, y1, w, hex) => { const p = (x, y, z) => [x, y, z]; o.up(p(x0, y1, w), p(x1, y1, w), p(x1, y1, -w), p(x0, y1, -w), hex); o.quad(p(x0, y0, w), p(x1, y0, w), p(x1, y1, w), p(x0, y1, w), hex); o.quad(p(x1, y0, -w), p(x0, y0, -w), p(x0, y1, -w), p(x1, y1, -w), hex); o.quad(p(x1, y0, w), p(x1, y0, -w), p(x1, y1, -w), p(x1, y1, w), hex); o.quad(p(x0, y0, -w), p(x0, y0, w), p(x0, y1, w), p(x0, y1, -w), hex); };
  for (const r of [-HALF, HALF]) { if (old) lid(r - .18, r + .18, -.155, -.137, .075, '#5d4636'); for (const e of [-1, 1]) { const x = r + e * .115; lid(x - .042, x + .042, -.152, old ? -.112 : -.122, old ? .03 : .06, old ? '#6e4f3a' : '#4c443e'); lid(x - .016, x + .016, -.125, -.088, .016, old ? '#7d5a40' : '#6d625a'); } }
  return o.geometry(true);
}

// Plants that settle in ballast: a rosette, a tuft of grass, and a tall stalk with a yellow top. Each blade is one triangle.
function plant(kind) {
  let s = kind * 91 + 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, p = [], n = [], c = [], k = new THREE.Color(), [count, tall, lean, wide, hexes] = [[16, .09, .15, .02, ['#5d7a35', '#6f7f42', '#4b6a2f']], [22, .26, .12, .008, ['#8b9450', '#a59a5c', '#6c7f3c']], [26, .62, .1, .012, ['#5f7a37', '#4d6b30', '#6f7c3a']]][kind]; for (let i = 0; i < 9; i++) r();
  const leaf = (x, y, z, a, h, out, w, hex, tip) => { const u = Math.cos(a), v = Math.sin(a); p.push(x - v * w, y, z + u * w, x + v * w, y, z - u * w, x + u * out, y + h, z + v * out); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); k.set(hex); c.push(k.r * .6, k.g * .6, k.b * .6, k.r * .6, k.g * .6, k.b * .6); k.set(tip ?? hex); c.push(k.r, k.g, k.b); };
  if (kind < 2) for (let i = 0; i < count; i++) leaf((r() - .5) * .16, 0, (r() - .5) * .16, r() * 6.28, tall * (.5 + .8 * r()), lean * (.4 + r()), wide, hexes[i % 3]);
  else for (let i = 0; i < 4; i++) { const x = (r() - .5) * .3, z = (r() - .5) * .3, h = tall * (.6 + .6 * r()), a = r() * 6.28; leaf(x, 0, z, a, h, .06, .008, hexes[1]); for (let q = 1; q < 6; q++) leaf(x, h * q / 7, z, r() * 6.28, .05, .13 - q * .014, .014, hexes[q % 3]); for (let q = 0; q < 4; q++) leaf(x + Math.cos(a) * .05, h * (.82 + q * .05), z + Math.sin(a) * .05, r() * 6.28, .03, .08, .012, '#b9a23c', '#d6bd4a'); }
  const g = new THREE.BufferGeometry(); for (const [name, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); return g;
}
const STONE = (() => { const g = new THREE.OctahedronGeometry(1); g.scale(1, .7, .85); return g; })();
let parts; const pieces = () => (parts ??= { concrete: concrete(), wooden: wooden(), clips: fastenings(false), plates: fastenings(true), plants: [0, 1, 2].map(plant) });

class Heap { // the ballast: rows of corners along the track. lane: metres across and along, and how much the track is used
  constructor() { this.p = []; this.u = []; this.l = []; this.i = []; }
  row(corners, s, use, joined) { const k = this.p.length / 3, n = corners.length; for (const [x, y, z, o] of corners) { this.p.push(x, y, z); this.u.push(x / 2, z / 2); this.l.push(o, s, use); } if (joined) for (let i = 1; i < n; i++) this.i.push(k + i - 1 - n, k + i - n, k + i - 1, k + i - n, k + i, k + i - 1); }
  mesh(material) { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['uv', this.u, 2], ['lane', this.l, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(this.i); g.computeVertexNormals(); const o = new THREE.Mesh(g, material); o.receiveShadow = true; return o; }
}

export class Tracks {
  constructor(world) { Object.assign(this, { world, heap: new Heap(), brim: [new Heap(), new Heap()], tops: new Shape(), sides: new Shape(), concrete: [], wooden: [], stones: [], plants: [[], [], []] }); }

  // points: { x, z, y (top of the rails), s (metres along the line), h (heading) }. flush: from where to where, in s, the track lies in a street. lie: how high the ground is, if known.
  // use: 1 where the S-Bahn runs, .5 in its yard, 0 on a siding, 2 beyond the city, where only the ballast and the rails are drawn. ends: whether the heap runs out at the first and the last point.
  add(points, { flush = [], lie, deep = .7, use = 1, ends = [false, false] }) {
    const across = (p, o, y) => [p.x - Math.cos(p.h) * o, y, p.z + Math.sin(p.h) * o], open = (s) => { for (let i = 0; i < flush.length; i += 2) if (s > flush[i] && s < flush[i + 1]) return false; return true; }, { heap, brim, tops, sides } = this;
    const cut = [points[0]], sorted = [...flush].sort((a, b) => a - b); // points every few steps, and where a street begins and ends
    for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i], n = use > 1 ? 1 : Math.max(1, Math.round((b.s - a.s) / (use > .7 ? 1.7 : 2.2))), at = [...Array.from({ length: n - 1 }, (_, k) => a.s + (b.s - a.s) * (k + 1) / n), ...sorted.filter((s) => s > a.s + .01 && s < b.s - .01)].sort((p, q) => p - q); for (const s of at) { const t = (s - a.s) / (b.s - a.s), l = (u, v) => u + (v - u) * t; cut.push({ x: l(a.x, b.x), z: l(a.z, b.z), y: l(a.y, b.y), h: l(a.h, b.h), s }); } cut.push(b); }
    const wide = use === .5 ? 5.6 : 4.1, ridge = use > .7 ? .05 : .075, rows = cut.map((p, i) => { // how the ballast lies here: tamped between the sleepers' ends, heaped or sunk by a few centimetres, its foot ragged
      const gone = (ends[0] && !i) || (ends[1] && i === cut.length - 1) ? .3 : 0, top = p.y - BED - gone, ground = (f, most) => { const l = lie ? lie(f[0], f[2]) + (use === .5 ? .145 : .045) : -99; return Math.max(top - most, l > top - .06 ? Math.min(l, top + .3) : l); }, foot = (e) => { const q = across(p, 0, 0), wild = noise(q[0] / 1.9 + e * 17, q[2] / 1.9), o = e * (2.02 + deep * .5 + (wild - .4) * .55), f = across(p, o, 0); f[1] = ground(f, deep); return [...f, o]; };
      const lump = (o) => { const [x, , z] = across(p, o, 0); return (noise(x / 1.3, z / 1.3) * .6 + noise(x / 4.7 + 5, z / 4.7) * .6 - .36) * ridge - (Math.abs(o) > 1.5 ? .025 : o ? 0 : .02); }, beside = (e) => { const f = across(p, e * wide, 0); f[1] = ground(f, lie ? 9 : deep + 1) - gone; return [...f, e * wide]; }; // beside it a strip without grass, where people of the railway walk
      const f = [foot(-1), foot(1)]; return [[f[0], ...PROFILE.map((o) => [...across(p, o, top + lump(o)), o]), f[1]], [beside(-1), f[0]], [f[1], beside(1)]];
    });
    let joined = false;
    for (let i = 1; i < cut.length; i++) {
      const a = cut[i - 1], b = cut[i], free = open((a.s + b.s) / 2);
      if (free) { [heap, ...brim].forEach((l, k) => { if (!joined) l.row(rows[i - 1][k], a.s, use, false); l.row(rows[i][k], b.s, use, true); }); joined = true; } else {
        joined = false; const boards = use > 0 ? [[-1.75, -HALF - .05], [-HALF + .09, HALF - .09], [HALF + .05, 1.75]] : [[-HALF + HEAD, -HALF + .085], [HALF - .085, HALF - HEAD]]; // rubber boards, or just the groove for the wheels
        for (const [u, v] of boards) sides.up(across(a, u, a.y - .004), across(b, u, b.y - .004), across(b, v, b.y - .004), across(a, v, a.y - .004), use > 0 ? '#4a4947' : '#2b2927');
      }
    }
    for (let i = 0, j; i < cut.length - 1; i = j) { // the rails, in pieces as long as they are straight
      const a = cut[i], free = open((a.s + cut[i + 1].s) / 2); for (j = i + 1; j < cut.length - 1; j++) { const p = cut[j], q = cut[j + 1], t = (p.s - a.s) / (q.s - a.s); if (q.s - a.s > 6 || Math.abs(q.h - a.h) > .012 || Math.abs(a.y + (q.y - a.y) * t - p.y) > .006 || open((p.s + q.s) / 2) !== free) break; }
      const b = cut[j], ra = rust(a.x, a.z), rb = rust(b.x, b.z), four = (k = 1) => [ra, rb, rb, ra].map((c) => c.clone().multiplyScalar(k));
      for (const o of [-HALF, HALF]) { // the wheels polish the inner part of the head; on a siding there is little left of that
        const e = Math.sign(o), bright = use > .7 ? .05 : use > 0 ? .026 : 0, inner = o - e * HEAD, seam = inner + e * (bright + .004), strip = (l, u, v, c) => l.up(across(a, u, a.y), across(b, u, b.y), across(b, v, b.y), across(a, v, a.y), c);
        if (bright) { strip(tops, inner, seam, '#ffffff'); strip(sides, seam, o + e * HEAD, four(.95)); } else strip(sides, inner, o + e * HEAD, four(1.25));
        if (free) for (const e of [-1, 1]) { const w = o + e * HEAD, f = o + e * .07, P = [across(a, w, a.y), across(b, w, b.y), across(b, w, b.y - .045), across(a, w, a.y - .045)], Q = [across(a, o + e * .02, a.y - .05), across(b, o + e * .02, b.y - .05), across(b, f, b.y - FOOT), across(a, f, a.y - FOOT)], c = four(), dark = [ra, rb, rb, ra].map((v, k) => v.clone().multiplyScalar(k < 2 ? .7 : 1)); for (const [q, t] of [[P, c], [Q, dark]]) e < 0 ? sides.quad(...q, t) : sides.quad(...q.reverse(), [...t].reverse()); }
      }
    }
    if (use > 1) return;
    const along = (step, each) => { for (let i = 1, k = Math.ceil(points[0].s / step - 1e-6); i < points.length; i++) for (const a = points[i - 1], b = points[i]; k * step < b.s; k++) { const s = k * step, t = (s - a.s) / (b.s - a.s), l = (u, v) => u + (v - u) * t; if (t >= 0 && open(s)) each({ x: l(a.x, b.x), z: l(a.z, b.z), y: l(a.y, b.y), h: l(a.h, b.h) }, Math.atan((b.y - a.y) / (b.s - a.s)), k); } };
    along(APART, (p, tilt) => { // in the yard some stretches were renewed in concrete
      const r = (n) => hash(p.x * 3.1 + n, p.z * 2.7 - n), wood = use < .7 && noise(p.x / 34 + 3, p.z / 34) < .72 + (1 - use) * .1, loose = use > .7 ? .35 : 1, slip = (r(1) - .5) * .06 * loose;
      (wood ? this.wooden : this.concrete).push([p.x - Math.cos(p.h) * slip, p.z + Math.sin(p.h) * slip, p.y - r(2) * .014 * loose, p.h + (r(3) - .5) * .05 * loose, tilt, r(4), r(5)]);
    });
    if (!use) along(RAIL, (p, tilt) => { const at = placed(p.x, p.y, p.z, p.h), c = rust(p.x + 40, p.z).multiplyScalar(.8); for (const o of [-HALF, HALF]) { sides.box(at, o - .034, o + .034, -.115, -.052, -.36, .36, c); for (const z of [-.27, -.1, .1, .27]) sides.box(at, o - .052, o + .052, -.098, -.07, z - .015, z + .015, c); sides.up(at(o - HEAD, .001, -.007), at(o + HEAD, .001, -.007), at(o + HEAD, .001, .007), at(o - HEAD, .001, .007), '#17130f'); } }); // where two rails meet
    const few = this.world.small ? .4 : 1;
    along(.5, (p, tilt, k) => { // stones that lie on top or have rolled off, and plants
      const r = (n) => hash(p.x * 5.3 + n * 1.7, p.z * 4.1 - n * 2.3), put = (o, y, n) => [p.x - Math.cos(p.h) * o + Math.sin(p.h) * (r(n + .5) - .5) * .5, p.z + Math.sin(p.h) * o + Math.cos(p.h) * (r(n + .5) - .5) * .5, y];
      for (let n = 0; n < 2; n++) if (r(n) < .8 * few) { const out = r(n + 10) < .25, e = r(n + 20) < .5 ? -1 : 1, o = out ? e * (1.95 + deep * .5 + r(n + 30) * .7) : (r(n + 40) - .5) * 3, q = put(o, 0, n + 50); if (Math.abs(Math.abs(o) - HALF) < .13) continue; if (out && !lie) continue; q[2] = out ? lie(q[0], q[1]) + .015 : p.y - BED + .012; if (out && q[2] > p.y - .1) continue; this.stones.push([...q, .018 + r(n + 60) ** 2 * .022, r(n + 70), r(n + 80)]); }
      const lush = clamp((noise(p.x / 11, p.z / 11) * .65 + noise(p.x / 3.1, p.z / 3.1 + 7) * .35 - (use > .7 ? .6 : use ? .42 : .3)) * 3), most = use > .7 ? 1 : 3;
      for (let n = 0; n < most; n++) if (r(n + 100) < lush * (use > .7 ? .5 : .85) * few) { const edge = use > .7 || r(n + 110) < .35, e = r(n + 120) < .5 ? -1 : 1, o = edge ? e * (1.45 + r(n + 130) * (.7 + deep * .4)) : (r(n + 140) - .5) * 1.25, q = put(o, 0, n + 150), low = lie ? lie(q[0], q[1]) : -99; q[2] = Math.abs(o) < 1.62 ? p.y - BED - .01 : Math.max(p.y - BED - (Math.abs(o) - 1.6) * 1.1 - .03, low - .01); const kind = edge && use < .7 && r(n + 160) < .22 ? 2 : r(n + 170) < .5 ? 0 : 1; this.plants[kind].push([...q, .7 + r(n + 180) * .8, r(n + 190), r(n + 200)]); }
    });
  }

  draw(group) {
    const { mats } = this.world, g = pieces(), c = new THREE.Color(), lay = (o, [x, z, y, h, tilt]) => { o.position.set(x, y, z); o.rotation.set(-tilt, h, 0, 'YXZ'); };
    const grey = ([, , , , , a, b]) => (a < .06 ? c.setRGB(1.3, 1.28, 1.22) : c.setRGB(1, .97 + b * .03, .9 + b * .09).multiplyScalar(.74 + a * .4)), brown = ([, , , , , a, b]) => (a < .12 ? c.setRGB(1.55, 1.5, 1.45) : c.setRGB(1, .94 + b * .08, .84 + b * .16).multiplyScalar(.6 + a * .65)); // a few are new or bleached
    if (this.concrete.length) spread(group, this.world, this.concrete, [[g.concrete, mats.sleeper, { shadow: false, far: 90, color: grey }]], lay, 110);
    if (this.wooden.length) spread(group, this.world, this.wooden, [[g.wooden, mats.timber, { shadow: false, far: 90, color: brown }]], lay, 110);
    for (const [l, geo] of [[this.concrete, g.clips], [this.wooden, g.plates]]) if (l.length) spread(group, this.world, l, [[geo, mats.railway, { shadow: false, far: 28 }]], lay, NEAR);
    if (this.stones.length) spread(group, this.world, this.stones, [[STONE, mats.stones, { shadow: false, far: 22, color: ([, , , , a, b]) => c.setRGB(1, .95 + b * .05, .86 + b * .14).multiplyScalar(.55 + a * .75) }]], (o, [x, z, y, size, a, b]) => { o.position.set(x, y, z); o.rotation.set(a * 6, b * 6, a * 9); o.scale.setScalar(size * 1.25); }, NEAR);
    this.plants.forEach((l, k) => { if (l.length) spread(group, this.world, l, [[g.plants[k], mats.growth, { shadow: false, far: k === 2 ? 110 : 55, color: ([, , , , a, b]) => (a > .8 ? c.setRGB(1.5, 1.15, .8) : c.setRGB(.8 + b * .4, .85 + a * .4, .8)) }]], (o, [x, z, y, size, a, b]) => { o.position.set(x, y, z); o.rotation.set(0, a * 6.28, 0); o.scale.set(size, size * (.7 + b * .6), size); }, k === 2 ? 110 : NEAR); });
    if (this.heap.p.length) { const o = this.heap.mesh(mats.ballast); o.renderOrder = -1; group.add(o); for (const l of this.brim) { const b = l.mesh(mats.brim); b.renderOrder = 1; group.add(b); } } // the ballast is drawn before all that lies below it, its ragged brim after
    if (this.tops.p.length) group.add(this.tops.mesh(mats.railtop)); if (this.sides.p.length) { group.add(this.sides.mesh(mats.railway, true)); }
  }
}
