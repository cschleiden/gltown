// What windows and cars mirror: the street around the player, taken as six small pictures, one side at a time while you walk.
// All six are taken from one place. Only when they are complete do they fade into what the glass shows, so that nothing in it jumps at speed.
import * as THREE from 'three';
import './daylight.js'; // the sky's share is settled first

const SIZE = 256;
const around = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
around.texture.isTexture = false; // three would copy it for each material and lose the picture
const from = new Float32Array(4); // where the pictures were taken, and whether there are any
export const mirrored = { streetView: { value: around.texture }, streetFrom: { value: from } };
export const MIRROR = `
  uniform samplerCube streetView; uniform vec4 streetFrom;
  vec3 inStreet(vec3 p, vec3 r, float blur, vec3 sky) { // the pictures hang on a ball around the place they were taken from
    vec3 d = p - streetFrom.xyz; float l = length(d), much = streetFrom.w * (1. - smoothstep(35., 75., l)); if (much <= 0.) return sky;
    float R = max(13., l + 5.), b = dot(d, r); return mix(sky, min(textureLod(streetView, d + r * (sqrt(b * b - dot(d, d) + R * R) - b), blur + 1.5 * min(1., mood.x)).rgb, mix(12., 1.1, min(1., mood.x))), much); // lamps are only a few points in these pictures: as bright as they are, they would show as white squares
  }`;
Object.assign(THREE.ShaderLib.physical.uniforms, mirrored);
THREE.ShaderChunk.normal_fragment_maps += '\n#ifdef PANES\nif (pane > .5) normal = nonPerturbedNormal;\n#endif'; // glass has no grain
THREE.ShaderChunk.lights_physical_pars_fragment += `\n#if defined(USE_FOG) && defined(USE_ENVMAP)${MIRROR}\n#endif`;
THREE.ShaderChunk.lights_fragment_maps += `
  #if defined(USE_FOG) && defined(USE_ENVMAP) && defined(STANDARD) && defined(RE_IndirectSpecular)
  if (material.roughness < .4) {
    vec3 at_ = cameraPosition + vFar, n = inverseTransformDirection(geometryNormal, viewMatrix); float more = 1. + 1.2 * step(material.roughness, .1);
    #ifdef PANES
    if (pane > .5) { n = normalize(wallN + .012 * (textureLod(wearNoise, (at_.xy + at_.z) / 9., 3.).rgb - .5)); more = 4.; } // two panes, never quite flat
    #endif
    radiance = mix(radiance, inStreet(at_, reflect(normalize(vFar), n), material.roughness * 7., radiance), 1. - smoothstep(.2, .4, material.roughness)) * more;
  }
  #endif`;

export const pictures = around;
export function mirror(renderer, scene) {
  const flat = () => Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType })), six = new THREE.CubeCamera(.3, 500, around), here = new THREE.Vector3(), was = new THREE.Vector3(1e9, 0, 0), done = new THREE.Vector3();
  let next = flat(), ready = flat(), n = 0, i = 0, fading = 0; // next: being taken from where `six` stands; ready: complete, taken from `done`
  six.coordinateSystem = renderer.coordinateSystem; six.updateCoordinateSystem();
  const stage = new THREE.Scene(), eye = new THREE.Camera(), copy = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { face: { value: null }, much: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D face; uniform float much; void main(){ gl_FragColor = vec4(texture2D(face, vUv).rgb, much); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy); quad.frustumCulled = false; stage.add(quad);
  const take = () => { renderer.setRenderTarget(next[i]); renderer.render(scene, six.children[i]); if (++i === 6) { i = 0; [next, ready] = [ready, next]; done.copy(six.position); fading = 24; } };
  const fade = (much) => {
    renderer.autoClear = false; copy.uniforms.much.value = much;
    for (let k = 0; k < 6; k++) { around.texture.generateMipmaps = k === 5; copy.uniforms.face.value = ready[k].texture; renderer.setRenderTarget(around, k); renderer.render(stage, eye); }
    renderer.autoClear = true; ['x', 'y', 'z'].forEach((a, k) => { from[k] += (done[a] - from[k]) * much; }); from[3] = 1;
  };
  return (me, busy, sparing, on_ = true) => { if (!on_) { from[3] = 0; was.x = 1e9; return; } // off in the settings
    // sparing: fewer pictures, while driving; busy: this frame has other costly work, so the next one takes the picture; me: the player, who is left out, since a mirror right beside them would show nothing else
    here.set(me.x, me.y + 2.1, me.z); const far = here.distanceTo(was), leap = far > 12, on = leap || (busy ? !++n : ++n % (far > .02 ? sparing ? 4 : 2 : 6) === 0); if (!on && !fading) return; was.copy(here);
    const { visible } = me.object, shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    if (on) { me.object.visible = false; if (leap) i = 0; if (!i) { six.position.copy(here); six.updateMatrixWorld(true); } renderer.shadowMap.autoUpdate = leap && shadows; do { take(); renderer.shadowMap.autoUpdate = false; } while (leap && i); me.object.visible = visible; }
    if (fading) { fade(leap ? 1 : .2); fading = leap ? 0 : fading - 1; }
    renderer.shadowMap.autoUpdate = shadows; renderer.setRenderTarget(null);
  };
}
