// Windows and front doors near the player, built from parts: frames, sashes, sills, shutters, roller blinds, and a room behind the glass.
// Farther away the drawings in materials/buildings.js do the same job; they leave their openings free where these stand (NEAR).
// One shape holds the parts of every kind. Each window says which parts it has and how large it is, and its frame keeps its thickness at any size.
import * as THREE from 'three';
import { SUN_AT } from './pieces.js';

export const NEAR = { value: 42 }; // metres; within it the walls are open where a window stands
const PATCH = 32, SUN = SUN_AT.clone().normalize();
const [FRAME, WALL, SILL, TRIM, SHUTTER, GLASS, BLIND, METAL, LEAF] = [0, 1, 2, 3, 4, 5, 6, 7, 8]; // what a part is made of
export const HAS = { three: 1, two: 2, transom: 4, surround: 8, shutters: 16, rail: 32, blind: 64, sill: 128, trim: 256 }; // which parts a window has
export const DOOR = { panels: 1, glazed: 2, strip: 4, old: 8 }; // or a door
const DROP = 2; // stands for the lower edge of a blind

// A part reaches from one corner to the other. A corner is given as shares of the opening (x: -1 to 1, y: 0 to 1, z: 0 at the wall, -1 at the glass) and metres added to that.
function shape(draw) {
  const p = [], n = [], anchor = [], part = [], index = [];
  const face = (N, C, kind, need) => { const k = p.length / 3; for (const c of C) { anchor.push(c[0], c[1], c[2]); p.push(c[3], c[4], c[5]); n.push(...N); part.push(kind, need); } index.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const box = (kind, need, [ax, x], [bx, X], [ay, y], [by, Y], [az, z], [bz, Z], sides = 'lrtb') => { // front and the named sides
    const c = (i, j, k) => [i ? bx : ax, j ? by : ay, k ? bz : az, i ? X : x, j ? Y : y, k ? Z : z];
    face([0, 0, 1], [c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], kind, need);
    if (sides.includes('l')) face([-1, 0, 0], [c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)], kind, need); if (sides.includes('r')) face([1, 0, 0], [c(1, 0, 1), c(1, 0, 0), c(1, 1, 0), c(1, 1, 1)], kind, need);
    if (sides.includes('t')) face([0, 1, 0], [c(0, 1, 1), c(1, 1, 1), c(1, 1, 0), c(0, 1, 0)], kind, need); if (sides.includes('b')) face([0, -1, 0], [c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], kind, need);
  };
  const ring = (kind, need, l, r, b, t, w, back, front, sides = true) => { // four bars, w wide, inside the given edges
    const out = (e, d) => [e[0], e[1] + d];
    box(kind, need, l, out(l, w), b, t, back, front, sides ? 'lr' : 'r'); box(kind, need, out(r, -w), r, b, t, back, front, sides ? 'lr' : 'l'); box(kind, need, out(l, w), out(r, -w), out(t, -w), t, back, front, sides ? 'tb' : 'b'); box(kind, need, out(l, w), out(r, -w), b, out(b, w), back, front, sides ? 'tb' : 't');
  };
  const reveal = () => { // the sides of the hole in the wall
    face([1, 0, 0], [[-1, 0, 0, 0, 0, 0], [-1, 0, -1, 0, 0, 0], [-1, 1, -1, 0, 0, 0], [-1, 1, 0, 0, 0, 0]], WALL, 0); face([-1, 0, 0], [[1, 0, -1, 0, 0, 0], [1, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0], [1, 1, -1, 0, 0, 0]], WALL, 0);
    face([0, -1, 0], [[-1, 1, -1, 0, 0, 0], [1, 1, -1, 0, 0, 0], [1, 1, 0, 0, 0, 0], [-1, 1, 0, 0, 0, 0]], WALL, 0); face([0, 1, 0], [[-1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [1, 0, -1, 0, 0, 0], [-1, 0, -1, 0, 0, 0]], WALL, 0);
  };
  draw({ box, ring, face, reveal });
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(index); for (const [k, v, s] of [['position', p, 3], ['normal', n, 3], ['anchor', anchor, 3], ['part', part, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); return g;
}
const pane = (face, need, l, r, b, t, z) => face([0, 0, 1], [[l[0], b[0], -1, l[1], b[1], z], [r[0], b[0], -1, r[1], b[1], z], [r[0], t[0], -1, r[1], t[1], z], [l[0], t[0], -1, l[1], t[1], z]], GLASS, need);

const windowShape = () => shape(({ box, ring, face, reveal }) => {
  const back = [-1, 0], L = [-1, 0], R = [1, 0], B = [0, 0], T = [1, 0], sash = (need, l, r) => ring(FRAME, need, l, r, [0, .035], [1, -.035], .05, back, [-1, .066]);
  reveal(); pane(face, 0, L, R, B, T, .02); ring(FRAME, 0, L, R, B, T, .045, back, [-1, .05], false);
  sash(HAS.two, [-1, .035], [0, .012]); sash(HAS.two, [0, -.012], [1, -.035]); sash(HAS.three, [-1, .035], [-1 / 3, .006]); sash(HAS.three, [-1 / 3, -.006], [1 / 3, .006]); sash(HAS.three, [1 / 3, -.006], [1, -.035]);
  box(METAL, HAS.two, [0, -.012], [0, .012], [.46, -.05], [.46, .06], [-1, .066], [-1, .1]); // the handle, seen through nothing but close to
  box(FRAME, HAS.transom, L, R, [.68, -.045], [.68, .045], back, [-1, .085], 'tb'); // the bar below the upper lights
  box(SILL, HAS.sill, [-1, -.05], [1, .05], [0, -.045], [0, .006], back, [0, .08]);
  const S = .15; box(TRIM, HAS.surround, [-1, -S], L, [0, -.04], [1, S], [0, 0], [0, .03]); box(TRIM, HAS.surround, R, [1, S], [0, -.04], [1, S], [0, 0], [0, .03]); box(TRIM, HAS.surround, L, R, T, [1, S], [0, 0], [0, .03], 'tb');
  box(TRIM, HAS.surround, [-1, -.24], [1, .24], [1, S], [1, S + .09], [0, 0], [0, .11]); box(TRIM, HAS.surround, [-1, -.21], [1, .21], [0, -.14], [0, -.04], [0, 0], [0, .09]);
  const W = .115; box(FRAME, HAS.trim, [-1, -W], L, [0, -.05], [1, W], [0, 0], [0, .035]); box(FRAME, HAS.trim, R, [1, W], [0, -.05], [1, W], [0, 0], [0, .035]); box(FRAME, HAS.trim, L, R, T, [1, W], [0, 0], [0, .035], 'tb'); box(FRAME, HAS.trim, [-1, -W - .03], [1, W + .03], [1, W], [1, W + .045], [0, 0], [0, .075]);
  for (const s of [-1, 1]) { const a = [s, s < 0 ? -W - .42 : W + .02], b = [s, s < 0 ? -W - .02 : W + .42]; box(SHUTTER, HAS.shutters, a, b, [0, -.02], [1, .02], [0, .01], [0, .055]); }
  box(BLIND, HAS.blind, [-1, .01], [1, -.01], [DROP, 0], T, [-1, .07], [-1, .095], 'b'); box(FRAME, HAS.blind, L, R, [1, -.1], T, back, [-1, .13], 'b');
  box(METAL, HAS.rail, [-1, -.06], [1, .06], [0, 1.0], [0, 1.045], [0, .06], [0, .1]); box(METAL, HAS.rail, [-1, -.06], [1, .06], [0, .1], [0, .13], [0, .065], [0, .095]); for (let i = 0; i <= 14; i++) box(METAL, HAS.rail, [i / 7 - 1, -.007], [i / 7 - 1, .007], [0, .12], [0, 1.01], [0, .072], [0, .088], 'lr');
});

const doorShape = () => shape(({ box, ring, face, reveal }) => {
  const back = [-1, 0], l = [-1, .07], r = [1, -.07], glass = (need, x0, x1, y0, y1) => { pane(face, need, x0, x1, y0, y1, .032); ring(LEAF, need, x0, x1, y0, y1, .035, [-1, .03], [-1, .055]); }, panel = (need, x0, x1, y0, y1) => { ring(LEAF, need, x0, x1, y0, y1, .03, [-1, .03], [-1, .05]); box(LEAF, need, [x0[0], x0[1] + .06], [x1[0], x1[1] - .06], [y0[0], y0[1] + .06], [y1[0], y1[1] - .06], [-1, .03], [-1, .046]); };
  reveal(); ring(FRAME, 0, [-1, 0], [1, 0], [0, -.05], [1, 0], .08, back, [-1, .07], false); box(LEAF, 0, l, r, [0, .02], [1, -.07], back, [-1, .03], '');
  glass(DOOR.panels, [-1, .2], [1, -.2], [.56, 0], [1, -.22]); panel(DOOR.panels, [-1, .2], [1, -.2], [0, .16], [.42, 0]);
  glass(DOOR.glazed, [-1, .19], [1, -.19], [0, .3], [1, -.2]); for (const y of [.36, .52, .68, .84]) box(LEAF, DOOR.glazed, [-1, .19], [1, -.19], [y, -.012], [y, .012], [-1, .03], [-1, .05], 'tb');
  glass(DOOR.strip, [-1, .22], [-1, .42], [0, .25], [1, -.25]); for (const y of [.3, .5, .7]) box(METAL, DOOR.strip, [-1, .5], [1, -.12], [y, -.004], [y, .004], [-1, .03], [-1, .034], '');
  for (const [a, b] of [[[-1, .15], [0, -.035]], [[0, .035], [1, -.15]]]) { glass(DOOR.old, a, b, [.56, 0], [1, -.2]); panel(DOOR.old, a, b, [.3, 0], [.5, 0]); panel(DOOR.old, a, b, [0, .14], [.27, 0]); }
  box(METAL, DOOR.strip, [1, -.17], [1, -.14], [0, .55], [0, 1.65], [-1, .07], [-1, .1]); for (const y of [.65, 1.55]) box(METAL, DOOR.strip, [1, -.165], [1, -.145], [0, y - .01], [0, y + .01], [-1, .03], [-1, .08]); // a long bar to pull
  for (const k of [DOOR.panels, DOOR.glazed, DOOR.old]) { box(METAL, k, [1, -.17], [1, -.125], [0, .93], [0, 1.15], [-1, .03], [-1, .038], ''); box(METAL, k, [1, -.27], [1, -.14], [0, 1.06], [0, 1.083], [-1, .075], [-1, .095]); }
  box(METAL, DOOR.panels, [0, -.13], [0, .13], [.48, -.02], [.48, .03], [-1, .03], [-1, .042]); // for letters
  box(SILL, 0, [-1, 0], [1, 0], [0, -.05], [0, .02], back, [0, .03]);
});

export function glazing() { // the material of all of them
  const m = new THREE.MeshStandardMaterial({ roughness: .5, metalness: 0, defines: { STANDARD: '', PANES: '' }, userData: { shared: true } });
  m.customProgramCacheKey = () => 'glazing';
  m.onBeforeCompile = (s) => {
    s.uniforms.sunAt = { value: SUN };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 anchor; attribute vec2 part; attribute vec3 spot; attribute vec2 way; attribute vec4 room; attribute vec4 look; attribute vec3 tone, paint;
        flat varying vec4 vRoom, vLook; flat varying vec3 vTone, vPaint, wallN; flat varying float vPart; flat varying vec3 vHome; varying vec3 vIn, wallP;`) // room: half the width, height, depth, 0; look: parts, chance, how far the blind is down, floor below the opening
      .replace('#include <beginnormal_vertex>', 'vec3 along = vec3(way.y, 0., -way.x), forth = vec3(way.x, 0., way.y), objectNormal = along * normal.x + vec3(0., normal.y, 0.) + forth * normal.z;')
      .replace('#include <begin_vertex>', `
        float has = part.y < .5 ? 1. : mod(floor(look.x / part.y + .001), 2.);
        vIn = vec3(anchor.x * room.x, anchor.y > 1.5 ? room.y * (1. - look.z) : anchor.y * room.y, anchor.z * room.z) + position; if (has < .5) vIn = vec3(0., 0., -room.z);
        vec3 transformed = spot + along * vIn.x + vec3(0., vIn.y, 0.) + forth * vIn.z; vRoom = room; vLook = look; vTone = tone; vPaint = paint; vPart = part.x; wallN = forth; wallP = transformed; vHome = spot;`)
      .replace('#include <shadowmap_vertex>', 'worldPosition.xyz += forth * (.07 + max(0., -vIn.z)); // the wall in front would shade it all; how the hole shades it is worked out below\n#include <shadowmap_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        flat varying vec4 vRoom, vLook; flat varying vec3 vTone, vPaint, wallN; flat varying float vPart; varying vec3 vIn, wallP; flat varying vec3 vHome; uniform vec3 sunAt; float pane, reveal, slats, dayIn = 1.; vec3 inside_, lampIn = vec3(0.); // dayIn, lampIn: light in the room from the sky and from its lamp
        float chance(float k) { return fract(sin(vLook.y * 91.7 + k * 37.3) * 4375.85); }
        vec3 roomAt(vec3 ray) { // what is seen through the glass: a room 4 m deep, with curtains right behind it
          vec3 T = vec3(wallN.z, 0., -wallN.x), go = vec3(dot(ray, T), ray.y, max(.02, -dot(ray, wallN))); vec2 at = vIn.xy; float w = vRoom.x + .9 + chance(1.) * .8, deep = 3.2 + chance(2.) * 1.6, off = (chance(3.) - .5) * 1.2;
          vec3 lo = vec3(off - w, -vLook.w, 0.), hi = vec3(off + w, max(vRoom.y + .25, 2.5 - vLook.w), deep), p = vec3(at, 0.), t = (mix(lo, hi, step(0., go)) - p) / (sign(go) * max(abs(go), 1e-4)); float d = min(t.x, min(t.y, t.z)); vec3 q = p + go * d, c;
          vec3 wall = mix(vec3(.78, .74, .66), mix(vec3(.62, .68, .66), vec3(.80, .66, .52), chance(4.)), chance(5.) * .6);
          if (d == t.y) c = go.y < 0. ? mix(vec3(.34, .22, .13), vec3(.42, .38, .33), step(.6, chance(6.))) * (.85 + .15 * step(.08, fract(q.x * 6.))) : vec3(.8);
          else { float u = d == t.z ? q.x - off : q.z - deep * .5, v = q.y + vLook.w; c = wall; float s = d == t.z ? 0. : 5.;
            float x = (chance(7. + s) - .5) * w, tall = 1.1 + chance(8. + s) * 1., half_ = .45 + chance(9. + s) * .5; if (abs(u - x) < half_ && v < tall) { c = mix(vec3(.30, .19, .11), vec3(.72, .69, .63), step(.45, chance(10. + s))); vec2 g = vec2(fract((u - x) / .45), fract(v / .38)); if (g.y < .08) c *= .55; else if (chance(11. + s) > .5 && g.y < .75) c = mix(vec3(.45, .2, .14), vec3(.2, .32, .42), fract(sin(floor(u * 22.) * 12.9 + floor(v / .38) * 7.1) * 43.7)); }
            float y = 1.65, px = x + (x > 0. ? -1. : 1.) * (half_ + .55); vec2 b = abs(vec2(u - px, v - y)); if (b.x < .34 && b.y < .26) c = b.x > .3 || b.y > .22 ? vec3(.16, .13, .1) : mix(vec3(.30, .42, .46), vec3(.72, .5, .32), smoothstep(-.2, .2, v - y + .1 * sin(u * 9.))); }
          vec3 bulb = q - vec3(off, hi.y - .6, deep * .55); c *= dayIn * (.16 + .75 * exp(-q.z * .55)) + lampIn * (.45 + 1.5 / (.6 + dot(bulb, bulb))) * (.9 + .5 * step(hi.y - .01, q.y)); float lamp = step(.8, chance(12.)) * dayIn; c += lamp * wall * vec3(.55, .36, .16) * exp(-1.1 * length(q - vec3(off, hi.y - .6, deep * .55)));
          vec2 m = at + go.xy / go.z * .13; float folds = .5 + .5 * sin(m.x * 34. + sin(m.y * 2.1 + vLook.y * 9.) * .8 + sin(m.x * 13.) * 1.5), kind = chance(13.), side = vRoom.x - abs(m.x), cloth = 0.; vec3 fabric = mix(vec3(.93, .91, .86), mix(vec3(.72, .60, .46), vec3(.50, .56, .60), chance(14.)), step(.62, chance(15.)));
          if (kind < .42) cloth = .5 + .25 * folds; // a net across all of it
          else if (kind < .58) cloth = step(m.y, vRoom.y * .5) * (.7 + .2 * folds); // or across the lower half
          else if (kind < .86) { cloth = step(side, vRoom.x * (.2 + .2 * chance(16.)) + .02 * folds); }
          if (kind < .58) fabric = vec3(.93, .92, .89); return mix(c, fabric * (.20 + .17 * folds) * (dayIn + lampIn * 3.2 * (.75 + .5 * smoothstep(1.6, .2, length(m - vec2(off, vRoom.y * .7))))), cloth);
        }`)
      .replace('#include <color_fragment>', `
        pane = 0.; reveal = 0.; slats = 0.; inside_ = vec3(0.); vec3 c = vPaint; float k = vPart; float rough_ = .42;
        if (k == 1.) { c = vTone; rough_ = .95; } else if (k == 2.) { c = mix(vec3(.50, .51, .50), vec3(.32, .30, .28), step(.6, chance(20.))); rough_ = .7; } else if (k == 3.) { c = dot(vTone, vec3(.3, .6, .1)) > .5 ? vec3(.40, .34, .26) : vec3(.76, .73, .67); rough_ = .92; }
        else if (k == 4.) { c = vec3(.025, .105, .075); slats = 1.; rough_ = .55; } else if (k == 6.) { { float t = chance(21.); c = t < .4 ? vec3(.60, .60, .57) : t < .65 ? vec3(.40, .40, .385) : t < .85 ? vec3(.50, .45, .36) : vec3(.27, .20, .14); } slats = 2.; } else if (k == 7.) { c = vec3(.09, .10, .105); rough_ = .45; } else if (k == 8.) c = vTone;
        if (slats == 1.) { float x = abs(vIn.x) - vRoom.x - .335, edge = max(abs(x) - .15, max(-(vIn.y - .07), max(vIn.y - vRoom.y + .07, .05 - abs(vIn.y - vRoom.y * .5)))); float y = fract(vIn.y / .055); if (edge < 0.) c *= .35 + .75 * smoothstep(0., .7, y) * (1. - .5 * step(.92, y)); }
        if (slats == 2.) { float y = fract((vIn.y - vRoom.y * (1. - vLook.z)) / .052); c *= .72 + .28 * smoothstep(.02, .2, y) * smoothstep(1., .85, y); }
        diffuseColor.rgb = c; if (k == 5.) { float home_ = mood.x > 0. ? litHome(vHome) : 0.; dayIn = mix(1., .07 * (1. - mood.w), min(1., mood.x)); lampIn = home_ * lampOf(vHome) * 1.15; pane = 1.; inside_ = roomAt(normalize(wallP - cameraPosition)); diffuseColor.rgb = vec3(.012); rough_ = .05; }
        if (vIn.z < -.001) { // the shadow of the hole's edge
          float face = dot(sunAt, wallN); vec2 hit = vIn.xy + vec2(dot(sunAt, vec3(wallN.z, 0., -wallN.x)), sunAt.y) / max(face, .05) * -vIn.z, e = max(vec2(-vRoom.x, 0.) - hit, hit - vec2(vRoom.x, vRoom.y)); float lit = 1. - smoothstep(-.012, .012, max(e.x, e.y));
          diffuseColor.rgb *= mix(1., mix(.42, 1., lit), step(0., face)) * (.8 + .2 * smoothstep(0., .3, vRoom.y - vIn.y)); inside_ *= .85 + .15 * lit;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += inside_ * .62; if (vPart == 6. && mood.x > 0.) totalEmissiveRadiance += litHome(vHome) * lampOf(vHome) * diffuseColor.rgb * .22; // a blind lets a little through');
  };
  return m;
}

let WINDOW = null, DOORS = null;
// Collects the windows of some houses and makes them into meshes, one for each patch of the city.
export const collector = () => {
  const patches = new Map();
  const add = (kind, p, n, half, high, deep, parts, chance, drop, floor, tone, paint) => { const k = `${kind},${Math.floor(p[0] / PATCH)},${Math.floor(p[2] / PATCH)}`, o = patches.get(k) ?? patches.set(k, { kind, spot: [], way: [], room: [], look: [], tone: [], paint: [] }).get(k); o.spot.push(...p); o.way.push(n[0], n[2]); o.room.push(half, high, deep, 0); o.look.push(parts, chance, drop, floor); o.tone.push(tone.r, tone.g, tone.b); o.paint.push(paint.r, paint.g, paint.b); };
  return { add, meshes(material, world) {
    WINDOW ??= windowShape(); DOORS ??= doorShape();
    return [...patches.values()].map((o) => {
      const g = new THREE.InstancedBufferGeometry(), from = o.kind === 'door' ? DOORS : WINDOW; g.setIndex(from.index); for (const k in from.attributes) g.setAttribute(k, from.attributes[k]); // all patches share one shape
      g.addEventListener('dispose', () => { g.index = null; for (const k in from.attributes) delete g.attributes[k]; }); // so a block that goes leaves it to the others
      for (const [k, s] of [['spot', 3], ['way', 2], ['room', 4], ['look', 4], ['tone', 3], ['paint', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(o[k]), s)); g.instanceCount = o.spot.length / 3;
      const ball = new THREE.Box3().setFromArray(o.spot).getBoundingSphere(new THREE.Sphere()); ball.radius += 3; g.boundingSphere = ball;
      const m = new THREE.Mesh(g, material); m.boundingSphere = ball; m.userData.far = NEAR.value + 1; m.userData.panes = true; m.receiveShadow = true; m.matrixAutoUpdate = false; (world.glazed ??= []).push(m); return m;
    });
  } };
};

// A window that reaches above the front keeps its upper part, or the wall would have a hole there.
// Takes away the windows and doors behind a shop front: x, z and n: its middle and where it looks, w: its width, up to the height top.
export function behind(world, x, z, n, w, low, top) {
  for (const m of world.glazed ?? []) { const { spot, room } = m.geometry.attributes; if (Math.hypot(m.boundingSphere.center.x - x, m.boundingSphere.center.z - z) > m.boundingSphere.radius + w) continue;
    for (let i = 0; i < spot.count; i++) { const dx = spot.getX(i) - x, dz = spot.getZ(i) - z; if (Math.abs(dx * n[0] + dz * n[2]) < .6 && Math.abs(dx * n[2] - dz * n[0]) < w / 2 + room.getX(i) + .1 && spot.getY(i) < top && spot.getY(i) > low - 1) { const y = spot.getY(i), more = y + room.getY(i) - top; if (more > .5) { spot.setY(i, top); room.setY(i, more); } else { room.setXYZ(i, 0, 0, 0); spot.setY(i, -500); } } } }
}
