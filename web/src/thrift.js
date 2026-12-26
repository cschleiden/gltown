// What keeps the game within a phone's memory. Safari closes a page that takes too much, so phones get pictures of half the size (a quarter of the memory),
// and the corners of houses and streets are kept only on the graphics card once they are there. tests/memory.mjs measures it.
import * as THREE from 'three';

export const thrift = { on: false }; // set by main.js before anything is drawn
const halves = new WeakMap();
export function fit(canvas) { // a drawn picture, ready to be a texture; the large one is given back, so draw nothing on it afterwards
  let c = halves.get(canvas); if (c || !thrift.on || canvas.width < 512) return c ?? canvas;
  c = document.createElement('canvas'); c.width = canvas.width / 2; c.height = Math.ceil(canvas.height / 2); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, c.width, c.height); canvas.width = canvas.height = 0; halves.set(canvas, c); return c;
}
export const width = async (blob) => { const b = new DataView(await blob.slice(0, 30).arrayBuffer()), kind = b.getUint32(12); return kind === 0x56503820 ? b.getUint16(26, true) & 0x3fff : kind === 0x5650384c ? (b.getUint32(21, true) & 0x3fff) + 1 : (b.getUint32(24, true) & 0xffffff) + 1; }; // of a .webp file
export const half = async (blob) => (thrift.on ? { resizeWidth: (await width(blob)) >> 1, resizeQuality: 'high' } : {}); // for createImageBitmap

const sources = new WeakMap(); // the same picture is sent to the graphics card once, however many surfaces use it
export function shared(image) { const t = new THREE.Texture(image), s = sources.get(image); if (s) t.source = s; else sources.set(image, t.source); return t; }

function gone() { this.array = new this.array.constructor(0); }
export function release(group) { // for what never changes again
  if (!thrift.on) return;
  group.traverse((o) => {
    const g = o.geometry; if (!o.isMesh || (o.isBatchedMesh && o.constructor !== THREE.BatchedMesh) || o.isInstancedMesh || o.isSkinnedMesh || g.isInstancedBufferGeometry || g.userData.kept) return;
    if (o.isBatchedMesh) for (let i = 0; i < o.instanceCount; i++) o.getBoundingSphereAt(o.getGeometryIdAt(i), new THREE.Sphere()); else if (!g.boundingSphere) g.computeBoundingSphere();
    for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInterleavedBufferAttribute && a.usage === THREE.StaticDrawUsage) a.onUpload(gone);
  });
}
