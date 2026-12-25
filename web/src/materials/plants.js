// Leaves and bark.
import * as THREE from 'three';
import { rnd, maker } from './kit.js';

const leaves = () => { const c = document.createElement('canvas').getContext('2d'); c.canvas.width = c.canvas.height = 512; for (let i = 0; i < 1700; i++) { const a = rnd() * 6.2832, r = Math.sqrt(rnd()) * (168 + 38 * Math.sin(a * 5) + 30 * Math.sin(a * 8 + 1)), x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, l = 120 + rnd() * 110; c.save(); c.translate(x, y); c.rotate(rnd() * 7); c.fillStyle = `rgb(${l * .93},${l},${l * .72})`; c.beginPath(); c.ellipse(0, 0, 11, 5.5, 0, 0, 7); c.fill(); c.restore(); } return { map: c }; };
const edgeless = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n  if (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .16) discard;'); }; return m; }; // a leaf card seen from its edge would be a dark streak

export function plants(anisotropy, scans) {
  const { scan, make, std } = maker(anisotropy, scans, 3);
  return {
    leaves: edgeless(std(make(leaves()), { alphaTest: .45, vertexColors: true, side: THREE.DoubleSide })),
    bark: std(scan('bark', 1)),
  };
}
