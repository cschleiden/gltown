// How streets and sidewalks wear: not in even blotches, but where something wears them. Tyres polish two tracks along each lane, dirt and small leaves gather at the kerb,
// moss grows in the joints there and under trees, and each stretch of street has asphalt of its own age. ../roadplan.js says what each spot lies next to.
import * as THREE from 'three';
import './weather.js';

export const road = { roadPlan: { value: null }, roadAt: { value: new THREE.Vector4() }, lawnNoise: { value: THREE.ShaderLib.physical.uniforms.wearNoise.value } }; // roadAt: its left edge in x, its lower one in z, one divided by its width, and whether there is one

// ROAD: 1 asphalt, 2 what one walks on, 3 the row of stones along the kerb, 4 the kerb, 5 paint
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #if defined(ROAD) && defined(USE_FOG)
  uniform sampler2D roadPlan; uniform vec4 roadAt; vec4 beside_ = vec4(0.); float dirt_ = 0., joint_ = 0.; // how much dirt lies here, and whether this is a joint between stones
  // red: 1 at a kerb, 0 two metres off; green: under a crown; blue: where tyres run; alpha: the age of the asphalt, 0 where none is known
  vec4 roadOf(vec2 p) { vec2 q = vec2(p.x - roadAt.x, roadAt.y - p.y) * roadAt.z; if (roadAt.w < .5 || max(abs(q.x - .5), abs(q.y - .5)) > .495) return vec4(0.); return texture2D(roadPlan, q) * (1. - smoothstep(78., 100., length(p - cameraPosition.xz))); }
  // Single dry leaves, a hand's breadth apart at most. much: the share of places that hold one.
  vec4 leaves_(vec2 p, float much) {
    vec4 c = vec4(0.); if (much < .004) return c; for (float k = 0.; k < 2.; k++) { vec2 q = p / .13 + k * 17.37, i = floor(q); vec3 r = fract(sin(vec3(dot(i, vec2(12.99, 78.23)), dot(i, vec2(39.35, 11.14)), dot(i, vec2(73.16, 52.24)))) * 43758.55); if (r.x > much) continue;
      vec2 d = fract(q) - .5 - (r.yz - .5) * .4; float t = r.y * 6.28, x = d.x * cos(t) + d.y * sin(t), y = d.y * cos(t) - d.x * sin(t), in_ = 1. - abs(y) / (.05 + .10 * r.z) - x * x * 11.; if (in_ > 0.) c = vec4(mix(vec3(.20, .115, .045), vec3(.34, .25, .10), r.z) * (.7 + .5 * step(0., y)), min(1., in_ * 5.)); }
    return c;
  }
  vec3 trodden(vec3 c, vec3 p) {
    vec4 w = beside_ = roadOf(p.xz); vec3 a = texture2D(wearNoise, p.xz / 43.).rgb, f = texture2D(wearNoise, p.xz / 5.7 + .21).rgb, g = texture2D(wearNoise, p.xz / 1.1).rgb;
    float off = (1. - w.r) * 2., near = step(.004, w.r);
    #if ROAD == 1
      float age = w.a > .04 ? (w.a - .08) / .92 : .5; c *= mix(vec3(.80, .81, .84), vec3(1.16, 1.15, 1.12), age); // new asphalt is nearly black, old asphalt pale
      c *= .92 + .16 * mix(a.r, f.r, .3); c *= .96 + .08 * g.b;
      c *= 1. + w.b * mix(.05, .18, age) * (.6 + .8 * f.b); // polished down to the stones
      float rim = near * (1. - smoothstep(.25 + .35 * f.g, .5 + 1.1 * f.g, off)); dirt_ = rim * (.2 + .8 * smoothstep(.36, .68, g.g * .7 + f.b * .3 + .12 * rim));
      c = mix(c, vec3(.118, .107, .088) * (.55 + .9 * g.b), dirt_ * .52);
      c = mix(c, vec3(.10, .092, .07), w.g * smoothstep(.5, .75, f.r) * .3);
    #elif ROAD == 2
      c *= .86 + .26 * mix(a.r, f.r, .35); float back = near * (1. - smoothstep(.05, .3 + .3 * f.g, off)); dirt_ = max(back * .6, w.g * smoothstep(.35, .7, f.r * .6 + g.g * .4));
      c = mix(c, c * vec3(.58, .56, .48), dirt_ * .8); c = mix(c, c * vec3(.72, .70, .66), smoothstep(.62, .86, f.g) * .4);
      c = mix(c, vec3(.055, .075, .028), joint_ * smoothstep(.45, .7, max(w.g, back * .8) * .6 + f.b * .5) * .8); // moss, only in the joints
    #elif ROAD == 3
      dirt_ = .12 + .5 * smoothstep(.36, .7, f.g * .6 + g.g * .4); c = mix(c * (1. + .3 * a.r), vec3(.12, .105, .08) * (.6 + .8 * g.b), dirt_ * .75);
    #elif ROAD == 4
      c *= .84 + .3 * mix(a.r, f.b, .5); c = mix(c, c * vec3(.55, .55, .47), smoothstep(.45, .75, f.g * .7 + w.g * .5) * .6);
    #elif ROAD == 5
      float gone = smoothstep(.34, .72, g.g * .45 + f.r * .35 + w.b * .32); c = mix(c * (.84 + .1 * g.b), vec3(.17, .17, .172), gone * .8);
    #endif
    #if ROAD < 4
      float far_ = length(vFar), at_ = smoothstep(26., 12., far_); if (at_ > 0.) { float heap = near * exp(-off * 2.6) * smoothstep(.3, .75, f.r); vec4 l = leaves_(p.xz, heap * (.26 + .6 * w.g) + w.g * .07); c = mix(c, l.rgb, l.a * at_); }
    #endif
    return c;
  }
  #endif`;
THREE.ShaderChunk.alphahash_fragment += `
  #if defined(ROAD) && defined(USE_FOG) && defined(STANDARD)
  #if ROAD == 2 && defined(DEEP)
  joint_ = 1. - smoothstep(.35, .75, texture2D(roughnessMap, vMapUv).r);
  #endif
  #if ROAD == 1 && defined(GRAIN)
  { vec3 grey = vec3(.3, .6, .1); float wide = dot(textureLod(map, vMapUv, 6.).rgb, grey) * dot(textureLod(map, grainUv, 6.).rgb, grey) / (.305 * .305); diffuseColor.rgb /= mix(1., clamp(wide, .5, 1.8), .8 * smoothstep(60., 25., length(vFar))); } // the scan's own blotches, a step wide, would show on every street: only its stones stay
  #endif
  diffuseColor.rgb = trodden(diffuseColor.rgb, cameraPosition + vFar);
  #endif`;
THREE.ShaderChunk.emissivemap_fragment += `
  #if defined(ROAD) && defined(USE_FOG) && defined(STANDARD)
  { vec2 p = (cameraPosition + vFar).xz; float sheen = texture2D(wearNoise, p / 9.3).r;
    #if ROAD == 1
    roughnessFactor *= mix(.80, .98, sheen) * (1. - .16 * beside_.b); roughnessFactor = mix(roughnessFactor, 1., dirt_);
    #elif ROAD == 5
    roughnessFactor = .75;
    #else
    roughnessFactor = max(roughnessFactor * mix(.9, 1.05, sheen), .76); roughnessFactor = mix(roughnessFactor, 1., dirt_);
    #endif
  }
  #endif`;

const KINDS = { asphalt: 1, paving: 2, gutter: 3, kerb: 4, line: 5 };
export function onRoad(material, kind) {
  const before = material.onBeforeCompile; material.defines = { ...material.defines, ROAD: KINDS[kind] };
  material.onBeforeCompile = (p, r) => { before.call(material, p, r); p.uniforms.roadPlan = road.roadPlan; p.uniforms.roadAt = road.roadAt; }; return material;
}
