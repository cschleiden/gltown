// Walks the player and the passers-by, and checks that none stands in a house. usage: CHROME=... node people.mjs URL OUTDIR
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 480 } }); p.on('pageerror', (e) => console.log(e.stack)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 300)));
await p.addInitScript(() => { window.__still = true; }); await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 30000 });

await p.waitForFunction(() => game.me.person, null, { timeout: 15000 });
const idle = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 };
await p.evaluate(async (idle) => { await game.go(-115, 40, 200); for (let k = 0; k < 160; k++) { for (let i = 0; i < 3; i++) game.tick(1 / 20, idle); await new Promise((r) => setTimeout(r, 25)); } window.crowd = game.scene.children.find((o) => o.isGroup && o.children.length > 5 && o.children[0].children[0]?.children.some((c) => c.isSkinnedMesh)); }, idle);
console.log(await p.evaluate(() => crowd?.children.length));
const shot = async (n, f) => { await p.evaluate(f); await p.screenshot({ path: `${process.argv[3]}/${n}.jpg`, type: 'jpeg', quality: 88 }); };
const cam = "const cam = (x, y, z, a, b, c) => { const k = game.camera; k.position.set(x, y, z); k.lookAt(a, b, c); k.updateMatrixWorld(); game.draw(); }; const i = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }, me = game.me;";
await shot('p1', cam + "for (let k = 0; k < 40; k++) game.tick(1/60, { ...i, up: 1 }); game.draw();");
await shot('p2', cam + "for (let k = 0; k < 3; k++) game.tick(1/60, { ...i, up: 1 }); const h = me.heading; cam(me.x + Math.sin(h + .5) * 2.4, me.y + 1.5, me.z + Math.cos(h + .5) * 2.4, me.x, me.y + 1, me.z);");
await shot('p3', cam + "for (let k = 0; k < 50; k++) game.tick(1/60, { ...i, up: 1, run: true }); const h = me.heading; cam(me.x + Math.sin(h + 1.5) * 3, me.y + 1.2, me.z + Math.cos(h + 1.5) * 3, me.x, me.y + 1, me.z);");
await shot('p4', cam + "const l = crowd.children.map((o) => o.position).sort((a, b) => a.distanceTo(me.object.position) - b.distanceTo(me.object.position)); const t = l[1], u = l[0]; cam(t.x + 3, t.y + 1.7, t.z + 3, t.x, t.y + 1, t.z);");
await shot('p5', cam + "const l = crowd.children; const t = l[3].position, h = l[3].rotation.y; cam(t.x + Math.sin(h) * 2.2, t.y + 1.6, t.z + Math.cos(h) * 2.2, t.x, t.y + 1.1, t.z);");
await shot('p6', cam + "cam(-60, 9.5, 24, -110, 7, 44);");
console.log(JSON.stringify(await p.evaluate(() => { const { me } = game, w = game.world, l = crowd.children; let t = performance.now(); for (let i = 0; i < 600; i++) game.tick(1/60, { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }); return { msPerTick: (performance.now() - t) / 600, people: l.length, inside: l.filter((o) => w.inside(o.position.x, o.position.z)).length, info: game.renderer.info.render }; })));
await b.close();
