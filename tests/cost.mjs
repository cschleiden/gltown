// What a view costs: draw calls, triangles, corners in memory. usage: CHROME=... node cost.mjs URL '{"name":[x,y,z, tx,ty,tz]}' [phone]
import { chromium, devices } from 'playwright';
const [url, views, phone] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(phone ? devices['iPhone 14 Pro'] : { viewport: { width: 640, height: 400 } });
p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 }); await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
for (const [n, c] of Object.entries(JSON.parse(views))) console.log(n, await p.evaluate(async (c) => {
  await game.world.arrive(c[0], c[2], 320); const { me, camera: k, renderer: r } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; me.place(c[0], c[2], 0); for (let i = 0; i < 6; i++) game.tick(1 / 60, still);
  const on = (x, y, z) => [x, game.world.height(x, z) + y, z]; k.position.set(...on(c[0], c[1], c[2])); k.lookAt(...on(c[3], c[4], c[5])); k.updateMatrixWorld(); for (let i = 0; i < 3; i++) game.draw();
  const seen = new Set(), size = (root) => { let s = 0; root.traverse((o) => { const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g); for (const a of [...Object.values(g.attributes), g.index]) if (a && !seen.has(a)) { seen.add(a); s += a.count * a.itemSize * (a.array?.BYTES_PER_ELEMENT ?? 4); } }); return +(s / 1e6).toFixed(1); };
  const trees = game.world.group.children.find((o) => o.userData.kinds); r.info.autoReset = false; r.info.reset(); game.draw(); const { calls, triangles } = r.info.render; r.info.autoReset = true; return JSON.stringify({ calls, triangles, treesMB: size(trees), allMB: size(game.world.group) });
}, c));
await b.close();
