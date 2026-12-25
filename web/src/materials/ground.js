// What you walk on: grass, asphalt, paving, water, rails. Flat surfaces have levels, the higher one wins.
import * as THREE from 'three';
import { rnd, between, sheet, clouds, speckle, maker } from './kit.js';

const grass = () => { const c = sheet(1024, 1024, '#7b9150'); clouds(c, ['60,88,34', '150,168,86', '118,132,66'], 90, 40, 190, .3); for (let i = 0; i < 26000; i++) { const x = rnd() * 1024, y = rnd() * 1024, l = between(5, 15), a = between(-.6, .6); c.strokeStyle = ['rgba(58,84,32,.5)', 'rgba(160,182,92,.45)', 'rgba(104,134,56,.55)'][i % 3]; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * l, y - l); c.stroke(); } return { map: c }; };
const mixGrass = (scan) => { const g = grass().map, c = g.canvas; g.save(); g.scale(1, -1); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .8; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) g.drawImage(scan, i * 342, -1024 + k * 342, 342, 342); g.restore(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; }; // painted green, scanned blades

const kerbs = () => { const c = sheet(1024, 128, '#b3b1ab'); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,250' : '90,88,84'},${between(.03, .12)})`; c.fillRect(i * 256, 0, 256, 128); } clouds(c, ['96,92,84', '214,212,206'], 40, 10, 60, .16); speckle(c, 34, 2); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(52,50,47,.8)'; c.fillRect(i * 256, 0, 5, 128); } return { map: c }; }; // four stones, a metre each

export function ground(anisotropy, scans) {
  const { picture, scan, std, flat, make } = maker(anisotropy, scans, 2);
  return {
    grass: std({ map: mixGrass(scans.grass), normalMap: picture('grass-n', 3) }, flat(1)),
    water: std({}, { color: '#5b7a80', roughness: .08, metalness: .25, ...flat(2) }),
    parking: std(scan('asphalt', 1.75), { color: '#b9b8b6', ...flat(3) }),
    square: std(scan('setts', 1), { color: '#f1e9e2', ...flat(4) }),
    bed: std(scan('gravel', 3), { color: '#7f766b', ...flat(6) }),
    walk: std(scan('slabs', 1.78), flat(5)),
    path: std(scan('gravel', 3), { color: '#b5a180', ...flat(6) }),
    zone: std(scan('pavers', 1), { color: '#b9bab8', ...flat(7) }),
    town: std(scan('pavers', 1), { color: '#b9bab8', ...flat(2) }),
    band_: std(scan('pavers', 1), { color: '#a9897f', ...flat(7) }),
    street: std(scan('asphalt', 2), { color: '#a2a3a6', ...flat(8) }),
    lane: std(scan('asphalt', 2), { color: '#aeadad', ...flat(6) }),
    gutter: std(scan('setts', 1), { color: '#a3aeba', ...flat(1) }),
    kerb: std(make(kerbs()), flat(9)),
    line: std({}, { color: '#efeee8', ...flat(10) }),
    concrete: std(scan('plaster', 1), { color: '#c9c7c1' }), railing: std({}, { color: '#59636a', roughness: .5, metalness: .4 }),
    steel: std({}, { color: '#77716b', roughness: .4, metalness: .7, ...flat(10) }),
  };
}
