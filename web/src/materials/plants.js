// Leaves and bark, and trees far away that are only a picture.
import * as THREE from 'three';
import { SUN_AT } from '../pieces.js';
import { rnd, maker, sheet, between } from './kit.js';

const birch = () => { const g = sheet(256, 512, '#dcd8cc'); for (let i = 0; i < 150; i++) { const w = between(8, 60), x = rnd() * 256, y = rnd() * 512; g.fillStyle = `rgba(52,46,40,${between(.25, .85)})`; for (const d of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + d, y, w / 2, between(1, 3.2), 0, 0, 7); g.fill(); } } for (let i = 0; i < 9; i++) { const x = rnd() * 256, y = between(20, 490), w = between(14, 34); g.fillStyle = 'rgba(38,34,30,.9)'; for (const d of [-256, 0, 256]) { g.beginPath(); g.moveTo(x + d - w, y + w * .5); g.lineTo(x + d, y - w * .5); g.lineTo(x + d + w, y + w * .5); g.lineTo(x + d, y + w * .1); g.fill(); } } return { map: g }; };
// Up close: a twig is a flat picture, so it fades where it is seen from its edge or stands right before the eye; and each leaf leans its own way. The leaves of a twig differ in hue, one hue per leaf, which tells them apart (not needles, the first two squares of the lowest row).
const thin = `
  { vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(.04, .3, abs(dot(face, normalize(vViewPosition)))) * smoothstep(.35, vMapUv.y < .3333 && vMapUv.x < .5 ? 2.8 : 1.1, length(vViewPosition)); }`;
const leaning = `
  if (vMapUv.y > .3333 || vMapUv.x > .5) { vec3 hue = sampledDiffuseColor.rgb / max(sampledDiffuseColor.g, .02); float leaf = floor(hue.r * 24.) + 7. * floor(hue.b * 16.); vec3 lean = fract(sin(leaf * vec3(12.9898, 78.233, 37.719)) * 43758.5453) - .5;
    normal = normalize(normal + (viewMatrix * vec4(lean, 0.)).xyz * 1.1 * (1. - smoothstep(6., 45., length(vViewPosition)))); diffuseColor.rgb *= mix(1., .62 + .8 * (lean.x + .5), 1. - smoothstep(8., 50., length(vViewPosition))); }`;
const both = '#include <normal_fragment_begin>', oneWay = 'float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'; // leaves are lit by where they sit in the crown, whichever side one sees
export const fuller = (by) => `#include <map_fragment>\n { vec2 q = vMapUv * vec2(textureSize(map, 0)); float far = .5 * log2(max(1., max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); diffuseColor.a *= 1. + far * ${by}; }`; // small pictures of twigs are all blur: keep them as dense as large ones

// Soft edges without sorting; the picture's own alpha stays as it was, or the page would shine through on a phone.
export const CUT = { alphaToCoverage: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export function plants(anisotropy, scans) {
  const { scan, make, std, picture, leafy } = maker(anisotropy, scans, 3), cut = CUT, time = { value: 0 }, tick = () => { time.value = performance.now() / 1000; };
  const leaves = leafy(std({ map: picture('leaves', 1, THREE.ClampToEdgeWrapping) }, { ...cut, alphaTest: .4, vertexColors: true, roughness: .62, envMapIntensity: 1.2 }));
  leaves.onBeforeCompile = (s) => {
    s.uniforms.time = time; s.uniforms.sunward = { value: SUN_AT.clone().normalize() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 at = instanceMatrix[3].xyz + position * 1.7; float gust = .6 + .4 * sin(time * .37 + instanceMatrix[3].x * .05); transformed += gust * (.012 * position.y * vec3(sin(time * .9 + instanceMatrix[3].x), 0., cos(time * .7 + instanceMatrix[3].z)) * .35 + .035 * vec3(sin(time * 2.3 + at.x + at.y), sin(time * 2.9 + at.z), cos(time * 2.1 + at.y + at.z))); }
      #else // cut to shape as a part of a building's garden: hardly stirs
      { vec3 at = position * 1.7; transformed += .012 * vec3(sin(time * 2.3 + at.x + at.y), sin(time * 2.9 + at.z), cos(time * 2.1 + at.y + at.z)); }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunward;').replace(both, oneWay + leaning).replace('#include <map_fragment>', fuller('.28') + thin + '\n  { float l = dot(diffuseColor.rgb, vec3(.25, .65, .1)); diffuseColor.rgb *= clamp(pow(l / (vMapUv.y < .3333 && vMapUv.x < .5 ? .036 : .15), .55), .45, 1.4); }') // the scans are evenly lit: let leaves behind others be darker; needles (the first two squares of the lowest row) are dark to begin with
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float through = pow(max(0., dot(normalize(-vViewPosition), normalize((viewMatrix * vec4(sunward, 0.)).xyz))), 3.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, .45) * (through * .12 + .02); }'); // the sun behind the leaves
  };
  // Far away: a picture of the tree that turns to the viewer. `kind` is the picture's corner in the sheet, its width there (less than 0: mirrored), and whether it is drawn.
  const side = `vec3 across = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])), toward = vec3(across.z, 0., -across.x); toward *= sign(dot(toward, vec3(viewMatrix[0][2], 0., viewMatrix[2][2])) + 1e-6);`;
  const turned = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 kind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = kind.xy + abs(kind.z) * vec2(kind.z < 0. ? 1. - uv.x : uv.x, uv.y);')
      .replace('#include <begin_vertex>', `${side} vec3 transformed = kind.w * vec3(across.x * position.x, position.y, across.z * position.x);`);
  };
  const far = leafy(std({}, { ...cut, alphaTest: .42, roughness: .9, envMapIntensity: 1.2 })), shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .42, side: THREE.DoubleSide });
  shadow.onBeforeCompile = turned;
  far.onBeforeCompile = (s) => {
    turned(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `vec3 objectNormal; { ${side} objectNormal = normalize(across * position.x * .8 + vec3(0., (position.y - .35) * .8 + .3, 0.) + toward * .55) * vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2])); }`);
    s.fragmentShader = s.fragmentShader.replace(both, oneWay).replace('#include <map_fragment>', fuller('.08').replace('<map_fragment>\n', '<map_fragment>\n  diffuseColor.rgb = sampledDiffuseColor.rgb * sampledDiffuseColor.rgb * diffuse * vColor.rgb * vec3(1.02, .98, 1.15);')).replace('#include <color_fragment>', '');
  };
  const portrait = new THREE.MeshBasicMaterial({ map: leaves.map, vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, toneMapped: false, fog: false }), root = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.rgb = sqrt(gl_FragColor.rgb);').replace('#include <colorspace_fragment>', ''); }; // stored as a root: 8 bits are enough then
  const bark = std(scan('bark', 1), { vertexColors: true, color: new THREE.Color(.8, .96, 1.1) }), white = std(make(birch()), { vertexColors: true }), of = (m) => { const p = portrait.clone(); p.map = m.map; p.alphaTest = 0; p.onBeforeCompile = root; return p; };
  portrait.onBeforeCompile = (s) => { root(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float up;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  up = normal.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float up;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= .82 + .42 * up;'); }; // clumps keep their light and dark side
  return { leaves, bark, birch: white, trees: { far, shadow, tick, leaves: portrait, bark: of(bark), birch: of(white) } };
}
