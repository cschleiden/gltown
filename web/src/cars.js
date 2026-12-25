// Parked cars: real models (web/cars/, made by tools/pack_cars.mjs), all drawn at once, with less detail the farther away they stand.
import * as THREE from 'three';
import { triples } from './pieces.js';

// Paint by how often new cars in Germany have it (KBA 2024: grey and silver 33 %, black 27 %, white 20 %, blue 9 %, green 3 %).
const PAINT = [[9, '#8b9095'], [10, '#5b6064'], [6, '#3d4246'], [8, '#b4b8bb'], [27, '#0d0f11'], [20, '#e9ebea'], [5, '#1d3a63'], [4, '#3f6289'], [5, '#8c1a1c'], [3, '#38503f'], [3, '#a08f76']];
const chance = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; // always the same for the same car
const paintOf = (i) => { let r = chance(i, 1) * PAINT.reduce((s, [n]) => s + n, 0); return PAINT.find(([n]) => (r -= n) < 0)?.[1] ?? PAINT[0][1]; };
const FAR = [16, 55, 420]; // metres up to which each level of detail is used

// What the finish number of a corner means: dull, paint, glass, metal, lamp. x is roughness, y is metalness.
const FINISH = 'const vec2 FINISH[5] = vec2[5](vec2(.72, 0.), vec2(.24, .12), vec2(.05, .25), vec2(.32, .75), vec2(.12, .1));';
function skin() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look; flat varying int vFinish;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvFinish = int(look.a + .5); vec3 own = pow(look.rgb / 255., vec3(2.2)); vColor.rgb = vFinish == 1 ? vColor.rgb * own : own;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying int vFinish; ${FINISH}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = FINISH[vFinish].x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = FINISH[vFinish].y;');
  };
  return m;
}

class Fleet extends THREE.BatchedMesh {
  #x = 1e9; #z = 1e9; places = new Map(); // instance: [x, z, model]
  constructor(most, levels, corners, indices, near) { super(most, corners, indices, skin()); Object.assign(this, { levels, near, sortObjects: false, frustumCulled: false, castShadow: true, receiveShadow: true }); }
  changed() { this.#x = 1e9; }
  #choose({ x, z }) { // which level of detail each car needs from here
    if (Math.hypot(x - this.#x, z - this.#z) < 2) return; this.#x = x; this.#z = z;
    for (const [i, p] of this.places) { const d = Math.hypot(p[0] - x, p[1] - z) / this.near, l = FAR.findIndex((f) => d < f); this.setVisibleAt(i, l >= 0); if (l >= 0) this.setGeometryIdAt(i, this.levels[p[2]][l]); }
  }
  onBeforeShadow(renderer, object, camera, ...rest) { this.#choose(camera.position); super.onBeforeShadow(renderer, object, camera, ...rest); }
  onBeforeRender(renderer, scene, camera, ...rest) { this.#choose(camera.position); super.onBeforeRender(renderer, scene, camera, ...rest); }
}

// Number plates. No real plate has a number that starts with 0, so none of these belongs to anybody.
const ROWS = 12, COLS = 4;
function plates() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), w = 256, h = 56; c.width = w * COLS; c.height = h * ROWS; g.textBaseline = 'middle';
  for (let i = 0; i < ROWS * COLS; i++) {
    const x = i % COLS * w, y = Math.floor(i / COLS) * h, r = (k) => chance(i, k), letter = (k) => 'ABCEFHKLMNPRTVWX'[Math.floor(r(k) * 16)], town = r(2) < .74 ? 'GL' : ['K', 'LEV', 'GM', 'SU', 'K', 'D'][Math.floor(r(3) * 6)];
    g.fillStyle = '#111'; g.fillRect(x, y, w, h); g.fillStyle = '#f3f4f1'; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 5); g.fill(); g.fillStyle = '#1b3f94'; g.fillRect(x + 3, y + 3, 23, h - 6);
    g.fillStyle = '#f5d432'; for (let k = 0; k < 12; k++) g.fillRect(x + 13.5 + Math.sin(k * Math.PI / 6) * 7, y + 17 + Math.cos(k * Math.PI / 6) * 7, 2, 2); g.fillStyle = '#fff'; g.font = '700 15px sans-serif'; g.textAlign = 'center'; g.fillText('D', x + 14.5, y + 41);
    g.fillStyle = '#15171a'; g.font = '700 43px "Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; const end = `${letter(4)}${r(5) < .6 ? letter(6) : ''} 0${Math.floor(10 + r(7) * 90)}`, a = g.measureText(town).width, all = a + 22 + g.measureText(end).width, k = Math.min(1, 212 / all);
    g.save(); g.translate(x + 32 + (212 - all * k) / 2, y + 30); g.scale(k, 1); g.fillText(town, 0, 0); g.fillText(end, a + 22, 0); g.fillStyle = '#4d8a5b'; g.beginPath(); g.arc(a + 11, -9, 6, 0, 7); g.fill(); g.fillStyle = '#9aa0a6'; g.beginPath(); g.arc(a + 11, 9, 7, 0, 7); g.fill(); g.restore();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: .45 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + cell) / vec2(${COLS}., ${ROWS}.);`); };
  return m;
}

async function build(few) {
  const get = async (f) => { const r = await fetch(`./cars/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const [{ models }, data] = await Promise.all([get('cars.json').then((r) => r.json()), get('shapes.json').then((r) => r.json()).then((s) => new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);
  const all = models.flatMap((m) => m.levels), fleet = new Fleet(MOST, [], all.reduce((s, l) => s + l[0], 0), all.reduce((s, l) => s + l[1], 0), few ? .5 : 1);
  for (const m of models) fleet.levels.push(m.levels.map(([n, count, p, q, l, ix]) => {
    const g = new THREE.BufferGeometry(), at = new Float32Array(n * 3), mm = new Int16Array(data, p, n * 3), nor = new Int8Array(n * 3), turn = new Int8Array(data, q, n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { at[i * 3 + k] = mm[i * 3 + k] / 1000; nor[i * 3 + k] = turn[i * 4 + k]; }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('look', new THREE.BufferAttribute(new Uint8Array(data, l, n * 4), 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, ix, count), 1));
    return fleet.addGeometry(g);
  }));
  const plate = new THREE.PlaneGeometry(.52, .112), signs = new THREE.InstancedMesh(plate, plates(), MOST * 2), cell = new Float32Array(MOST * 4); signs.count = 0;
  plate.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2)); signs.receiveShadow = true; signs.frustumCulled = false;
  return { models, fleet, signs, cell };
}

// All cars that stand in the tiles around the player. The models are loaded once; tiles add their cars and take them away again.
const MOST = 3000;
export function fleet(few) {
  const group = new THREE.Group(), waiting = new Map(), standing = new Map(); let made = null;
  const o = new THREE.Object3D(), tone = new THREE.Color(), local = new THREE.Matrix4(), turn = new THREE.Matrix4(), nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  const stand = (tile, [x, z, a, , l]) => { const s = Math.sin(a), k = Math.cos(a), r = l * .3, f = tile.height(x + s * r, z + k * r), b = tile.height(x - s * r, z - k * r); o.position.set(x, (f + b) / 2 + .1, z); o.rotation.set(-Math.atan((f - b) / r / 2), a, 0, 'YXZ'); o.updateMatrix(); };
  const park = (tile, places) => {
    const { models, fleet, signs, cell } = made, ids = []; standing.set(tile, ids);
    for (const p of places) {
      if (fleet.places.size >= MOST) break; const m = models[p[3]], own = Math.round(p[0] * 7 + p[1] * 13), k = Math.floor(chance(own, 9) * ROWS * COLS); stand(tile, p); const i = fleet.addInstance(fleet.levels[p[3]][2]); ids.push(i); fleet.places.set(i, [p[0], p[1], p[3]]);
      fleet.setMatrixAt(i, o.matrix); fleet.setColorAt(i, tone.set(m.colours ? m.colours[Math.floor(chance(own, 1) * m.colours.length)] : paintOf(own))); signs.count = Math.max(signs.count, i * 2 + 2);
      m.plates.forEach(([h, z, lean], e) => { local.makeRotationY(e ? Math.PI : 0).multiply(turn.makeRotationX(-lean)).setPosition(0, h, z); signs.setMatrixAt(i * 2 + e, local.premultiply(o.matrix)); cell.set([k % COLS, ROWS - 1 - Math.floor(k / COLS)], (i * 2 + e) * 2); });
      for (let e = m.plates.length; e < 2; e++) signs.setMatrixAt(i * 2 + e, nowhere);
    }
    fleet.changed(); signs.instanceMatrix.needsUpdate = signs.geometry.attributes.cell.needsUpdate = true;
  };
  group.userData.ready = build(few).then((m) => { made = m; group.add(m.fleet, m.signs); for (const [t, l] of waiting) park(t, l); waiting.clear(); }).catch((e) => console.error('cars', e));
  return {
    group,
    add(tile, list) { // list: x, z, heading, model, length, width, height of each car, from tools/world/props.py
      const places = triples(list, 7);
      for (const [x, z, a, , l, w, h] of places) { const s = Math.sin(a), k = Math.cos(a), q = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, c]) => [x + s * f * l / 2 + k * c * w * .45, z + k * f * l / 2 - s * c * w * .45]); q.forEach((e, i) => tile.wall(e, q[(i + 1) % 4], tile.height(x, z) + h)); tile.solid([q]); }
      if (made) park(tile, places); else waiting.set(tile, places);
    },
    remove(tile) {
      waiting.delete(tile); if (!made) return; const { fleet, signs } = made;
      for (const i of standing.get(tile) ?? []) { fleet.deleteInstance(i); fleet.places.delete(i); signs.setMatrixAt(i * 2, nowhere); signs.setMatrixAt(i * 2 + 1, nowhere); }
      standing.delete(tile); fleet.changed(); signs.instanceMatrix.needsUpdate = true;
    },
  };
}
