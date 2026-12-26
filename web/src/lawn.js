// Grass around the player. The plan is a picture of the ground from straight above that says where lawn grows, how high the ground is there and what colour the
// grass has; it is taken again every 18 m. The blades read it on the graphics card, so they stand right up to every path, and nobody counts them one by one.
import * as THREE from 'three';
import { air, GUST } from './wind.js';
import { GROWN, lawn } from './materials/lawn.js';

const chance = (s) => () => (s = s * 16807 % 2147483647) / 2147483647, TAU = Math.PI * 2;
const SIDE = 1536, WIDE = 115, AGAIN = 18; // the plan: pixels, metres, and how far you walk until the next
export const LAYER = 1; // the blades, and small things in gardens (gardens.js), are on a layer of their own, which windows and cars do not mirror
const PATCH = 2, MOST = 3000, REACH = 40, NEAR = 7, MIDDLE = 18; // blades come in squares of 2 m; how many stand in one at your feet, and up to where each kind of them is drawn
export const turf_ = { reach: { value: REACH }, full: { value: 5.5 }, on: true }; // how far the blades reach and up to where all of them stand, from the settings
const thinned = (d) => Math.min(1, (FULL / Math.max(d, .1)) ** FEWER), FULL = 5.5, FEWER = 1.45; // share of the blades that is left at a distance; those are wider

// How far grass creeps over each surface: 1 as over gravel, 0 not at all. A flat surface that is not named here is bare.
const CREEPS = { path: 1, earth: 1, bed: .95, ballast: .9, brim: .9, lane: .8, parking: .75, town: .62, grass: 1, bare: 0 };

const FLAT = 'varying vec3 vAt; varying vec2 vUv; void main() { vAt = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', BARE = FLAT.replaceAll('vUv = uv;', '').replace('varying vec2 vUv; ', '');
const two = 'layout(location = 0) out vec4 plan; layout(location = 1) out vec4 tone;', shader = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, ...o });

function plan(world, renderer) {
  const make = (depthBuffer) => { const t = new THREE.WebGLRenderTarget(SIDE, SIDE, { count: 2, depthBuffer, type: THREE.HalfFloatType, generateMipmaps: false }); t.texture.name = 'plan'; t.textures[1].type = THREE.UnsignedByteType; return t; };
  const raw = make(true), half = make(false), eye = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, WIDE / 2, -WIDE / 2, 1, 600), base = { value: 0 }; eye.up.set(0, 0, -1);
  const hard = Object.fromEntries(Object.entries(CREEPS).map(([k, creep]) => [k, shader({ uniforms: { creep: { value: creep }, base }, vertexShader: BARE, fragmentShader: `${two} varying vec3 vAt; uniform float creep, base; void main() { plan = vec4(0., 0., creep, vAt.y - base); tone = vec4(0.); }` })]));
  const soils = new WeakMap(), soil = (m) => soils.get(m) ?? soils.set(m, shader({ uniforms: { map: { value: m.map }, base, ...lawn }, vertexShader: FLAT, fragmentShader: `${two} varying vec3 vAt; varying vec2 vUv; uniform sampler2D map; uniform float base; ${GROWN}
    void main() { vec3 c = texture(map, vUv).rgb; vec2 k = kindOf(c, vAt.xz); plan = vec4(k.x, k.y, 1. - .4 * (1. - k.x - k.y), vAt.y - base); tone = vec4(sqrt(lawnTone(c, vAt.xz)), 1.) * k.x; }` })).get(m);
  const step = { value: new THREE.Vector2() }, a = { value: null }, b = { value: null }, stage = new THREE.Scene(), blur = shader({ depthTest: false, depthWrite: false, uniforms: { step, a, b }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${two} varying vec2 vUv; uniform highp sampler2D a; uniform sampler2D b; uniform vec2 step; void main() { plan = tone = vec4(0.); float n = 0.; for (int i = -6; i <= 6; i++) { float x = float(i), w = exp(-x * x / 17.); vec2 q = vUv + step * x; plan += texture(a, q) * w; tone += texture(b, q) * w; n += w; } plan /= n; tone /= n; }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false; quad.layers.enable(3); stage.add(quad);
  // Which squares of blades there is lawn in at all, by the same rule that lets a blade grow. So whatever is green has blades, whatever it is called on the map.
  const few = Math.ceil(WIDE / PATCH) + 1, squares = new THREE.WebGLRenderTarget(few, few, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), corner = { value: new THREE.Vector2() }, sieve = new THREE.Scene(), sheet = new THREE.Mesh(quad.geometry, shader({ depthTest: false, depthWrite: false, uniforms: { ...lawn, corner }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `out vec4 c; uniform vec2 corner; ${GROWN} void main() { vec2 p = corner + floor(gl_FragCoord.xy) * ${PATCH.toFixed(1)}; float n = 0.; for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) { vec2 q = p + (vec2(i, j) + .5) * ${(PATCH / 16).toFixed(4)}; vec4 a = planOf(q); n += step(.02, grown(a.r, a, ragged(q))); } c = vec4(n > 0. ? max(n / 256., .01) : 0.); }` })); sheet.frustumCulled = false; sheet.layers.enable(3); sieve.add(sheet);
  const seen = { i: 0, j: 0, data: null, share: (i, j) => (i -= seen.i, j -= seen.j, seen.data && i >= 0 && j >= 0 && i < few && j < few ? seen.data[(j * few + i) * 4] / 255 : 0) }; let turn = 0;
  const sift = (i, j, wait) => { // reading back holds the graphics card up, so on foot the answer comes a few frames later; until then the last one holds
    const data = new Uint8Array(few * few * 4), mine = ++turn, put = () => { if (mine === turn) Object.assign(seen, { i, j, data }); }; corner.value.set(i * PATCH, j * PATCH); renderer.setRenderTarget(squares); renderer.render(sieve, eye);
    if (wait) { renderer.readRenderTargetPixels(squares, 0, 0, few, few, data); put(); } else renderer.readRenderTargetPixelsAsync(squares, 0, 0, few, few, data).then(put, () => sift(i, j, true));
  };
  const over = (t, x, z) => { const far = WIDE / 2 + 60; return x + far >= t.x0 && x - far <= t.x1 && z + far >= t.z0 && z - far <= t.z1; }, under = (x, z) => [...world.tiles.values()].filter((t) => over(t, x, z)); // the tiles that the plan shows
  let version = -1, had = []; const at = new THREE.Vector3(1e9, 0, 0);
  return Object.assign((x, y, z) => { // where the player will be for the next metres
    if (Math.hypot(x - at.x, z - at.z) < AGAIN && (version === world.version || under(at.x, at.z).every((t) => had.includes(t)))) { version = world.version; return false; } version = world.version; // a tile that comes or goes further off changes nothing here
    const jump = !seen.data || Math.hypot(x - at.x, z - at.z) > 2 * AGAIN;
    const g = WIDE / SIDE, X = Math.round(x / g) * g, Z = Math.round(z / g) * g; at.set(X, y, Z); base.value = Math.round(y); eye.position.set(X, y + 300, Z); eye.lookAt(X, y, Z); eye.updateMatrixWorld();
    const kinds = new Map(Object.entries(world.mats).filter(([k, m]) => k in CREEPS || m?.polygonOffset).map(([k, m]) => [m, hard[k] ?? hard.bare])), shown = had = [], put = []; world.group.updateMatrixWorld(); // blades and all else is left out: only what is flat is drawn, in the materials of the plan
    for (const t of world.tiles.values()) {
      if (!over(t, x, z)) continue; shown.push(t);
      t.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return; const m = o.material.userData.painted ? soil(o.material) : kinds.get(o.material); if (m) { put.push([o, o.material]); o.material = m; o.layers.enable(3); } }); if (t.footprints) { t.group.add(t.footprints); t.footprints.layers.set(3); t.footprints.material = hard.bare; }
    }
    const target = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, clear = renderer.getClearAlpha(); renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0); eye.layers.set(3); renderer.setRenderTarget(raw); renderer.clear(); renderer.autoClear = false; for (const t of shown) renderer.render(t.group, eye); renderer.autoClear = true;
    for (const [o, m] of put) { o.material = m; o.layers.disable(3); } for (const t of shown) t.footprints?.removeFromParent();
    for (const [from, to, sx, sy] of [[raw, half, 1, 0], [half, raw, 0, 1]]) { a.value = from.textures[0]; b.value = from.textures[1]; step.value.set(sx / SIDE, sy / SIDE); renderer.setRenderTarget(to); renderer.render(stage, eye); }
    lawn.planGrown.value = raw.textures[0]; lawn.planTone.value = raw.textures[1]; lawn.planAt.value.set(X - WIDE / 2, Z + WIDE / 2, 1 / WIDE, base.value);
    sift(Math.floor((X - WIDE / 2) / PATCH), Math.floor((Z - WIDE / 2) / PATCH), jump); renderer.setClearAlpha(clear); renderer.setRenderTarget(target); renderer.shadowMap.autoUpdate = shadows; return true;
  }, { share: seen.share });
}

// One blade: where it stands, which way it leans, and a number of its own. Those that stay when you are far away come first.
function blades(count, wide, r, seg, all = count) {
  const root = [], form = [], index = [];
  for (let i = 0; i < count; i++) {
    const x = r() * wide, z = r() * wide, a = r() * TAU, lean = r(), own = r(), k = root.length / 4, rows = seg === 1 ? [[0, 1], [1, 0]] : [[0, 1], [.55, .8], [1, 0]];
    for (const [t, w] of rows) for (const s of w ? [-1, 1] : [0]) { root.push(x, z, a, i / all); form.push(t, s * w, lean, own); }
    if (seg === 1) index.push(k, k + 1, k + 2); else index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
  }
  return { root: new THREE.Float32BufferAttribute(root, 4), form: new THREE.Float32BufferAttribute(form, 4), index };
}
const BEND = 'vec3 bent(float t, float s, float a, float lean, float high, float wide) { vec2 d = vec2(cos(a), sin(a)); float l = high * (.15 + .95 * lean); return vec3(d.x * l * t * t - d.y * s * wide, high * t * (1. - .35 * lean * t), d.y * l * t * t + d.x * s * wide); }';
const SHADE = 'vec3 shaded(float t, float own) { vec3 c = vec3(mix(.42, 1.45, t)) * (.7 + .65 * fract(own * 7.3)); c *= mix(vec3(1.), vec3(1.5, 1.22, .95), step(.9, own)); return c * mix(vec3(1.), vec3(.82, .97, .8), step(own, .3)); }'; // dark at the root; one in ten is dry

// The same blades seen from above, as the picture that the ground wears between and beyond them.
function turf(renderer, anisotropy) {
  const target = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy }), stage = new THREE.Scene(), W = 1.6, b = blades(26000, W, chance(91), 2), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(b.root.count * 3), 3)); g.setAttribute('root', b.root); g.setAttribute('form', b.form); g.setIndex(b.index); g.instanceCount = 9; // with its neighbours, so that the edges fit
  const m = new THREE.Mesh(g, shader({ uniforms: {}, vertexShader: `in vec4 root, form; out vec2 v; ${BEND} void main() { vec2 o = vec2(float(gl_InstanceID % 3) - 1., float(gl_InstanceID / 3) - 1.); vec3 p = bent(form.x, form.y, root.z, .35 + .65 * form.z, .05 + .035 * form.w, .0032) ; v = form.xw; p.xz += root.xy + o * ${W.toFixed(2)}; gl_Position = vec4(p.x / ${W.toFixed(2)} * 2. - 1., p.z / ${W.toFixed(2)} * 2. - 1., -p.y * 5. , 1.); }`,
    fragmentShader: `in vec2 v; out vec4 c; ${SHADE} void main() { c = vec4(clamp(shaded(v.x, v.y) * .5, 0., 1.), 1.); }` })); m.frustumCulled = false; stage.add(m); stage.background = new THREE.Color(.13, .11, .075);
  const was = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(target); renderer.render(stage, new THREE.Camera()); renderer.setRenderTarget(null); renderer.toneMapping = was; g.dispose(); return target.texture;
}

function grass() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .75 }), eye = { value: new THREE.Vector3() }; m.userData = { eye, shared: true };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lawn, { air, eye, reach_: turf_.reach, full_: turf_.full });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 root, form; attribute vec3 spot; ${GUST} uniform vec3 eye; uniform float reach_, full_; varying vec3 vBlade; varying vec4 vHead; ${GROWN} ${BEND} ${SHADE}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal, transformed; {
        vec2 q = root.xy - ${(PATCH / 2).toFixed(1)}; float turn = mod(spot.z, 4.); q = turn < 1. ? q : turn < 2. ? vec2(-q.y, q.x) : turn < 3. ? -q : vec2(q.y, -q.x); q += spot.xy + ${(PATCH / 2).toFixed(1)};
        vec4 plan = planOf(q); float d = distance(vec3(q.x, planAt.w + plan.a, q.y), eye), left = min(1., pow(full_ / max(d, .1), ${FEWER.toFixed(2)})), t = form.x, own = form.w, rag = ragged(q);
        float here = smoothstep(0., .22, left - root.w) * (1. - smoothstep(reach_ * .72, reach_, d + own * 5.)) * step(.02 + .1 * fract(own * 3.7), grown(plan.r, plan, rag));
        float edge = 4. * plan.r * (1. - plan.r), clump = texture2D(lawnNoise, q / 2.7).b, tuft = tufts(q), tall = spot.z >= 4. ? 3.2 : 1.; // spot.z: 4 more on a meadow, which nobody mows
        float high = (.06 + .07 * own * clump + .03 * clump + .09 * tuft) * (1. + .8 * edge * clump) * tall * here, wide = .0034 * (tall > 1. ? 1.3 : 1.) * pow(left, -.62) * step(.001, here);
        float bloom = step(.972, fract(own * 57.3)) * smoothstep(.56, .62, texture2D(lawnNoise, q / 19.).g) * step(d, ${NEAR.toFixed(1)}) * step(root.w, left * .8); // daisies and dandelions stand together
        vec3 b = bent(t, form.y, root.z, form.z * .9, high, wide); if (bloom > .5 && here > 0.) b = t < .3 ? b * .4 : vec3(0., high * .95, 0.) + (t < .8 ? vec3(-sin(root.z), .2, cos(root.z)) * form.y / .8 * .012 : vec3(cos(root.z), .5, sin(root.z)) * .016); // a small head on a stem
        float g = gustAt(q); b.xz += t * t * high * (WAY * g * (.35 + .12 * tall) + (.05 + .05 * tall) * (.5 + g) * vec2(sin(air * 2.9 + q.x * 2.1 + q.y), cos(air * 2.3 + q.y * 2.4)));
        transformed = vec3(q.x, planAt.w + plan.a - .012, q.y) + b; objectNormal = normalize(vec3(cos(root.z) * .5 * form.z - sin(root.z) * form.y * .35, 1., sin(root.z) * .5 * form.z + cos(root.z) * form.y * .35));
        vBlade = toneOf(q) * mix(shaded(t, own), vec3(1.), .5 * smoothstep(16., 38., d)) * mix(.62, 1.22, tuft) * (1. + .12 * smoothstep(1.5, 3.5, tall) * t);
        vHead = vec4(mix(vec3(.62, .6, .55), vec3(.72, .5, .03), step(.7, fract(root.z * 9.7))), bloom * step(.3, t)); // white or yellow from the end of the stem on
      }`).replace('#include <begin_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade; varying vec4 vHead;').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vBlade, vHead.rgb, step(.9, vHead.a));').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');
  };
  return m;
}

export function meadow(world, small) {
  const { renderer } = world; lawn.turf.value = turf(renderer, world.anisotropy); if (small) return { group: new THREE.Group(), move() {} }; // phones: only the picture
  const group = new THREE.Group(), take = plan(world, renderer), material = grass(), { eye } = material.userData, all = blades(MOST, PATCH, chance(17), 2), few = blades(Math.ceil(MOST * thinned(NEAR - 1)), PATCH, chance(17), 1, MOST);
  const kinds = [[all, all.index.length, NEAR, 160], [few, few.index.length, MIDDLE, 420], [few, Math.ceil(MOST * thinned(MIDDLE - 1)) * 3, REACH, 1300]].map(([b, corners, reach, room]) => {
    const g = new THREE.InstancedBufferGeometry(), spots = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3); spots.setUsage(THREE.DynamicDrawUsage); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(b.root.count * 3), 3)); g.setAttribute('root', b.root); g.setAttribute('form', b.form); g.setAttribute('spot', spots); g.setIndex(b.index); g.setDrawRange(0, corners);
    const o = new THREE.Mesh(g, material); o.frustumCulled = false; o.receiveShadow = true; o.layers.set(LAYER); group.add(o); return { o, g, spots, reach, room, n: 0 };
  });
  const view = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), PATCH * .71 + .5), dice = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const tall = (t, i, j) => { let n = 0; for (const x of [.3, 1, 1.7]) for (const z of [.3, 1, 1.7]) n += t.covers(i * PATCH + x, j * PATCH + z) === 2; return n > 4; }; // a meadow, which nobody mows
  return { group, move(camera, x, z) { // once a frame, before it is drawn; true when the plan was taken again
    camera.layers.enable(LAYER); group.visible = turf_.on; if (!turf_.on) return false; const REACH = turf_.reach.value, p = camera.position, taken = take(x, world.lie(x, z), z); eye.value.copy(p); camera.updateMatrixWorld(); view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const k of kinds) k.n = 0;
    const I = Math.floor(p.x / PATCH), J = Math.floor(p.z / PATCH), N = Math.ceil(REACH / PATCH);
    for (let j = J - N; j <= J + N; j++) for (let i = I - N; i <= I + N; i++) {
      const X = i * PATCH, Z = j * PATCH, dx = Math.max(X - p.x, 0, p.x - X - PATCH), dz = Math.max(Z - p.z, 0, p.z - Z - PATCH), d2 = dx * dx + dz * dz; if (d2 > REACH * REACH) continue;
      const t = world.tileAt(X + 1, Z + 1); if (!t?.covers || !take.share(i, j)) continue; const y = t.lie(X + 1, Z + 1); ball.center.set(X + 1, y, Z + 1); if (!view.intersectsSphere(ball)) continue;
      const d = Math.hypot(Math.sqrt(d2), Math.max(0, Math.abs(p.y - y) - 1.5)), k = kinds[d < NEAR ? 0 : d < MIDDLE ? 1 : 2]; if (d > REACH || k.n >= k.room) continue; k.spots.setXYZ(k.n++, X, Z, Math.floor(dice(i, j) * 4) + (tall(t, i, j) ? 4 : 0) + .5);
    }
    for (const k of kinds) { k.g.instanceCount = k.n; k.o.visible = k.n > 0; k.spots.clearUpdateRanges(); k.spots.addUpdateRange(0, k.n * 3); k.spots.needsUpdate = true; }
    return taken;
  } };
}

export function* footprints(tile) { // the floors of houses and all else that nothing grows in; only the plan shows them
  const p = [], index = []; for (const rings of tile.plots) { const [ring, ...holes] = rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z))), k = p.length / 3; for (const v of [ring, ...holes].flat()) p.push(v.x, tile.lie(v.x, v.y) + .6, v.y); for (const t of THREE.ShapeUtils.triangulateShape(ring, holes)) index.push(...t.map((i) => k + i)); yield; }
  tile.plots.length = 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); const m = new THREE.Mesh(g); m.frustumCulled = false; return m;
}
