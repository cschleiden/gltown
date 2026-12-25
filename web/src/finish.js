// What happens to the picture after the city is drawn: soft shade in corners and under things, then the look of a photograph.
import * as THREE from 'three';

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const depthTools = `uniform highp sampler2D depth; uniform mat4 inv; uniform vec2 range;
  float away(float d){ return range.x * range.y / (range.y - d * (range.y - range.x)); }
  vec3 at(vec2 uv){ vec4 p = inv * vec4(vec3(uv, texture2D(depth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }`;

export function finish(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), size = new THREE.Vector2();
  const shared = { depth: { value: target.depthTexture }, inv: { value: camera.projectionMatrixInverse }, range: { value: new THREE.Vector2(camera.near, camera.far) }, texel: { value: new THREE.Vector2() } };
  const shading = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, spread: { value: 1 } }, vertexShader, fragmentShader: `varying vec2 vUv; uniform vec2 texel; uniform float spread; ${depthTools}
    void main(){
      vec3 p = at(vUv); float far = -p.z; if (far > 380.) { gl_FragColor = vec4(1.); return; }
      vec3 r = at(vUv + vec2(texel.x, 0.)) - p, l = p - at(vUv - vec2(texel.x, 0.)), u = at(vUv + vec2(0., texel.y)) - p, d = p - at(vUv - vec2(0., texel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      vec2 cell = mod(floor(gl_FragCoord.xy), 4.); float turn = (cell.x + cell.y * 4.) * .3927 + mod(cell.x * 3. + cell.y, 4.) * .9, dark = 0., reach = 2.2;
      for (int i = 0; i < 14; i++) {
        float k = (float(i) + .5) / 14., a = float(i) * 2.39996 + turn, s = reach * k * k + .04;
        vec2 q = vUv + vec2(cos(a), sin(a)) * min(s * spread / far, .18) * vec2(texel.x / texel.y, 1.);
        vec3 v = at(q) - p; float w = length(v);
        dark += max(0., dot(n, v) / (w + .02) - .06 - far * .0006) * smoothstep(reach * 1.3, reach * .3, w);
      }
      gl_FragColor = vec4(vec3(mix(clamp(1. - dark / 14. * 2.3, 0., 1.), 1., smoothstep(200., 380., far))), 1.);
    }` });
  // Glow: what is brighter than white, blurred at a quarter of the size, once along and once across.
  const glow = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })), step = { value: new THREE.Vector2() }, from = { value: null }, first = { value: 1 };
  const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { step, from, first }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D from; uniform vec2 step; uniform float first;
    void main(){ vec3 s = vec3(0.); float n = 0.;
      for (int i = -6; i <= 6; i++) { float x = float(i), w = exp(-x * x / 14.); vec3 c = texture2D(from, vUv + step * x).rgb; if (first > .5) c = min(max(c - 1.25, 0.), 6.); s += c * w; n += w; }
      gl_FragColor = vec4(s / n, 1.); }` });
  const last = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, glow: { value: glow[1].texture }, picture: { value: target.texture }, shade: { value: shade.texture } }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D picture, shade, glow; uniform vec2 texel; ${depthTools}
    void main(){
      vec3 c = texture2D(picture, vUv).rgb; float here = away(texture2D(depth, vUv).r), sum = 0., n = .0001;
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = vUv + (vec2(x, y) - 1.5) * texel; float w = max(.001, 1. - abs(away(texture2D(depth, q).r) - here) / (here * .02 + .05)); sum += texture2D(shade, q).r * w; n += w; }
      float a = sum / n, lum = dot(c, vec3(.2126, .7152, .0722)); a = mix(a, 1., smoothstep(.7, 2.2, lum) * .6); // sunlit places take less of it
      c *= mix(vec3(.30, .33, .40), vec3(1.), a);
      c += texture2D(glow, vUv).rgb * .22;
      vec2 e = vUv - .5; c *= 1. - dot(e, e) * .32;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722))), gl_FragColor.rgb, 1.08);
      #include <colorspace_fragment>
    }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shading), stage = new THREE.Scene(), eye = new THREE.Camera(); quad.frustumCulled = false; stage.add(quad);
  return {
    resize() { renderer.getDrawingBufferSize(size); target.setSize(size.x, size.y); const w = Math.max(1, size.x >> 1), h = Math.max(1, size.y >> 1); shade.setSize(w, h); for (const g of glow) g.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); shared.texel.value.set(1 / w, 1 / h); },
    draw() {
      shading.uniforms.spread.value = camera.projectionMatrix.elements[5] / 2;
      renderer.setRenderTarget(target); renderer.render(scene, camera); const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const { calls, triangles } = renderer.info.render;
      quad.material = shading; renderer.setRenderTarget(shade); renderer.render(stage, eye); 
      quad.material = blur; for (const i of [0, 1]) { from.value = i ? glow[0].texture : target.texture; first.value = 1 - i; step.value.set(i ? 0 : 1.6 / glow[0].width, i ? 1.6 / glow[0].height : 0); renderer.setRenderTarget(glow[i]); renderer.render(stage, eye); }
      quad.material = last; renderer.setRenderTarget(null); renderer.render(stage, eye);
      renderer.shadowMap.autoUpdate = shadows; Object.assign(renderer.info.render, { calls, triangles });
    },
  };
}
