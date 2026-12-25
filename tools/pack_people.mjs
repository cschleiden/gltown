// Turns Microsoft Rocketbox avatars and animations (MIT) into small files for the game.
// usage: CHROME=... node pack_people.mjs URL OUT [NAME ...]   (only these avatars when named) where URL serves i.html (import map for three), three/ and repo/ (a checkout of Microsoft-Rocketbox)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const [url, out, ...only] = process.argv.slice(2), A = 'Assets/Avatars/', M = 'Assets/Animations/all_animations_max_motextr_';
const people = ['Adults/Male_Adult_20', 'Adults/Male_Adult_04', 'Adults/Female_Adult_01', 'Adults/Female_Adult_03', 'Adults/Female_Adult_06', 'Adults/Female_Adult_09', 'Adults/Female_Adult_12', 'Adults/Male_Adult_01', 'Adults/Male_Adult_08', 'Adults/Male_Adult_11', 'Adults/Male_Adult_15', 'Professions/Business_Male_03'];
const moves = { walk: 'xy/$_walk_neutral_01', run: 'xy/$_run_neutral_01', idle: 'static/$_idle_breathe_01' };
const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage(); p.on('pageerror', (e) => console.log(e.message)); await p.goto(url);
const { files, facts } = await p.evaluate(async ({ people, moves, A, M }) => {
  const THREE = await import('three'), { FBXLoader } = await import('./three/examples/jsm/loaders/FBXLoader.js'), { mergeVertices } = await import('./three/examples/jsm/utils/BufferGeometryUtils.js');
  const load = (f) => new FBXLoader().loadAsync('repo/' + f), files = {}, facts = [], r = (v, k = 1e4) => Math.round(v * k) / k;
  const pack = (head, arrays) => { // a JSON head, then the arrays one after the other
    const parts = []; let at = 0; head.arrays = {}; for (const [k, a] of Object.entries(arrays)) { at = Math.ceil(at / 4) * 4; head.arrays[k] = [a.constructor.name, at, a.length]; parts.push([at, a]); at += a.byteLength; }
    let text = JSON.stringify(head); text += ' '.repeat((4 - (new TextEncoder().encode(text).length + 4) % 4) % 4); const h = new TextEncoder().encode(text), all = new Uint8Array(4 + h.length + at); new DataView(all.buffer).setUint32(0, h.length, true); all.set(h, 4); for (const [o, a] of parts) all.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 4 + h.length + o);
    let s = ''; for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192)); return btoa(s);
  };
  for (const name of people) {
    const g = await load(`${A}${name}/Export/${name.split('/')[1]}.fbx`); g.updateMatrixWorld(true); let mesh; g.traverse((o) => { if (o.isSkinnedMesh) mesh ??= o; });
    const src = mesh.geometry, q = src.attributes, n = q.position.count, part = new Float32Array(n), mats = [mesh.material].flat(); let bad = 0;
    for (const s of src.groups.length ? src.groups : [{ start: 0, count: n, materialIndex: 0 }]) { const k = /opacity/.test(mats[s.materialIndex].name) ? 2 : /head/.test(mats[s.materialIndex].name) ? 1 : 0; for (let i = s.start; i < s.start + s.count; i++) part[i] = k; }
    const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { let u = q.uv.getX(i), v = q.uv.getY(i); if (u < -.01 || u > 1.01 || v < -.01 || v > 1.01) bad++; u -= Math.floor(u - 1e-6); v -= Math.floor(v - 1e-6); uv.set(part[i] === 0 ? [u * 2 / 3, v] : part[i] === 1 ? [2 / 3 + u / 3, .5 + v / 2] : [2 / 3 + u / 3, v / 2], i * 2); }
    const bones = mesh.skeleton.bones, used = new Set(), geo = new THREE.BufferGeometry(); let P = mesh.matrixWorld; const pos = q.position.clone(), nor = q.normal.clone(); pos.applyMatrix4(mesh.bindMatrix); nor.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix));
    geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', q.skinIndex.clone()); geo.setAttribute('skinWeight', q.skinWeight.clone());
    const m = mergeVertices(geo, 1e-3), a = m.attributes, c = a.position.count, W = new Uint8Array(c * 4), I = new Uint8Array(c * 4), N = new Int8Array(c * 3), X = new Int16Array(c * 3), U = new Uint16Array(c * 2);
    for (let i = 0; i < c; i++) { const w = [0, 1, 2, 3].map((k) => a.skinWeight.getComponent(i, k)), t = w.reduce((x, y) => x + y) || 1; let left = 255; for (let k = 3; k >= 0; k--) { const v = k ? Math.round(w[k] / t * 255) : left; W[i * 4 + k] = v; left -= v; I[i * 4 + k] = a.skinIndex.getComponent(i, k); } for (let k = 0; k < 3; k++) { N[i * 3 + k] = Math.round(a.normal.getComponent(i, k) * 127); X[i * 3 + k] = Math.round(a.position.getComponent(i, k) * 100); } U[i * 2] = Math.round(a.uv.getX(i) * 65535); U[i * 2 + 1] = Math.round(a.uv.getY(i) * 65535); }
    const list = [...bones]; for (const o of bones) for (let u = o.parent; u?.isBone && !list.includes(u); u = u.parent) list.push(u); // parents that carry no skin
    const inverse = new Float32Array(bones.length * 16); mesh.skeleton.boneInverses.forEach((x, i) => inverse.set(x.elements, i * 16));
    files[name.split('/')[1] + '.bin'] = pack({ skinned: bones.length, bones: list.map((o) => [o.name, list.indexOf(o.parent), o.position.toArray().map((v) => r(v)), o.quaternion.toArray().map((v) => r(v, 1e6))]) }, { position: X, normal: N, uv: U, skinIndex: I, skinWeight: W, index: Uint16Array.from(m.index.array), inverse });
    const root = list.filter((o) => !list.includes(o.parent)); facts.push([name, c, m.index.count / 3, 'uv out', bad, 'roots', root.map((o) => o.name + '<' + o.parent?.type), 'hip', root[0].position.y, 'bind', mesh.bindMatrix.elements.map((v) => r(v))]);
  }
  for (const sex of ['m', 'f']) for (const [k, f] of Object.entries(moves)) {
    const g = await load(`${M}${f.replace('$', sex)}.max.fbx`), clip = g.animations[0], names = [], T = clip.tracks.find((t) => t.name === 'Bip01.position'), n = T.times.length, rows = [];
    for (const t of clip.tracks) { const [bone, what] = t.name.split('.'); if (what !== 'quaternion' || /Nub|Footsteps|Finger|Eye|Jaw|Lip|Brow|Cheek|Mouth|Tongue|Lid|Ponytail/i.test(bone)) continue; names.push(bone); const o = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = Math.round((t.times.length === n ? t.values[i * 4 + j] : t.values[j]) * 32767); rows.push(o); }
    const Q = new Int16Array(rows.length * n * 4); rows.forEach((o, i) => Q.set(o, i * n * 4)); const v = T.values, e = (n - 1) * 3, went = Math.hypot(v[e] - v[0], v[e + 2] - v[2]);
    const place = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = i / (n - 1); place.set([v[i * 3] - v[0] - (v[e] - v[0]) * s, v[i * 3 + 1], v[i * 3 + 2] - v[2] - (v[e + 2] - v[2]) * s], i * 3); }
    files[`${sex}_${k}.bin`] = pack({ seconds: r(clip.duration), frames: n, metres: r(went / 100), bones: names }, { place, turn: Q }); facts.push([sex, k, clip.duration, n, went, names.length, [v[0], v[1], v[2]], [v[e], v[e + 1], v[e + 2]]]);
  }
  return { files, facts };
}, { people: only.length ? people.filter((p) => only.includes(p.split('/')[1])) : people, moves, A, M });
for (const [n, s] of Object.entries(files)) writeFileSync(`${out}/${n}`, Buffer.from(s, 'base64'));
for (const f of facts) console.log(JSON.stringify(f)); await b.close();
