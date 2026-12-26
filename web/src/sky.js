// The sky, the sun in it, the shadows it throws, and the haze in the air. The sky is a photograph (tools/pack_sky.py prints the numbers here).
import * as THREE from 'three';
import { blow, WAY, SPEED } from './wind.js';
import { SUN_AT } from './pieces.js';
import './materials/depth.js';
import { LAMPS, TIMES } from './night.js';
import './materials/weather.js'; // its noise shapes the clouds' shadows

const PHOTO = { top: 4, below: 4, sunAt: .60046, sunUp: 43.07 }, BRIGHT = 1.15; // BRIGHT: how the photo's light is scaled to the city's
const vec = (c) => `vec3(${[c.r ?? c.x, c.g ?? c.y, c.b ?? c.z].map((v) => v.toFixed(4)).join(', ')})`, SUN = SUN_AT.clone().normalize();
const LIFT = Math.log(PHOTO.sunUp / 90) / Math.log(Math.asin(SUN.y) * 2 / Math.PI); // the photo was taken earlier in the day: it is pressed down until its sun stands where ours does, which also makes the clouds look farther away

// Haze thickens with distance, thins with height, and is warm toward the sun. It replaces three's own fog in every material.
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vFar;\n#endif', fog_vertex: '#ifdef USE_FOG\nvFar = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif',
  fog_pars_fragment: '#ifdef USE_FOG\nuniform vec3 fogColor, fogGlow; varying vec3 vFar;\n#endif',
  fog_fragment: `#ifdef USE_FOG
    float farAway = length(vFar); vec3 toward = vFar / max(farAway, .001);
    float air = 1. - exp(-max(farAway - 25., 0.) * .00075 * exp(-max(vFar.y, 0.) * .006));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, fogGlow, pow(max(dot(toward, ${vec(SUN)}), 0.), 4.)), air);
  #endif` });

// One sun with two shadow maps: a sharp one around the player, and beyond its edge a wide one that is drawn only now and then.
{
  const all = THREE.ShaderChunk.lights_fragment_begin, from = all.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), to = all.indexOf('#endif', all.indexOf('#pragma unroll_loop_end', from)) + 6;
  if (from < 0) throw new Error('three has changed its light code'); // the vendored version has it
  THREE.ShaderChunk.lights_fragment_begin = all.slice(0, from) + `#if (NUM_DIR_LIGHTS > 0) && defined(RE_Direct)
    getDirectionalLightInfo(directionalLights[0], directLight);
    #if defined(STANDARD) && defined(USE_FOG)
    float sunlit_ = underClouds(cameraPosition + vFar); directLight.color *= sunlit_ * deepSun;
    #endif
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (directLight.visible && receiveShadow) {
      DirectionalLightShadow w = directionalLightShadows[0]; float lit = SHADE_NEAR(directionalShadowMap[0], w.shadowMapSize, w.shadowIntensity, w.shadowBias, w.shadowRadius, vDirectionalShadowCoord[0]);
      #if NUM_DIR_LIGHT_SHADOWS > 1
      vec2 edge = abs(vDirectionalShadowCoord[0].xy - .5) * 2.; float out_ = smoothstep(.86, .98, max(edge.x, edge.y));
      if (out_ > 0.) { w = directionalLightShadows[1]; lit = mix(lit, SHADE_FAR(directionalShadowMap[1], w.shadowMapSize, w.shadowIntensity, w.shadowBias, w.shadowRadius, vDirectionalShadowCoord[1]), out_); }
      #endif
      directLight.color *= lit;
    }
    #endif
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);${LAMPS}
    #ifdef LEAFY
    { float behind = max(0., .35 - .65 * dot(geometryNormal, directLight.direction)), against = pow(max(0., dot(-geometryViewDir, directLight.direction)), 4.); // sunlight comes through a leaf and leaves it yellower, most when you look toward the sun
      reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(1.02, 1.05, .4) * RECIPROCAL_PI * behind * (.4 + 1.1 * against) * smoothstep(.1, .85, vColor.g); }
    #endif
  #endif` + all.slice(to);
  THREE.ShaderChunk.lights_fragment_end += '\n#if (NUM_DIR_LIGHTS > 0) && defined(RE_Direct) && defined(STANDARD) && defined(USE_FOG)\nreflectedLight.indirectDiffuse *= .68 + .32 * sunlit_;\n#endif'; // what lies around a place under a cloud is less bright, too
}

// How a shadow's edge looks. Phones: the same everywhere. Otherwise it is crisp where the thing that throws it stands and softens with the distance from it,
// because the sun is a disc and not a point: first a look for what is in the way and how far off, then a patch of the map as wide as the sun seems from there.
const DEEP = 419, SPAN = 85, WIDE = 620, FLAT = .6, DISC = .022; // depth of the near map, m; half the width of both maps, m; their height as a share of it, since a low sun sees the ground at a slant; how fast an edge softens, m for each m
const turning = new Float32Array(1); THREE.ShaderLib.physical.uniforms.turning = { value: turning }; // another pattern in every frame, which the blend of frames (finish.js) smooths out
function softShadows(few) {
  const C = THREE.ShaderChunk, pars = C.shadowmap_pars_fragment;
  if (few) { C.shadowmap_pars_fragment = pars + '\n#define SHADE_NEAR getShadow\n#define SHADE_FAR getShadow'; return; }
  const was = 'uniform sampler2DShadow directionalShadowMap'; if (!pars.includes(was)) throw new Error('three has changed its shadows');
  C.shadowmap_pars_fragment = pars.replace(was, 'uniform sampler2D directionalShadowMap') + `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform float turning[1];
  float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + turning[0] * 5.588238, vec2(.06711056, .00583715)))); }
  vec2 spot(int i, float n, float turn) { float a = float(i) * 2.39996 + turn; return vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / n); }
  float four(sampler2D map, vec2 size, vec2 uv, float z) { // four points of the map, weighed by how near they are
    vec2 p = uv * size - .5, f = fract(p); ivec2 i = ivec2(floor(p)); vec4 d = vec4(texelFetch(map, i, 0).r, texelFetch(map, i + ivec2(1, 0), 0).r, texelFetch(map, i + ivec2(0, 1), 0).r, texelFetch(map, i + ivec2(1, 1), 0).r), s = step(vec4(z), d);
    return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y);
  }
  float SHADE_NEAR(sampler2D map, vec2 size, float strong, float bias, float radius, vec4 c) {
    vec3 p = c.xyz / c.w; p.z += bias; if (p.x < .004 || p.x > .996 || p.y < .004 || p.y > .996 || p.z > 1.) return 1.;
    float turn = dither() * 6.2831853;
    #ifdef STANDARD
    if (mood.x > 0.) { float lit = 0.; for (int i = 0; i < 2; i++) lit += four(map, size, p.xy + spot(i, 2., turn) * 1.5 / size, p.z); return lit * .5; } // dusk and moon throw faint shadows, a simple edge is enough
    #endif
    float found = 0., n = 0., seek = 14. * ${DISC} / ${(SPAN * 2).toFixed(1)};
    for (int i = 0; i < 7; i++) { float d = textureLod(map, p.xy + spot(i, 7., turn) * seek * vec2(1., ${(1 / FLAT).toFixed(3)}), 0.).r; if (d < p.z - .00006) { found += d; n++; } }
    if (n < .5) return 1.;
    vec2 tall = vec2(1., ${(1 / FLAT).toFixed(3)}); float edge = clamp((p.z - found / n) * ${DEEP.toFixed(1)} * ${DISC}, .035, .5) / ${(SPAN * 2).toFixed(1)}, lit = 0.; if (n > 6.5 && edge < seek * .3) return 0.;
    for (int i = 0; i < 6; i++) { vec2 o = spot(i, 6., turn) * edge; lit += four(map, size, p.xy + o * tall, p.z - length(o) * ${(SPAN * 2 / DEEP).toFixed(4)} * .8); }
    return lit / 6.;
  }
  float SHADE_FAR(sampler2D map, vec2 size, float strong, float bias, float radius, vec4 c) {
    vec3 p = c.xyz / c.w; p.z += bias; if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.;
    float turn = dither() * 6.2831853, lit = 0.; for (int i = 0; i < 3; i++) lit += four(map, size, p.xy + spot(i, 3., turn) * 1.2 / size, p.z); return lit / 3.;
  }
  #endif`;
}

// Clouds drift over the city and take most of the sun from what lies under them.
const drift = new Float32Array([800, 350]); // how far they have come, m; the first one reaches the market square about 16 s after the start
THREE.ShaderLib.physical.uniforms.drift = { value: drift };
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #ifdef USE_FOG
  uniform vec2 drift;
  float underClouds(vec3 p) {
    vec2 q = mat2(.94, .34, -.34, .94) * (p.xz - ${vec(SUN)}.xz / ${SUN.y.toFixed(4)} * p.y - drift) / 850.; // small fair-weather clouds about 80 m wide, denser in some places; smaller copies of the picture give soft edges
    float c = textureLod(wearNoise, q, 2.).g * .75 + textureLod(wearNoise, q * .37 + vec2(.3, .1), 2.).r * .35;
    return 1. - .92 * smoothstep(.56, .66, c);
  }
  #endif`;

export function sky(renderer, scene, photo, few, sharp) { // sharp: points of a shadow map along one side
  softShadows(few);
  const map = new THREE.Texture(photo); Object.assign(map, { flipY: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
  const turn = PHOTO.sunAt - Math.atan2(SUN.z, SUN.x) / (2 * Math.PI);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: map }, disc: { value: 1 }, haze: { value: new THREE.Vector3(...TIMES.day.haze) }, glow: { value: new THREE.Vector3(...TIMES.day.glow) }, late: { value: new THREE.Vector2() }, now: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float disc, now; uniform vec3 haze, glow; uniform vec2 late; // late: how much of the day is gone, and of the evening
      vec3 pictured(vec2 p) { // the photograph; its left and right edges differ a little, which showed as a cut through the clouds: both sides meet in the middle
        p.x = fract(p.x); vec3 c = texture2D(map, p).rgb; float near = min(p.x, 1. - p.x); if (near < .02) c -= (texture2D(map, vec2(.0002, p.y)).rgb - texture2D(map, vec2(.9998, p.y)).rgb) * .5 * (p.x < .5 ? 1. : -1.) * smoothstep(.02, 0., near); return c; }
      float dice(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){
        vec3 v = normalize(d); float s = max(dot(v, ${vec(SUN)}), 0.), up = degrees(asin(clamp(v.y, -1., 1.))), lifted = up > 0. ? 90. * pow(up / 90., ${LIFT.toFixed(4)}) : up;
        vec3 photo = pictured(vec2(atan(v.z, v.x) / 6.2831853 + ${turn.toFixed(6)}, clamp((lifted + ${PHOTO.below.toFixed(1)}) / ${(90 + PHOTO.below).toFixed(1)}, .002, .998))), c = photo; // the picture was turned over when it was loaded
        c = c * c * ${(PHOTO.top * BRIGHT).toFixed(3)}; float cloud = smoothstep(.55, 1.05, c.r / max(c.b, .001)); // clouds are white in the photo, the sky is not
        c *= mix(vec3(1.02, 1.06, 1.14), mix(vec3(1.06, .97, .9), vec3(1.5, 1.1, .7), s * s), cloud); // the evening sun colours them, most on its own side
        if (late.x > 0.) { // after sunset: the photograph gives only the shape of the clouds
          float white = dot(photo, vec3(.33)), high = clamp(up / 90., 0., 1.), side = dot(normalize(v.xz + 1e-5), normalize(${vec(SUN)}.xz)) * .5 + .5; float veil = cloud * smoothstep(.35, .85, white);
          vec3 blue = mix(vec3(.17, .24, .46), vec3(.045, .085, .24), smoothstep(0., .75, high)), warm = mix(vec3(1.15, .46, .16), vec3(.62, .30, .34), smoothstep(.0, .16, high));
          vec3 dusk = mix(blue, warm, pow(side, 3.) * exp(-high * 6.5)) + vec3(.16, .07, .12) * exp(-high * 8.) * (1. - side); dusk = mix(dusk, mix(vec3(.07, .085, .16), vec3(1.05, .38, .22), pow(side, 2.5) * exp(-high * 3.2)), veil * .75);
          vec3 night = mix(vec3(.050, .058, .098), vec3(.006, .013, .042), smoothstep(0., .5, high)); night = mix(night, vec3(.036, .044, .074) * (.6 + 1.6 * pow(s, 6.)), veil * .8);
          vec3 q = v * 210., cell = floor(q); float star = step(.9965, dice(cell)) * smoothstep(.42, .05, length(fract(q) - .5)) * (.3 + 1.5 * dice(cell + 7.)) * (1. - veil) * smoothstep(4., 25., up);
          c = mix(dusk, night, late.y) + disc * star * now * vec3(.8, .9, 1.);
        }
        c = mix(mix(haze, glow, pow(s, 4.)), c, smoothstep(-1., 9., up)); // the horizon melts into the haze
        if (late.x < .5) c += disc * vec3(1., .8, .5) * (pow(s, 900.) * 1.2 + 26. * smoothstep(.99988, .99996, s));
        else if (late.y > .5) { vec3 a = normalize(cross(vec3(0., 1., 0.), ${vec(SUN)})), o = (v - ${vec(SUN)}) / .0075; vec2 m = vec2(dot(o, a), dot(o, cross(${vec(SUN)}, a))); float spots = .72 + .28 * sin(m.x * 5.1 + 1.) * sin(m.y * 4.3 + m.x * 2.); // the moon, a little larger than life
          c += disc * vec3(.75, .86, 1.) * (pow(s, 1500.) * .16 + pow(s, 60.) * .022 + 2.3 * spots * smoothstep(1., .93, length(m)) * step(0., dot(v, ${vec(SUN)}))); }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -1;
  const lit = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping; lit.add(dome);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a89c86' })); floor.position.y = -60; lit.add(floor);
  const soil = new THREE.Color('#a89c86'); let around = null;
  const surround = () => { renderer.toneMapping = THREE.NoToneMapping; dome.material.uniforms.disc.value = 0; const home = dome.parent, at = dome.position.clone(), to = renderer.getRenderTarget(); dome.position.set(0, 0, 0); lit.add(dome); const made = pm.fromScene(lit, .01, 1, 9000); if (home) home.add(dome); dome.position.copy(at); scene.environment = made.texture; around?.dispose(); around = made; dome.material.uniforms.disc.value = 1; renderer.toneMapping = was; renderer.setRenderTarget(to); };
  surround(); scene.add(dome); scene.fog = new THREE.Fog(new THREE.Color(...TIMES.day.haze));

  const light = (size, span, far, normalBias) => { const l = new THREE.DirectionalLight(new THREE.Color(1, .85, .67), 8.8); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -span, right: span, top: span * FLAT, bottom: -span * FLAT, near: 1, far }); l.shadow.bias = -.0004; l.shadow.normalBias = normalBias; scene.add(l, l.target);
    shadowed(l, size); return l; };
  function shadowed(l, size) { const map = l.shadow.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false }), depth = map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); // as three makes it, but the colour that nobody looks at takes one byte, not four
    Object.assign(depth, { format: THREE.DepthFormat, compareFunction: few ? THREE.LessEqualCompare : null, minFilter: few ? THREE.LinearFilter : THREE.NearestFilter, magFilter: few ? THREE.LinearFilter : THREE.NearestFilter }); l.shadow.camera.updateProjectionMatrix(); renderer.setRenderTarget(map); renderer.clear(); renderer.setRenderTarget(null); } // cleared, since the street's mirror is drawn before the first shadows
  let size = sharp; const near = light(size, SPAN, 420, .06), wide = few ? null : light(size, WIDE, 2400, .5), last = new THREE.Vector3(1e9, 0, 0);
  const firm = () => { if (!few) near.shadow.bias = -.00012 * 4096 / size; if (wide) wide.shadow.bias = -.0006 * Math.sqrt(4096 / size); }; firm(); // 5 cm, so that ledges and sills throw a shadow; coarser maps need more
  if (wide) { wide.shadow.autoUpdate = false; }
  // The map moves by whole points only, as the sun sees it, or the edges of all shadows would tremble while you move.
  const right = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), up = SUN.clone().cross(right), at = new THREE.Vector3();
  const put = (l, span, size, x, y, z, high) => { const whole = (a, g) => { const v = at.dot(a); at.addScaledVector(a, Math.round(v / g) * g - v); }; at.set(x, y, z); whole(right, span * 2 / size); whole(up, span * FLAT * 2 / size); at.addScaledVector(SUN, Math.round(at.dot(SUN) / 8) * 8 - at.dot(SUN)); l.target.position.copy(at); l.position.copy(at).addScaledVector(SUN, high); };
  return {
    sharpen(to) { if (to === size) return; size = to; for (const l of [near, wide]) if (l) { const { map } = l.shadow; l.shadow.mapSize.set(size, size); shadowed(l, size); map.depthTexture.dispose(); map.dispose(); } firm(); last.set(1e9, 0, 0); }, // other shadow maps, while the game runs
    dress(t) { // another time of day, one of TIMES
      const u = dome.material.uniforms; u.haze.value.set(...t.haze); u.glow.value.set(...t.glow); u.late.value.set(t.lamps ? 1 : 0, t.name === 'Night' ? 1 : 0); u.now.value = t.stars; scene.fog.color.setRGB(...t.haze); floor.material.color.copy(soil).multiplyScalar(t.bounce);
      for (const l of [near, wide]) if (l) { l.color.setRGB(t.sun[0], t.sun[1], t.sun[2]); l.intensity = t.sun[3]; } surround();
    },
    move(p, me, yaw, dt) { // true when the wide map is drawn with this frame
      blow(dt); WAY.forEach((w, i) => { drift[i] += w * SPEED * dt; });
      turning[0] = (turning[0] + 1) % 32; dome.position.copy(p);
      put(near, SPAN, size, me.x + Math.sin(yaw) * 45, me.y, me.z + Math.cos(yaw) * 45, SUN_AT.length()); // the shadows lie mostly ahead
      const again = !!wide && Math.hypot(me.x - last.x, me.z - last.z) > 80; if (again) { last.set(me.x, 0, me.z); put(wide, WIDE, size, me.x, me.y, me.z, 1200); wide.shadow.needsUpdate = true; } return again;
    },
  };
}
