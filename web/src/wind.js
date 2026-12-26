// The wind: gusts that cross the city as waves. Trees, hedges, flowers, grass and loose leaves all ask here how strong it is where they stand, so they move together.
import * as THREE from 'three';

const l = Math.hypot(.93, .37); export const WAY = [.93 / l, .37 / l], SPEED = 8.5; // where it blows to, x and z, and how fast its gusts and the clouds travel, m/s
export const air = { value: 0 }; // its clock, seconds
export const blow = (dt) => { air.value += dt; };
export const gust = (x, z, t = air.value) => { const a = x * WAY[0] + z * WAY[1] - t * SPEED, b = z * WAY[0] - x * WAY[1]; return (.5 + .5 * Math.sin(a * .062 + 1.4 * Math.sin(b * .045 + t * .11))) * (.62 + .38 * Math.sin(a * .023 + 1.7)); }; // 0 calm, 1 the strongest

const n = (v) => v.toFixed(4);
export const GUST = `
  uniform float air; const vec2 WAY = vec2(${WAY.map(n)});
  float gustAt(vec2 p) { float a = dot(p, WAY) - air * ${n(SPEED)}, b = p.y * WAY.x - p.x * WAY.y; return (.5 + .5 * sin(a * .062 + 1.4 * sin(b * .045 + air * .11))) * (.62 + .38 * sin(a * .023 + 1.7)); }`;
// How a tree gives way, for a point p of it and its place m: all of it leans, most at the top, and every branch swings on its own. The answer is in the tree's own measures.
export const SWAY = `${GUST}
  vec3 within(mat4 m, vec3 v) { return vec3(dot(m[0].xyz, v) / dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, v) / dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, v) / dot(m[2].xyz, m[2].xyz)); }
  vec3 leaning(float h, vec2 at, float g) { float own = dot(at, vec2(1.7, 2.3)); h *= min(h, 14.) * .0011; vec2 v = WAY * g * (.8 + .3 * sin(air * 1.5 + own)) + vec2(-WAY.y, WAY.x) * (.1 + .25 * g) * sin(air * 1.1 + own); return vec3(v.x, 0., v.y) * h; }
  vec3 swayed(vec3 p, mat4 m) {
    vec2 at = m[3].xz; float g = gustAt(at), out_ = min(length(p.xz) * length(m[0].xyz) * .024, .13) * (.25 + g), q = dot(p, vec3(.55, .4, .5)) + dot(at, vec2(1.7, 2.3));
    return p + within(m, leaning(max(0., p.y) * length(m[1].xyz), at, g) + out_ * vec3(sin(air * 1.9 + q), .6 * sin(air * 2.3 + q * 1.3), cos(air * 1.7 + q)));
  }`;
// A material whose instances are trees.
export const sways = (m) => { m.onBeforeCompile = (s) => { s.uniforms.air = air; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SWAY}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  transformed = swayed(transformed, instanceMatrix);\n#endif'); }; return m; };
export const shadeOf = (m) => sways(new THREE.MeshDepthMaterial({ map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest, side: m.side })); // what throws its shadow moves with it
