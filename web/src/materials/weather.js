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
  const t = new THREE.DataTexture(d, N, N); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); t.clone = () => t; return t; // one for all materials, see daylight.js
})();

THREE.ShaderLib.physical.uniforms.wearNoise = { value: noise };
// Houses say how weathered they are and how far below the eaves a point lies (bins in houses.js); vOld is 0 on everything else.
THREE.ShaderChunk.color_pars_vertex += '\n#ifdef AGES\nattribute vec2 old; varying vec2 vOld;\n#endif';
THREE.ShaderChunk.color_vertex += '\n#ifdef AGES\nvOld = old * vec2(.001, .01); // packed in gather.js\n#endif';
THREE.ShaderChunk.lights_physical_pars_fragment += `
  #ifdef USE_FOG
  uniform sampler2D wearNoise;
  #endif
  #ifdef AGES
  varying vec2 vOld; float drips = 0.; // drips: where water runs down from a sill (buildings.js)
  float aged(float other) { return vOld.x > .5 ? vOld.x - 1. : other; }
  vec3 rained(vec3 c, vec2 q, float old) { // dark streaks under the eaves and sills
    if (vOld.x < .5) return c;
    float run = texture2D(wearNoise, vec2(q.x / 5.2, q.y / 40.)).b * .6 + texture2D(wearNoise, vec2(q.x / 1.9, q.y / 30.) + .6).b * .4, below = max(vOld.y, 0.);
    c *= 1. - .3 * exp(-below * 2.2);
    c = mix(c, c * vec3(.42, .41, .37), min(1., old * 1.2) * clamp(exp(-below * mix(2.6, .5, smoothstep(.4, .75, run))) * (.25 + .9 * run), 0., 1.));
    return mix(c, c * vec3(.40, .39, .35), min(1., old * 1.4) * drips * smoothstep(.25, .75, run) * .9);
  }
  #endif
  #if defined(WEAR) && defined(USE_FOG)
  vec3 worn(vec3 c, vec3 p, vec3 n) {
    #if WEAR == 1
      vec2 q = vec2(dot(p, normalize(vec3(n.z, 0., -n.x) + 1e-5)), p.y); float h = p.y - texture2D(dayLie, (p.xz / 5. + .5) / 640.).r;
      vec3 a = texture2D(wearNoise, q / 23.).rgb, b = texture2D(wearNoise, vec2(q.x / 9., q.y / 90.) + .37).rgb, f = texture2D(wearNoise, q / 4.).rgb;
      c *= .93 + .14 * a.r;
      float old = aged(.7);
      c = mix(c, c * vec3(.70, .68, .64), smoothstep(.55, .85, b.b) * smoothstep(.35, .7, a.g) * (.15 + .85 * old));
      c = mix(c, c * vec3(.58, .57, .50), (1. - smoothstep(0., .35 + 1.3 * f.g, h)) * (.35 + .6 * old));
      c = rained(mix(c, c * vec3(.80, .86, .74), smoothstep(.3, 1., -n.z) * smoothstep(.45, .8, f.r) * (.15 + .65 * old)), q, old * .8);
    #elif WEAR == 6
      vec2 q = vec2(dot(p, normalize(vec3(n.z, 0., -n.x) + 1e-5)), p.y); float h = p.y - texture2D(dayLie, (p.xz / 5. + .5) / 640.).r;
      vec3 a = texture2D(wearNoise, q / 37.).rgb, b = texture2D(wearNoise, vec2(q.x / 9., q.y / 90.) + .37).rgb, f = texture2D(wearNoise, q / 4.).rgb;
      vec3 g = texture2D(wearNoise, q / 1.7 + .13).rgb; c *= .90 + .15 * mix(a.r, f.r, .45) + .05 * (g.g - .5); c *= 1. - .10 * smoothstep(.72, .95, b.b) * smoothstep(.45, .8, a.g);
      float old = aged(.1); c *= 1. - vec3(.30, .31, .36) * min(1., old * 1.3) * smoothstep(.40, .72, a.g * .6 + f.g * .4);
      c = rained(mix(c, c * mix(vec3(.50, .47, .40), vec3(.42, .45, .34), old * smoothstep(-.2, .8, -n.z)), (1. - smoothstep(0., .3 + (.9 + 1.4 * old) * f.g, h)) * (.55 + .35 * old) * (.6 + .5 * g.r)), q, old);
    #elif WEAR == 2
      vec3 a = texture2D(wearNoise, p.xz / 19.).rgb, f = texture2D(wearNoise, p.xz / 3.1).rgb;
      c *= .90 + .34 * mix(a.r, f.b, .45);
      float moss = smoothstep(.52, .78, mix(a.g, f.r, .5)) * (.25 + .75 * smoothstep(-.1, .5, -n.z)); float old = aged(.5); c = mix(c, vec3(.085, .10, .045), moss * (.06 + .5 * old));
      #ifdef TILED
      vec2 t = vMapUv * vec2(12., 8.) + vec2(0., .04); t.y = floor(t.y); t.x = floor(t.x - .5 * mod(t.y, 2.)); float luck = fract(sin(dot(t, vec2(12.99, 78.23))) * 43758.55), near = 1. - smoothstep(35., 80., length(vFar));
      c *= 1. + near * (.22 * fract(luck * 57.3) - .11); if (luck < .035 * old) c = mix(c, c * vec3(1.5, 1.28, 1.15) + .015, near); // no two tiles are alike, and here and there one was replaced
      #endif
    #elif WEAR == 3
      vec3 a = texture2D(wearNoise, p.xz / 47.).rgb, f = texture2D(wearNoise, p.xz / 7.3 + .21).rgb;
      c *= .74 + .5 * mix(a.r, f.r, .3); c *= 1. - .34 * smoothstep(.62, .85, f.g); c *= .94 + .12 * texture2D(wearNoise, p.xz / 1.3).b; // patches and cracks have edges of their own (tools/world/repairs.py), here only what is spilt and worn
    #elif WEAR == 4
      vec3 a = texture2D(wearNoise, p.xz / 31.).rgb, f = texture2D(wearNoise, p.xz / 5.3 + .4).rgb;
      c *= .78 + .42 * mix(a.r, f.r, .35); c = mix(c, c * vec3(.60, .58, .52), smoothstep(.58, .84, f.g) * .55);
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

// Tyres and shoes polish the ground unevenly, and where it is smoother the sky lies on it.
THREE.ShaderChunk.emissivemap_fragment += `
  #if defined(WEAR) && defined(USE_FOG) && defined(STANDARD)
  #if WEAR == 3 || WEAR == 4
  { vec2 p = (cameraPosition + vFar).xz; float sheen = texture2D(wearNoise, p / 11.3).r * .6 + texture2D(wearNoise, p / 2.9 + .3).g * .4; roughnessFactor *= mix(.62, 1.02, smoothstep(.3, .7, sheen)); }
  #endif
  #endif`;

// Light on a wall that is not quite even, and on surfaces that are not equally matt everywhere. After the pictures of the material had their say.
THREE.ShaderChunk.emissivemap_fragment += `
  #if defined(AGES) && defined(USE_FOG) && defined(STANDARD)
  #ifdef PANES
  if (pane < .5)
  #endif
  if (dot(vNormal, vNormal) > .25) { vec3 p = cameraPosition + vFar, n = inverseTransformDirection(normalize(vNormal), viewMatrix); float far = length(vFar);
    #if WEAR == 2
    roughnessFactor *= .84 + .3 * texture2D(wearNoise, p.xz / 5.3).g;
    #else
    vec3 T = normalize(vec3(n.z, 0., -n.x) + 1e-5); vec2 q = vec2(dot(p, T), p.y); float here = texture2D(wearNoise, q / 6.).g;
    roughnessFactor *= .86 + .22 * here;
    #if WEAR == 6
    if (far < 70. && abs(n.y) < .3) { // a plasterer's hand: a few millimetres in and out over a metre
      float low = texture2D(wearNoise, q / 2.6).g; vec2 slope = vec2(texture2D(wearNoise, (q + vec2(.05, 0.)) / 2.6).g, texture2D(wearNoise, (q + vec2(0., .05)) / 2.6).g) - low;
      normal = normalize(normal - (viewMatrix * vec4(T * slope.x + vec3(0., slope.y, 0.), 0.)).xyz * (.16 + .2 * aged(.1)) * smoothstep(70., 30., far));
    }
    #endif
    #endif
  }
  #endif`;

export const weathered = (material, kind) => { material.defines = { ...material.defines, WEAR: KINDS[kind], ...(['wall', 'roof', 'plaster'].includes(kind) && { AGES: '' }) }; return material; };
