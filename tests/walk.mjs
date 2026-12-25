// Sends the walker through the city at random and checks that no wall lets it in. usage: CHROME=... node walk.mjs URL
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 25000 });
console.log(JSON.stringify(await p.evaluate(() => {
  const { me, world } = game; let n = 1, inside = 0, stuck = 0, far = 0, runs = 0, bad = []; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (const [name, l] of world.names) { const q = l[l.length >> 1], s = world.spot((q.ax + q.bx) / 2, (q.az + q.bz) / 2); if (world.inside(s.x, s.z)) bad.push(name); }
  const t = performance.now(); let steps = 0;
  for (let k = 0; k < 250; k++) { const s = world.spot(-1400 + rnd() * 2800, -950 + rnd() * 2100); if (world.inside(s.x, s.z)) continue; me.place(s.x, s.z, 0); runs++; const x0 = me.x, z0 = me.z; let moved = 0;
    for (let i = 0; i < 1500; i++) { if (i % 150 === 0) var a = rnd() * 6.28; const x = me.x, z = me.z; me.step(1 / 60, { x: Math.sin(a), z: Math.cos(a), run: true }); steps++; moved += Math.hypot(me.x - x, me.z - z); if (world.inside(me.x, me.z)) { inside++; break; } } if (moved < 3) stuck++; far += moved; }
  return { runs, endedInside: inside, stuck, metresWalked: Math.round(far), usPerStep: Math.round((performance.now() - t) / steps * 1000), streetsStartingInsideSomething: bad };
}))); await b.close();
