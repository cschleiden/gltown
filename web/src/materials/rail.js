// The railway: painted steel and concrete, whose colour lies in the corners, and the shining top of the rails.
import { maker } from './kit.js';

export function rail(anisotropy, scans) {
  const { scan, std, tint } = maker(anisotropy, scans, 6);
  return {
    railway: std({}, { ...tint, roughness: .72, metalness: .1 }),
    railtop: std({}, { color: '#b5b1aa', roughness: .3, metalness: .85 }),
    sleeper: std({}, { color: '#a39c90', roughness: .95 }),
    ballast: std(scan('gravel', 3), { color: '#8d857b' }),
    platform: std(scan('slabs', 1.78), { color: '#d3d1cb' }),
  };
}
