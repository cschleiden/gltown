// The dark patch under a car. Daylight comes from the whole sky, so even in the shade the road is nearly black under a car and darkest at its tyres; without it cars seem to float.
import * as THREE from 'three';

const ROOM = .5; // metres the patch reaches out past the car
export function patch() { // one picture for all of them: size and wheels come with each car
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -32,
    vertexShader: `attribute vec4 frame; varying vec2 at_; varying vec4 car; varying float far_;
      void main() { car = frame; at_ = position.xz * 2. * (frame.xy + ${ROOM.toFixed(2)}); vec4 p = vec4(at_.x, .08, at_.y, 1.);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        p = modelViewMatrix * p; far_ = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 at_; varying vec4 car; varying float far_;
      void main() { vec2 q = abs(at_) - car.xy + .45; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .45, under = 1. - smoothstep(-.42, ${ROOM.toFixed(2)}, d); // car: half its width and length, front and rear axle
        vec2 w = vec2(abs(at_.x) - car.x + .16, at_.y - (at_.y > 0. ? car.z : car.w)); float tyre = exp(-dot(w * w, vec2(26., 14.)));
        float a = 1. - (1. - .92 * pow(under, 1.4)) * (1. - .7 * tyre); a *= 1. - smoothstep(60., 110., far_); if (a < .01) discard; gl_FragColor = vec4(0., 0., 0., a); }` });
}
export const quad = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export const frame = ({ size: [w, , l], wheels }) => [w * .44, l * .485, wheels.front, wheels.rear]; // the size counts the mirrors
export function patches(most, material) { // many cars at once
  const g = quad(), a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); g.setAttribute('frame', a);
  const o = new THREE.InstancedMesh(g, material, most); o.frustumCulled = false; o.renderOrder = 2; o.layers.set(0); return o;
}
export function single(model, material) { // for a car of its own
  const g = quad(); g.setAttribute('frame', new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3].flatMap(() => frame(model))), 4)); const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.renderOrder = 2; return m;
}
