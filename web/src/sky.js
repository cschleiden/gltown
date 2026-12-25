// The sky, and the light that falls from it.
import * as THREE from 'three';

export function sky(renderer, scene, sunAt) {
  const uniforms = { sun: { value: sunAt.clone().normalize() }, t: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 sun; uniform float t;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 17.; a *= .5; } return s; }
      void main(){ vec3 v = normalize(d); float up = max(v.y, 0.), s = max(dot(v, sun), 0.);
        vec3 c = mix(vec3(.76, .82, .87), vec3(.24, .43, .70), pow(up, .55));
        c += vec3(1., .72, .42) * (pow(s, 6.) * .16 + pow(s, 60.) * .3);
        vec2 q = v.xz / (v.y + .12) * 1.5 + t; float k = fbm(q), m = smoothstep(.48, .78, k) * smoothstep(.0, .16, v.y);
        float lit = clamp(.5 + (k - fbm(q + sun.xz * .22)) * 2.6, 0., 1.);
        c = mix(c, mix(vec3(.66, .71, .78), vec3(1.12, 1.08, 1.), lit), m * .85);
        c += vec3(9., 7.6, 5.4) * smoothstep(.99985, .99995, s) * (1. - m);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = -1;
  const lit = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping; lit.add(dome);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a39a86' })); floor.position.y = -60; lit.add(floor);
  renderer.toneMapping = THREE.NoToneMapping; scene.environment = pm.fromScene(lit, .02, 1, 9000).texture; renderer.toneMapping = was;
  scene.add(dome); scene.fog = new THREE.Fog('#c3d1dc', 250, 4200);
  return { move(p, dt) { dome.position.copy(p); uniforms.t.value += dt * .0012; } };
}
