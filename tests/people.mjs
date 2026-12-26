// Walks the player and the passers-by, and checks that none stands in a house. usage: CHROME=... node people.mjs URL OUTDIR
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 480 } }); p.on('pageerror', (e) => console.log(e.stack)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 300)));
await p.addInitScript(() => { window.__still = true; }); await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 90000 });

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
// How often does somebody stand on a carriageway, away from the crossings? In the centre, on two through streets and at home.
for (const [x, z] of [[-115, 40], [-900, -330], [-2110, -640], [60, -780]]) console.log(JSON.stringify(await p.evaluate(async ([x, z]) => {
  await game.go(x, z, 200); const { me, world } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }, there = [me.x, me.z]; let seen = 0, road = 0, crossing = 0, most = 0;
  const lines = Object.values(world.city.tiles).flatMap((t) => (t.walks ?? []).filter((w) => w[1] === 2).map((w) => w[0].map((v) => v / 10)));
  const far = (px, pz, a, b, c, d) => { const dx = c - a, dz = d - b, t = Math.min(1, Math.max(0, ((px - a) * dx + (pz - b) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a + dx * t - px, b + dz * t - pz); };
  for (let k = 0; k < 160; k++) {
    for (let i = 0; i < 5; i++) game.tick(1 / 20, still); me.place(...there, 0); await new Promise((r) => setTimeout(r, 15)); if (k < 40) continue; most = Math.max(most, crowd.children.length);
    for (const { position: { x, z } } of crowd.children) { seen++; if (!world.roads.some(([q, w, kind, , walk]) => { if (!walk) return false; for (let i = 0; i + 3 < q.length; i += 2) if (far(x, z, q[i] / 10, q[i + 1] / 10, q[i + 2] / 10, q[i + 3] / 10) < w / 2 - .2) return true; return false; })) continue; if (lines.some((l) => far(x, z, l[0], l[1], l.at(-2), l.at(-1)) < 1.6)) crossing++; else road++; }
  }
  return { people: most, crossingPercent: +(crossing / seen * 100).toFixed(1), onTheRoadPercent: +(road / seen * 100).toFixed(1) };
}, [x, z])));
await b.close();
