// How light becomes picture. finish.js develops it with this film; phones use the same one through three's own tone mapping.
import * as THREE from 'three';

// Grey stays where it is and white is never quite reached, so light walls keep their shadows: twice the light on white plaster is still a visible step.
// Very bright light loses its colour, as on film. Leaves are shifted a little from pure green toward olive, which is what grass and trees really send back.
const GREY = .18, BEND = 1.48, HALF = GREY ** BEND * (1 / GREY - 1);
export const FILM = `
vec3 film(vec3 c) {
  const vec3 W = vec3(.2126, .7152, .0722);
  float l = dot(c, W); c = pow(max(mix(c, vec3(l), .2 * l / (l + 1.)), 0.), vec3(${BEND}));
  c /= c + ${HALF.toFixed(5)}; c *= c / (c + .0035);
  float leaf = smoothstep(.04, .3, 1. - max(c.r, c.b) / max(c.g, 1e-4)) * smoothstep(.35, .55, c.r / max(c.g, 1e-4)), was = dot(c, W);
  vec3 olive = vec3(mix(c.r, c.g, .2), c.g, c.b * .92); olive *= was / max(dot(olive, W), 1e-4);
  c = mix(c, olive, leaf);
  return c;
}`;
const empty = 'vec3 CustomToneMapping( vec3 color ) { return color; }', all = THREE.ShaderChunk.tonemapping_pars_fragment;
if (!all.includes(empty)) throw new Error('three has changed its tone mapping'); // the vendored version has it
THREE.ShaderChunk.tonemapping_pars_fragment = all.replace(empty, `${FILM}\nvec3 CustomToneMapping(vec3 color) { return film(color * toneMappingExposure); }`);
