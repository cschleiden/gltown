// Sends the walker through the city at random and checks that no wall lets it in. usage: CHROME=... node walk.mjs URL
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
console.log(JSON.stringify(await p.evaluate(async () => {
  const { me, world } = game, { tile, off, tiles } = world.city; let n = 1, inside = 0, stuck = 0, far = 0, runs = 0, bad = [], gone = 0, most = 0; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  let time = 0, steps = 0; const mid = new Map([...world.names].map(([name, l]) => { const q = l[l.length >> 1], s = world.spot((q.ax + q.bx) / 2, (q.az + q.bz) / 2); return [name, { s, key: world.keyAt(s.x, s.z) }]; }));
  for (const key of Object.keys(tiles)) { // every tile of the city, with those around it
    const [i, j] = key.split('_').map(Number), x1 = i * tile, z1 = j * tile + off; await world.arrive(x1 + tile / 2, z1 + tile / 2, 460); for (let k = 0; k < 30; k++) world.roam(x1 + tile / 2, z1 + tile / 2); most = Math.max(most, world.tiles.size);
    for (const [name, { s, key: k }] of mid) if (k === key && world.inside(s.x, s.z)) bad.push(name);
    const t = performance.now();
    for (let k = 0; k < 5; k++) { const s = world.spot(x1 + rnd() * tile, z1 + rnd() * tile); if (world.inside(s.x, s.z)) continue; me.place(s.x, s.z, 0); runs++; let moved = 0;
      for (let i = 0; i < 1500; i++) { if (i % 150 === 0) var a = rnd() * 6.28; const x = me.x, z = me.z; me.step(1 / 60, { x: Math.sin(a), z: Math.cos(a), run: true }); steps++; moved += Math.hypot(me.x - x, me.z - z); if (!world.tileAt(me.x, me.z)) { gone++; break; } if (world.inside(me.x, me.z)) { inside++; break; } } if (moved < 3) stuck++; far += moved; }
    time += performance.now() - t;
  }
  return { tiles: Object.keys(tiles).length, mostAtOnce: most, runs, endedInside: inside, leftTheCity: gone, stuck, metresWalked: Math.round(far), usPerStep: Math.round(time / steps * 1000), streetsStartingInsideSomething: bad };
}))); await b.close();
