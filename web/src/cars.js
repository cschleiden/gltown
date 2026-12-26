// Parked cars: real models (web/cars/, made by tools/pack_cars.mjs), all drawn at once, with less detail the farther away they stand.
import * as THREE from 'three';
import { Boards, Wardrobe, chance, lone } from './dress.js';
import { triples } from './pieces.js';
import { Hash } from './tile.js';
import { frame, patch, patches, single } from './undercar.js';
import { fine } from './settings.js';
import { assetURL } from './assets.js';

// Paint by how often new cars in Germany have it (KBA 2024: grey and silver 33 %, black 27 %, white 20 %, blue 9 %, green 3 %).
const PAINT = [[9, '#8b9095'], [10, '#5b6064'], [6, '#3d4246'], [8, '#b4b8bb'], [27, '#0d0f11'], [20, '#e9ebea'], [5, '#1d3a63'], [4, '#3f6289'], [5, '#8c1a1c'], [3, '#38503f'], [3, '#a08f76']];
const paintOf = (i) => { let r = chance(i, 1) * PAINT.reduce((s, [n]) => s + n, 0); return PAINT.find(([n]) => (r -= n) < 0)?.[1] ?? PAINT[0][1]; };
const THINGS = 150, FAR = [16, 55, 420]; // metres up to which things on roofs and each level of detail are drawn

// What the finish number of a corner means: dull, paint, glass, metal, lamp, glossy with a colour of its own. x is roughness, y is metalness. 8 is added where the corner rolls with its wheel, 16 where it only steers with it.
const FINISH = 'const vec2 FINISH[6] = vec2[6](vec2(.72, 0.), vec2(.36, .3), vec2(.05, .0), vec2(.32, .75), vec2(.12, .1), vec2(.4, 0.));';
// Paint has a clear coat that mirrors sky and street sharply, over a duller coloured layer. Glass shows a cabin that isn't there: where the look goes in, it is followed
// through a box as large as the windows say (cabin, see shape below) to a seat, a pillar or the window on the other side.
const COAT = `
  reflectedLight.indirectDiffuse *= vShade; reflectedLight.indirectSpecular *= vShade;
  #if defined(USE_FOG) && defined(USE_ENVMAP)
  if (vFinish == 1 || vFinish == 2 || vFinish == 5) {
    vec3 toEye = normalize(-vFar), out_ = inverseTransformDirection(normal, viewMatrix); float facing = clamp(dot(out_, toEye), 0., 1.), f = .04 + .96 * pow(1. - facing, 5.);
    if (vFinish != 2) {
      f *= 1. - .85 * dust_; vec3 r = reflect(-toEye, out_), c = min(inStreet(cameraPosition + vFar, r, .8, getIBLRadiance(geometryViewDir, normal, .06)), 5.) * smoothstep(0., .75, vShade); f *= .9;
      reflectedLight.directDiffuse *= 1. - f; reflectedLight.indirectDiffuse *= 1. - f; reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1. - f) + c * f * 1.15;
      #if NUM_DIR_LIGHTS > 0
      vec3 h = normalize(directLight.direction + geometryViewDir); reflectedLight.directSpecular += min(directLight.color * f * 60. * pow(max(dot(normal, h), 0.), 1400.), 14.);
      #endif
    } else {
      vec3 d = normalize(vRay), o = vAt; float belt = vCabin.x, top = vCabin.y - .04, wide = .7, front = floor(vCabin.z / 16.) * .2, back = -mod(vCabin.z, 16.) * .25;
      vec3 to = vec3(d.x > 0. ? wide : -wide, d.y > 0. ? top : belt - .55, d.z > 0. ? front : back), t3 = max((to - o) / (d + sign(d) * 1e-4), 0.); float t = min(t3.x, min(t3.y, t3.z));
      vec3 e = o + d * t; bool pane_ = t < t3.y && e.y > belt + .03; if (t == t3.x) pane_ = pane_ && abs(e.z + .25) > .07 && e.z < front - .25 && e.z > back + .3; else pane_ = pane_ && abs(e.x) < wide - .1;
      vec3 seen = vec3(.018); float light_ = .5;
      for (int i = 0; i < 2; i++) { // the front seats, then the bench behind them: backs with round shoulders, headrests on two rods
        float z = i == 0 ? -.12 : max(-1.05, back + .55), k = (z - o.z) / d.z; if (k <= 0. || k > t) continue; vec3 s = o + d * k; float x = i == 0 ? abs(abs(s.x) - .36) : min(abs(abs(s.x) - .4), abs(s.x)), y = s.y - belt;
        vec2 a_ = vec2(x - (i == 0 ? .15 : .26), y + .06); float seat = length(max(a_, 0.)) + min(max(a_.x, a_.y), 0.) - .09, head = length(max(vec2(x - .06, abs(y - .155) - .035), 0.)) - .055, rods = max(abs(x - .055) - .008, abs(y - .06) - .06);
        float hit = min(seat, min(head, rods)), soft = fwidth(s.x) + fwidth(s.y) + .001; if (hit < soft * .5) { t = k; pane_ = false; seen = mix(vec3(.034, .034, .036), vec3(.062, .06, .057), smoothstep(.0, -.05, hit)); light_ = .5 + .5 * smoothstep(-.3, .2, y); }
      }
      { // the dashboard, and the wheel in front of the driver, who sits on the left
        float k = (front - .3 - o.z) / d.z; vec3 s = o + d * k; if (k > 0. && k < t && s.y < belt + .02 + .05 * smoothstep(.34, .2, abs(s.x - .36)) && abs(s.x) < wide) { t = k; pane_ = false; seen = vec3(.022); light_ = .5; }
        k = (belt - .04 - o.y) / d.y; s = o + d * k; if (k > 0. && k < t && s.z > front - .3) { t = k; pane_ = false; seen = vec3(.026); light_ = 1.; }
        k = (front - .42 + .3 * (o.y - belt) - o.z) / (d.z - .3 * d.y); s = o + d * k; float ring = abs(length(vec2(s.x - .36, (s.y - belt + .02) * 1.05)) - .175); if (k > 0. && k < t && ring < .016) { pane_ = false; seen = vec3(.02); light_ = .8; }
      }
      vec3 world_ = normalize(vFar), ahead = normalize((viewMatrix * vec4(world_, 0.)).xyz);
      vec3 through = pane_ ? inStreet(cameraPosition + vFar, world_, 2., getIBLRadiance(ahead, ahead, .2)) * .5 : seen * light_ * (reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.01)) + .15);
      reflectedLight.directDiffuse = vec3(0.); reflectedLight.indirectDiffuse = through * (1. - f) * vec3(.86, .93, .9);
    }
  }
  #endif`;
// Dust and dried spray from the road: thickest along the sills and behind the wheels, more on some cars than on others. vDirt: how much this car has.
const DIRT = `
  float dust_ = 0.;
  if (vFinish != 2) {
    vec3 q = vAt * 5.; vec3 i = floor(q), u = fract(q); u = u * u * (3. - 2. * u); float n = 0.;
    for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, k >> 1 & 1, k >> 2 & 1), w = mix(1. - u, u, c); n += w.x * w.y * w.z * fract(sin(dot(i + c, vec3(12.99, 78.23, 37.72))) * 43758.55); }
    dust_ = vDirt * clamp(smoothstep(.95, .22, vAt.y + (n - .5) * .3) * (.55 + .6 * n) + .06, 0., 1.); if (vFinish == 4) dust_ *= .3;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .175, .145), dust_ * .75);
  }`;
export function skin(stop, state) { // stop: { value }, how bright the brake lights are, for a car of its own; state: a picture of numbers for cars that move (see movers)
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: !!stop }); m.customProgramCacheKey = () => `car${!!stop}${!!state}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look; attribute float shade; flat varying int vFinish; flat varying vec3 vCabin; varying vec3 vAt, vRay; varying float vShade; flat varying float vDirt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mat4 stands = modelMatrix;
        #ifdef USE_BATCHING
        stands = stands * batchingMatrix;
        #endif
        vDirt = .35; vShade = shade;
        #ifdef USE_BATCHING
        vDirt = fract(sin(float(int(getIndirectIndex(gl_DrawID))) * 12.9898) * 43758.5453); vDirt = .12 + .75 * vDirt * vDirt;
        #endif
        if (int(look.a + .5) >> 3 > 0) vDirt = .25 + .5 * vDirt;
        vAt = position; vRay = position - transpose(mat3(stands)) * (cameraPosition - stands[3].xyz); vCabin = vec3(look.rg / 100., look.b);`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvFinish = int(look.a + .5) & 7; vec3 own = vFinish == 2 ? vec3(.02) : pow(look.rgb / 255., vec3(2.2)); vColor.rgb = vFinish == 1 ? vColor.rgb * own : own;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vFinish; flat varying vec3 vCabin; varying vec3 vAt, vRay; varying float vShade; flat varying float vDirt; ${FINISH}`).replace('#include <color_fragment>', `#include <color_fragment>${DIRT}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${COAT}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(FINISH[vFinish].x, .85, dust_);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = FINISH[vFinish].y * (1. - dust_);');
    if (stop) { s.uniforms.stop = stop; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBack;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBack = step(position.z, -1.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float stop; varying float vBack;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vFinish == 4 && vColor.r > vColor.g * 2.2) totalEmissiveRadiance += vec3(3.2, .12, .06) * stop * vBack;\nif (mood.x > 0. && vFinish == 4) { if (vColor.r > vColor.g * 2.2) totalEmissiveRadiance += vec3(1., .035, .02) * vBack; else totalEmissiveRadiance += vec3(4., 3.8, 3.3) * vColor.g * (1. - vBack); }'); }
    if (state) { // wheels that roll and steer, brake lights and blinkers
      s.uniforms.state = { value: state };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D state; varying vec3 vSpot; flat varying vec2 vLamps;')
        .replace('#include <batching_vertex>', `#include <batching_vertex>
          int own_ = int(getIndirectIndex(gl_DrawID)); vec4 hub = texelFetch(state, ivec2(0, own_), 0), roll = texelFetch(state, ivec2(1, own_), 0); vSpot = position; vLamps = roll.zw;
          bool ahead_ = position.z > 0.; vec3 axle = vec3(0., hub.z, ahead_ ? hub.x : hub.y); int mark = int(look.a + .5) >> 3; bool wheel = mark > 0;
          float cs = cos(roll.x), sn = sin(roll.x), ct = cos(roll.y), st = sin(roll.y); mat3 spin_ = mark == 1 ? mat3(1., 0., 0., 0., cs, sn, 0., -sn, cs) : mat3(1.); if (ahead_) { spin_ = mat3(ct, 0., -st, 0., 1., 0., st, 0., ct) * spin_; axle.x = sign(position.x) * (hub.w + .1); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (wheel) objectNormal = spin_ * objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (wheel) transformed = spin_ * (position - axle) + axle;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; flat varying vec2 vLamps;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vFinish == 4) { if (vSpot.z < -1. && vColor.r > vColor.g * 2.2) totalEmissiveRadiance += vec3(3.2, .12, .06) * vLamps.x; if (vLamps.y * vSpot.x > .45 && abs(vSpot.z) > 1.) totalEmissiveRadiance += vec3(3., 1.1, .05); }
        if (mood.x > 0. && vFinish == 4 && abs(vSpot.z) > 1.) { bool red_ = vColor.r > vColor.g * 2.2; if (vSpot.z < 0. && red_) totalEmissiveRadiance += vec3(1., .035, .02); else if (vSpot.z > 0. && !red_) totalEmissiveRadiance += vec3(4., 3.8, 3.3) * vColor.g; } // lights on (night.js)`);
    }
  };
  return m;
}

class Fleet extends THREE.BatchedMesh {
  #x = 1e9; #z = 1e9; places = new Map(); // instance: [x, z, model, or -1 for a thing on a roof]
  constructor(most, levels, corners, indices, near) { super(most, corners, indices, skin()); Object.assign(this, { levels, near, sortObjects: false, frustumCulled: false, castShadow: true, receiveShadow: true }); }
  changed() { this.#x = 1e9; }
  #choose({ x, z }) { // which level of detail each car needs from here
    if (Math.hypot(x - this.#x, z - this.#z) < 2) return; this.#x = x; this.#z = z;
    for (const [i, p] of this.places) { const d = Math.hypot(p[0] - x, p[1] - z) / (this.near * fine.k); if (p[2] < 0) { this.setVisibleAt(i, d < THINGS); continue; } const l = FAR.findIndex((f) => d < f); this.setVisibleAt(i, l >= 0); if (l >= 0) this.setGeometryIdAt(i, this.levels[p[2]][l]); }
  }
  onBeforeShadow(renderer, object, camera, ...rest) { this.#choose(camera.position); super.onBeforeShadow(renderer, object, camera, ...rest); }
  onBeforeRender(renderer, scene, camera, ...rest) { this.#choose(camera.position); super.onBeforeRender(renderer, scene, camera, ...rest); }
}

// Number plates. No real plate has a number that starts with 0, so none of these belongs to anybody.
const ROWS = 12, COLS = 4;
function plates() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), w = 256, h = 56; c.width = w * COLS; c.height = h * ROWS; g.textBaseline = 'middle';
  for (let i = 0; i < ROWS * COLS; i++) {
    const x = i % COLS * w, y = Math.floor(i / COLS) * h, r = (k) => chance(i, k), letter = (k) => 'ABCEFHKLMNPRTVWX'[Math.floor(r(k) * 16)], town = r(2) < .74 ? 'GL' : ['K', 'LEV', 'GM', 'SU', 'K', 'D'][Math.floor(r(3) * 6)];
    g.fillStyle = '#111'; g.fillRect(x, y, w, h); g.fillStyle = '#f3f4f1'; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 5); g.fill(); g.fillStyle = '#1b3f94'; g.fillRect(x + 3, y + 3, 23, h - 6);
    g.fillStyle = '#f5d432'; for (let k = 0; k < 12; k++) g.fillRect(x + 13.5 + Math.sin(k * Math.PI / 6) * 7, y + 17 + Math.cos(k * Math.PI / 6) * 7, 2, 2); g.fillStyle = '#fff'; g.font = '700 15px sans-serif'; g.textAlign = 'center'; g.fillText('D', x + 14.5, y + 41);
    g.fillStyle = '#15171a'; g.font = '700 43px "Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; const end = `${letter(4)}${r(5) < .6 ? letter(6) : ''} 0${Math.floor(10 + r(7) * 90)}`, a = g.measureText(town).width, all = a + 22 + g.measureText(end).width, k = Math.min(1, 212 / all);
    g.save(); g.translate(x + 32 + (212 - all * k) / 2, y + 30); g.scale(k, 1); g.fillText(town, 0, 0); g.fillText(end, a + 22, 0); g.fillStyle = '#4d8a5b'; g.beginPath(); g.arc(a + 11, -9, 6, 0, 7); g.fill(); g.fillStyle = '#9aa0a6'; g.beginPath(); g.arc(a + 11, 9, 7, 0, 7); g.fill(); g.restore();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: .45 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + cell) / vec2(${COLS}., ${ROWS}.);`); };
  return m;
}

// Glass has no colour of its own; its corners say instead how large the cabin behind it is: lower and upper edge of the windows in cm, then its front and back end.
function cabin(at, look, n) {
  const ys = []; let front = -9, back = 9; for (let i = 0; i < n; i++) if ((look[i * 4 + 3] & 7) === 2) { ys.push(at[i * 3 + 1]); front = Math.max(front, at[i * 3 + 2]); back = Math.min(back, at[i * 3 + 2]); } if (!ys.length) return look; ys.sort((a, b) => a - b);
  const low = ys[Math.floor(ys.length * .12)], top = ys[Math.floor(ys.length * .98)], ends = Math.max(0, Math.min(15, Math.round(front / .2))) * 16 + Math.max(0, Math.min(15, Math.round(-back / .25)));
  const own = look.slice(); for (let i = 0; i < n; i++) if ((look[i * 4 + 3] & 7) === 2) { own[i * 4] = Math.min(255, low * 100); own[i * 4 + 1] = Math.min(255, top * 100); own[i * 4 + 2] = ends; } return own;
}

async function build(few) {
  const get = async (f) => { const r = await fetch(assetURL(`./cars/${f}`)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const [{ models }, data] = await Promise.all([get('cars.json').then((r) => r.json()), get('shapes.json').then((r) => r.json()).then((s) => new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);
  const all = models.flatMap((m) => m.levels);
  const shape = ([n, count, start]) => { // see store() in tools/pack_cars.mjs
    const g = new THREE.BufferGeometry(), b = new Uint8Array(data, start, n * 15 + count * 2), at = new Float32Array(n * 3), nor = new Int16Array(n * 4), light = new Uint8Array(n * 4), look = new Uint8Array(n * 4), index = new Uint16Array(count); let o = 0;
    const plane = (wide, set) => { let v = 0; for (let i = 0; i < n; i++) set(i, v = v + b[o + i] + (wide ? b[o + n + i] << 8 : 0) & (wide ? 65535 : 255)); o += wide ? n * 2 : n; }, u = new Uint16Array(n);
    for (const k of [0, 1, 2]) plane(true, (i, v) => { at[i * 3 + k] = (v << 16 >> 16) / 1000; }); plane(true, (i, v) => { u[i] = v; });
    plane(true, (i, v) => { const p = u[i] / 2047.5 - 1, q = v / 2047.5 - 1, y = 1 - Math.abs(p) - Math.abs(q), f = Math.max(-y, 0), x = p - Math.sign(p) * f, z = q - Math.sign(q) * f, l = 32767 / Math.hypot(x, y, z); nor[i * 4] = x * l; nor[i * 4 + 1] = y * l; nor[i * 4 + 2] = z * l; }); // a direction folded onto an octahedron
    plane(false, (i, v) => { light[i * 4] = v; }); for (const k of [0, 1, 2, 3]) plane(false, (i, v) => { look[i * 4 + k] = v; }); let top = 0; for (let i = 0; i < count; i++) { const d = b[o + i] | b[o + count + i] << 8; index[i] = top - d; if (!d) top++; }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('shade', new THREE.BufferAttribute(light, 4, true)); g.setAttribute('look', new THREE.BufferAttribute(cabin(at, look, n), 4)); g.setIndex(new THREE.BufferAttribute(index, 1));
    return g;
  };
  const middle = new Map(), ray = new THREE.Raycaster(), a = new THREE.Vector3(), way = new THREE.Vector3(), solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const wardrobe = new Wardrobe(models, (m, from, to) => { if (!middle.has(m)) middle.set(m, new THREE.Mesh(shape(models[m].levels[1]), solid)); ray.set(a.fromArray(from), way.fromArray(to)); return ray.intersectObject(middle.get(m))[0]?.point ?? null; }), things = Object.values(wardrobe.parts);
  const fleet = new Fleet(MOST + EXTRA, [], all.reduce((s, l) => s + l[0], 0) + things.reduce((s, g) => s + g.attributes.position.count, 0), all.reduce((s, l) => s + l[1], 0) + things.reduce((s, g) => s + g.index.count, 0), few ? .5 : 1);
  for (const m of models) fleet.levels.push(m.levels.map((l) => fleet.addGeometry(shape(l)))); fleet.things = Object.fromEntries(Object.entries(wardrobe.parts).map(([k, g]) => [k, fleet.addGeometry(g)]));
  const plate = new THREE.PlaneGeometry(.52, .112), signs = new THREE.InstancedMesh(plate, plates(), (MOST + EXTRA) * 2), cell = new Float32Array((MOST + EXTRA) * 4); signs.count = 0;
  plate.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2)); signs.receiveShadow = true; signs.frustumCulled = false;
  const dark = patch(), under = patches(MOST + EXTRA, dark); under.count = 0;
  return { models, fleet, signs, cell, shape, dark, under, wardrobe, boards: new Boards(EXTRA, wardrobe.letters) };
}

// A driven car is one shape: what is on its roof is added to it, with the paint of its own as a plain glossy colour.
function withThings(car, things) {
  if (!things.length) return car; const all = [car, ...things.map(([g, place, colour]) => { const t = g.clone().applyMatrix4(place), l = t.attributes.look, c = new THREE.Color(colour).convertLinearToSRGB(); for (let i = 0; i < l.count; i++) if (l.getW(i) === 1) l.setXYZW(i, c.r * 255, c.g * 255, c.b * 255, 5); return t; })], out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(car.attributes)) { const list = all.map((g) => g.attributes[name]), n = list.reduce((s, b) => s + b.array.length, 0), v = new a.array.constructor(n); let at = 0; for (const b of list) { v.set(b.array, at); at += b.array.length; } out.setAttribute(name, new THREE.BufferAttribute(v, a.itemSize, a.normalized)); }
  const index = []; let from = 0; for (const g of all) { for (const i of g.index.array) index.push(from + i); from += g.attributes.position.count; } out.setIndex(index); return out;
}

// All cars that stand in the tiles around the player. The models are loaded once; tiles add their cars and take them away again.
const MOST = 3000, EXTRA = 1200; // cars; things on roofs, and pictures of letters
export function fleet(few) {
  const group = new THREE.Group(), standing = new Map(); let made = null;
  const o = new THREE.Object3D(), tone = new THREE.Color(), local = new THREE.Matrix4(), turn = new THREE.Matrix4(), nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  const stand = (ground, { x, z, heading, l }) => { const s = Math.sin(heading), k = Math.cos(heading), r = l * .3, f = ground.height(x + s * r, z + k * r), b = ground.height(x - s * r, z - k * r); o.position.set(x, (f + b) / 2 + .1, z); o.rotation.set(-Math.atan((f - b) / r / 2), heading, 0, 'YXZ'); o.updateMatrix(); };
  const walls = new Hash(), solids = new Hash(), taken = new Set(); // outlines of the parked cars; cars that somebody drove away do not come back with their tile
  const outline = (c, floor) => { const s = Math.sin(c.heading), k = Math.cos(c.heading), q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, e]) => [c.x + s * f * c.l / 2 + k * e * c.w * .45, c.z + k * f * c.l / 2 - s * e * c.w * .45]); c.walls = q.map((a, i) => { const b = q[(i + 1) % 4]; return { ax: a[0], az: a[1], bx: b[0], bz: b[1], top: floor + c.h }; }); c.rings = [q]; edit(c, 'add'); };
  const edit = (c, how) => { const q = c.rings[0], xs = q.map((p) => p[0]), zs = q.map((p) => p[1]); for (const w of c.walls) walls[how](w.ax, w.az, w.bx, w.bz, w); solids[how](Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), c.rings); };
  // The map's tiles say how long the car at each place may be, by a model of about that length; which one stands there is chosen here, so that new models need no new tiles.
  const choose = (c) => { const { models } = made, van = c.l > 5.1 || c.h > 1.9; let list = models.map((m, i) => [i, m]).filter(([, m]) => van === (m.kind === 'van') && m.size[2] < c.l + (van ? .4 : .12) && m.size[2] > c.l - .9); if (!list.length) list = [[c.model, models[c.model]]]; let r = chance(c.own, 5) * list.reduce((s, [, m]) => s + m.share, 0); const [i, m] = list.find(([, m]) => (r -= m.share) < 0) ?? list[0]; c.model = i; [c.w, c.h, c.l] = m.size; };
  // Do two parked cars stand in each other? Where a marked place meets the kerb both can have got one; the marked places come first in the list and stay.
  const across = (a, b) => { const x = b.x - a.x, z = b.z - a.z; if (Math.hypot(x, z) > 8) return false; const sides = [a, b].map(({ heading: h, l, w }) => [[Math.sin(h), Math.cos(h), l / 2], [Math.cos(h), -Math.sin(h), w * .45]]); return sides.flat().every(([u, v]) => Math.abs(x * u + z * v) < sides.flat().reduce((sum, [p, q, half]) => sum + Math.abs(u * p + v * q) * half, 0)); };
  const looks = (c) => { const m = made.models[c.model]; c.dress ??= made.wardrobe.of(c.own, c.model); return tone.set(c.dress.colour ? c.dress.colour : m.colours ? m.colours[Math.floor(chance(c.own, 1) * m.colours.length)] : paintOf(c.own)); };
  const plate = ([h, z, lean], e, to) => to.makeRotationY(e ? Math.PI : 0).multiply(turn.makeRotationX(-lean)).setPosition(0, h, z), number = (c) => { const k = Math.floor(chance(c.own, 9) * ROWS * COLS); return [k % COLS, ROWS - 1 - Math.floor(k / COLS)]; };
  const park = (c, ground) => { // draws one parked car
    const { models, fleet, signs, cell, under } = made; if (fleet.places.size >= MOST) return; if (c.pose) o.matrix.copy(c.pose); else stand(ground, c); const i = c.i = fleet.addInstance(fleet.levels[c.model][2]), { plates } = models[c.model];
    fleet.places.set(i, [c.x, c.z, c.model]); fleet.setMatrixAt(i, o.matrix); fleet.setColorAt(i, looks(c)); signs.count = Math.max(signs.count, i * 2 + 2); under.count = Math.max(under.count, i + 1); under.setMatrixAt(i, o.matrix); under.geometry.attributes.frame.set(frame(models[c.model]), i * 4);
    c.things = c.dress.parts.map(([name, place, colour]) => { if (fleet.places.size >= MOST + EXTRA - 1) return -1; const k = fleet.addInstance(fleet.things[name]); fleet.places.set(k, [c.x, c.z, -1]); fleet.setMatrixAt(k, turn.multiplyMatrices(o.matrix, place)); fleet.setColorAt(k, tone.set(colour)); return k; }).filter((k) => k >= 0);
    c.boards = c.dress.boards.map(([cell, place]) => { const k = made.boards.take(cell); made.boards.set(k, turn.multiplyMatrices(o.matrix, place)); return k; });
    for (const e of [0, 1]) { signs.setMatrixAt(i * 2 + e, plates[e] ? plate(plates[e], e, local).premultiply(o.matrix) : nowhere); cell.set(number(c), (i * 2 + e) * 2); }
  };
  const drawn = () => { made.fleet.changed(); made.boards.drawn(); made.under.instanceMatrix.needsUpdate = made.under.geometry.attributes.frame.needsUpdate = true; made.signs.instanceMatrix.needsUpdate = made.signs.geometry.attributes.cell.needsUpdate = true; };
  const clear = (c) => { if (c.i === undefined) return; const { fleet, signs } = made; fleet.deleteInstance(c.i); fleet.places.delete(c.i); signs.setMatrixAt(c.i * 2, nowhere); signs.setMatrixAt(c.i * 2 + 1, nowhere); made.under.setMatrixAt(c.i, nowhere); c.i = undefined; for (const k of c.things) { fleet.deleteInstance(k); fleet.places.delete(k); } for (const k of c.boards) made.boards.drop(k); };
  const settle = (c, tile) => { if (!c.walls) { if (!tile.exact) choose(c); outline(c, tile.height(c.x, c.z)); } park(c, tile); }; // once the models are there; exact: the models as given, for tests
  group.userData.ready = build(few).then((m) => { made = m; group.add(m.fleet, m.signs, m.under, m.boards.mesh); for (const [t, l] of standing) for (const c of l) settle(c, t); drawn(); }).catch((e) => console.error('cars', e));
  return {
    group, walls, solids,
    add(tile, list) { // list: x, z, heading, model, length, width, height of each car, from tools/world/props.py
      const all = triples(list, 7).map(([x, z, heading, model, l, w, h]) => ({ name: `${x},${z}`, own: Math.round(x * 7 + z * 13), x, z, heading, model, l, w, h, tile })).filter((c, i, all) => !taken.has(c.name) && !(all.slice(0, i).some((e) => across(e, c)))); standing.set(tile, new Set(all));
      if (!made) return; for (const c of all) settle(c, tile); drawn();
    },
    remove(tile) { for (const c of standing.get(tile) ?? []) { if (c.walls) edit(c, 'drop'); if (made) clear(c); } standing.delete(tile); if (made) drawn(); },

    // For driving. The parked car whose side is nearest, within reach.
    near(x, z, reach) {
      let best = null, d = reach; if (made) for (const l of standing.values()) for (const c of l) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) > 5 + reach || Math.abs(dz) > 5 + reach || c.i === undefined) continue; const s = Math.sin(c.heading), k = Math.cos(c.heading), e = Math.hypot(Math.max(0, Math.abs(dx * s + dz * k) - c.l / 2), Math.max(0, Math.abs(dx * k - dz * s) - c.w / 2)); if (e < d) { d = e; best = c; } }
      return best;
    },
    model: (c) => made.models[c.model],

    // Cars that drive by themselves (traffic.js): the same shapes as the parked ones, drawn as one batch of their own.
    async movers(most) {
      await group.userData.ready; if (!made) return null; const { fleet, models, signs } = made, state = new THREE.DataTexture(new Float32Array(8 * most * 3), 2, most * 3, THREE.RGBAFormat, THREE.FloatType), num = state.image.data;
      const moving = new THREE.BatchedMesh(most * 3, 1, 1, skin(null, state)); Object.assign(moving, { geometry: fleet.geometry, _geometryInfo: fleet._geometryInfo, _geometryCount: fleet._geometryCount, _geometryInitialized: true, sortObjects: false, frustumCulled: false, perObjectFrustumCulled: false, castShadow: true, receiveShadow: true }); // the corners are there already
      const sign = signs.geometry.clone(), cells = new Float32Array(most * 12), tags = new THREE.InstancedMesh(sign, signs.material, most * 6), boards = new Boards(most * 2, made.wardrobe.letters), own = new THREE.Group(), used = new Map(); sign.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2)); tags.frustumCulled = false; tags.receiveShadow = true; for (let i = 0; i < most * 6; i++) tags.setMatrixAt(i, nowhere); const under = patches(most * 3, made.dark), frames = under.geometry.attributes.frame; for (let i = 0; i < most * 3; i++) under.setMatrixAt(i, nowhere); own.add(moving, tags, under, boards.mesh); own.visible = false; // without a first car the drawing program would lack the colours
      const shapes = models.map((m, k) => ({ k, share: m.share, long: m.size[2], wide: m.size[0] * .46, high: m.size[1], front: m.wheels.front, rear: m.wheels.rear, radius: m.wheels.radius, track: m.wheels.track, inside: m.wheels.inside })), sum = shapes.reduce((s, m) => s + m.share, 0);
      return {
        group: own, shapes, pick() { let r = Math.random() * sum; return shapes.find((m) => (r -= m.share) < 0) ?? shapes[0]; },
        take(m) { const i = moving.addInstance(fleet.levels[m.k][2]), c = { own: Math.floor(Math.random() * 9999), model: m.k }; moving.setColorAt(i, looks(c)); used.set(i, { k: m.k, things: c.dress.parts.map(([name, place, colour]) => { const n = moving.addInstance(fleet.things[name]); moving.setColorAt(n, tone.set(colour)); num.fill(0, n * 8, n * 8 + 8); return [n, place]; }), boards: c.dress.boards.map(([cell, place]) => [boards.take(cell), place]) }); num.set([m.front, m.rear, m.radius, m.inside], i * 8); for (const e of [0, 1]) cells.set(number(c), (i * 2 + e) * 2); sign.attributes.cell.needsUpdate = true; frames.set(frame(models[m.k]), i * 4); frames.needsUpdate = true; return i; },
        free(i) { const { things, boards: b } = used.get(i); for (const [n] of things) moving.deleteInstance(n); for (const [n] of b) boards.drop(n); under.setMatrixAt(i, nowhere); moving.deleteInstance(i); used.delete(i); for (const e of [0, 1]) tags.setMatrixAt(i * 2 + e, nowhere); },
        put({ i, spin, steer, brake, blink }, x, y, z, heading, pitch, roll) { o.position.set(x, y, z); o.rotation.set(pitch, heading, roll, 'YXZ'); o.updateMatrix(); moving.setMatrixAt(i, o.matrix); under.setMatrixAt(i, o.matrix); num.set([spin % (Math.PI * 2), steer, brake, blink], i * 8 + 4); const { k, things, boards: b } = used.get(i), { plates } = models[k]; for (const [n, place] of things) moving.setMatrixAt(n, turn.multiplyMatrices(o.matrix, place)); for (const [n, place] of b) boards.set(n, turn.multiplyMatrices(o.matrix, place)); for (const e of [0, 1]) if (plates[e]) tags.setMatrixAt(i * 2 + e, plate(plates[e], e, local).premultiply(o.matrix)); },
        step(eye, now) { const lit = now * 1.4 % 1 < .5, near = (few ? .5 : 1) * fine.k; for (const [i, m] of used) { if (!lit) num[i * 8 + 7] = 0; moving.getMatrixAt(i, local); const d = Math.hypot(local.elements[12] - eye.x, local.elements[14] - eye.z) / near; moving.setGeometryIdAt(i, fleet.levels[m.k][d < FAR[0] ? 0 : d < FAR[1] ? 1 : 2]); } boards.drawn(); state.needsUpdate = under.instanceMatrix.needsUpdate = tags.instanceMatrix.needsUpdate = true; own.visible = used.size > 0; },
      };
    },
    take(c) { // out of the parked ones; returns what is needed to draw it by itself
      edit(c, 'drop'); clear(c); drawn(); standing.get(c.tile).delete(c); taken.add(c.name);
      const m = made.models[c.model], sign = new THREE.PlaneGeometry(.52, .112), cells = new Float32Array(8); for (let i = 0; i < 4; i++) cells.set(number(c), i * 2); sign.setAttribute('cell', new THREE.BufferAttribute(cells, 2));
      return { shape: withThings(made.shape(m.levels[0]), c.dress.parts.map(([name, place, colour]) => [made.wardrobe.parts[name], place, colour])), colour: looks(c).clone(), signs: [single(m, made.dark), ...c.dress.boards.map(([cell, place]) => lone(place, cell, made.wardrobe.letters)), ...m.plates.map((p, e) => { const s = new THREE.Mesh(sign, made.signs.material); plate(p, e, s.matrix); s.matrixAutoUpdate = false; s.receiveShadow = true; return s; })] };
    },
    put(c, { x, z, y, heading, pose }) { // back among the parked ones, where it was left; it belongs to no tile any more
      Object.assign(c, { x, z, heading, pose, tile: 'left' }); (standing.get('left') ?? standing.set('left', new Set()).get('left')).add(c); outline(c, y); park(c); drawn();
    },
  };
}
