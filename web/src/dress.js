// What sets one car apart from the next of the same model: taxis, driving schools, vans with the name of a (made-up) firm, roof boxes, bars and ladders.
import * as THREE from 'three';

export const chance = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; // always the same for the same car

// Firms that do not exist: name, trade, colour of the letters and of the van, whether a ladder goes on the roof.
const FIRMS = [
  ['Elektro Strunde', 'Licht · Strom · Notdienst', '#c8102e', '#eceeee', true], ['Dachdecker Lerbach', 'Dach · Wand · Abdichtung', '#1d3f73', '#eceeee', true], ['Bäckerei Quirl', 'täglich frisch', '#7a4a1c', '#efe6cf', false],
  ['Sanitär Tropfen', 'Bad · Heizung · Klima', '#0f6fb5', '#eceeee', true], ['Blumen Rommerz', 'Sträuße & Gestecke', '#b0306a', '#dfe8dc', false], ['Fliesen Fuge', 'Meisterbetrieb', '#2b2f33', '#c3c7ca', false],
  ['Flott Paketdienst', 'heute bestellt, morgen da', '#1b1b1b', '#f0c23a', false], ['Garten Grünspecht', 'Planung · Bau · Pflege', '#ffffff', '#2f5a3a', true], ['Schreinerei Hobel', 'Möbel nach Maß', '#5a3416', '#eceeee', true],
  ['Getränke Prickel', 'Lieferservice', '#ffffff', '#1f5f9a', false], ['Umzüge Huckepack', 'nah & fern', '#ffffff', '#a3241f', false], ['Maler Farbenfroh', 'innen & außen', '#d2691e', '#eceeee', true],
], COLS = 2, ROWS = 7, TAXI = FIRMS.length, SCHOOL = TAXI + 1;
const cell = (n) => [n % COLS, ROWS - 1 - Math.floor(n / COLS)];

function letters() { // one picture for all of them
  const w = 512, h = 128, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * COLS; c.height = h * ROWS; g.textAlign = 'center'; g.textBaseline = 'middle';
  const line = (text, n, y, size, colour, font = '700') => { const x = n % COLS * w, top = Math.floor(n / COLS) * h; g.fillStyle = colour; g.font = `${font} ${size}px "Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif`; g.fillText(text, x + w / 2, top + y, w - 24); };
  FIRMS.forEach(([name, trade, colour], n) => { g.fillStyle = colour; g.fillRect(n % COLS * w + 40, Math.floor(n / COLS) * h + 82, w - 80, 4); line(name, n, 44, 72, colour, 'italic 700'); line(trade, n, 106, 32, colour, '600'); });
  for (const [n, back, ink, text] of [[TAXI, '#f7c531', '#111', 'TAXI'], [SCHOOL, '#f4f4f1', '#b3151b', 'FAHRSCHULE']]) { g.fillStyle = back; g.fillRect(n % COLS * w, Math.floor(n / COLS) * h, w, h); line(text, n, 68, 104, ink); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: .5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.customProgramCacheKey = () => 'letters'; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + cell) / vec2(${COLS}., ${ROWS}.);`); };
  return m;
}

// Things on the roof, built like the cars: a colour and a finish for each corner (see FINISH in cars.js). They stand on y = 0.
function built(boxes) { // boxes: middle, size, colour, finish, and how much the upper edge is drawn in
  const at = [], nor = [], look = [], index = [];
  for (const [[x, y, z], [w, h, l], [r, g, b], finish, slim = 0] of boxes) {
    const e = new THREE.BoxGeometry(w, h, l, slim ? 4 : 1, slim ? 3 : 1, slim ? 8 : 1), p = e.attributes.position; if (slim) { for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2, q = p.getZ(i) / l * 2, k = 1 - slim * Math.max(0, v + .2) ** 2, t = 1 - .22 * Math.abs(q) ** 4; p.setXYZ(i, u * w / 2 * k * t, v * h / 2 * (1 - .12 * u * u) * (1 - .25 * Math.max(0, q) ** 3), q * l / 2 * (1 - .05 * u * u)); } }
    let shell = e; if (slim) { e.deleteAttribute('normal'); e.deleteAttribute('uv'); shell = welded(e); shell.computeVertexNormals(); } const from = at.length / 3, P = shell.attributes.position, N = shell.attributes.normal;
    for (let i = 0; i < P.count; i++) { at.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); nor.push(N.getX(i) * 32767, N.getY(i) * 32767, N.getZ(i) * 32767, 0); look.push(r, g, b, finish); } for (const i of shell.index.array) index.push(from + i);
  }
  const n = at.length / 3, o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); o.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(nor), 4, true)); o.setAttribute('shade', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(235), 4, true)); o.setAttribute('look', new THREE.BufferAttribute(new Uint8Array(look), 4)); o.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1)); return o;
}
function welded(g) { const p = g.attributes.position, known = new Map(), at = [], to = []; for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1000)).join(); if (!known.has(key)) { known.set(key, at.length / 3); at.push(p.getX(i), p.getY(i), p.getZ(i)); } to.push(known.get(key)); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); o.setIndex([...g.index.array].map((i) => to[i])); return o; }
const BLACK = [30, 31, 33], ALU = [176, 180, 184], feet = (z) => [-1, 1].map((s) => [[s * .5, .02, z], [.07, .2, .1], BLACK, 0]), bar = (z) => [[[0, .1, z], [1.16, .032, .07], ALU, 3], ...feet(z)];
const PARTS = {
  bars: () => built([...bar(-.42), ...bar(.42)]),
  box: () => built([...bar(-.42), ...bar(.42), [[0, .3, .02], [.8, .37, 1.95], [255, 255, 255], 1, .3], [[0, .2, .02], [.79, .025, 1.93], BLACK, 0]]),
  ladder: () => built([...bar(-1), ...bar(.6), ...[.12, .5].map((x) => [[x, .16, -.2], [.035, .07, 3], ALU, 3]), ...Array.from({ length: 11 }, (_, i) => [[.31, .16, -1.6 + i * .28], [.38, .03, .03], ALU, 3])]),
  taxi: () => built([[[0, .09, 0], [.5, .15, .13], [240, 190, 40], 5], [[0, .01, 0], [.42, .03, .16], BLACK, 0]]),
  school: () => built([[[0, .12, 0], [.78, .2, .12], [244, 244, 241], 5], [[0, .015, 0], [.6, .04, .16], BLACK, 0]]),
};
const BOX = ['#17181a', '#17181a', '#8d9296', '#e4e6e6'];

export class Wardrobe { // surface(model, from, way): the first point of that model on a line, or null
  constructor(models, surface) { Object.assign(this, { models, surface, letters: letters(), parts: {}, fits: new Map() }); for (const [k, f] of Object.entries(PARTS)) this.parts[k] = f(); }
  #roof(m, z) { return this.#once(`${m} ${z}`, () => { const hit = this.surface(m, [.02, 4, z], [0, -1, 0]); return hit ? hit.y : this.models[m].size[1] - .03; }); }
  #side(m) { return this.#once(`${m}`, () => { const { wheels, size } = this.models[m], z = (wheels.front + wheels.rear) / 2 - .55, y = size[1] * .57, x = (h) => Math.max(...[-.9, -.45, 0, .45, .9].map((d) => this.surface(m, [3, h, z + d], [-1, 0, 0])?.x ?? 0)), low = x(y - .22), high = x(y + .22); return { z, y, x: Math.max(low, high, .5) + .012, lean: Math.atan2(low - high, .44) }; }); }
  #once(key, make) { if (!this.fits.has(key)) this.fits.set(key, make()); return this.fits.get(key); }

  // For one car: { colour, parts: [name, place, colour], boards: [cell, place] }; own: its number.
  of(own, m) {
    const { kind, size, colours } = this.models[m], out = { colour: null, parts: [], boards: [] }, r = chance(own, 31), put = (x, y, z, turn = 0, w = 1, h = 1) => new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(w, h, 1)).setPosition(x, y, z);
    const onRoof = (name, z, colour) => { const y = this.#roof(m, z); out.parts.push([name, put(0, y, z), colour ?? '#ffffff']); return y; };
    const sign = (name, n, z, w, h, up, deep) => { const y = onRoof(name, z) + up; out.boards.push([cell(n), put(0, y, z + deep, 0, w, h)], [cell(n), put(0, y, z - deep, Math.PI, w, h)]); };
    if (kind === 'van') {
      if (r < .6) { const n = Math.floor(chance(own, 32) * FIRMS.length), s = this.#side(m), wide = Math.min(2.2, size[2] * .4); out.colour = FIRMS[n][3];
        for (const e of [1, -1]) out.boards.push([cell(n), new THREE.Matrix4().makeRotationZ(e * s.lean).multiply(new THREE.Matrix4().makeRotationY(e * Math.PI / 2)).scale(new THREE.Vector3(wide, wide / 4, 1)).setPosition(e * s.x, s.y, s.z)]);
        if (FIRMS[n][4] && chance(own, 33) < .55) onRoof('ladder', -.3); }
    } else if (kind === 'taxi' && r < .14) { out.colour = '#e6d9b4'; sign('taxi', TAXI, -.1, .46, .115, .09, .068); }
    else if (kind !== 'tiny' && r > .985) sign('school', SCHOOL, -.1, .74, .185, .12, .063);
    else if (/estate|suv/.test(kind) && r > .8) { const z = -.45, box = r > .92; onRoof(box ? 'box' : 'bars', z, BOX[Math.floor(chance(own, 34) * BOX.length)]); }
    return out;
  }
}
export class Boards { // many pictures of letters at once
  constructor(most, material) { const g = new THREE.PlaneGeometry(1, 1); this.cells = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2); g.setAttribute('cell', this.cells); this.mesh = new THREE.InstancedMesh(g, material, most); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.free = []; this.most = most; }
  take([x, y]) { const i = this.free.pop() ?? (this.mesh.count < this.most ? this.mesh.count++ : -1); if (i >= 0) { this.cells.setXY(i, x, y); this.cells.needsUpdate = true; } return i; }
  set(i, m) { if (i >= 0) this.mesh.setMatrixAt(i, m); }
  drop(i) { if (i < 0) return; this.mesh.setMatrixAt(i, NOWHERE); this.free.push(i); }
  drawn() { this.mesh.instanceMatrix.needsUpdate = true; }
}
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
export function lone(place, [x, y], material) { const g = new THREE.PlaneGeometry(1, 1), c = new Float32Array(8); for (let i = 0; i < 4; i++) c.set([x, y], i * 2); g.setAttribute('cell', new THREE.BufferAttribute(c, 2)); const s = new THREE.Mesh(g, material); s.matrixAutoUpdate = false; s.matrix.copy(place); s.receiveShadow = true; return s; } // for a car that is drawn by itself
