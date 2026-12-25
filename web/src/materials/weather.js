// What years outdoors do to a surface: grime at the foot of walls, streaks under rain, moss on the shady side of roofs,
// cracks and mended spots in asphalt, stains on paving. It follows places in the city, so no two walls look the same.
// A material takes part by weathered(material, kind). Height above the ground comes from daylight.js.
import * as THREE from 'three';
import '../daylight.js'; // first, its pictures are used here

const N = 256, KINDS = { wall: 1, roof: 2, asphalt: 3, paving: 4, bare: 5, plaster: 6 };
const noise = (() => { // three layers of soft noise, the same on both sides of the seam
  const d = new Uint8Array(N * N * 4), smooth = (t) => t * t * (3 - 2 * t);
  [4, 8, 24].forEach((first, k) => {
    const sum = new Float32Array(N * N); let low = 9, high = -9;
    for (let o = 0, n = first, a = 1; o < 4 && n <= N / 2; o++, n *= 2, a *= .5) {
      const v = Array.from({ length: n * n }, (_, i) => { const s = Math.sin(i * 127.1 + k * 74.7 + o * 311.7) * 43758.5453; return s - Math.floor(s); });
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x * n / N, Y = y * n / N, i = Math.floor(X), j = Math.floor(Y), u = smooth(X - i), w = smooth(Y - j), i1 = (i + 1) % n, j1 = (j + 1) % n; sum[y * N + x] += a * ((v[j * n + i] * (1 - u) + v[j * n + i1] * u) * (1 - w) + (v[j1 * n + i] * (1 - u) + v[j1 * n + i1] * u) * w); }
    }
    for (const v of sum) { low = Math.min(low, v); high = Math.max(high, v); } sum.forEach((v, i) => { d[i * 4 + k] = (v - low) / (high - low) * 255; d[i * 4 + 3] = 255; });
  });
  const t = new THREE.DataTexture(d, N, N); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return t;
})();

THREE.ShaderLib.physical.uniforms.wearNoise = { value: noise };
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #ifdef USE_FOG
  uniform sampler2D wearNoise;
  #endif
  #if defined(WEAR) && defined(USE_FOG)
  vec3 worn(vec3 c, vec3 p, vec3 n) {
    #if WEAR == 1
      vec2 q = vec2(dot(p, normalize(vec3(n.z, 0., -n.x) + 1e-5)), p.y); float h = p.y - texture2D(dayLie, (p.xz / 5. + .5) / 640.).r;
      vec3 a = texture2D(wearNoise, q / 23.).rgb, b = texture2D(wearNoise, vec2(q.x / 9., q.y / 90.) + .37).rgb, f = texture2D(wearNoise, q / 4.).rgb;
      c *= .93 + .14 * a.r;
      c = mix(c, c * vec3(.70, .68, .64), smoothstep(.55, .85, b.b) * smoothstep(.35, .7, a.g) * .75);
      c = mix(c, c * vec3(.58, .57, .50), (1. - smoothstep(0., .35 + 1.3 * f.g, h)) * .8);
      c = mix(c, c * vec3(.80, .86, .74), smoothstep(.3, 1., -n.z) * smoothstep(.45, .8, f.r) * .6);
    #elif WEAR == 6
      vec2 q = vec2(dot(p, normalize(vec3(n.z, 0., -n.x) + 1e-5)), p.y); float h = p.y - texture2D(dayLie, (p.xz / 5. + .5) / 640.).r;
      vec3 a = texture2D(wearNoise, q / 37.).rgb, b = texture2D(wearNoise, vec2(q.x / 9., q.y / 90.) + .37).rgb, f = texture2D(wearNoise, q / 4.).rgb;
      c *= .975 + .05 * a.r; c *= 1. - .10 * smoothstep(.72, .95, b.b) * smoothstep(.45, .8, a.g);
      c = mix(c, c * vec3(.72, .70, .64), (1. - smoothstep(0., .25 + .7 * f.g, h)) * .6);
    #elif WEAR == 2
      vec3 a = texture2D(wearNoise, p.xz / 19.).rgb, f = texture2D(wearNoise, p.xz / 3.1).rgb;
      c *= .90 + .34 * mix(a.r, f.b, .45);
      float moss = smoothstep(.52, .78, mix(a.g, f.r, .5)) * (.25 + .75 * smoothstep(-.1, .5, -n.z)); c = mix(c, vec3(.085, .10, .045), moss * .32);
    #elif WEAR == 3
      vec3 a = texture2D(wearNoise, p.xz / 47.).rgb, f = texture2D(wearNoise, p.xz / 7.3 + .21).rgb;
      c *= .82 + .36 * a.r; c *= 1. - .22 * smoothstep(.60, .63, mix(a.g, f.r, .12)); // mended
      float line = abs(texture2D(wearNoise, p.xz / 29. + (f.rg - .5) * .02).g - .5), w = fwidth(line) + .0022; c *= 1. - .5 * (1. - smoothstep(w * .4, w, line)) * smoothstep(.45, .6, a.b) * clamp(.004 / w, 0., 1.);
      c *= 1. - .35 * smoothstep(.74, .9, f.g);
    #elif WEAR == 4
      vec3 a = texture2D(wearNoise, p.xz / 31.).rgb, f = texture2D(wearNoise, p.xz / 5.3 + .4).rgb;
      c *= .86 + .28 * mix(a.r, f.r, .35); c = mix(c, c * vec3(.66, .64, .58), smoothstep(.62, .85, f.g) * .55);
    #else
      vec3 a = texture2D(wearNoise, p.xz / 37.).rgb, f = texture2D(wearNoise, p.xz / 6.1).rgb;
      c = mix(c, c * vec3(1.22, 1.08, .72), smoothstep(.45, .8, a.r) * .6); c *= .82 + .36 * mix(a.g, f.r, .5);
    #endif
    return c;
  }
  #endif`;
THREE.ShaderChunk.alphahash_fragment += `
  #if defined(WEAR) && defined(USE_FOG) && defined(STANDARD)
  { vec3 n = inverseTransformDirection(normalize(vNormal), viewMatrix); if (!(dot(n, n) > .5)) n = vec3(0., 1., 0.);
    #ifdef PANES
    diffuseColor.rgb = mix(worn(diffuseColor.rgb, cameraPosition + vFar, n), diffuseColor.rgb, pane);
    #else
    diffuseColor.rgb = worn(diffuseColor.rgb, cameraPosition + vFar, n);
    #endif
  }
  #endif`;

export const weathered = (material, kind) => { material.defines = { ...material.defines, WEAR: KINDS[kind] }; return material; };
