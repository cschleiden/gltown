// Gets the NRW aerial photos (Geobasis NRW, dl-de/zero-2-0) and saves them as one file, for tools/fetch_aerial.py.
// The server only answers from Germany. Open https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=nw_dop_rgb&STYLES=&CRS=EPSG:25832&FORMAT=image/jpeg&WIDTH=1000&HEIGHT=1000&BBOX=368585,5650366,368985,5650766
// in a browser there and run this in its console. For another area change the corner and the number of tiles.
(async () => {
  const E = 367285, N = 5649216, ACROSS = 6, UP = 5, SIDE = 500, jobs = [], got = {}; // south-west corner in UTM 32N, tiles of 500 m
  for (let x = 0; x < ACROSS; x++) for (let y = 0; y < UP; y++) jobs.push(['rgb', E + x * SIDE, N + y * SIDE, 2500], ['nir', E + x * SIDE, N + y * SIDE, 1000]);
  const work = async () => { let j; while (j = jobs.shift()) { const [layer, e, n, px] = j; for (let t = 0; ; t++) {
    const r = await fetch(`/geobasis/wms_nw_dop?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:25832&LAYERS=nw_dop_${layer}&FORMAT=image/jpeg&WIDTH=${px}&HEIGHT=${px}&BBOX=${e},${n},${e + SIDE},${n + SIDE}`), b = await r.blob();
    if (r.ok && b.type.includes('jpeg')) { got[`${layer}_${e}_${n}.jpg`] = b; break; } if (t > 3) throw Error(`${layer} ${e} ${n}: ${r.status}`); } } };
  await Promise.all([work(), work(), work()]);
  const names = Object.keys(got).sort(), a = document.createElement('a'); // one line that lists names and sizes, then the pictures
  a.href = URL.createObjectURL(new Blob([JSON.stringify(names.map((n) => [n, got[n].size])) + '\n', ...names.map((n) => got[n])])); a.download = 'bgl-aerial-centre.bin'; a.click();
})();
