// Makes the parked cars: of each model only what can be seen from outside, in three levels of detail, all in one file.
// usage: CHROME=... node pack_cars.mjs MODULES SOURCES OUT [id,id]   MODULES: a folder after `npm i three meshoptimizer playwright`; SOURCES: from fetch_cars.sh
// Each corner has a colour and a finish (see FINISH in web/src/cars.js), so that a car needs no pictures and all cars are drawn at once.
// Then run find_wheels.mjs, or the cars cannot be driven.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join, resolve } from 'node:path'; import { gzipSync } from 'node:zlib';
const [modules, sources, out, only] = process.argv.slice(2), { chromium } = createRequire(resolve(modules, 'x.js'))('playwright');
const list = JSON.parse(readFileSync(new URL('cars.json', import.meta.url))).models.filter((m) => !only || only.split(',').includes(m.id));
const page = '<!doctype html><script type="importmap">{"imports":{"three":"/m/three/build/three.module.js","three/":"/m/three/","meshoptimizer":"/m/meshoptimizer/index.js"}}</script>';
const server = createServer((q, r) => { const u = decodeURIComponent(q.url); try { r.setHeader('content-type', /js$/.test(u) ? 'text/javascript' : u === '/' ? 'text/html' : /wasm$/.test(u) ? 'application/wasm' : 'application/octet-stream'); r.end(u === '/' ? page : readFileSync(u.startsWith('/m/') ? join(modules, 'node_modules', u.slice(3)) : join(sources, u.slice(3)))); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function pack(car) { // runs in the page
  const THREE = await import('three'), { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js'), { MeshoptSimplifier: S } = await import('meshoptimizer'); await S.ready;
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/m/three/examples/jsm/libs/draco/gltf/')), load = async (f) => (await loader.loadAsync('/s/' + f)).scene, V = THREE.Vector3;
  const root = new THREE.Group(), body = await load(car.file); root.add(body);
  if (car.wheels) for (const [k, at] of Object.entries((await (await fetch('/s/' + car.wheels)).json()).wheels)) { const w = await load(car.wheels.replace('vehicle.json', `wheel_${k}.glb`)); w.position.fromArray(at); root.add(w); }
  root.rotation.y = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }[car.front]; root.updateMatrixWorld(true);

  // What each surface is: 0 dull, 1 paint, 2 glass, 3 metal, 4 lamp; null is left out.
  const finish = (m) => {
    const n = m.name; if (car.tyres && /rubber/i.test(n)) return 9; const see = m.transparent || m.transmission > 0;
    if (/^plate|BD_plate|BD_indicator/i.test(n)) return null; // plates of our own; indicators that were stuck on later
    if (/glass2|backglass|red_lens/i.test(n)) return 4;
    if (/lights_glass|BD_lens|hl front/i.test(n)) return null;
    if (/paint|varnish|^bodywork$|mat_body|carrosserie/i.test(n)) return 1;
    if (/^Color_A01/.test(n)) return 4;
    if (/^BD_roof$/.test(n) || see && /glass|window|vitre/i.test(n)) return 2;
    if (/lamp|light|blinker|indicator|phare/i.test(n) && !/chrome|interior/i.test(n)) return 4;
    if (/rubber|tire|tyre/i.test(n)) return 0;
    if (/metal|chrome|wheel|disk|brake|mirror|hoodcap/i.test(n)) return 3;
    return 0;
  };
  const pictures = new Map(), picture = (t) => { if (!t?.image) return null; if (!pictures.has(t)) { const c = new OffscreenCanvas(t.image.width, t.image.height), g = c.getContext('2d'); g.drawImage(t.image, 0, 0); pictures.set(t, g.getImageData(0, 0, c.width, c.height)); } return pictures.get(t); };
  const uv3 = new V(), P = [], N = [], C = [], K = [], srgb = new THREE.Color(), p = [new V(), new V(), new V()], n = new V(), flat = new V(), uv = new THREE.Vector2(), mid = new THREE.Vector2();
  root.traverse((o) => {
    if (!o.isMesh) return; const g = o.geometry, a = g.attributes, ix = g.index, count = ix ? ix.count : a.position.count, turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (const s of g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }]) {
      const m = [o.material].flat()[s.materialIndex], k = finish(m); if (k === null) continue; const image = picture(m.map); if (m.map?.matrixAutoUpdate) m.map.updateMatrix();
      for (let t = s.start; t < s.start + s.count; t += 3) {
        const v = [0, 1, 2].map((i) => (ix ? ix.getX(t + i) : t + i)); v.forEach((i, j) => p[j].fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld)); flat.crossVectors(n.subVectors(p[1], p[0]), uv3.subVectors(p[2], p[0])); if (flat.lengthSq() === 0) continue; flat.normalize();
        if (image) { mid.set(0, 0); for (const i of v) mid.add(uv.fromBufferAttribute(a.uv, i)); mid.divideScalar(3); }
        const cols = []; let clear = 0;
        for (const i of v) { srgb.copy(m.color); if (image) { uv.fromBufferAttribute(a.uv, i).lerp(mid, .35).applyMatrix3(m.map.matrix); const x = Math.floor((uv.x - Math.floor(uv.x)) * image.width) % image.width, y = Math.floor((uv.y - Math.floor(uv.y)) * image.height) % image.height, q = (y * image.width + x) * 4, d = image.data; if (d[q + 3] < 40) clear++; const l = new THREE.Color().setRGB(d[q] / 255, d[q + 1] / 255, d[q + 2] / 255, THREE.SRGBColorSpace); srgb.multiply(l); } if (k === 1 && !image) srgb.set('#fff'); if (k === 2) srgb.set('#0d1215'); if (k === 3) srgb.multiplyScalar(.62); srgb.convertLinearToSRGB(); cols.push(...[srgb.r, srgb.g, srgb.b].map((c) => Math.round(Math.min(1, c) * 31) / 31)); }
        if (clear === 3 && k !== 2) continue;
        v.forEach((i, j) => { P.push(p[j].x, p[j].y, p[j].z); if (a.normal) { n.fromBufferAttribute(a.normal, i).applyMatrix3(turn).normalize(); if (n.lengthSq() < .5) n.copy(flat); } else n.copy(flat); N.push(n.x, n.y, n.z); }); C.push(...cols); K.push(k);
      }
    }
  });
  const box = new THREE.Box3().setFromArray(P), scale = car.length / (box.max.z - box.min.z), cz = (box.max.z + box.min.z) / 2; // the wing mirrors are alike, so the middle is the middle of the car
  const cx = (box.max.x + box.min.x) / 2; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - cx) * scale; P[i + 1] = (P[i + 1] - box.min.y) * scale; P[i + 2] = (P[i + 2] - cz) * scale; }

  if (car.tyres) { // the model's own tyres are in shreds: a plain one takes the place of each
    const wheel = new Map(); K.forEach((k, t) => { if (k !== 9) return; for (let j = 0; j < 9; j += 3) { const [x, y, z] = [P[t * 9 + j], P[t * 9 + j + 1], P[t * 9 + j + 2]]; if (y < .8) { const q = `${x > 0},${z > 0}`; (wheel.get(q) ?? wheel.set(q, new THREE.Box3()).get(q)).expandByPoint(new V(x, y, z)); } } P.fill(0, t * 9, t * 9 + 9); K[t] = 0; });
    const mid = (f) => [...wheel.values()].map(f).sort((a, b) => a - b)[1], R = mid((b) => b.max.y - b.min.y) / 2, w = mid((b) => b.max.x - b.min.x) / 2, out = mid((b) => Math.max(b.max.x, -b.min.x)) - w; // all four alike
    for (const b of wheel.values()) { const c = b.getCenter(new V()); const pair = [...wheel.values()].filter((o) => o.min.z * b.min.z > 0).sort((o, q) => o.max.z - o.min.z - q.max.z + q.min.z)[0]; c.x = Math.sign(c.x) * out; c.y = R; c.z = (pair.min.z + pair.max.z) / 2; // scraps lying about widen the box on one side
      const g = new THREE.LatheGeometry([[.74, -.86], [.8, -1], [.94, -1], [1, -.82], [1, .82], [.94, 1], [.8, 1], [.74, .86]].map(([u, v]) => new THREE.Vector2(u * R, v * w)), 36).rotateZ(Math.PI / 2).translate(c.x, c.y, c.z).toNonIndexed(), a = g.attributes; P.push(...a.position.array); N.push(...a.normal.array); for (let i = 0; i < a.position.count; i++) C.push(.13, .13, .14); for (let i = 0; i < a.position.count / 3; i++) K.push(0); }
  }
  // Clear covers over lamps are low; a window reaches up to the roof. The covers go, so that the lamps show.
  const spot = (i) => `${Math.round(P[i] * 300)},${Math.round(P[i + 1] * 300)},${Math.round(P[i + 2] * 300)}`, group = new Map(), top = new Map(), find = (k) => { while (group.get(k) !== k) k = group.get(k); return k; };
  K.forEach((k, t) => { if (k !== 2) return; const [a, b, c] = [0, 3, 6].map((j) => spot(t * 9 + j)); for (const q of [a, b, c]) if (!group.has(q)) group.set(q, q); for (const q of [b, c]) group.set(find(q), find(a)); });
  K.forEach((k, t) => { if (k === 2) for (const j of [1, 4, 7]) { const g = find(spot(t * 9)); top.set(g, Math.max(top.get(g) ?? 0, P[t * 9 + j])); } });
  const roof = (box.max.y - box.min.y) * scale; K.forEach((k, t) => { if (k === 2 && top.get(find(spot(t * 9))) < roof * .73) P.fill(0, t * 9, t * 9 + 9); });

  // Look from all around and note which triangles are seen, and from which side.
  const T = K.length, R = 1300, ids = new Uint8Array(T * 9), seen = new Uint32Array(T), behind = new Uint32Array(T); for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) ids.set([(t + 1) & 255, (t + 1) >> 8 & 255, (t + 1) >> 16], t * 9 + j * 3);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('id', new THREE.BufferAttribute(ids, 3, true)), renderer = new THREE.WebGLRenderer(), target = new THREE.WebGLRenderTarget(R, R), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-3, 3, 3, -3, .1, 40), px = new Uint8Array(R * R * 4);
  scene.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute vec3 id; varying vec3 v; void main(){ v = id; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; void main(){ gl_FragColor = vec4(v, gl_FrontFacing ? 1. : .5); }' })));
  renderer.setClearColor(0, 0); renderer.setRenderTarget(target);
  for (const [up, around] of [[-6, 12], [6, 16], [18, 16], [34, 12], [55, 8], [89, 1]]) for (let i = 0; i < around; i++) {
    const h = up * Math.PI / 180, a = (i + up / 40) / around * Math.PI * 2; eye.position.set(Math.cos(h) * Math.sin(a), Math.sin(h), Math.cos(h) * Math.cos(a)).multiplyScalar(12); eye.position.y += .8; eye.lookAt(0, .8, 0); renderer.render(scene, eye); renderer.readRenderTargetPixels(target, 0, 0, R, R, px);
    for (let q = 0; q < px.length; q += 4) if (px[q + 3]) { const t = px[q] + px[q + 1] * 256 + px[q + 2] * 65536 - 1; if (px[q + 3] > 200) seen[t]++; else behind[t]++; }
  }
  // Slivers fall between the pixels: a triangle also stays if two of its corners belong to seen ones of the same finish.
  const real = new THREE.Box3(), corner = new V(); for (let t = 0; t < T; t++) if (seen[t] + behind[t] > 2) for (let j = 0; j < 9; j += 3) real.expandByPoint(corner.fromArray(P, t * 9 + j)); // hidden leftovers of a model do not count for its size
  const again = car.length / (real.max.z - real.min.z), mz = (real.max.z + real.min.z) / 2, mx = (real.max.x + real.min.x) / 2; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - mx) * again; P[i + 1] = (P[i + 1] - real.min.y) * again; P[i + 2] = (P[i + 2] - mz) * again; }
  const at = (i, k) => `${Math.round(P[i] * 500)},${Math.round(P[i + 1] * 500)},${Math.round(P[i + 2] * 500)},${k}`, touched = new Set(); for (let t = 0; t < T; t++) if (seen[t] + behind[t] > 2) for (let j = 0; j < 3; j++) touched.add(at(t * 9 + j * 3, K[t]));
  const pos = [], att = [], index = [], known = new Map(); let kept = 0;
  for (let t = 0; t < T; t++) {
    if (seen[t] + behind[t] <= 2 && [0, 3, 6].filter((j) => touched.has(at(t * 9 + j, K[t]))).length < 2) continue; kept++;
    const o = t * 9, flip = behind[t] > seen[t], a = new V(P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]).cross(new V(P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2])); if (flip) a.negate();
    for (const j of flip ? [0, 6, 3] : [0, 3, 6]) {
      const i = o + j, s = a.x * N[i] + a.y * N[i + 1] + a.z * N[i + 2] < 0 ? -1 : 1, e = [Math.round(P[i] * 1000), Math.round(P[i + 1] * 1000), Math.round(P[i + 2] * 1000), ...[0, 1, 2].map((q) => Math.round(N[i + q] * s * 24)), ...[0, 1, 2].map((q) => Math.round(C[i + q] * 31)), K[t]], key = e.join();
      let v = known.get(key); if (v === undefined) { known.set(key, v = pos.length / 3); pos.push(e[0] / 1000, e[1] / 1000, e[2] / 1000); att.push(e[3] / 24, e[4] / 24, e[5] / 24, e[6] / 31, e[7] / 31, e[8] / 31, e[9]); } index.push(v);
    }
  }
  const positions = Float32Array.from(pos), attributes = Float32Array.from(att), size = [2, 1, 0].map((k) => { let m = 0; for (let i = k; i < pos.length; i += 3) m = Math.max(m, Math.abs(pos[i])); return m; });

  // The plates stand on the surface in the middle of the front and the rear.
  const solid = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)).setIndex(index), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const plates = car.plates.map((h, e) => { const d = e ? -1 : 1, reach = (y) => Math.max(...[-.22, -.11, 0, .11, .22].map((x) => { ray.set(new V(x, y, d * 5), new V(0, 0, -d)); const r = ray.intersectObject(solid)[0]; return r ? r.point.z * d : -9; })), a = reach(h + .045), b = reach(h - .045); return [h, d * Math.round((Math.max(a, b) + .012) * 1000) / 1000, e ? Math.round(Math.max(-.1, Math.min(.35, Math.atan2(b - a, .09))) * 100) / 100 : 0]; });

  // From afar the many seams of a model only get in the way: corners within 2 cm of the same finish become one, with the mean normal and colour.
  const cells = new Map(), sum = [], small = []; for (let t = 0; t < index.length; t += 3) {
    const v = [0, 1, 2].map((j) => { const i = index[t + j], q = [0, 1, 2].map((k) => Math.round(positions[i * 3 + k] * 50)), key = `${q},${attributes[i * 7 + 6]}`; let c = cells.get(key); if (c === undefined) { cells.set(key, c = sum.length); sum.push([0, 0, 0, 0, 0, 0, 0, 0, 0, attributes[i * 7 + 6], 0]); } return c; }); if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(positions, index[t + j] * 3)), area = b.sub(a).cross(c.sub(a)).length() + 1e-7; small.push(...v);
    v.forEach((c, j) => { const i = index[t + j], s = sum[c]; for (let k = 0; k < 3; k++) { s[k] += positions[i * 3 + k] * area; s[3 + k] += attributes[i * 7 + k] * area; s[6 + k] += attributes[i * 7 + 3 + k] * area; } s[10] += area; });
  }
  const fine = [positions, attributes, index], coarse = [new Float32Array(sum.length * 3), new Float32Array(sum.length * 7), small];
  sum.forEach((s, i) => { const w = s[10] || 1, l = Math.hypot(s[3], s[4], s[5]) || 1; for (let k = 0; k < 3; k++) { coarse[0][i * 3 + k] = s[k] / w; coarse[1][i * 7 + k] = s[3 + k] / l; coarse[1][i * 7 + 3 + k] = s[6 + k] / w; } coarse[1][i * 7 + 6] = s[9]; });

  // Three levels of detail, and a dark floor so that nobody looks through the car.
  const [half, high, long] = [size[2], size[1], size[0]], levels = [];
  for (const [triangles, flags, [positions, attributes, index]] of [[11000, ['Permissive'], fine], [2600, ['Prune', 'Permissive'], fine], [900, ['Permissive'], coarse]]) {
    const slim = (l, n) => [...S.simplifyWithAttributes(Uint32Array.from(l), positions, 3, attributes, 7, [.4, .4, .4, .5, .5, .5, .6], null, Math.min(l.length, n * 3), 1, flags)[0]], pane = (v) => attributes[v * 7 + 6] === 2;
    const panes = [], rest = []; for (let t = 0; t < index.length; t += 3) (pane(index[t]) ? panes : rest).push(index[t], index[t + 1], index[t + 2]);
    const forGlass = Math.min(panes.length / 3, Math.round(triangles * .18)), ix = [...slim(panes, forGlass), ...slim(rest, triangles - forGlass)]; // windows on their own, or they would be the first to go
    const slot = new Map(), order = [], ind = []; for (const v of ix) { if (!slot.has(v)) { slot.set(v, order.length); order.push(v); } ind.push(slot.get(v)); }
    const f = order.length, w = half * .74, l = long * .9, count = f + 4, X = new Int16Array(count * 3), Q = new Int8Array(count * 4), L = new Uint8Array(count * 4);
    order.forEach((v, i) => { for (let k = 0; k < 3; k++) { X[i * 3 + k] = Math.round(positions[v * 3 + k] * 1000); Q[i * 4 + k] = Math.round(attributes[v * 7 + k] * 127); L[i * 4 + k] = Math.round(attributes[v * 7 + 3 + k] * 255); } L[i * 4 + 3] = attributes[v * 7 + 6]; });
    [[-w, -l], [-w, l], [w, l], [w, -l]].forEach(([x, z], i) => { X.set([x * 1000, 230, z * 1000], (f + i) * 3); Q.set([0, 127, 0, 0], (f + i) * 4); L.set([8, 8, 9, 0], (f + i) * 4); }); ind.push(f, f + 1, f + 2, f, f + 2, f + 3);
    levels.push({ count, triangles: ind.length / 3, X: [...X], Q: [...Q], L: [...L], I: ind });
  }
  renderer.dispose(); renderer.forceContextLoss(); return { size: [half * 2, high, long * 2], plates, levels, from: T, kept };
}
const source = pack.toString(), done = []; let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (next < list.length) { const i = next++, p = await browser.newPage(), t = Date.now(); p.on('pageerror', (e) => console.log(list[i].id, e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`); done[i] = await p.evaluate(`(${source})(${JSON.stringify(list[i])})`); await p.close(); const d = done[i]; console.log(list[i].id, d.from, 'triangles, seen', d.kept, '→', d.levels.map((l) => l.triangles).join(' '), 'size', d.size.map((v) => v.toFixed(2)).join(' '), 'plates', JSON.stringify(d.plates), Date.now() - t, 'ms'); } }));
await browser.close(); server.close();

const parts = []; let at = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = at; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
const models = list.map(({ id, name, share, colours, author, from, licence }, i) => ({ id, name, share, colours, size: done[i].size.map((v) => Math.round(v * 100) / 100), plates: done[i].plates, author, from, licence, levels: done[i].levels.map((l) => [l.count, l.I.length, put(Int16Array.from(l.X)), put(Int8Array.from(l.Q)), put(Uint8Array.from(l.L)), put(Uint16Array.from(l.I))]) }));
const all = JSON.stringify(gzipSync(Buffer.concat(parts), { level: 9 }).toString('base64')); // zipped inside a json file, since shared pages do not serve .bin files
if (!only) { writeFileSync(join(out, 'shapes.json'), all); writeFileSync(join(out, 'cars.json'), JSON.stringify({ models })); } console.log((all.length / 1e6).toFixed(2), 'MB');
