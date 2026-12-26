// Real depth in cobbles, bricks and stones. Near the player the line of sight goes down into the surface until it meets the height picture, so joints lie deeper than stones
// and move against them as you walk; stones throw small shadows into the joints. Further away only the shade in the joints and the uneven shine are left.
// It costs one small picture for each surface (tools/fetch_materials.py) and no triangles. Phones have the shade and the shine, not the depth.
import * as THREE from 'three';
import { SUN_AT } from '../pieces.js';

export const DEEP = { setts: '.014', slabs: '.005', pavers: '.008', tiles: '.03', brick: '.009', stone: '.03', trail: '.015', gravel: '.015' }; // surfaces with a third picture (NAME-d: how open to the sky, how matt, how high), and how many metres lie between its lowest and highest points
const SUN = SUN_AT.clone().normalize(); export const NEAR = 9, FAR = 15; // full depth up to NEAR metres, none from FAR on

THREE.ShaderChunk.roughnessmap_pars_fragment += `
  float deepOpen = 1., deepSun = 1.; // how much light from all around reaches the bottom of a joint, and whether the sun does
  float deepSize(sampler2D m, vec2 dx, vec2 dy) { vec2 s = vec2(textureSize(m, 0)); dx *= s; dy *= s; return .5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1.)); }
  // go: how far the picture moves while the eye goes down all the way; sun: how far while it goes up to the sun again
  vec2 sink(sampler2D m, vec2 uv, vec2 go, vec2 sun, float level, float much) {
    float t = 0., d = 1. - textureLod(m, uv, level).b, t0 = 0., d0 = d; vec2 at = uv;
    if (d > .02) { for (int i = 1; i <= 8; i++) { t0 = t; d0 = d; t = float(i) / 8.; d = 1. - textureLod(m, uv + go * t, level).b; if (d <= t) break; } float k = d0 - t0, l = t - d; t = mix(t0, t, clamp(k / max(k + l, 1e-4), 0., 1.)); at = uv + go * t; }
    float dark = 0.; for (int i = 1; i <= 4; i++) { float s = t * float(i) / 5., over = (t - s) - (1. - textureLod(m, at + sun * s, level).b); dark = max(dark, over * (1.2 - float(i) * .15)); }
    deepSun = 1. - clamp(dark * 3.2, 0., .85) * much; return at;
  }`;

THREE.ShaderChunk.map_fragment = `
  #if defined(DEEP) && defined(USE_FOG)
  vec2 deepUv = vMapUv; { float far = length(vFar); vec3 a = dFdx(vFar), b = dFdy(vFar); vec2 ua = dFdx(vMapUv), ub = dFdy(vMapUv);
    if (deepReach > .5 && far < ${FAR}. && dot(vNormal, vNormal) > .25) {
      vec3 n = inverseTransformDirection(normalize(vNormal), viewMatrix), v = vFar / far; if (dot(n, v) > 0.) n = -n;
      vec3 r = cross(b, n), s = cross(n, a); float det = dot(a, r), much = smoothstep(${FAR}., ${NEAR}., far);
      if (abs(det) > 1e-12) { vec3 gu = (r * ua.x + s * ub.x) / det, gv = (r * ua.y + s * ub.y) / det, down = (v - n * dot(v, n)) / max(-dot(v, n), .22) * float(DEEP) * much, sun = ${`vec3(${SUN.toArray().map((x) => x.toFixed(4)).join(', ')})`};
        float up = dot(sun, n); sun = (sun - n * up) / max(up, .25) * float(DEEP); deepUv = sink(roughnessMap, vMapUv, vec2(dot(gu, down), dot(gv, down)), vec2(dot(gu, sun), dot(gv, sun)), deepSize(roughnessMap, ua, ub), much); }
    } }
  #define vMapUv deepUv
  #define vNormalMapUv deepUv
  #define vRoughnessMapUv deepUv
  #endif
` + THREE.ShaderChunk.map_fragment;
THREE.ShaderChunk.roughnessmap_pars_fragment += '\n#ifdef DEEP\nuniform float deepReach;\n#endif';
THREE.ShaderLib.physical.uniforms.deepReach = { value: 1 };
export const shallow = () => { THREE.ShaderLib.physical.uniforms.deepReach.value = 0; }; // for phones, before anything is drawn
THREE.ShaderChunk.roughnessmap_fragment += '\n#ifdef DEEP\ndeepOpen = texelRoughness.r;\n#endif';
THREE.ShaderChunk.aomap_fragment += '\n#ifdef STANDARD\nreflectedLight.indirectDiffuse *= deepOpen; reflectedLight.indirectSpecular *= deepOpen; reflectedLight.directDiffuse *= mix(1., deepOpen, .35);\n#endif';

// Rough stone and plaster hide their own glare in their grain: looking low toward the sun, three's standard surface would mirror nearly all of it there and light paving would burn out to white.
THREE.ShaderChunk.lights_physical_fragment += '\nmaterial.specularF90 *= mix(1., .12, smoothstep(.35, .75, material.roughness));';

// Asphalt is stones in tar. The scan alone looks soft from eye height, so it is laid over itself once more, turned and at another size: that gives grain close by, hides the repeat
// further off, and tells stones from tar: worn stones are lighter and shine, tar is dark and matt. No picture is added for it, and the mean brightness stays.
THREE.ShaderChunk.map_fragment += `
  #ifdef GRAIN
  float grain; vec2 grainUv = mat2(.83, .56, -.56, .83) * vMapUv * 2.37 + .31;
  { float a = dot(sampledDiffuseColor.rgb, vec3(.3, .6, .1)), b = dot(texture2D(map, grainUv).rgb, vec3(.3, .6, .1)); grain = clamp((a * .5 + b * .5) / .305, .3, 2.4);
    diffuseColor.rgb *= clamp(b / .305, .4, 1.9) * mix(.93, 1.07, smoothstep(.7, 1.5, grain)); }
  #endif`;
THREE.ShaderChunk.roughnessmap_fragment += '\n#ifdef GRAIN\nroughnessFactor *= mix(1., .56, smoothstep(.95, 1.7, grain));\n#endif';
THREE.ShaderChunk.normal_fragment_maps = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
  #ifdef GRAIN
  { vec2 more = texture2D(normalMap, grainUv).xy * 2. - 1.; mapN.xy += (mat2(.83, -.56, .56, .83) * more) * normalScale * .8; }
  #endif`);
