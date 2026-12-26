// Gets everything a new area needs from the state's servers in one go and saves it as one file, for tools/unpack_state.py:
// the building survey (LoD2), the height map of what stands on the ground (nDOM50) and the aerial photos (Geobasis NRW, all dl-de/zero-2-0), and the street tags of OpenStreetMap that tools/fetch_osm.py asks for.
// The servers only answer from Germany. Open https://www.opengeodata.nrw.de/produkte/geobasis/hm/ndom50_tiff/ndom50_tiff/ in a browser there and run this in its console. For another area change BOXES.
// It takes about 10 minutes for 12 km²; `S` tells how far it is. More than 350 MB is saved as several files.
// The file: one line that lists names and sizes, then the files. A height is a byte, 10 cm each (255 is 25.5 m or more), 2000 by 2000 a square kilometre, from north-west, zipped.
const BOXES = [[-1000, 3500, 1350, 4350], [-5000, -1500, -4150, -650]]; // [x0, x1, z0, z1] as in tools/world/areas.json, in steps of 500 (z minus 150)
const STREETS = '50.9478,7.0517,51.0335,7.1875'; // south, west, north, east: what tools/box.py prints, in another order
const S = window.S = { done: 0, total: 0, bytes: 0, errors: [], got: {}, ready: false };
(async () => {
  const E0 = 368785, N0 = 5650566, H = '/produkte/geobasis/hm/ndom50_tiff/ndom50_tiff/', L = '/produkte/geobasis/3dg/lod2_gml/lod2_gml/';
  const utm = BOXES.map(([x0, x1, z0, z1]) => [E0 + x0, N0 - z1, E0 + x1, N0 - z0]), km = (v) => Math.floor(v / 1000), touched = (e, n) => utm.some(([a, b, c, d]) => e >= km(a - 100) && e <= km(c + 99) && n >= km(b - 100) && n <= km(d + 99));
  const get = async (u, o) => { for (let t = 0; ; t++) { try { const r = await fetch(u, o); if (r.ok) return r; throw Error(`${u}: ${r.status}`); } catch (e) { if (t > 4) throw e; await new Promise((k) => setTimeout(k, 3000)); } } };
  const names = async (p) => { const j = await (await get(p + 'index.json')).json(); return (j.datasets ?? [j]).flatMap((d) => d.files ?? []).map((f) => f.name).filter((f) => { const m = f.match(/(\d{3})_(\d{4})_1/); return m && touched(+m[1], +m[2]); }); };
  const zip = (blob) => new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const house = async (f) => [f + '.gz', await zip(await (await get(L + f)).blob())];
  const height = async (f) => {
    const v = new DataView(await (await get(H + f)).arrayBuffer()), le = v.getUint16(0) === 0x4949, at = v.getUint32(4, le), tag = {}, out = new Uint8Array(4e6);
    for (let i = 0, p = at + 2; i < v.getUint16(at, le); i++, p += 12) tag[v.getUint16(p, le)] = [v.getUint32(p + 4, le), p + 8]; // plain floats, one row after the other
    const [rows, where] = tag[273], first = v.getUint32(rows > 1 ? v.getUint32(where, le) : where, le); if (v.getUint16(tag[259][1], le) !== 1) throw Error(`${f} is compressed`);
    for (let i = 0; i < 4e6; i++) { const h = v.getFloat32(first + i * 4, le); out[i] = h > 0 ? Math.min(255, Math.round(h * 10)) : 0; }
    return [f.replace('.tif', '.bin.gz'), await zip(new Blob([out]))];
  };
  const photo = async (layer, e, n, px) => { for (let t = 0; ; t++) {
    const b = await (await get(`https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:25832&LAYERS=nw_dop_${layer}&FORMAT=image/jpeg&WIDTH=${px}&HEIGHT=${px}&BBOX=${e},${n},${e + 500},${n + 500}`)).blob();
    if (b.type.includes('jpeg')) return [`${layer}_${e}_${n}.jpg`, b]; if (t > 3) throw Error(`${layer} ${e} ${n}`); } };
  const streets = async () => ['osm-ways.json', await (await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian)(_link)?$"](${STREETS});out tags;` }) })).blob()];
  const jobs = [streets, ...(await names(L)).map((f) => () => house(f)), ...(await names(H)).map((f) => () => height(f))];
  for (const [a, b, c, d] of utm) for (let e = a; e < c; e += 500) for (let n = b; n < d; n += 500) jobs.push(() => photo('rgb', e, n, 2500), () => photo('nir', e, n, 1000));
  S.total = jobs.length; const work = async () => { let j; while (j = jobs.shift()) { try { const [n, b] = await j(); S.got[n] = b; S.bytes += b.size; } catch (e) { S.errors.push(String(e)); } S.done++; } };
  await Promise.all([work(), work(), work(), work()]); S.ready = true; if (S.errors.length) return console.error(S.errors); // run it again if something is missing
  const parts = [[]]; let size = 0; for (const n of Object.keys(S.got).sort()) { if ((size += S.got[n].size) > 350e6) { parts.push([]); size = S.got[n].size; } parts.at(-1).push(n); }
  parts.forEach((l, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(l.map((n) => [n, S.got[n].size])) + '\n', ...l.map((n) => S.got[n])])); a.download = `bgl-state-${i + 1}.bin`; a.click(); }, i * 4000));
})();
