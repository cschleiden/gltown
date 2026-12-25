// How much there is to draw in a few streets, for comparing two versions. usage: CHROME=... node cost.mjs URL STREET ...
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } });
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
const t = Date.now(); await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 60000 }); console.log('loaded in', Date.now() - t, 'ms, memory', await p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)), 'MB');
await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
for (const name of process.argv.slice(3)) console.log(name, ...await p.evaluate(async (name) => { // the busiest of eight directions, and the longest time spent choosing what to draw
  const l = game.world.names.get(name), q = l[l.length >> 1]; await game.go((q.ax + q.bx) / 2, (q.az + q.bz) / 2, 320); let best = [0, 0], slow = 0;
  for (let i = 0; i < 8; i++) { game.look(i * Math.PI / 4, .1, 1, true); for (let k = 0; k < 3; k++) game.tick(1 / 60, { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }); const s = performance.now(); game.world.thin(game.camera.position); slow = Math.max(slow, performance.now() - s); game.draw(); const r = game.renderer.info.render; if (r.triangles > best[1]) best = [r.calls, r.triangles]; }
  const s = performance.now(); game.world.thin(game.camera.position.clone().add({ x: 3, y: 0, z: 0 })); return [best[0], 'calls', best[1], 'triangles', Math.round(performance.now() - s), 'ms to choose'];
}, name));
await b.close();
