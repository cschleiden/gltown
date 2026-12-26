// What you walk on: grass, asphalt, paving, water, rails. Flat surfaces have levels, the higher one wins.
import * as THREE from 'three';
import { rnd, between, sheet, clouds, speckle, maker } from './kit.js';
import { overgrown } from './lawn.js';

const kerbs = () => { const c = sheet(1024, 128, '#a3a29e'); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,250' : '90,88,84'},${between(.03, .12)})`; c.fillRect(i * 256, 0, 256, 128); } clouds(c, ['96,92,84', '214,212,206'], 40, 10, 60, .16); speckle(c, 34, 2); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(52,50,47,.8)'; c.fillRect(i * 256, 0, 5, 128); } const low = c.createLinearGradient(0, 128, 0, 64); low.addColorStop(0, 'rgba(40,36,28,.75)'); low.addColorStop(.45, 'rgba(52,48,40,.3)'); low.addColorStop(1, 'rgba(52,48,40,0)'); c.fillStyle = low; c.fillRect(0, 0, 1024, 128); return { map: c }; }; // four stones, a metre each, splashed with dirt at the foot

const knobs = () => { const c = sheet(256, 256, '#dedcd4'); speckle(c, 16, 2); for (let i = 0; i < 2; i++) { c.fillStyle = 'rgba(70,68,62,.55)'; c.fillRect(i * 128, 0, 3, 256); c.fillRect(0, i * 128, 256, 3); } for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) { const X = x * 25.6 + 13, Y = y * 25.6 + 13; c.fillStyle = 'rgba(80,78,72,.5)'; c.beginPath(); c.arc(X + 1.5, Y + 2, 8, 0, 7); c.fill(); c.fillStyle = '#f0eee7'; c.beginPath(); c.arc(X, Y, 7, 0, 7); c.fill(); } return { map: c }; }; // white slabs that a stick can feel, four of 30 cm

const grain = () => ({ defines: { STANDARD: '', GRAIN: '' } }); // single stones in the asphalt (depth.js)
export function ground(anisotropy, scans) {
  const { picture, scan, std, flat, make } = maker(anisotropy, scans, 2);
  return {
    grass: std({}, flat(1)), // only a name: lawns wear the painted ground (streets.js)
    litter: std({ map: picture('litter') }), // leaves on the floor of a wood, for the painted ground
    water: std({}, { color: '#5b7a80', roughness: .08, metalness: .25, ...flat(2) }),
    parking: overgrown(std(scan('asphalt', 1.75, 1.7), { ...grain(), color: '#b9b8b6', ...flat(3) }), .8),
    square: std(scan('setts', 1), { color: '#f1e9e2', ...flat(4) }),
    walk: std(scan('slabs', 1.78), flat(5)),
    path: overgrown(std(scan('trail', 2.8), { color: '#bdbab4', ...flat(6) }), .6),
    zone: std(scan('pavers', 1), { color: '#b9bab8', ...flat(7) }),
    darkpaving: std(scan('pavers', 1.3), { color: '#5c6474', ...flat(9) }), // the drive of a house modelled by hand
    bedding: std(scan('gravel', 1.6), { color: '#54402d', ...flat(9) }), // the soil of its flower bed, where the city has a sidewalk
    loose: std(scan('gravel', 1), { vertexColors: true, ...flat(5) }), // gravel and bark in front yards; streets.js gives the colour
    curb_: std({}, { color: '#8f8d87', ...flat(6) }), // the narrow stones around them
    town: overgrown(std(scan('pavers', 1), { color: '#b9bab8', ...flat(2) }), .6),
    band_: std(scan('pavers', 1), { color: '#a9897f', ...flat(7) }),
    street: std(scan('asphalt', 2, 1.7), { ...grain(), color: '#9da0a4', ...flat(8) }),
    lane: overgrown(std(scan('asphalt', 2, 1.7), { ...grain(), color: '#aeadad', ...flat(6) })),
    gutter: std(scan('setts', 1), { color: '#a3aeba', ...flat(1) }),
    mended: std(scan('asphalt', 1.4, 1.7), { ...grain(), color: '#9da0a4', vertexColors: true, ...flat(9) }), // patches, trenches and tar; streets.js gives the shade
    setts_: std(scan('setts', 1), { color: new THREE.Color('#a9b9cc').multiplyScalar(1.7), ...flat(6) }),
    guide: std(make(knobs()), flat(7)),
    kerb: std(make(kerbs()), flat(9)),
    line: std({}, { color: '#efeee8', ...flat(10) }),
    concrete: std(scan('plaster', 1), { color: '#c9c7c1' }), railing: std({}, { color: '#59636a', roughness: .5, metalness: .4 }),
  };
}
