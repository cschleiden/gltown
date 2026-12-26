// A picture of every kind of tree side by side, near, plain and as a far picture. usage: CHROME=... node kinds.mjs URL OUTDIR
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1800, height: 640 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_/.test(m.text()) && console.log(m.text().slice(0, 900)));
p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
const t = Date.now(); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 }); console.log('loaded in', Date.now() - t, 'ms');
console.log(await p.evaluate(() => {
  const g = game.world.group.children.find((o) => o.userData.kinds), k = g.userData.kinds, tri = (o) => o.geometry.index.count / 3; game.draw();
  const parts = g.children; return k.map((q, i) => `${q.s.name} ${q.H}: ${tri(parts[i * 2])}+${tri(parts[i * 2 + 1])}, plain ${tri(parts[k.length * 2 + i * 2])}+${tri(parts[k.length * 2 + i * 2 + 1])}`).join('\n');
}));
for (const how of ['near', 'plain', 'far']) for (const half of [0, 1]) {
  await p.evaluate(([how, half]) => {
    const { world, camera } = game, g = world.group.children.find((o) => o.userData.kinds), k = g.userData.kinds, x0 = 900, z0 = -900, y = 300; world.group.children.forEach((o) => { o.visible = o === g; });
    const parts = g.children.slice(0, k.length * 4), far = g.children.find((o) => o.geometry.attributes.kind), M = camera.matrix.constructor; g.userData.look = null; parts.forEach((o) => { o.visible = false; o.count = 0; });
    const list = k.map((q, i) => i).filter((i) => i % 3 !== 2 && (i < 18) === !half); far.frustumCulled = false; const kind = far.geometry.attributes.kind; for (let i = 0; i < kind.count; i++) kind.array[i * 4 + 3] = 0; let x = x0;
    for (const i of list) { x += k[i].R + 1; const m = new M().setPosition(x, y, z0); if (how === 'far') { m.makeScale(k[i].half, k[i].top + k[i].foot, k[i].half).setPosition(x, y, z0); far.setMatrixAt(i, m); kind.array.set([i % 6 / 6, Math.floor(i / 6) / 6, 1 / 6, 1], i * 4); } else for (const o of parts.slice((how === 'near' ? 0 : k.length * 2) + i * 2).slice(0, 2)) { o.setMatrixAt(0, m); o.instanceMatrix.needsUpdate = true; o.count = 1; o.visible = true; } x += k[i].R + 1; }
    kind.needsUpdate = far.instanceMatrix.needsUpdate = true; const w = x - x0; camera.fov = 20; camera.updateProjectionMatrix(); document.querySelectorAll('body > :not(canvas)').forEach((e) => { if (!e.querySelector('canvas') || e.id) e.style.visibility = 'hidden'; }); camera.position.set(x0 + w / 2, y + 9, z0 - w * 1.02); camera.lookAt(x0 + w / 2, y + 8.5, z0); camera.updateMatrixWorld(); game.draw();
  }, [how, half]);
  await p.screenshot({ path: `${out}/kinds-${how}-${half}.jpg`, type: 'jpeg', quality: 88, timeout: 60000 });
}
await b.close();
