// Light where the sun does not shine: how much sky a place sees, and what sunlit ground and walls send back to it.
// tools/world/light.py works that out in advance. Here it lies in one picture that wraps around the player, so parts of the city can come and go.
import * as THREE from 'three';
import { cast, FARMOST, SPILL } from './night.js';

const CELL = 2.5, N = 1280, STEP = 5, M = 640, REACH = (N * CELL) / 2; // both pictures cover 3.2 km
const light = new THREE.DataTexture(new Uint8Array(N * N * 16), N * 2, N * 2), lie = new THREE.DataTexture(new Uint16Array(M * M), M, M, THREE.RedFormat, THREE.HalfFloatType);
for (const t of [light, lie]) { t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; t.clone = () => t; } lie.wrapS = lie.wrapT = THREE.RepeatWrapping;
// clone: three.js would copy them for every new material, and send all 26 MB to the graphics card again for each copy
const from = new Map([light, lie].map((t) => [t, new THREE.DataTexture(t.image.data, t.image.width, t.image.height, t.format, t.type)])); // the same numbers, never sent to the graphics card: three.js copies a texture it already sent within the card, not from here
const PLAIN = [[255, 255, 255], [150, 150, 150], [0, 0, 0], [245, 255, 180]]; // open country: all sky, sunlit ground, no walls
const mod = (a, n) => ((a % n) + n) % n;
function put4(k, x, z, r, g, b) { const i = ((z + (k >> 1) * N) * N * 2 + x + (k & 1) * N) * 4, d = light.image.data; d[i] = r; d[i + 1] = g; d[i + 2] = b; } // the fourth channel holds the light of the lamps
function put1(k, x, z, v) { light.image.data[((z + (k >> 1) * N) * N * 2 + x + (k & 1) * N) * 4 + 3] = v; }
for (let k = 0; k < 4; k++) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) put4(k, x, z, ...PLAIN[k]);

const live = new Map(); // the tiles whose light lies in the pictures
// picture: light.webp for bounds [x0, z0, x1, z1]; height(x, z): the ground there. Without a picture the place becomes open country again. Give the renderer once the game is running. Bit by bit: all at once would be a jerk.
// lamps, shops: what shines there (night.js).
export function* daylight(picture, [x0, z0, x1, z1], height, renderer, lamps = [], shops = []) {
  // Both pictures wrap around, so a tile that goes can share its place with one that has just come from the other side: then it must not wipe that one's light.
  const key = `${x0},${z0}`, meets = (a, b, c, d) => mod(c - a, N * CELL) < b - a || mod(a - c, N * CELL) < d - c;
  if (picture) live.set(key, [x0, z0, x1, z1]); else { live.delete(key); for (const [a0, b0, a1, b1] of live.values()) if (meets(x0, x1, a0, a1) && meets(z0, z1, b0, b1)) return; }
  const w = Math.round((x1 - x0) / CELL), h = Math.round((z1 - z0) / CELL), cx = Math.round(x0 / CELL), cz = Math.round(z0 / CELL); let d;
  if (picture) { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h * 4; g.drawImage(picture, 0, 0, w, h * 4); d = g.getImageData(0, 0, w, h * 4).data; yield; }
  for (let k = 0; k < 4; k++, yield) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = ((k * h + j) * w + i) * 4, x = mod(cx + i, N), z = mod(cz + j, N); if (d) put4(k, x, z, d[q], d[q + 1], d[q + 2]); else put4(k, x, z, ...PLAIN[k]); }
  { const layers = picture ? cast(cx * CELL, cz * CELL, w, h, CELL, lamps, shops, height) : null; yield; for (const k of [0, 1]) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put1(k, mod(cx + i, N), mod(cz + j, N), layers ? layers[k][j * w + i] : 0); yield; }
  if (height) for (let z = Math.ceil(z0 / STEP); z * STEP <= z1; z++) for (let x = Math.ceil(x0 / STEP); x * STEP <= x1; x++) lie.image.data[mod(z, M) * M + mod(x, M)] = THREE.DataUtils.toHalfFloat(height(x * STEP, z * STEP));
  yield; if (!renderer) return;
  for (const [t, n, a, b, e, f, sides] of [[light, N, cx, cz, w, h, [[0, 0], [N, 0], [0, N], [N, N]]], [lie, M, Math.ceil(x0 / STEP), Math.ceil(z0 / STEP), Math.floor((x1 - x0) / STEP) + 1, Math.floor((z1 - z0) / STEP) + 1, [[0, 0]]]])
    for (let i = a; i < a + e;) { const u = mod(i, n), du = Math.min(n - u, a + e - i); for (let j = b; j < b + f;) { const v = mod(j, n), dv = Math.min(n - v, b + f - j); for (const [p, q] of sides) { renderer.copyTextureToTexture(from.get(t), t, new THREE.Box2(new THREE.Vector2(u + p, v + q), new THREE.Vector2(u + p + du, v + q + dv)), new THREE.Vector2(u + p, v + q)); yield; } j += dv; } i += du; }
}

Object.assign(THREE.ShaderLib.physical.uniforms, { dayLight: { value: light }, dayLie: { value: lie } });
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #if defined(USE_FOG) && defined(USE_ENVMAP)
  uniform sampler2D dayLight, dayLie;
  vec3 dayAt(vec2 c, vec2 side) { return texture2D(dayLight, (clamp(c, .5, ${N}. - .5) + side * ${N}.) / ${N * 2}.).rgb; }
  vec2 lampFar(vec3 p) { // light of the lamps far away, and of shop windows, on what is near the ground there
    if (max(abs(p.x - cameraPosition.x), abs(p.z - cameraPosition.z)) > ${REACH - 60}.) return vec2(0.); float h = p.y - texture2D(dayLie, (p.xz / ${STEP}. + .5) / ${M}.).r; vec2 c = clamp(mod(p.xz / ${CELL}, ${N}.), .5, ${N}. - .5);
    return vec2(texture2D(dayLight, c / ${N * 2}.).a * ${FARMOST.toFixed(2)} * (1. - smoothstep(4., 8., h)), texture2D(dayLight, (c + vec2(${N}., 0.)) / ${N * 2}.).a * ${SPILL.toFixed(2)} * (1. - smoothstep(1.6, 4.2, h)));
  }
  void daylight(vec3 p, vec3 n, inout vec3 irradiance, inout vec3 shine) {
    if (!(dot(n, n) > .5)) n = vec3(0., 1., 0.); // a few tiny faces have no direction
    vec3 q = p + n * vec3(3., 1., 3.); float h = q.y - texture2D(dayLie, (q.xz / ${STEP}. + .5) / ${M}.).r;
    vec2 c = mod(q.xz / ${CELL}, ${N}.); float known = 1. - smoothstep(${REACH - 200}., ${REACH - 50}., max(abs(q.x - cameraPosition.x), abs(q.z - cameraPosition.z)));
    float a = clamp((h - 1.) / 5., 0., 1.), b = clamp((h - 6.) / 8., 0., 1.), high = clamp((h - 14.) / 10., 0., 1.); vec3 w = vec3(1. - a, a - b, b);
    vec3 below = dayAt(c, vec2(1., 0.)), walls = dayAt(c, vec2(0., 1.));
    float sky = mix(1., mix(dot(dayAt(c, vec2(0.)), w), 1., high), known), up = max(n.y, 0.); up *= up;
    float open = mix(min(1., sky * 1.7), sky, up), under = .5 - .5 * n.y;
    vec3 ground = PI * envMapIntensity * vec3(.392, .332, .238) * under * mood.z; // what the sky picture has below its horizon
    vec3 back = mood.z * PI * 1.45 * vec3(1., .86, .68) * (dot(below * below, w) * mix(vec3(1.), dayAt(c, vec2(1.)), .7) * under + dot(walls * walls, w) * (1. - high) * vec3(1., .94, .84) * mix(.75, .6, up));
    irradiance = max(irradiance - ground, 0.) * open * vec3(1.12, 1.17, 1.27) + mix(ground, back, known); // the open sky is bluer than its clouds in the photograph
    shine *= mix(.3, 1., open);
  }
  #endif`;
THREE.ShaderChunk.lights_physical_fragment += '\n#ifdef LEAFY\n material.specularColor *= .6; material.specularColorBlended = material.specularColor; material.specularF90 = .15; { vec3 c = material.diffuseColor; float green = smoothstep(.0, .3, (c.g - max(c.r * .9, c.b)) / max(c.g, .001)); material.diffuseColor = mix(vec3(dot(c, vec3(.3, .6, .1))), c, mix(.82, .52, green)) * mix(vec3(.70, .84, 1.05), vec3(.73, .76, 1.2), green); } // blossoms keep their colour\n#endif'; // leaves shade each other, so a crown or hedge never shines white against the sun
THREE.ShaderChunk.lights_fragment_maps += `
  #if defined(USE_FOG) && defined(USE_ENVMAP) && defined(STANDARD) && defined(RE_IndirectDiffuse) && defined(RE_IndirectSpecular)
  daylight(cameraPosition + vFar, inverseTransformDirection(geometryNormal, viewMatrix), irradiance, radiance);
  #if defined(LEAFY) && defined(USE_COLOR) && NUM_DIR_LIGHTS > 0
  { float inside = clamp(1. - vColor.g, 0., 1.); irradiance *= mix(vec3(1.), vec3(1.05, 1.1, .85), inside); irradiance += mood.z * PI * vec3(.30, .32, .20) * (.45 + .55 * (1. - smoothstep(-.3, .5, dot(geometryNormal, directionalLights[0].direction)))) * (1. - .5 * inside); } // sunlight that leaves hand on to each other: the side away from the sun glows a little, greener further in
  #endif
  #if defined(AGES) && WEAR != 2
  { vec3 p = cameraPosition + vFar; float lift = max(0., p.y - texture2D(dayLie, (p.xz / ${STEP}. + .5) / ${M}.).r), dim = (1. - .38 * exp(-lift * 1.5)) * (1.07 - .33 * exp(-lift * .3)) * (vOld.x > .5 ? 1. - .5 * exp(-max(vOld.y, 0.) * 1.6) : 1.); irradiance *= dim; radiance *= dim; } // the last metre above the ground and below the eaves sees less of the sky, and a wall as a whole grows lighter upwards
  #endif
  #endif`;
