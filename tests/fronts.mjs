// Pictures of the written-out houses, seen from the street, to hold against their photographs. usage: CHROME=... node fronts.mjs URL OUTDIR [part of an address ...]   TURN, FAR and UP (environment) move the camera around the house, away from it and up. Also prints each house's walls: width, height to the eave, height to the top.
import { chromium } from 'playwright';
const [url, out, ...only] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 760, height: 560 } });
p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 40000 });
const all = await p.evaluate(async () => { const { plans } = await import('./src/photographed.js'); return Object.keys(await (await fetch('data/facades.json')).json()).map((n) => { const q = plans.get(n); return [n, q && q.views.front ? { ground: q.ground, views: Object.entries(q.views).map(([k, s]) => { const c = s.at((s.s0 + s.s1) / 2, 0); return { k, w: s.w, eave: s.eave - q.ground, top: s.y1 - q.ground, n: s.n, c: [c[0], c[2]] }; }) } : null]; }); });
for (const [name, q] of all) {
  if (only.length && !only.some((o) => name.includes(o))) continue;
  if (!q) { console.log(name, 'NOT DRAWN'); continue; }
  console.log(name, q.views.map((v) => `${v.k} ${v.w.toFixed(1)}x${v.eave.toFixed(1)}/${v.top.toFixed(1)} n(${v.n[0].toFixed(2)},${v.n[2].toFixed(2)})`).join('  '));
  const f = q.views[0], far = Math.max(12, f.w * .95, f.top * 1.35) * +(process.env.FAR ?? 1), r = [f.n[2], -f.n[0]], turn = process.env.TURN ? +process.env.TURN : -.35;
  await p.evaluate(([e, t]) => {
    const { me, camera: k } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; me.place(e[0], e[2], 0); me.visible = false; for (let i = 0; i < 4; i++) game.tick(1 / 60, still);
    game.scene?.traverse?.(() => 0); k.position.set(...e); k.lookAt(...t); k.updateMatrixWorld(); game.draw();
  }, [[f.c[0] + f.n[0] * far + r[0] * far * turn, q.ground + +(process.env.UP ?? 2.2), f.c[1] + f.n[2] * far + r[1] * far * turn], [f.c[0], q.ground + f.top * .47, f.c[1]]]);
  await p.screenshot({ path: `${out}/${name.replace(/[ /]/g, '-')}.jpg`, type: 'jpeg', quality: 82, timeout: 60000 });
}
await b.close();
