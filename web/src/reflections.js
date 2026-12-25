// What windows and cars mirror: the street around the player, taken as six small pictures, one side at a time while you walk.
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
    float R = max(13., l + 5.), b = dot(d, r); return mix(sky, min(textureLod(streetView, d + r * (sqrt(b * b - dot(d, d) + R * R) - b), blur).rgb, 12.), much);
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
  const face = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType }), six = new THREE.CubeCamera(.3, 500, around), ORDER = [0, 4, 1, 5, 0, 4, 1, 5, 2, 3], was = new THREE.Vector3(1e9, 0, 0);
  six.coordinateSystem = renderer.coordinateSystem; six.updateCoordinateSystem();
  const stage = new THREE.Scene(), eye = new THREE.Camera(), copy = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { face: { value: null }, much: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D face; uniform float much; void main(){ gl_FragColor = vec4(texture2D(face, vUv).rgb, much); }' });
  copy.uniforms.face.value = face.texture; const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy); quad.frustumCulled = false; stage.add(quad);
  let n = 0, turn = 0;
  const side = (i, much) => { renderer.setRenderTarget(face); renderer.render(scene, six.children[i]); copy.uniforms.much.value = much; renderer.autoClear = false; renderer.setRenderTarget(around, i); renderer.render(stage, eye); renderer.autoClear = true; };
  return (me) => { // me: the player, who is left out, since a mirror right beside them would show nothing else
    const p = six.position.set(me.x, me.y + 2.1, me.z), far = p.distanceTo(was), leap = far > 12; if (!leap && ++n % (far > .02 ? 2 : 6)) return; was.copy(p);
    const { visible } = me.object, shadows = renderer.shadowMap.autoUpdate; me.object.visible = false; renderer.shadowMap.autoUpdate = false; six.updateMatrixWorld(true);
    if (leap) { renderer.shadowMap.autoUpdate = shadows; for (let i = 0; i < 6; i++) { side(i, 1); renderer.shadowMap.autoUpdate = false; } } else side(ORDER[turn++ % ORDER.length], .6);
    from.set([p.x, p.y, p.z, 1]); me.object.visible = visible; renderer.shadowMap.autoUpdate = shadows; renderer.setRenderTarget(null);
  };
}
