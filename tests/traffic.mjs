// Lets the traffic run in several places and watches it: do cars run into each other, through red lights or into houses, does anybody get stuck? Then pictures.
// usage: CHROME=... node traffic.mjs URL [OUTDIR] [SECONDS] [PLACE,PLACE]
import { chromium } from 'playwright';
const [url, out, long = 60, only] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } }); let failed = 0; p.on('pageerror', (e) => { failed = 1; console.log('pageerror', e.stack); }); p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; const at = Date.now(); window.ahead = 0; Date.now = () => at + window.ahead; }); await p.goto(url); await p.waitForFunction(() => window.game?.traffic.lanes, null, { timeout: 60000 });
const PLACES = { station: [-330, 60], market: [-30, 60], gohrsmuehle: [-60, 190], paffrather: [-900, -330], odenthaler: [60, -780], home: [-2110, -640], bensberger: [150, 500], bensberg: [2085, 3160], schildgen: [-3352, -2870], schloss: [2100, 2800], koelner: [1379, 3181] };
for (const [name, [x, z]] of Object.entries(PLACES)) { if (only && !only.split(',').includes(name)) continue;
  const r = await p.evaluate(async ([x, z, long]) => {
    const { go, tick, traffic, world, me } = game, none = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; await go(x, z, 320); const here = [me.x, me.z]; me.place(-28, -30, 0); me.place(...here, 0);
    // The player stands beside the street, or everybody would wait.
    const s = world.street(...here, 30), off = (s?.s.w ?? 6) / 2 + 1.5, h = s ? Math.atan2(s.s.bx - s.s.ax, s.s.bz - s.s.az) : 0; me.place(s.x - Math.cos(h) * off, s.z + Math.sin(h) * off, h);
    const sum = { cars: 0, touch: 0, house: 0, red: 0, kmh: 0, stuck: 0, whys: {}, ms: 0 }, bad = new Set(), spots = []; let n = 0, was = traffic.removed, wild = traffic.wild; const dt = 1 / 30;
    for (let t = 0; t < long; t += dt) {
      ahead += dt * 1000; const q = performance.now(); tick(dt, none); sum.ms += performance.now() - q; if (Math.round(t / dt) % 10) continue; n++; const l = traffic.list; sum.cars += l.length;
      for (const c of l) {
        sum.kmh += c.v * 3.6; if (c.shape.bus && c.why === 'stop' && c.stood > (c.at?.bay || c.leaves > 0 ? 100 : 30)) sum.late = Math.max(sum.late ?? 0, Math.round(c.stood)); if (c.stood > 20 && c.why !== 'light') sum.whys[c.why] = (sum.whys[c.why] ?? 0) + 1; if (world.inside(c.x, c.z)) { sum.house++; if (spots.length < 6) spots.push(['in', Math.round(c.x), Math.round(c.z)]); }
        for (const o of l) { if (l.indexOf(o) <= l.indexOf(c) || Math.hypot(o.x - c.x, o.z - c.z) > 7) continue; const hit = (a, b) => [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]].some(([u, v]) => { const X = a.x + a.dx * u * a.half * .95 + a.dz * v * a.shape.wide * .9 - b.x, Z = a.z + a.dz * u * a.half * .95 - a.dx * v * a.shape.wide * .9 - b.z; return Math.abs(X * b.dx + Z * b.dz) < b.half * .95 && Math.abs(X * b.dz - Z * b.dx) < b.shape.wide * .9; }); if (hit(c, o) || hit(o, c)) { sum.touch++; const k = [c, o].map((q) => (q.no ??= ++traffic.told || (traffic.told = 1))).join('-'); if (!bad.has(k) && bad.size < 6) spots.push(['hit', Math.round(c.x), Math.round(c.z), c.why, o.why, +c.v.toFixed(1), +o.v.toFixed(1), +(c.dx * o.dx + c.dz * o.dz).toFixed(1)]); bad.add(k); } }
      }
    }
    const cars = sum.cars; return { cars: +(cars / n).toFixed(1), wanted: traffic.wanted, kmh: +(sum.kmh / cars).toFixed(1), touching: bad.size, inHouse: sum.house, longWaits: sum.whys, removed: traffic.removed - was, ghosts: traffic.wild - wild, busStandsTooLong: sum.late ?? 0, buses: traffic.list.filter((c) => c.shape.bus).map((c) => `${c.path.bus.name} ${c.path.bus.to}`), msPerTick: +(sum.ms / long * dt).toFixed(2), spots };
  }, [x, z, +long]);
  console.log(name, JSON.stringify(r)); if (r.inHouse || r.busStandsTooLong || r.touching > 3 || r.cars < 1) failed = 1;
  if (out) { await p.evaluate(() => { const { me, camera: k, world } = game, y = world.height(me.x, me.z); k.position.set(me.x + 30, y + 45, me.z + 30); k.lookAt(me.x - 5, y, me.z - 5); k.updateMatrixWorld(); for (let i = 0; i < 3; i++) game.draw(); }); await p.screenshot({ path: `${out}/traffic-${name}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 }); }
}
await b.close(); process.exitCode = failed;
