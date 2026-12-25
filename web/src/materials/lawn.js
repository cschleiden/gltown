// Where grass grows, for everything that has to agree on it: the painted ground, the blades that stand on it, and paths and lanes, over whose edges it creeps.
// They all look into the plan, a picture of the ground around the player taken from straight above (../lawn.js), and add the same ragged noise to it.
import * as THREE from 'three';
import './weather.js';

const noise = THREE.ShaderLib.physical.uniforms.wearNoise.value;
export const lawn = { planGrown: { value: null }, planTone: { value: null }, planAt: { value: new THREE.Vector4(0, 0, 0, 0) }, turf: { value: null }, lawnNoise: { value: noise } }; // planAt: its left edge in x, its lower one in z, one divided by its width (0: there is none), and the height that counts as 0

export const GROWN = `
  uniform highp sampler2D planGrown; uniform sampler2D planTone, turf, lawnNoise; uniform vec4 planAt;
  // red: how much lawn is within some 25 cm, green: how much floor of a wood, blue: how far things grow over what lies there, alpha: its height
  vec4 planOf(vec2 p) { vec2 q = vec2(p.x - planAt.x, planAt.y - p.y) * planAt.z, e = abs(q - .5); return planAt.z > 0. && max(e.x, e.y) < .49 ? textureLod(planGrown, q, 0.) : vec4(0.); }
  vec3 toneOf(vec2 p) { vec4 c = textureLod(planTone, vec2(p.x - planAt.x, planAt.y - p.y) * planAt.z, 0.); vec3 r = c.a > .02 ? c.rgb / c.a : vec3(.3, .36, .22); return r * r; }
  float ragged(vec2 p) { return clamp((texture2D(lawnNoise, p / 3.1).b * .5 + texture2D(lawnNoise, p.yx / 7.7).g * .5 - .5) * 1.9 + .5, 0., 1.); }
  float grown(float much, vec4 plan, float rag) { return much - .5 + clamp(plan.b * 2. - 1., 0., 1.) * (rag - .4) * .85; } // above 0 something grows
  // What the painted picture says about a place: x lawn, y the floor of a wood; the rest is paved.
  vec2 kindOf(vec3 c, vec2 at) { float n = texture2D(lawnNoise, at / 4.3).b - .5, green = smoothstep(.38, .62, smoothstep(1., 1.3, c.g / c.r) + n * .55); return vec2(green, (1. - green) * smoothstep(1.7, 2.6, c.r / c.b)); }
  vec3 lawnTone(vec3 c, vec2 at) { // greener and drier places, darker ones where clover stands
    vec3 a = texture2D(lawnNoise, at / 41.).rgb, b = texture2D(lawnNoise, at.yx / 9.7).rgb; float lum = dot(c, vec3(.2, .7, .1));
    c = mix(vec3(lum), c, .74) * vec3(.90, .92, .74) * (.84 + .42 * a.g); c = mix(c, c * vec3(1.28, 1.08, .86), smoothstep(.5, .85, a.r) * .6); c = mix(c, c * vec3(.72, .86, .74), smoothstep(.56, .72, b.g)); return c * (.86 + .28 * b.b);
  }
  // Grass stands in tufts, a hand to a step wide: 0 a hollow between them, 1 the middle of one. Lighter up there, and the blades are longer.
  float tufts(vec2 p) { return smoothstep(.27, .73, texture2D(lawnNoise, p.yx / 1.37).b * .6 + texture2D(lawnNoise, p / .83).g * .4); }
  vec3 turfAt(vec2 at) { // two layers at odds with each other, mixed by patches, so that no tile shows
    float m = smoothstep(.42, .58, texture2D(lawnNoise, at / 5.3).r); return mix(texture2D(turf, at / 1.6).rgb, texture2D(turf, vec2(at.y * .8 - at.x * .6, at.x * .8 + at.y * .6) / 1.83 + .37).rgb, m) * mix(1.25, 2.45, tufts(at)) * (planAt.z > 0. ? mix(.8, 1., smoothstep(8., 34., distance(at, cameraPosition.xz))) : 1.); }`; // darker where blades stand on it and shade it;

// Lets grass and leaves creep over the edge of a flat surface. dirt: how much earth lies along the edge.
export function overgrown(material, dirt = 1) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (p, r) => {
    before.call(material, p, r); Object.assign(p.uniforms, lawn); p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${GROWN}`).replace('#include <alphahash_fragment>', `#include <alphahash_fragment>
      float covered = 0.; { vec3 at = cameraPosition + vFar; vec4 plan = planOf(at.xz);
        if (plan.r + plan.g > .004 && abs(at.y - planAt.w - plan.a) < .6) { // not on a bridge above the lawn or in a tunnel below it
          float rag = ragged(at.xz), near = plan.r + plan.g, open = clamp(plan.b * 2. - 1., 0., 1.); vec3 fine = texture2D(lawnNoise, at.xz / 1.3).rgb;
          float soil = smoothstep(.02, .5, near * (.5 + open) + (rag - .5) * .35 * open) * ${dirt.toFixed(2)}; vec3 earth = vec3(.135, .105, .07) * (.6 + .8 * fine.b);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(.55, .5, .42), earth, .55), soil * (.35 + .65 * open));
          float grass = smoothstep(-.03, .05, grown(plan.r, plan, rag) + (fine.b - .5) * .12), leaves = smoothstep(-.02, .04, grown(plan.g, plan, rag) + (fine.b - .5) * .3);
          diffuseColor.rgb = mix(diffuseColor.rgb, toneOf(at.xz) * turfAt(at.xz), grass); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .065, .038) * (.5 + fine.b + fine.g), leaves * (1. - grass)); covered = max(grass, leaves);
        } }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, covered));');
  };
  material.customProgramCacheKey = () => `overgrown${dirt}`; return material;
}
