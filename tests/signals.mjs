// Watches the traffic lights for a whole round: streets that cross never drive at once, and nobody walks in front of cars that have green. usage: CHROME=... node signals.mjs URL OUTDIR
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 480 } }); p.on('pageerror', (e) => console.log(e.stack));
await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 }); let bad = 0;
for (const [n, x, z] of [['odenthaler', 399, -176], ['paffrather', -1397, -423], ['hand', -2085, -862], ['gohrsmuehle', -284, 207]]) {
  const r = await p.evaluate(async ([x, z]) => {
    const { cars, walkers, mayWalk } = await import('./src/signals.js'); await game.world.arrive(x, z, 320); const { me, camera: k, world } = game;
    const all = [...world.tiles.values()].flatMap((t) => t.signals?.list ?? []), clash = new Set(), seen = new Set(); let turns = 0;
    for (let now = 0; now < 62; now += .5) {
      const go = all.map((s) => (s.walk ? walkers : cars)(s.street, s.start, now)); go.forEach((g, i) => seen.add(`${all[i].walk ? 'walk' : 'car'}${g}`));
      for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { const a = all[i], c = all[j]; if ((a.walk && c.walk) || Math.hypot(a.x - c.x, a.z - c.z) > 26 || Math.abs(Math.cos(a.a - c.a)) > .5) continue; if (![go[i], go[j]].some((g) => g === 1 || g === 3)) clash.add(`${[a, c].map((s) => `${s.walk ? 'walk' : 'car'} ${s.x.toFixed()} ${s.z.toFixed()} plan ${s.street} ${s.start}`).join(' | ')}`); }
    }
    const l = Object.values(world.city.tiles).flatMap((t) => (t.walks ?? []).filter((w) => w[1] === 2).map((w) => ({ p: w[0].map((v) => v / 10) }))).filter(({ p }) => Math.hypot(p[0] - x, p[1] - z) < 60); let may = 0; for (let now = 0; now < 62; now++) may += l.filter((q) => mayWalk(world.tiles.values(), q, now)).length;
    const here = all.filter((s) => !s.walk).sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0], y = world.height(here.x, here.z), X = here.x + Math.sin(here.a) * 11 - Math.cos(here.a) * 3, Z = here.z + Math.cos(here.a) * 11 + Math.sin(here.a) * 3;
    me.place(X, Z, 0); me.object.visible = false; k.position.set(X, world.height(X, Z) + 1.8, Z); k.lookAt(here.x - Math.cos(here.a) * 3, y + 1.9, here.z + Math.sin(here.a) * 3); k.updateMatrixWorld(); game.draw(); game.draw();
    return { signals: all.length, clash: [...clash], states: [...seen].sort().join(' '), crossings: l.length, walkersMayStartPercent: Math.round(may / l.length / .62) };
  }, [x, z]);
  bad += r.clash.length; console.log(n, JSON.stringify(r)); await p.screenshot({ path: `${out}/signals-${n}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 });
}
// Passers-by at a junction for four minutes, with a clock that runs as fast as they do: how many cross, and is anybody still on the road when the cars have had green for a while?
const w = await p.evaluate(async () => {
  const { walkers, same } = await import('./src/signals.js'), { me, world } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; await game.go(-760, -1100, 200); let now = Date.now(); Date.now = () => now; const there = [me.x, me.z], signals = [...world.tiles.values()].flatMap((t) => t.signals?.list ?? []).filter((s) => s.walk);
  const lines = Object.values(world.city.tiles).flatMap((t) => (t.walks ?? []).filter((w) => w[1] === 2).map((w) => w[0].map((v) => v / 10))).map((p) => ({ p, s: signals.filter((s) => Math.min(Math.hypot(s.x - p[0], s.z - p[1]), Math.hypot(s.x - p.at(-2), s.z - p.at(-1))) < 6)[0] })).filter((l) => l.s && Math.hypot(l.p[0] - me.x, l.p[1] - me.z) < 70);
  const groups = () => game.scene.children.flatMap((o) => (o.isGroup ? o.children : [])).filter((o) => o.children[0]?.children?.some((c) => c.isSkinnedMesh)); let on = 0, late = 0, people = 0; const who = new Set();
  for (let k = 0; k < 960; k++) { for (let i = 0; i < 5; i++) { now += 50; game.tick(1 / 20, still); } me.place(...there, 0); if (k % 4 === 0) await new Promise((r) => setTimeout(r, 12)); const l = groups(); people = Math.max(people, l.length);
    for (const o of l) for (const { p, s } of lines) { const dx = p.at(-2) - p[0], dz = p.at(-1) - p[1], n = Math.hypot(dx, dz), u = ((o.position.x - p[0]) * dx + (o.position.z - p[1]) * dz) / n, v = Math.abs((o.position.x - p[0]) * dz - (o.position.z - p[1]) * dx) / n; if (u < 2.6 || u > n - 2.6 || v > 1) continue; on++; who.add(o.uuid); if (walkers(s.street, s.start, now / 1000) === 1 && same(s.street, s.start, now / 1000) < -16) late++; } }
  return { crossings: lines.length, people, crossed: who.size, momentsOnTheRoad: on, afterTheCarsGotGreen: late };
});
bad += w.afterTheCarsGotGreen > w.momentsOnTheRoad * .03 || !w.crossed; console.log('walkers', JSON.stringify(w));
await b.close(); console.log(bad ? 'signals FAILED' : 'signals ok'); if (bad) process.exit(1);
