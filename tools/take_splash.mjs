// Takes the pictures of the loading screen in the game itself: the old town hall from the market square, with sky above it for the town sign.
// Take them again when the town hall, the ground, the sky or the light have changed. usage (playwright comes from tests/): CHROME=... node tools/take_splash.mjs URL [OUTDIR [wide|broad|tall]]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(new URL('../tests/', import.meta.url))('playwright');
const [url, out = fileURLToPath(new URL('../web/splash', import.meta.url)), only] = process.argv.slice(2);
const FROM = [-12, 3, 20], TO = [-30, 3, -45]; // x, metres above the ground, z; both equally high, so that walls stay upright
const SHOTS = { // size of the picture, where the horizon lies in it, and how much it sees to each side (tangent)
  wide: { w: 1920, h: 1200, horizon: 1000, side: .78 },
  broad: { w: 2560, h: 1080, horizon: 900, side: 1.06 },
  tall: { w: 1000, h: 2000, horizon: 1560, side: .4 },
};
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, s] of Object.entries(SHOTS).filter(([n]) => !only || n === only)) { // one by one: each takes gigabytes of memory
  const p = await b.newPage({ viewport: { width: s.w, height: s.horizon * 2 } }); // the horizon is in the middle of what the camera sees; the ground below is cut off
  p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
  await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
  const data = await p.evaluate(async ({ s, FROM, TO }) => {
    const { world, me, camera: k, renderer } = game; await world.arrive(FROM[0], FROM[2], 500); await Promise.all(world.group.children.map((o) => o.userData.ready));
    me.place(FROM[0], FROM[2], 0); for (let i = 0; i < 6; i++) game.tick(1 / 60, { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }); me.object.visible = false; for (const q of world.places) q.sign.visible = false;
    const y = world.height(FROM[0], FROM[2]) + FROM[1]; k.fov = Math.atan(s.side * s.horizon * 2 / s.w) * 360 / Math.PI; k.updateProjectionMatrix(); k.position.set(FROM[0], y, FROM[2]); k.lookAt(TO[0], y, TO[2]); k.updateMatrixWorld();
    const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; for (let i = 0; i < 6; i++) game.draw(); // later frames smooth the edges
    c.getContext('2d').drawImage(renderer.domElement, 0, 0, s.w, s.h, 0, 0, s.w, s.h); return c.toDataURL('image/webp', .8);
  }, { s, FROM, TO });
  const file = Buffer.from(data.split(',')[1], 'base64'); if (file.length < 60000) throw new Error(`${name} came out empty, try again`); writeFileSync(`${out}/${name}.webp`, file); console.log(name, Math.round(file.length / 1024), 'KB'); await p.close();
}
await b.close();
