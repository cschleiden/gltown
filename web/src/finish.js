// What happens to the picture after the city is drawn: soft shade in corners and under things, a blend with the frames before, then the look of a photograph.
import * as THREE from 'three';
import { before } from './water.js';
import './film.js';
import { SUN_AT } from './pieces.js';

const EYE = { rests: -1.7, share: .45, least: -.35, most: .9 }; // rests: the brightness (as a power of two) of a street in the sun, where the eye does nothing; least and most in stops
const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const depthTools = `uniform highp sampler2D depth; uniform mat4 inv; uniform vec2 range;
  float away(float d){ return range.x * range.y / (range.y - d * (range.y - range.x)); }
  vec3 at(vec2 uv){ vec2 s = vec2(textureSize(depth, 0)); uv = (floor(uv * s) + .5) / s; vec4 p = inv * vec4(vec3(uv, texture2D(depth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }`;

// Surfaces show the pictures that suit the size of the screen, not that of the fewer pixels drawn for it: half a step sharper. Before anything is drawn.
export const crisp = () => { for (const [chunk, of] of Object.entries({ map_fragment: 'map, vMapUv', normal_fragment_maps: 'normalMap, vNormalMapUv', roughnessmap_fragment: 'roughnessMap, vRoughnessMapUv' })) THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replaceAll(`texture2D( ${of} )`, `texture2D( ${of}, -.5 )`); };

export function finish(renderer, scene, camera, signs) { let share = 1, drawn = new THREE.Vector2(); // signs: drawn last, over the finished picture
  const LEAN = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }; // half the bytes of half floats; no sign and no alpha, and light needs neither
  const target = new THREE.WebGLRenderTarget(1, 1, { ...LEAN, samples: 4 }), how = { corners: true, rays: true }, blank = new THREE.Color(); target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const shade = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }), size = new THREE.Vector2();
  const shared = { depth: { value: target.depthTexture }, inv: { value: camera.projectionMatrixInverse }, range: { value: new THREE.Vector2(camera.near, camera.far) }, texel: { value: new THREE.Vector2() } };
  const shading = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, spread: { value: 1 }, turning: { value: 0 }, picture: { value: target.texture } }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D picture; uniform float turning; uniform vec2 texel; uniform float spread; ${depthTools}
    void main(){
      vec3 p = at(vUv); float far = -p.z; if (far > 380.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
      vec3 r = at(vUv + vec2(texel.x, 0.)) - p, l = p - at(vUv - vec2(texel.x, 0.)), u = at(vUv + vec2(0., texel.y)) - p, d = p - at(vUv - vec2(0., texel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      vec2 cell = mod(floor(gl_FragCoord.xy), 4.); float turn = (cell.x + cell.y * 4.) * .3927 + mod(cell.x * 3. + cell.y, 4.) * .9 + turning, dark = 0., wide = 0.; vec3 sent = vec3(0.);
      for (int i = 0; i < 24; i++) { // one half close by, for the line where things touch; the other further out, for corners and yards, and for the light that comes back from there
        bool near = i < 11; float reach = near ? .9 : 6., k = near ? (float(i) + .5) / 11. : (float(i) - 10.5) / 13., a = float(i) * 2.39996 + turn, s = reach * k * k + .03;
        vec2 q = vUv + vec2(cos(a), sin(a)) * min(s * spread / far, .18) * vec2(texel.x / texel.y, 1.);
        vec3 v = at(q) - p; float w = length(v);
        float up = max(0., dot(n, v) / (w + .02) - .05 - far * .0006), hold = up * smoothstep(reach * 1.4, reach * .3, w); if (near) dark += hold; else { wide += hold; sent += min(texture2D(picture, q).rgb, 4.) * hold; }
      }
      float fade = smoothstep(200., 380., far), open_ = clamp(1. - dark / 11. * 2.3, 0., 1.) * clamp(1. - wide / 13. * 1.9, .1, 1.);
      gl_FragColor = vec4(sent / 13. * (1. - fade), mix(open_, 1., fade));
    }` });
  // Glow: what is brighter than white, blurred at a quarter of the size, once along and once across. Beside it, as alpha, how bright the picture is there, for the eye.
  const glow = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })), step = { value: new THREE.Vector2() }, from = { value: null }, first = { value: 1 };
  const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { step, from, first }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D from; uniform vec2 step; uniform float first;
    void main(){ vec4 s = vec4(0.); float n = 0.;
      for (int i = -6; i <= 6; i++) { float x = float(i), w = exp(-x * x / 14.); vec4 c = texture2D(from, vUv + step * x); if (first > .5) { c.a = log2(max(dot(c.rgb, vec3(.2126, .7152, .0722)), .002)); c.rgb = min(max(c.rgb - 1.25, 0.), 6.); } s += c * w; n += w; }
      gl_FragColor = s / n; }` });
  // The eye: opens in the shade and closes a little in the glare, but only part of the way, or shade would no longer look like shade.
  const eyes = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter })), seen = { light: { value: glow[1].texture }, last_: { value: null }, much: { value: 1 }, used: { value: 1 } }; // used: less in the evening, or the dark would not stay dark
  const adapt = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: seen, vertexShader, fragmentShader: `uniform sampler2D light, last_; uniform float much, used;
    void main(){ float s = 0., n = 0.;
      for (int y = 0; y < 9; y++) for (int x = 0; x < 16; x++) { vec2 q = (vec2(x, y) + .5) / vec2(16., 9.), d = (q - vec2(.5, .42)) * vec2(1.5, 1.9); float w = .25 + exp(-2. * dot(d, d)); s += clamp(texture2D(light, q).a, -7., 1.) * w; n += w; }
      float open_ = used * clamp((${EYE.rests.toFixed(2)} - s / n) * ${EYE.share}, ${EYE.least.toFixed(2)}, ${EYE.most.toFixed(2)}); gl_FragColor = vec4(mix(texture2D(last_, vec2(.5)).r, open_, much), s / n, 0., 1.); }` });
  // Rays: where the sun or bright sky shines past trees and roofs, the haze in between lights up. From each point toward the sun: how much open sky lies on the way.
  const beams = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }), sunAt = { value: new THREE.Vector3() }, sunDir = SUN_AT.clone().normalize(), aim = new THREE.Vector3();
  const rays = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { depth: shared.depth, picture: { value: target.texture }, sunAt }, vertexShader, fragmentShader: `varying vec2 vUv; uniform highp sampler2D depth; uniform sampler2D picture; uniform vec3 sunAt;
    void main(){ vec2 way = sunAt.xy - vUv; float l = length(way * vec2(1.7, 1.)), n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 s = vec3(0.); way *= min(1., .75 / max(l, .001));
      for (int i = 0; i < 20; i++) { float t = (float(i) + n) / 20.; vec2 q = vUv + way * t; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) continue; if (texture2D(depth, q).r > .99999) s += min(texture2D(picture, q).rgb, 3.) * (1. - .6 * t); }
      gl_FragColor = vec4(s / 20. * exp(-l * 2.2) * sunAt.z * vec3(1., .85, .68), 1.); }` });
  const mixed = new THREE.WebGLRenderTarget(1, 1, { ...LEAN, depthBuffer: false });
  const mix = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, glow: { value: glow[1].texture }, picture: { value: target.texture }, shade: { value: shade.texture } }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D picture, shade, glow; uniform vec2 texel; ${depthTools}
    void main(){
      vec3 c = texture2D(picture, vUv).rgb; float here = away(texture2D(depth, vUv).r), n = .0001; vec4 sum = vec4(0.);
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = vUv + (vec2(x, y) - 1.5) * texel; float w = max(.001, 1. - abs(away(texture2D(depth, q).r) - here) / (here * .02 + .05)); sum += texture2D(shade, q) * w; n += w; }
      sum /= n; float a = sum.a, lum = dot(c, vec3(.2126, .7152, .0722)); a = mix(a, 1., smoothstep(.9, 2.6, lum) * .55); // sunlit places take less of it
      vec3 back = sum.rgb * 1.1 / (lum + .3); // light from what stands around, more in the shade, and in the colour of what sent it
      gl_FragColor = vec4(min(c * (mix(vec3(.16, .18, .23), vec3(1.), a) + min(back, 1.2)), 60.), 1.);
    }` });
  // The city is drawn with fewer pixels than the screen has (share, of each side). Every frame looks at it from a hair's breadth beside the last one, so that
  // a few frames together have seen every pixel of the screen; each is blended with what the frames before showed at the same place, at full size.
  // That takes the flicker out of leaves, tiles and distant windows. What the frames before got wrong is held to the colours around the pixel now.
  const past = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })), then = { was: { value: null }, wasFrom: { value: new THREE.Matrix4() }, toWorld: { value: new THREE.Matrix4() }, keep: { value: 0 }, dot_: { value: new THREE.Vector2() }, off: { value: new THREE.Vector2() }, few: { value: new THREE.Vector2() }, carIn: { value: new THREE.Matrix4() }, carMove: { value: new THREE.Matrix4() }, carHalf: { value: new THREE.Vector3() } }; // carHalf: half the size of the car you drive, or 0
  const blend = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...shared, ...then, now: { value: mixed.texture } }, vertexShader, fragmentShader: `varying vec2 vUv; uniform sampler2D now, was; uniform mat4 wasFrom, toWorld; uniform float keep; uniform vec2 dot_, off, few; uniform mat4 carIn, carMove; uniform vec3 carHalf; ${depthTools}
    vec3 soft(vec3 c){ return c / (1. + max(c.r, max(c.g, c.b))); } vec3 hard(vec3 c){ return c / max(1. - max(c.r, max(c.g, c.b)), .012); } // bright pixels must not outweigh the others
    vec3 old(vec2 uv){ // a sharp look-up between four pixels, or the picture would blur while you walk
      vec2 p = uv / dot_, m = floor(p - .5) + .5, f = p - m, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), c = f * (.5 + f * (2. - 1.5 * f)), d = f * f * (-.5 + .5 * f), bc = b + c, t0 = (m - 1.) * dot_, t3 = (m + 2.) * dot_, t = (m + c / bc) * dot_;
      vec4 s = vec4(soft(texture2D(was, vec2(t.x, t0.y)).rgb), 1.) * bc.x * a.y + vec4(soft(texture2D(was, vec2(t0.x, t.y)).rgb), 1.) * a.x * bc.y + vec4(soft(texture2D(was, t).rgb), 1.) * bc.x * bc.y + vec4(soft(texture2D(was, vec2(t3.x, t.y)).rgb), 1.) * d.x * bc.y + vec4(soft(texture2D(was, vec2(t.x, t3.y)).rgb), 1.) * bc.x * d.y;
      return max(s.rgb / s.a, 0.);
    }
    void main(){
      vec3 c = vec3(0.), m1 = c, m2 = c; float near = 1., n = 0., best = 0., tight = few.x * few.x / dot_.x / dot_.x; vec2 at_ = vUv, here = (vUv + off) / few, mid = floor(here) + .5; // few: one drawn pixel; here: this pixel of the screen among them
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = mid + vec2(x, y), q = g * few, e = g - here; vec3 v = soft(texture2D(now, q).rgb); m1 += v; m2 += v * v; float w = exp(-dot(e, e) * 2.3 * tight); c += v * w; n += w; best = max(best, w); float d = texture2D(depth, q).r; if (d < near) { near = d; at_ = q; } }
      c /= n;
      vec4 w = toWorld * vec4(at(at_), 1.); if (carHalf.y > 0.) { vec3 q = (carIn * w).xyz; if (q.y > .03 && all(lessThan(abs(q - vec3(0., carHalf.y, 0.)), carHalf))) w = carMove * w; } // the car moves along with you
      vec4 h = wasFrom * w; vec2 uv = h.xy / h.w * .5 + .5 + vUv - at_ + off; // off: this frame's own hair's breadth
      float k = keep * mix(1., .87, clamp(length((uv - vUv) / dot_) / 6., 0., 1.)) * step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.) * step(0., h.w);
      m1 /= 9.; vec3 far = sqrt(max(m2 / 9. - m1 * m1, 0.)) * 1.35 + .002, p = old(clamp(uv, dot_, 1. - dot_));
      vec3 d = p - m1, e = abs(d / far); float over = max(e.x, max(e.y, e.z)); if (over > 1.) p = m1 + d / over;
      k = 1. - (1. - k) * mix(1., clamp(best * 1.7, .12, 1.), step(1.02, tight) * step(.001, k)); // what fell between the drawn pixels this time counts for less
      gl_FragColor = vec4(hard(mix(c, p, k)), away(texture2D(depth, vUv + off).r)); // and how far away it is, for what water mirrors (water.js)
    }` });
  const last = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { dot_: then.dot_, glow: { value: glow[1].texture }, beams: { value: beams.texture }, picture: { value: null }, eye: { value: null }, bloom: { value: .22 }, used: seen.used }, vertexShader, fragmentShader: `varying vec2 vUv; uniform float bloom, used; uniform sampler2D picture, glow, eye, beams; uniform vec2 dot_;
    void main(){
      vec3 c = texture2D(picture, vUv).rgb, n = texture2D(picture, vUv + vec2(dot_.x, 0.)).rgb, s = texture2D(picture, vUv - vec2(dot_.x, 0.)).rgb, o = texture2D(picture, vUv + vec2(0., dot_.y)).rgb, w = texture2D(picture, vUv - vec2(0., dot_.y)).rgb;
      c = clamp(c + (c - (n + s + o + w) / 4.) * .75, min(c, min(min(n, s), min(o, w))), max(c, max(max(n, s), max(o, w)))); // gives back the edge that blending takes
      vec4 g = vec4(0.); for (int i = 0; i < 8; i++) g += texture2D(glow, vUv + vec2(cos(float(i) * 2.4), sin(float(i) * 2.4)) * sqrt(float(i) / 8.) * 36. * dot_); // how bright it is around here
      c += texture2D(glow, vUv).rgb * bloom; { vec3 b = vec3(0.); for (int i = 0; i < 4; i++) b += texture2D(beams, vUv + (vec2(i & 1, i >> 1) - .5) * 5. * dot_).rgb; c += b * .25 * .42 * used * step(.5, used) * (.3 + .7 * smoothstep(4., 90., texture2D(picture, vUv).a)); }
      vec2 e = vUv - .5; c *= 1. - dot(e, e) * .32;
      #ifdef TONE_MAPPING
      c = CustomToneMapping(c * exp2(texture2D(eye, vec2(.5)).r + clamp((${EYE.rests.toFixed(2)} - g.a / 8.) * .3, -.62, .3) * used)); // as the eye does: a wall in the sun is held back a little, a street in the shade lifted a little
      #endif
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` });
  const HAIR = [[.5, .333], [.25, .667], [.75, .111], [.125, .444], [.625, .778], [.375, .222], [.875, .556], [.0625, .889], [.5625, .037], [.3125, .37], [.8125, .704], [.1875, .148], [.6875, .481], [.4375, .815], [.9375, .259], [.03125, .593]].map(([x, y]) => [(x - .5), (y - .5)]), wasAt = new THREE.Vector3(); let count = 0, fresh = true;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shading), stage = new THREE.Scene(), eye = new THREE.Camera(); quad.frustumCulled = false; stage.add(quad);
  const carWas = new THREE.Matrix4(); let followed = null, looked = performance.now();
  const wipe = (to, alpha) => { const a = renderer.getClearAlpha(); renderer.getClearColor(blank); renderer.setRenderTarget(to); renderer.setClearColor(0, alpha); renderer.clear(); renderer.setClearColor(blank, a); }; let wiped = '';
  return { target, set({ smooth, corners, rays }) { Object.assign(how, { corners, rays }); wiped = ''; if (target.samples !== smooth) { target.samples = smooth; target.dispose(); } fresh = true; }, // from the settings
    mood(t) { seen.used.value = t.eye; last.uniforms.bloom.value = t.bloom; fresh = true; }, // another time of day (night.js)
    follow(o, half) { // the body of the car that is driven, which leans on its springs when it pulls away (or null), once a frame before draw()
      then.carHalf.value.set(0, 0, 0); if (o) { o.updateWorldMatrix(true, false); then.carIn.value.copy(o.matrixWorld).invert(); then.carMove.value.multiplyMatrices(o === followed ? carWas : o.matrixWorld, then.carIn.value); carWas.copy(o.matrixWorld); then.carHalf.value.copy(half); } followed = o;
    },
    resize(of = share) { share = of; renderer.getDrawingBufferSize(size); drawn.set(Math.max(1, Math.round(size.x * share)), Math.max(1, Math.round(size.y * share)));
      for (const t of [target, mixed]) t.setSize(drawn.x, drawn.y); for (const t of past) if (t.width !== size.x || t.height !== size.y) { t.setSize(size.x, size.y); fresh = true; } then.dot_.value.set(1 / size.x, 1 / size.y); then.few.value.set(1 / drawn.x, 1 / drawn.y); const w = Math.max(1, drawn.x >> 1), h = Math.max(1, drawn.y >> 1); shade.setSize(w, h); for (const g of [...glow, beams]) g.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); shared.texel.value.set(1 / w, 1 / h); },
    draw() {
      shading.uniforms.turning.value = count % 16 * .3927; shading.uniforms.spread.value = camera.projectionMatrix.elements[5] / 2;
      if (wasAt.distanceTo(camera.position) > 12) fresh = true; wasAt.copy(camera.position); camera.updateMatrixWorld(); // after a leap there is nothing to blend with
      const [hx, hy] = HAIR[count % HAIR.length], m = camera.projectionMatrix.elements, real = camera.projectionMatrix.clone(), pass = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(stage, eye); };
      m[8] += hx * 2 / drawn.x; m[9] += hy * 2 / drawn.y; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); then.off.value.set(-hx / drawn.x, -hy / drawn.y);
      before.was.value = past[count % 2].texture; before.seen.value = fresh ? 0 : 1; renderer.setRenderTarget(target); renderer.render(scene, camera); before.seen.value = 0; const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const { calls, triangles } = renderer.info.render;
      if (how.corners) pass(shading, shade); if (wiped !== `${drawn.x} ${drawn.y}`) { wiped = `${drawn.x} ${drawn.y}`; if (!how.corners) wipe(shade, 1); if (!how.rays) wipe(beams, 0); } pass(mix, mixed); // what is off stays empty
      for (const i of [0, 1]) { from.value = i ? glow[0].texture : target.texture; first.value = 1 - i; step.value.set(i ? 0 : 1.6 / glow[0].width, i ? 1.6 / glow[0].height : 0); pass(blur, glow[i]); }
      aim.copy(sunDir).transformDirection(camera.matrixWorldInverse); const front = -aim.z; if (front > .05) { sunAt.value.set(-aim.x / aim.z * real.elements[0] * .5 + .5, -aim.y / aim.z * real.elements[5] * .5 + .5, THREE.MathUtils.smoothstep(front, .15, .6)); } else sunAt.value.set(.5, .5, 0); if (how.rays && seen.used.value > .5) pass(rays, beams); // no rays after sunset
      const t = performance.now(), dt = Math.min((t - looked) / 1000, .5); looked = t; seen.last_.value = eyes[count % 2].texture; seen.much.value = fresh ? 1 : 1 - Math.exp(-dt / 1.1); pass(adapt, eyes[1 - count % 2]); last.uniforms.eye.value = eyes[1 - count % 2].texture;
      then.was.value = past[count % 2].texture; then.toWorld.value.copy(camera.matrixWorld); then.keep.value = fresh ? 0 : .9; pass(blend, past[1 - count % 2]);
      last.uniforms.picture.value = past[1 - count % 2].texture; pass(last, null);
      camera.projectionMatrix.copy(real); camera.projectionMatrixInverse.copy(real).invert(); renderer.autoClear = false; renderer.render(signs, camera); renderer.autoClear = true; before.wasFrom.value.copy(then.wasFrom.value.multiplyMatrices(real, camera.matrixWorldInverse)); count++; fresh = false;
      renderer.shadowMap.autoUpdate = shadows; Object.assign(renderer.info.render, { calls, triangles });
    },
  };
}
