// Gets the NRW height map of what stands on the ground (nDOM50, Geobasis NRW, dl-de/zero-2-0: hedges, trees, houses, every 50 cm, from aerial photos) and saves it as one file, for tools/world/plots.py.
// The server only answers from Germany. Open https://www.opengeodata.nrw.de/produkte/geobasis/hm/ndom50_tiff/ndom50_tiff/ in a browser there and run this in its console. For another area change the numbers of the squares.
// The file: a byte per point, 10 cm each (255 is 25.5 m or more), 2000 by 2000 points per square kilometre from north-west, squares in the order of their names (west to east, in each from south to north).
(async () => {
  const E = [365, 370], N = [5649, 5652], here = '/produkte/geobasis/hm/ndom50_tiff/ndom50_tiff/', index = await (await fetch(here + 'index.json')).json(), jobs = [];
  const files = (index.datasets ?? [index]).flatMap((d) => d.files ?? []).map((f) => f.name).filter((n) => { const [, , e, m] = n.split('_'), x = +e.slice(-3), y = +m; return x >= E[0] && x <= E[1] && y >= N[0] && y <= N[1]; }).sort();
  const out = new Uint8Array(files.length * 4e6); files.forEach((f, i) => jobs.push([f, i]));
  const work = async () => { let j; while (j = jobs.shift()) { const v = new DataView(await (await fetch(here + j[0])).arrayBuffer()), le = v.getUint16(0) === 0x4949, at = v.getUint32(4, le), tag = {};
    for (let i = 0, p = at + 2; i < v.getUint16(at, le); i++, p += 12) tag[v.getUint16(p, le)] = [v.getUint32(p + 4, le), p + 8]; // plain floats, one row after the other
    const [rows, where] = tag[273], first = v.getUint32(rows > 1 ? v.getUint32(where, le) : where, le); if (v.getUint16(tag[259][1], le) !== 1) throw Error(`${j[0]} is compressed`);
    for (let i = 0; i < 4e6; i++) { const h = v.getFloat32(first + i * 4, le); out[j[1] * 4e6 + i] = h > 0 ? Math.min(255, Math.round(h * 10)) : 0; } } };
  await Promise.all([work(), work(), work()]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).blob()); a.download = 'bgl-heights.bin.gz'; a.click();
})();
