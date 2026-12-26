// Pictures of every piece of street furniture and every sign, side by side, and a count of what stands in the city. usage: CHROME=... node furniture.mjs URL OUTDIR
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1500, height: 800 } }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ERR_|GPU stall/.test(m.text()) && console.log(m.text().slice(0, 700))); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
const shot = async (name, f, arg) => { const r = await p.evaluate(f, arg); await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88, timeout: 60000 }); if (r) console.log(name, JSON.stringify(r)); };
const row = async ({ part, parts, signs }) => {
  const { clutter, THINGS } = await import(new URL('./src/clutter.js', location.href)), { SIGNS } = await import(new URL('./src/signs.js', location.href)), { scene, camera, world } = game;
  document.body.classList.add('bare'); for (const e of document.body.children) if (e.id !== 'view') e.style.display = 'none'; window.shown?.removeFromParent();
  const all = Object.keys(signs ? SIGNS : THINGS), l = all.slice(Math.floor(part * all.length / parts), Math.floor((part + 1) * all.length / parts)), Y = 300, wide = signs ? 1.2 : 3.4, n = signs ? 8 : 7;
  const at = l.map((k, i) => [k, (i % n - (n - 1) / 2) * wide, Y + (signs ? 1 + (2 - Math.floor(i / n)) * 1.1 : 0), signs ? 0 : -Math.floor(i / n) * 5.5, signs ? 0 : .45]);
  const g = clutter(signs ? [] : at, signs ? at : [], signs ? [[0, -4, Y + .6, 0, 0], [1, -2, Y + .6, 0, 0]] : [], ['Hauptstraße', 'Konrad-Adenauer-Platz'], false); scene.add(window.shown = g);
  if (!signs) { const m = new g.children[0].material.constructor({ color: '#8d8b86' }), G = game.world.group.children.find((o) => o.isMesh).geometry.constructor, f = new G(); const A = g.children[0].geometry.attributes.position.constructor; f.setAttribute('position', new A(new Float32Array([-40, Y, 20, 40, Y, 20, 40, Y, -40, -40, Y, 20, 40, Y, -40, -40, Y, -40]), 3)); f.computeVertexNormals(); const o = new (game.world.group.children.find((q) => q.type === 'Mesh').constructor)(f, m); o.receiveShadow = true; g.add(o); }
  g.userData.look({ x: 0, z: 0 }); camera.position.set(0, Y + (signs ? 2 : 4.6), signs ? 5.4 : 13); camera.lookAt(0, Y + (signs ? 2 : .6), signs ? 0 : -5); camera.updateMatrixWorld(); game.renderer.render(scene, camera); return l.join(' ');
};
for (let i = 0; i < 4; i++) await shot(`things-${i}`, row, { part: i, parts: 4 });
await shot('signs', row, { part: 0, parts: 1, signs: true });
console.log(JSON.stringify(await p.evaluate(async () => { const { THINGS } = await import(new URL('./src/clutter.js', location.href)); const g = game.world.group.children.find((o) => o.userData.look && o.children.some((c) => c.children.some((q) => q.places))); const l = g.children.flatMap((c) => c.children).filter((q) => q.places), n = {}; for (const q of l) for (const { s, x, z } of q.places) { const t = (s.geo.attributes.position.count / 3); s.t = t; }
  let worst = 0, where; for (let x = -1200; x < 1200; x += 100) for (let z = -900; z < 1100; z += 100) { let t = 0; for (const q of l) for (const o of q.places) { const d = Math.hypot(o.x - x, o.z - z); if (d < o.s.far) t += (o.s.low && d > o.s.from ? o.s.low : o.s.geo).attributes.position.count / 3; } if (t > worst) { worst = t; where = [x, z]; } }
  return { batches: l.length, places: l.reduce((s, q) => s + q.places.length, 0), mostTrianglesAroundOnePoint: Math.round(worst), where, heaviest: Object.entries(THINGS).map(([k, [f]]) => [k, f().reduce((s, q) => s + q.attributes.position.count / 3, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 14) }; })));
await b.close();
