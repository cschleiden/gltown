// Gets the NRW property cadastre (Geobasis NRW, dl-de/zero-2-0: plots without owners, land use, walls, fences, hedges, single trees, tracks) for the whole city and saves it as one file, for tools/pack_cadastre.py.
// The server only answers from Germany. Open https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht?SERVICE=WFS&REQUEST=GetCapabilities in a browser there and run this in its console: about 1,000 requests, four minutes.
// The first service has plots and land use in a simple form, the second ("aaa-modell-basiert") every single wall, fence, hedge and tree that the surveyors have drawn.
(async () => {
  const WEST = 364000, SOUTH = 5642000, ACROSS = 14, UP = 13, SIDE = 1000, EASY = '/geobasis/wfs_nw_alkis_vereinfacht', FULL = '/geobasis/wfs_nw_alkis_aaa-modell-basiert';
  const TYPES = [[EASY, 'ave:Flurstueck'], [EASY, 'ave:Nutzung'], [EASY, 'ave:GebaeudeBauwerk'], ...['SonstigesBauwerkOderSonstigeEinrichtung', 'Vegetationsmerkmal', 'BauwerkImVerkehrsbereich', 'Gleis', 'Strukturlinie3D', 'WegPfadSteig'].map((n) => [FULL, `adv:AX_${n}`])];
  const OFF = [WEST * 100, SOUTH * 100], found = {}, jobs = [], gml = 'http://www.opengis.net/gml/3.2', places = (e) => [...e.getElementsByTagNameNS(gml, 'posList'), ...e.getElementsByTagNameNS(gml, 'pos')];
  for (const [url, type] of TYPES) { found[type] = new Map(); for (let x = 0; x < ACROSS; x++) for (let y = 0; y < UP; y++) jobs.push([url, type, WEST + x * SIDE, SOUTH + y * SIDE, 0]); }
  const steps = (e) => { // centimetres: the first point, then the way to the next; a ring may come in several pieces, each starting where the last one ended
    const v = []; for (const p of places(e)) { const w = p.textContent.trim().split(/\s+/).map((n) => Math.round(n * 100)); for (let i = 0; i < w.length; i += 2) if (!v.length || v.at(-2) !== w[i] || v.at(-1) !== w[i + 1]) v.push(w[i], w[i + 1]); }
    return v.map((n, i) => n - (i < 2 ? OFF[i] : v[i - 2])); };
  const around = (a) => ['exterior', 'interior'].flatMap((k) => [...a.getElementsByTagNameNS(gml, k)]).map(steps);
  const work = async () => { let j; while (j = jobs.shift()) { const [url, type, e, n, tries] = j;
    try {
      const r = await fetch(`${url}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${type}&SRSNAME=urn:ogc:def:crs:EPSG::25832&BBOX=${e},${n},${e + SIDE},${n + SIDE},urn:ogc:def:crs:EPSG::25832`); if (!r.ok) throw Error(r.status);
      const doc = new DOMParser().parseFromString(await r.text(), 'text/xml'); if (doc.getElementsByTagName('parsererror').length) throw Error('not XML');
      for (const f of doc.getElementsByTagNameNS('*', type.split(':')[1])) { const id = f.getAttributeNS(gml, 'id'), o = { id, g: [] }; if (found[type].has(id)) continue;
        for (const l of f.getElementsByTagName('*')) if (!l.children.length && l.textContent.trim() && l.namespaceURI !== gml) o[l.localName] ??= l.textContent.trim();
        const areas = [...f.getElementsByTagNameNS(gml, 'PolygonPatch'), ...f.getElementsByTagNameNS(gml, 'Polygon')]; o.g = areas.length ? areas.map(around) : [[steps(f)]];
        if (!areas.length) o[f.getElementsByTagNameNS(gml, 'Point').length ? 'point' : 'line'] = 1; found[type].set(id, o); }
    } catch (x) { if (tries > 3) throw x; jobs.push([url, type, e, n, tries + 1]); } } };
  await Promise.all([work(), work(), work()]);
  const all = JSON.stringify({ source: 'Geobasis NRW, ALKIS, dl-de/zero-2-0', offset: OFF, layers: Object.fromEntries(Object.entries(found).map(([k, m]) => [k, [...m.values()]])) });
  const a = document.createElementNS('http://www.w3.org/1999/xhtml', 'a'); a.href = URL.createObjectURL(await new Response(new Blob([all]).stream().pipeThrough(new CompressionStream('gzip'))).blob()); a.download = 'bgl-cadastre.json.gz'; a.click();
})();
