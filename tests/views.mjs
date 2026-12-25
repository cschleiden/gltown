// Saves pictures from any point. usage: CHROME=... node views.mjs URL OUTDIR '{"name":[x,y,z, tx,ty,tz]}'   (y and ty are metres above the ground there)
import { chromium } from 'playwright';
const [url, out, views] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 540 } });
p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 700)));
p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 25000 });
await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready))); // the cars come a moment later
for (const [n, c] of Object.entries(JSON.parse(views))) {
  await p.evaluate(async (c) => {
    await game.world.arrive(c[0], c[2], 320); // the tiles around, too
    const { me, camera: k } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 };
    me.place(c[0], c[2], 0); for (let i = 0; i < 6; i++) game.tick(1 / 60, still); me.object.visible = false;
    const on = (x, y, z) => [x, game.world.height(x, z) + y, z]; k.position.set(...on(c[0], c[1], c[2])); k.lookAt(...on(c[3], c[4], c[5])); k.updateMatrixWorld(); for (let i = 0; i < 3; i++) game.draw(); // water mirrors the frame before
  }, c);
  await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 85, timeout: 60000 });
}
await b.close();
