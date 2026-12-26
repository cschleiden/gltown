// Saves pictures of a building seen from its own frame, to hold beside photographs. usage: CHROME=... node look.mjs URL OUTDIR '{"at":[x,z],"front":[nx,nz],"base":metres above sea level}' '{"name":[x,y,z, tx,ty,tz, fov]}'
// CLOCK=540 starts at that second of the train's ten minutes (it stands at the end of the line from 498 to 600). CLEAN=1 leaves out everything drawn over the picture.
// x to the right along the front, y up from base, z out of the front (as in landmarks.js); fov: height of the picture in degrees, as the lens of the photograph had it.
import { chromium } from 'playwright';
const [url, out, frame, views] = process.argv.slice(2), { at, front, base } = JSON.parse(frame);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 900)));
p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
if (process.env.CLOCK) await p.addInitScript((s) => { const now = Date.now, d = s * 1000 - now() % 6e5; Date.now = () => now() + d; }, +process.env.CLOCK);
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
if (process.env.CLEAN) await p.evaluate(() => { for (let e = game.renderer.domElement; e !== document.body; e = e.parentElement) for (const o of e.parentElement.children) if (o !== e && !/SCRIPT|STYLE/.test(o.tagName)) o.style.setProperty('display', 'none', 'important'); });
const l = Math.hypot(...front), [nx, nz] = front.map((v) => v / l), put = ([x, y, z]) => [at[0] + x * nz + z * nx, base - 80 + y, at[1] - x * nx + z * nz];
for (const [n, c] of Object.entries(JSON.parse(views))) {
  const info = await p.evaluate(async ([a, t, fov]) => {
    await game.world.arrive(a[0], a[2], 320); const { me, camera: k } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 };
    me.place(a[0], a[2], 0); for (let i = 0; i < 4; i++) game.tick(1 / 60, still); me.object.visible = false; k.fov = fov; k.updateProjectionMatrix();
    k.position.set(...a); k.lookAt(...t); k.updateMatrixWorld(); for (let i = 0; i < 2; i++) game.draw(); const r = game.renderer.info.render; return [r.calls, r.triangles];
  }, [put(c.slice(0, 3)), put(c.slice(3, 6)), c[6] ?? 45]);
  await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 60000 }); console.log(n, ...info);
}
await b.close();
