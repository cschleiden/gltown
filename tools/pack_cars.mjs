// Makes the parked cars: of each model only what can be seen from outside, in three levels of detail, all in one file.
// usage: CHROME=... node pack_cars.mjs MODULES SOURCES OUT [id,id]   KEEP=folder: finished cars are kept there and only made again after a change.
//  MODULES: a folder after `npm i three meshoptimizer playwright`; SOURCES: from fetch_cars.sh
// How a car drives (drive) is copied along. Each corner has a colour and a finish, plus 8 where it rolls with its wheel and 16 where it only steers with it (see FINISH in web/src/cars.js), so that a car needs no pictures and all cars are drawn at once.
import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join, resolve } from 'node:path'; import { gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
const [modules, sources, out, only] = process.argv.slice(2), { chromium } = createRequire(resolve(modules, 'x.js'))('playwright');
const list = JSON.parse(readFileSync(new URL('cars.json', import.meta.url))).models.filter((m) => !only || only.split(',').includes(m.id));
const page = '<!doctype html><script type="importmap">{"imports":{"three":"/m/three/build/three.module.js","three/":"/m/three/","meshoptimizer":"/m/meshoptimizer/index.js"}}</script>';
const server = createServer((q, r) => { const u = decodeURIComponent(q.url); try { r.setHeader('content-type', /js$/.test(u) ? 'text/javascript' : u === '/' ? 'text/html' : /wasm$/.test(u) ? 'application/wasm' : 'application/octet-stream'); r.end(u === '/' ? page : readFileSync(u.startsWith('/m/') ? join(modules, 'node_modules', u.slice(3)) : join(sources, u.slice(3)))); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function pack(car) { // runs in the page
  const THREE = await import('three'), { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js'), { MeshoptSimplifier: S } = await import('meshoptimizer'), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await S.ready;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(new DRACOLoader().setDecoderPath('/m/three/examples/jsm/libs/draco/gltf/')), load = async (f) => (await loader.loadAsync('/s/' + f)).scene, V = THREE.Vector3;
  const root = new THREE.Group(), body = await load(car.file); root.add(body);
  if (car.wheels) for (const [k, at] of Object.entries((await (await fetch('/s/' + car.wheels)).json()).wheels)) { const w = await load(car.wheels.replace('vehicle.json', `wheel_${k}.glb`)); w.position.fromArray(at); root.add(w); }
  root.rotation.y = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }[car.front]; root.updateMatrixWorld(true);

  // What each surface is: 0 dull, 1 paint, 2 glass, 3 metal, 4 lamp, 5 glossy with a colour of its own; null is left out.
  const tyre = new RegExp(car.tyre), skip = car.skip && new RegExp(car.skip), still = /caliper|brakes_0|mesh_Brake[FR]|brake tr/i; // still: what sits at a wheel and does not roll
  const finish = (m, node) => {
    const n = m.name; if (skip?.test(`${node}/${n}`)) return null; if (car.finish?.[n] !== undefined) return car.finish[n]; if (tyre.test(`${node}/${n}`)) return 9; const see = m.transparent || m.transmission > 0;
    if (/^plate|BD_plate|BD_indicator|^License_Plate/i.test(n)) return null; // plates of our own; indicators that were stuck on later
    // The parts of the OpenX Assets.
    if (/^(Body|Paint)$/.test(n)) return 1; if (n === 'Body_Glass') return 2; if (/^Lens_Clear$/.test(n)) return null; if (/^(Lamp_|Lens_|Reflector|Headlight|Brakelight|Signallight)/.test(n)) return 4;
    if (/^(Body_Alt|Black_Gloss|Pixel_Trim|Garnish)/.test(n)) return 5; if (/^(Mirror_Glass|Chrome|Rim|Steel|Metal|Brake_Disc)/.test(n)) return 3;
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
  const uv3 = new V(), P = [], N = [], C = [], K = [], H = [], srgb = new THREE.Color(), p = [new V(), new V(), new V()], n = new V(), flat = new V(), uv = new THREE.Vector2(), mid = new THREE.Vector2();
  root.traverse((o) => {
    if (!o.isMesh) return; const g = o.geometry, a = g.attributes, ix = g.index, count = ix ? ix.count : a.position.count, turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (const s of g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }]) {
      const m = [o.material].flat()[s.materialIndex], k = finish(m, o.name); if (k === null) continue; const image = car.plain && k === 1 ? null : picture(m.map); if (m.map?.matrixAutoUpdate) m.map.updateMatrix();
      for (let t = s.start; t < s.start + s.count; t += 3) {
        const v = [0, 1, 2].map((i) => (ix ? ix.getX(t + i) : t + i)); v.forEach((i, j) => p[j].fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld)); flat.crossVectors(n.subVectors(p[1], p[0]), uv3.subVectors(p[2], p[0])); if (flat.lengthSq() === 0) continue; flat.normalize();
        if (image) { mid.set(0, 0); for (const i of v) mid.add(uv.fromBufferAttribute(a.uv, i)); mid.divideScalar(3); }
        const cols = []; let clear = 0;
        for (const i of v) { srgb.copy(m.color); if (image) { uv.fromBufferAttribute(a.uv, i).lerp(mid, .35).applyMatrix3(m.map.matrix); const x = Math.floor((uv.x - Math.floor(uv.x)) * image.width) % image.width, y = Math.floor((uv.y - Math.floor(uv.y)) * image.height) % image.height, q = (y * image.width + x) * 4, d = image.data; if (d[q + 3] < 40) clear++; const l = new THREE.Color().setRGB(d[q] / 255, d[q + 1] / 255, d[q + 2] / 255, THREE.SRGBColorSpace); srgb.multiply(l); } if (k === 1 && !image) srgb.set('#fff'); if (k === 2) srgb.set('#0d1215'); if (k === 3) srgb.multiplyScalar(.62); srgb.convertLinearToSRGB(); cols.push(...[srgb.r, srgb.g, srgb.b].map((c) => Math.round(Math.min(1, c) * 31) / 31)); }
        if (clear === 3 && k !== 2) continue;
        v.forEach((i, j) => { P.push(p[j].x, p[j].y, p[j].z); if (a.normal) { n.fromBufferAttribute(a.normal, i).applyMatrix3(turn).normalize(); if (n.lengthSq() < .5) n.copy(flat); } else n.copy(flat); N.push(n.x, n.y, n.z); }); C.push(...cols); K.push(k); H.push(still.test(`${o.name}/${m.name}`));
      }
    }
  });
  const box = new THREE.Box3().setFromArray(P), scale = car.length / (box.max.z - box.min.z), cz = (box.max.z + box.min.z) / 2; // the wing mirrors are alike, so the middle is the middle of the car
  const cx = (box.max.x + box.min.x) / 2; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - cx) * scale; P[i + 1] = (P[i + 1] - box.min.y) * scale; P[i + 2] = (P[i + 2] - cz) * scale; }

  // Wheels: a round tyre takes the place of the model's own, which come torn or half hidden, and the rim is kept apart from the body, so that both can roll.
  const quarter = (x, z) => (z > 0 ? 0 : 2) + (x > 0 ? 0 : 1), boxes = [0, 1, 2, 3].map(() => new THREE.Box3()), W = new Uint8Array(4e6); // W: 0 the body, 1 to 4 a rim (front left, front right, rear left, rear right), 5 to 8 what stands still beside it, 9 a tyre
  K.forEach((k, t) => { if (k === 9) for (let j = 0; j < 9; j += 3) { const [x, y, z] = P.slice(t * 9 + j, t * 9 + j + 3); if (y < .85) boxes[quarter(x, z)].expandByPoint(new V(x, y, z)); } });
  const whole = boxes.filter((b) => !b.isEmpty()), middle = (f) => whole.map(f).sort((a, b) => a - b)[Math.floor((whole.length - 1) / 2)], R0 = middle((b) => b.max.y - b.min.y) / 2, half0 = middle((b) => b.max.x - b.min.x) / 2, out = middle((b) => Math.max(b.max.x, -b.min.x)) - half0, low = middle((b) => b.min.y); // all four alike
  const axles = [1, -1].map((s) => { const b = whole.filter((b) => (b.min.z + b.max.z) * s > 0).sort((o, q) => o.max.z - o.min.z - q.max.z + q.min.z)[0]; return (b.min.z + b.max.z) / 2; }), hub = { R: R0, half: half0, out, y: low + R0, front: axles[0], rear: axles[1] }; // scraps lying about widen the box on one side
  const from = (x, y, z) => Math.hypot(y - hub.y, z - (z > 0 ? hub.front : hub.rear)), inner = []; K.forEach((k, t) => { if (k === 9) for (let j = 0; j < 9; j += 3) { const r = from(P[t * 9 + j], P[t * 9 + j + 1], P[t * 9 + j + 2]); if (r < R0 * 1.05) inner.push(r); } });
  hub.rim = car.rim ? car.rim * R0 : inner.sort((a, b) => a - b)[Math.floor(inner.length * .03)]; const edge = hub.rim + (car.rim ? 0 : .025);
  K.forEach((k, t) => { const v = [0, 3, 6].map((j) => P.slice(t * 9 + j, t * 9 + j + 3)), near = v.every(([x, y, z]) => Math.abs(x) > out - half0 - .03 && from(x, y, z) < edge); if (near && (k !== 9 || car.rim)) { W[t] = 1 + quarter(v[0][0], v[0][2]) + (H[t] ? 4 : 0); if (k === 9) K[t] = 3; else if (k === 1) K[t] = 0; } else if (k === 9 || near) { P.fill(0, t * 9, t * 9 + 9); K[t] = 0; } });
  const round = (h, seg, points) => { const g = new THREE.LatheGeometry(points.map(([u, v]) => new THREE.Vector2(u < 0 ? h.rim - .012 : h.rim + (h.R - h.rim) * u, v * h.half)), seg).rotateZ(-Math.PI / 2); return g; }; // points: from the rim (0) to the tread (1), and across from inside (-1) to outside (1)
  for (const i of [0, 1, 2, 3]) { const g = round(hub, 36, [[0, -.8], [.5, -1], [1, -.8], [1, .8], [.5, 1], [0, .8]]).toNonIndexed(), a = g.translate(i % 2 ? -out : out, hub.y, i < 2 ? hub.front : hub.rear).attributes; W.fill(9, K.length, K.length + a.position.count / 3); P.push(...a.position.array); N.push(...a.normal.array); for (let k = 0; k < a.position.count; k++) C.push(.13, .13, .14); for (let k = 0; k < a.position.count / 3; k++) K.push(0); } // for now, so that they hide what lies behind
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
  // The rims once more without the body, since they turn: what the wing hides now is seen later. Each side from its own side only.
  const all = Float32Array.from(P); for (const side of [1, -1]) { const at = geo.attributes.position; for (let t = 0; t < T; t++) for (let j = 0; j < 9; j++) at.array[t * 9 + j] = W[t] && P[t * 9] * side > 0 ? all[t * 9 + j] : 0; at.needsUpdate = true;
    for (const up of [-.35, 0, .4]) for (const turn of [-1, -.5, 0, .5, 1]) { eye.position.set(side * 12 * Math.cos(turn), 12 * up, 12 * Math.sin(turn)); eye.lookAt(0, .4, 0); renderer.render(scene, eye); renderer.readRenderTargetPixels(target, 0, 0, R, R, px); for (let q = 0; q < px.length; q += 4) if (px[q + 3]) { const t = px[q] + px[q + 1] * 256 + px[q + 2] * 65536 - 1; if (px[q + 3] > 200) seen[t]++; else behind[t]++; } } }
  // Slivers fall between the pixels: a triangle also stays if two of its corners belong to seen ones of the same finish.
  const real = new THREE.Box3(), corner = new V(); for (let t = 0; t < T; t++) if (seen[t] + behind[t] > 2) for (let j = 0; j < 9; j += 3) real.expandByPoint(corner.fromArray(P, t * 9 + j)); // hidden leftovers of a model do not count for its size
  const again = car.length / (real.max.z - real.min.z), mz = (real.max.z + real.min.z) / 2, mx = (real.max.x + real.min.x) / 2; for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - mx) * again; P[i + 1] = (P[i + 1] - real.min.y) * again; P[i + 2] = (P[i + 2] - mz) * again; }
  for (const k of ['R', 'half', 'out', 'rim']) hub[k] *= again; hub.y = (hub.y - real.min.y) * again; for (const k of ['front', 'rear']) hub[k] = (hub[k] - mz) * again;
  const at = (i, k) => `${Math.round(P[i] * 500)},${Math.round(P[i + 1] * 500)},${Math.round(P[i + 2] * 500)},${k}`, touched = new Set(); for (let t = 0; t < T; t++) if (seen[t] + behind[t] > 2) for (let j = 0; j < 3; j++) touched.add(at(t * 9 + j * 3, K[t]));
  const pos = [], att = [], sums = [], index = [], rims = [0, 1, 2, 3].map(() => []), stays = [0, 1, 2, 3].map(() => []), known = new Map(); let kept = 0;
  for (let t = 0; t < T; t++) {
    if (W[t] === 9) continue; const into = W[t] ? W[t] < 5 ? rims[W[t] - 1] : stays[W[t] - 5] : index;
    if (seen[t] + behind[t] <= 2 && [0, 3, 6].filter((j) => touched.has(at(t * 9 + j, K[t]))).length < 2) continue; kept++;
    const o = t * 9, flip = behind[t] > seen[t], a = new V(P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]).cross(new V(P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2])); if (flip) a.negate();
    for (const j of flip ? [0, 6, 3] : [0, 3, 6]) {
      const i = o + j, s = a.x * N[i] + a.y * N[i + 1] + a.z * N[i + 2] < 0 ? -1 : 1, e = [Math.round(P[i] * 1000), Math.round(P[i + 1] * 1000), Math.round(P[i + 2] * 1000), ...[0, 1, 2].map((q) => Math.round(N[i + q] * s * 24)), ...[0, 1, 2].map((q) => Math.round(C[i + q] * 31)), K[t]], key = e.join();
      let v = known.get(key); if (v === undefined) { known.set(key, v = pos.length / 3); pos.push(e[0] / 1000, e[1] / 1000, e[2] / 1000); att.push(0, 0, 0, e[6] / 31, e[7] / 31, e[8] / 31, e[9]); sums.push(0, 0, 0); } for (const q of [0, 1, 2]) sums[v * 3 + q] += N[i + q] * s; into.push(v);
    }
  }
  for (let v = 0; v < sums.length / 3; v++) { const l = Math.hypot(sums[v * 3], sums[v * 3 + 1], sums[v * 3 + 2]) || 1; for (const q of [0, 1, 2]) att[v * 7 + q] = sums[v * 3 + q] / l; }
  const positions = Float32Array.from(pos), attributes = Float32Array.from(att), size = [2, 1, 0].map((k) => { let m = 0; for (let i = k; i < pos.length; i += 3) m = Math.max(m, Math.abs(pos[i])); return m; });

  // How much daylight reaches each corner: seen from many sides, is it in front or hidden? What comes from below was thrown back by the road.
  const light = new Float32Array(pos.length / 3), full = new Float32Array(light.length), deep = new THREE.WebGLRenderTarget(R, R, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), far = new Float32Array(R * R * 4), at3 = new THREE.Matrix4();
  geo.attributes.position.array.set(P); geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere(); scene.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float d; void main(){ gl_FragColor = vec4(d, 0., 0., 1.); }' });
  renderer.setRenderTarget(deep); renderer.setClearColor(0, 0); const ways = 56; for (let w = 0; w < ways; w++) {
    const y = 1 - (w + .5) / ways * 1.5, a = w * 2.39996, k = Math.sqrt(1 - y * y), d = new V(k * Math.sin(a), y, k * Math.cos(a)); eye.position.copy(d).multiplyScalar(12); eye.position.y += .8; eye.lookAt(0, .8, 0); eye.updateMatrixWorld(); renderer.render(scene, eye); renderer.readRenderTargetPixels(deep, 0, 0, R, R, far); at3.copy(eye.matrixWorldInverse);
    const strong = y > 0 ? .6 + .4 * y : .3; for (let v = 0; v < light.length; v++) { const n = [0, 1, 2].map((q) => att[v * 7 + q]), c = n[0] * d.x + n[1] * d.y + n[2] * d.z; full[v] += Math.max(0, c) * (y > 0 ? strong : .5); if (c <= .05) continue; corner.fromArray(pos, v * 3); for (const [q, e] of ['x', 'y', 'z'].entries()) corner[e] += n[q] * .012; corner.applyMatrix4(at3); const x = Math.round((corner.x + 3) / 6 * R - .5), z = Math.round((corner.y + 3) / 6 * R - .5), hit = far[(z * R + x) * 4]; if (!hit || hit > -corner.z - .012) light[v] += c * strong; }
  }
  for (let v = 0; v < light.length; v++) light[v] = Math.min(1, light[v] / (full[v] || 1));
  { const rings = new Map(), own = (v) => `${Math.round(Math.hypot(pos[v * 3 + 1] - hub.y, pos[v * 3 + 2] - (pos[v * 3 + 2] > 0 ? hub.front : hub.rear)) * 40)},${Math.round(Math.abs(pos[v * 3]) * 40)}`; for (const l of rims) for (const v of new Set(l)) { const r = rings.get(own(v)) ?? rings.set(own(v), [0, 0]).get(own(v)); r[0] += light[v]; r[1]++; } for (const l of rims) for (const v of new Set(l)) { const r = rings.get(own(v)); light[v] = r[0] / r[1]; } } // a wheel turns: the same all the way round

  // Lamps that are no part of their own in the model: glow has places [x, y, radius] in front and, with a fourth number, behind; what lies there becomes a lamp.
  for (const [x, y, r, back] of car.glow ?? []) for (let t = 0; t < index.length; t += 3) { const v = [0, 1, 2].map((j) => index[t + j]), mid = [0, 1, 2].map((k) => v.reduce((s, i) => s + pos[i * 3 + k], 0) / 3); if (/^[12]$/.test(att[v[0] * 7 + 6]) || (back ? -mid[2] : mid[2]) < car.length / 2 - .5 || Math.hypot(Math.abs(mid[0]) - x, mid[1] - y) > r) continue; for (const i of v) for (const [k, c] of (back ? [.55, .02, .02, 4] : [.85, .85, .82, 4]).entries()) attributes[i * 7 + 3 + k] = att[i * 7 + 3 + k] = c; }

  // Lamps: the middle of those in front and of the red ones behind, on the side of +x.
  const lamps = { head: [0, 0, 0, 0], tail: [0, 0, 0, 0] }; for (let t = 0; t < index.length; t += 3) { const v = index[t]; if (att[v * 7 + 6] !== 4 || pos[v * 3] < .3) continue; const z = pos[v * 3 + 2], red = att[v * 7 + 3] > att[v * 7 + 4] * 1.45, l = z > 1 && !red ? lamps.head : z < -.9 && red ? lamps.tail : null; if (!l || pos[v * 3 + 1] < .42) continue; const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(pos, index[t + j] * 3)), w = b.sub(a).cross(c.sub(a)).length() + 1e-9; for (const k of [0, 1, 2]) l[k] += pos[v * 3 + k] * w; l[3] += w; }
  for (const [k, l] of Object.entries(lamps)) lamps[k] = l[3] ? l.slice(0, 3).map((v) => Math.round(v / l[3] * 100) / 100) : car.lamps[k]; // given by hand where a model has no part for them

  // The plates stand on the surface in the middle of the front and the rear.
  const solid = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3)).setIndex(index), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const plates = car.plates.map((h, e) => { const d = e ? -1 : 1, reach = (y) => Math.max(...[-.22, -.11, 0, .11, .22].map((x) => { ray.set(new V(x, y, d * 5), new V(0, 0, -d)); const r = ray.intersectObject(solid)[0]; return r ? r.point.z * d : -9; })), a = reach(h + .045), b = reach(h - .045); return [h, d * Math.round((Math.max(a, b) + .012) * 1000) / 1000, e ? Math.round(Math.max(-.1, Math.min(.35, Math.atan2(b - a, .09))) * 100) / 100 : 0]; });

  // From afar the many seams of a model only get in the way: corners within 2 cm of the same finish become one, with the mean normal and colour.
  const cells = new Map(), sum = [], small = []; for (let t = 0; t < index.length; t += 3) {
    const v = [0, 1, 2].map((j) => { const i = index[t + j], q = [0, 1, 2].map((k) => Math.round(positions[i * 3 + k] * 50)), key = `${q},${attributes[i * 7 + 6]}`; let c = cells.get(key); if (c === undefined) { cells.set(key, c = sum.length); sum.push([0, 0, 0, 0, 0, 0, 0, 0, 0, attributes[i * 7 + 6], 0, 0]); } return c; }); if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(positions, index[t + j] * 3)), area = b.sub(a).cross(c.sub(a)).length() + 1e-7; small.push(...v);
    v.forEach((c, j) => { const i = index[t + j], s = sum[c]; for (let k = 0; k < 3; k++) { s[k] += positions[i * 3 + k] * area; s[3 + k] += attributes[i * 7 + k] * area; s[6 + k] += attributes[i * 7 + 3 + k] * area; } s[10] += area; s[11] += light[i] * area; });
  }
  const fine = [positions, attributes, index, light], coarse = [new Float32Array(sum.length * 3), new Float32Array(sum.length * 7), small, new Float32Array(sum.length)];
  sum.forEach((s, i) => { const w = s[10] || 1, l = Math.hypot(s[3], s[4], s[5]) || 1; for (let k = 0; k < 3; k++) { coarse[0][i * 3 + k] = s[k] / w; coarse[1][i * 7 + k] = s[3 + k] / l; coarse[1][i * 7 + 3 + k] = s[6 + k] / w; } coarse[1][i * 7 + 6] = s[9]; coarse[3][i] = s[11] / w; });

  // A direction in two numbers of 12 bits (folded onto an octahedron) and the daylight in a third of 8.
  const fold = (x, y, z, light) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, w = z / s; if (y < 0) [u, w] = [(1 - Math.abs(w)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (w < 0 ? -1 : 1)]; return [Math.round((u * .5 + .5) * 4095), Math.round((w * .5 + .5) * 4095), Math.round(Math.max(0, Math.min(1, light)) * 255)]; };

  // Three levels of detail, and a dark floor so that nobody looks through the car.
  const [half, high, long] = [size[2], size[1], size[0]], levels = [];
  for (const [triangles, flags, [positions, attributes, index, light], spokes, seg, profile] of [[11000, ['Permissive'], fine, 1200, 40, [[-1, -.75], [0, -.86], [.3, -1], [.72, -.97], [.94, -.84], [1, -.62], [1, .62], [.94, .84], [.72, .97], [.3, 1], [0, .86], [-1, .75]]], [3600, ['Prune', 'Permissive'], fine, 160, 20, [[0, -.8], [.5, -1], [1, -.75], [1, .75], [.5, 1], [0, .8]]], [850, ['Permissive'], coarse, 18, 9, [[1, -1], [1, 1], [0, 1]]]]) {
    const slim = (l, n) => [...S.simplifyWithAttributes(Uint32Array.from(l), positions, 3, attributes, 7, [.4, .4, .4, .5, .5, .5, .6], null, Math.min(l.length, n * 3), 1, flags)[0]], pane = (v) => attributes[v * 7 + 6] === 2;
    const panes = [], rest = []; for (let t = 0; t < index.length; t += 3) (pane(index[t]) ? panes : rest).push(index[t], index[t + 1], index[t + 2]);
    const forGlass = Math.min(panes.length / 3, Math.round(triangles * .18)), ix = [...slim(panes, forGlass), ...slim(rest, triangles - forGlass)]; // windows on their own, or they would be the first to go
    // Corners in the order they are used. mark: 0 the body, 8 rolls with its wheel, 16 only steers with it; it is added to the finish.
    const slot = new Map(), X = [], Q = [], L = [], ind = [], add = (list, [pos, att, , light], mark) => { for (const v of list) { const key = `${mark}/${v}`; if (!slot.has(key)) { slot.set(key, X.length / 3); for (let k = 0; k < 3; k++) X.push(Math.round(pos[v * 3 + k] * 1000)); Q.push(...fold(att[v * 7], att[v * 7 + 1], att[v * 7 + 2], light[v])); L.push(...[0, 1, 2].map((k) => Math.round(att[v * 7 + 3 + k] * 255)), att[v * 7 + 6] + mark); } ind.push(slot.get(key)); } };
    add(ix, [positions, attributes, index, light], 0); const thin = (l, n) => (l.length <= n * 3 ? l : [...S.simplifyWithAttributes(Uint32Array.from(l), fine[0], 3, fine[1], 7, [.15, .15, .15, .3, .3, .3, .3], null, n * 3, 1, ['Permissive', 'Prune'])[0]]);
    for (const l of rims) add(thin(l, spokes), fine, 8); if (spokes > 100) for (const l of stays) add(thin(l, spokes >> 3), fine, 16);
    for (const i of [0, 1, 2, 3]) { const s = i % 2 ? -1 : 1, g = round(hub, seg, profile.map(([u, v]) => [u, v * s])), a = g.translate(s * hub.out, hub.y, i < 2 ? hub.front : hub.rear).attributes, at = X.length / 3, p = a.position, m = a.normal; for (let k = 0; k < p.count; k++) { X.push(...[p.getX(k), p.getY(k), p.getZ(k)].map((v) => Math.round(v * 1000))); Q.push(...fold(m.getX(k), m.getY(k), m.getZ(k), .5)); L.push(34, 34, 36, 8); } for (const k of g.index.array) ind.push(at + k); }
    const f = X.length / 3, w = half * .74, l = long * .9, count = f + 4;
    [[-w, -l], [-w, l], [w, l], [w, -l]].forEach(([x, z]) => { X.push(Math.round(x * 1000), 230, Math.round(z * 1000)); Q.push(...fold(0, 1, 0, .1)); L.push(8, 8, 9, 0); }); ind.push(f, f + 1, f + 2, f, f + 2, f + 3);
    levels.push({ count, triangles: ind.length / 3, X, Q, L, I: ind });
  }
  renderer.dispose(); renderer.forceContextLoss(); return { size: [half * 2, high, long * 2], plates, lamps, levels, from: T, kept, wheels: { front: hub.front, rear: hub.rear, radius: hub.R, track: hub.out * 2, inside: hub.out - hub.half, outside: hub.out + hub.half, rim: hub.rim } };
}
const source = pack.toString(), done = []; let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => { while (next < list.length) { const i = next++, { share, drive, colours, kind, ...shape } = list[i], kept = process.env.KEEP && join(process.env.KEEP, `${list[i].id}-${createHash('md5').update(source + JSON.stringify(shape)).digest('hex').slice(0, 10)}.json`); if (kept) try { done[i] = JSON.parse(readFileSync(kept)); continue; } catch { /* not made yet */ } const p = await browser.newPage(), t = Date.now(); p.on('pageerror', (e) => console.log(list[i].id, e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`); done[i] = await p.evaluate(`(${source})(${JSON.stringify(list[i])})`); await p.close(); const d = done[i]; if (kept) writeFileSync(kept, JSON.stringify(d)); console.log(list[i].id, d.from, 'triangles, seen', d.kept, '→', d.levels.map((l) => l.triangles).join(' '), 'size', d.size.map((v) => v.toFixed(2)).join(' '), 'plates', JSON.stringify(d.plates), 'lamps', JSON.stringify(d.lamps), Date.now() - t, 'ms'); } }));
await browser.close(); server.close();

// Neighbouring corners are alike, so each number is stored as its difference from the one before, all numbers of a kind together and their low and high bytes apart: that zips to half the size. shape() in web/src/cars.js reads it.
const parts = []; let at = 0; const store = ({ count: n, X, Q, L, I }) => {
  const out = Buffer.alloc(n * 15 + I.length * 2); let o = 0; const plane = (get, wide, m = n) => { let last = 0; for (let i = 0; i < m; i++) { const v = get(i), d = v - last & 65535; last = v; out[o + i] = d; if (wide) out[o + m + i] = d >> 8; } o += m * (wide ? 2 : 1); };
  for (const k of [0, 1, 2]) plane((i) => X[i * 3 + k], true); for (const k of [0, 1]) plane((i) => Q[i * 3 + k], true); plane((i) => Q[i * 3 + 2]); for (const k of [0, 1, 2, 3]) plane((i) => L[i * 4 + k]);
  let top = 0; const back = I.map((v) => { const d = top - v; if (v === top) top++; return d; }); for (const [i, d] of back.entries()) { out[o + i] = d; out[o + I.length + i] = d >> 8; } // how far back each corner was first used; 0 is a new one
  const start = at; parts.push(out); at += out.length; return [n, I.length, start];
};
const models = list.map(({ id, name, kind, share, colours, author, from, licence, drive }, i) => ({ id, name, kind, share, colours, size: done[i].size.map((v) => Math.round(v * 100) / 100), plates: done[i].plates, lamps: done[i].lamps, author, from, licence, wheels: Object.fromEntries(Object.entries(done[i].wheels).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), drive, levels: done[i].levels.map(store) }));
const all = JSON.stringify(gzipSync(Buffer.concat(parts), { level: 9 }).toString('base64')); // zipped inside a json file, since shared pages do not serve .bin files
if (!only) { writeFileSync(join(out, 'shapes.json'), all); writeFileSync(join(out, 'cars.json'), JSON.stringify({ models })); } console.log((all.length / 1e6).toFixed(2), 'MB');
