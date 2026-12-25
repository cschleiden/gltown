// Compares pictures packed on the graphics card (web/src/press.js) with the originals, for computers and phones. Prints how far they are apart (dB, more is better; below 30 fails).
// usage: CHROME=... node press.mjs URL
import { chromium } from 'playwright';
const [url] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_/.test(m.text()) && console.log(m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>' })); await p.goto(`${url}blank`);
const bad = await p.evaluate(async () => {
  const THREE = await import('three'), { setup, press } = await import('/src/press.js'), r = new THREE.WebGLRenderer(), N = 1024, lines = []; let bad = 0;
  const out = new THREE.WebGLRenderTarget(N, N), scene = new THREE.Scene(), eye = new THREE.Camera(), show = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, level: { value: 0 }, two: { value: 0 }, root: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D map; uniform float level, two, root; void main(){ vec4 c = textureLod(map, v, level); if (root > .5) c.rgb = sqrt(c.rgb); if (two > .5) c.ba = vec2(1.); gl_FragColor = c; }', blending: THREE.NoBlending });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), show)); const read = (t, level, normal, srgb) => { Object.assign(show.uniforms.map, { value: t }); show.uniforms.level.value = level; show.uniforms.two.value = normal ? 1 : 0; show.uniforms.root.value = srgb ? 1 : 0; r.setRenderTarget(out); r.render(scene, eye); const d = new Uint8Array(out.width * out.height * 4); r.readRenderTargetPixels(out, 0, 0, out.width, out.height, d); return d; };
  for (const want of ['bc', 'astc']) { setup(r, want);
    for (const [name, file, o] of [['asphalt', 'textures/asphalt.webp', {}], ['brick', 'textures/brick.webp', {}], ['setts', 'textures/setts.webp', {}], ['litter', 'textures/litter.webp', {}], ['setts-n', 'textures/setts-n.webp', { normal: true }], ['tiles-n', 'textures/tiles-n.webp', { normal: true }], ['leaves', 'trees/leaves.webp', { alpha: true }]]) {
      const image = await createImageBitmap(await (await fetch(`/${file}`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(image); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!o.normal) t.colorSpace = THREE.SRGBColorSpace;
      t.repeat.set(1, 1); const q = press(t, o); if (q === t) { lines.push(`${want} ${name}: stays as it was`); continue; }
      const db = [0, 2, 5].map((l) => { const n = Math.max(32, N >> l); out.setSize(n, n); const x = read(t, l, o.normal, !o.normal), y = read(q, l, o.normal, !o.normal); let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - y[i]) ** 2; return Math.round(100 * Math.log10(255 ** 2 / (s / x.length + 1e-6))) / 10; }); if (Math.min(...db) < 30) bad++; lines.push(`${want} ${name}: ${db.join(' ')} dB at three sizes`);
    } }
  return { lines, bad, error: r.getContext().getError() };
});
console.log(bad.lines.join('\n')); if (bad.bad || bad.error) { console.log('FAILED', bad.bad, bad.error); process.exitCode = 1; } await b.close();
