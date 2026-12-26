// The sky, the sun in it, the shadows it throws, and the haze in the air. The sky is a photograph (tools/pack_sky.py prints the numbers here).
import * as THREE from 'three';
import { SUN_AT } from './pieces.js';
import './materials/weather.js'; // its noise shapes the clouds' shadows

const PHOTO = { top: 4, below: 4, sunAt: .60046 }, BRIGHT = 1.25; // BRIGHT: how the photo's light is scaled to the city's
const HAZE = new THREE.Color(.50, .60, .70), GLOW = new THREE.Color(.95, .84, .66);
const vec = (c) => `vec3(${[c.r ?? c.x, c.g ?? c.y, c.b ?? c.z].map((v) => v.toFixed(4)).join(', ')})`, SUN = SUN_AT.clone().normalize();

// Haze thickens with distance, thins with height, and is warm toward the sun. It replaces three's own fog in every material.
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vFar;\n#endif', fog_vertex: '#ifdef USE_FOG\nvFar = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;\n#endif',
  fog_pars_fragment: '#ifdef USE_FOG\nuniform vec3 fogColor; varying vec3 vFar;\n#endif',
  fog_fragment: `#ifdef USE_FOG
    float farAway = length(vFar); vec3 toward = vFar / max(farAway, .001);
    float air = 1. - exp(-max(farAway - 40., 0.) * .00019 * exp(-max(vFar.y, 0.) * .004));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, ${vec(GLOW)}, pow(max(dot(toward, ${vec(SUN)}), 0.), 5.)), air);
  #endif` });

// One sun with two shadow maps: a sharp one around the player, and beyond its edge a wide one that is drawn only now and then.
{
  const all = THREE.ShaderChunk.lights_fragment_begin, from = all.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), to = all.indexOf('#endif', all.indexOf('#pragma unroll_loop_end', from)) + 6;
  if (from < 0) throw new Error('three has changed its light code'); // the vendored version has it
  THREE.ShaderChunk.lights_fragment_begin = all.slice(0, from) + `#if (NUM_DIR_LIGHTS > 0) && defined(RE_Direct)
    getDirectionalLightInfo(directionalLights[0], directLight);
    #if defined(STANDARD) && defined(USE_FOG)
    directLight.color *= underClouds(cameraPosition + vFar);
    #endif
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (directLight.visible && receiveShadow) {
      DirectionalLightShadow w = directionalLightShadows[0]; float lit = getShadow(directionalShadowMap[0], w.shadowMapSize, w.shadowIntensity, w.shadowBias, w.shadowRadius, vDirectionalShadowCoord[0]);
      #if NUM_DIR_LIGHT_SHADOWS > 1
      vec2 edge = abs(vDirectionalShadowCoord[0].xy - .5) * 2.; float out_ = smoothstep(.86, .98, max(edge.x, edge.y));
      if (out_ > 0.) { w = directionalLightShadows[1]; lit = mix(lit, getShadow(directionalShadowMap[1], w.shadowMapSize, w.shadowIntensity, w.shadowBias, w.shadowRadius, vDirectionalShadowCoord[1]), out_); }
      #endif
      directLight.color *= lit;
    }
    #endif
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #endif` + all.slice(to);
}

// Clouds drift over the city and take most of the sun from what lies under them.
const drift = new Float32Array([.4, .48]), WIND = [.0062, .0024]; // where the clouds are now, and metres a second as shares of their 1,000 m pattern
THREE.ShaderLib.physical.uniforms.drift = { value: drift };
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #ifdef USE_FOG
  uniform vec2 drift;
  float underClouds(vec3 p) {
    vec2 q = (p.xz - ${vec(SUN)}.xz / ${SUN.y.toFixed(4)} * p.y) / 1000. - drift; float c = texture2D(wearNoise, q).r * .8 + texture2D(wearNoise, q * 3.7 - drift).g * .2;
    return 1. - .72 * smoothstep(.54, .68, c);
  }
  #endif`;

export function sky(renderer, scene, photo, few) {
  const map = new THREE.Texture(photo); Object.assign(map, { flipY: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
  const turn = PHOTO.sunAt - Math.atan2(SUN.z, SUN.x) / (2 * Math.PI);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: map }, disc: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float disc;
      void main(){
        vec3 v = normalize(d); float s = max(dot(v, ${vec(SUN)}), 0.), up = degrees(asin(clamp(v.y, -1., 1.)));
        vec3 c = texture2D(map, vec2(atan(v.z, v.x) / 6.2831853 + ${turn.toFixed(6)}, clamp((up + ${PHOTO.below.toFixed(1)}) / ${(90 + PHOTO.below).toFixed(1)}, .002, .998))).rgb; // the picture was turned over when it was loaded
        c = c * c * ${(PHOTO.top * BRIGHT).toFixed(3)};
        c = mix(mix(${vec(HAZE)}, ${vec(GLOW)}, pow(s, 5.)), c, smoothstep(-1., 7., up)); // the horizon melts into the haze
        c += disc * vec3(1., .86, .62) * (pow(s, 900.) * 1.2 + 26. * smoothstep(.99988, .99996, s));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -1;
  const lit = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping; lit.add(dome);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a89c86' })); floor.position.y = -60; lit.add(floor);
  renderer.toneMapping = THREE.NoToneMapping; dome.material.uniforms.disc.value = 0; scene.environment = pm.fromScene(lit, .01, 1, 9000).texture; dome.material.uniforms.disc.value = 1; renderer.toneMapping = was;
  scene.add(dome); scene.fog = new THREE.Fog(HAZE);

  const light = (size, span, far, normalBias) => { const l = new THREE.DirectionalLight(new THREE.Color(1, .83, .6), 6.2); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far }); l.shadow.bias = -.0004; l.shadow.normalBias = normalBias; scene.add(l, l.target);
    const map = l.shadow.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false }), depth = map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); // as three makes it, but the colour that nobody looks at takes one byte, not four
    Object.assign(depth, { format: THREE.DepthFormat, compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); l.shadow.camera.updateProjectionMatrix(); renderer.setRenderTarget(map); renderer.clear(); renderer.setRenderTarget(null); return l; }; // cleared, since the street's mirror is drawn before the first shadows
  const SPAN = 85, size = few ? 1024 : 4096, near = light(size, SPAN, 420, .06), wide = few ? null : light(4096, 620, 2400, .5), last = new THREE.Vector3(1e9, 0, 0);
  if (!few) near.shadow.bias = -.00012; // 5 cm, so that ledges and sills throw a shadow
  if (wide) { wide.shadow.autoUpdate = false; wide.shadow.bias = -.0006; }
  // The map moves by whole points only, as the sun sees it, or the edges of all shadows would tremble while you move.
  const right = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), up = SUN.clone().cross(right), at = new THREE.Vector3();
  const put = (l, span, size, x, y, z, high) => { const g = span * 2 / size, whole = (a) => { const v = at.dot(a); at.addScaledVector(a, Math.round(v / g) * g - v); }; at.set(x, y, z); whole(right); whole(up); at.addScaledVector(SUN, Math.round(at.dot(SUN) / 8) * 8 - at.dot(SUN)); l.target.position.copy(at); l.position.copy(at).addScaledVector(SUN, high); };
  return {
    move(p, me, yaw, dt) {
      WIND.forEach((w, i) => { drift[i] += w * dt; });
      dome.position.copy(p);
      put(near, SPAN, size, me.x + Math.sin(yaw) * 45, me.y, me.z + Math.cos(yaw) * 45, SUN_AT.length()); // the shadows lie mostly ahead
      if (wide && Math.hypot(me.x - last.x, me.z - last.z) > 80) { last.set(me.x, 0, me.z); put(wide, 620, 4096, me.x, me.y, me.z, 1200); wide.shadow.needsUpdate = true; }
    },
  };
}
