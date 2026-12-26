// Pictures of the player standing at places. usage: CHROME=... node places.mjs URL OUTDIR '[["name",x,z,yaw], ...]'
// player views like the preview: x z yaw
import { chromium } from 'playwright';
const [url, out, list] = process.argv.slice(2); const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } }); p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 }); await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
for (const [n, x, z, yaw] of JSON.parse(list)) { await p.evaluate(async ([x, z, yaw]) => { await game.go(x, z, 320); game.look(yaw, .16, 1, false); const still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; for (let i = 0; i < 8; i++) { game.tick(1 / 60, still); game.draw(); } }, [x, z, yaw]); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }); }
await b.close();
