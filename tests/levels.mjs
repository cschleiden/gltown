// Walks and drives over every bridge and through every tunnel, and under the bridges: ends that the map puts inside a house are left out; nobody may fall through, be lifted up or be held. usage: CHROME=... node levels.mjs URL
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 300, height: 200 } }); let failed = 0; p.on('pageerror', (e) => { failed = 1; console.log('pageerror', e.stack); });
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
const sum = await p.evaluate(async () => {
  const { me, world, ride } = game, bad = [], seen = new Set(), tiles = Object.keys(world.city.tiles), s = world.city.tile, off = world.city.off, sum = { walked: 0, driven: 0, below: 0 };
  const none = { right: 0, up: 0, gas: 0, brake: 0, hand: false }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const k of tiles) {
    const [i, j] = k.split('_').map(Number); await world.arrive((i + .5) * s, (j + .5) * s + off, 330);
    for (const l of world.levels.list.filter((l) => l.tile === world.tiles.get(k))) {
      const name = `${k} ${l.tunnel ? 'tunnel' : 'bridge'}`, lines = l.d.lines.map(({ p }) => { const o = []; for (let i = 0; i < p.length; i += 3) o.push([p[i], p[i + 1], p[i + 2] - 80]); return o; });
      const mid = (q) => q[q.length >> 1];
      while (lines.length) { // stretches that follow each other are walked in one go
        let q = lines.shift(); for (let more = true; more;) { more = false; for (const e of [0, 1]) { const end = e ? q.at(-1) : q[0], n = lines.findIndex((o) => dist(o[0], end) < .3 || dist(o.at(-1), end) < .3); if (n < 0) continue; let [o] = lines.splice(n, 1); if ((dist(o[0], end) < .3) !== !!e) o = o.reverse(); q = e ? [...q, ...o.slice(1)] : [...o.slice(0, -1), ...q]; more = true; } }
        q = q.filter(([x, z, y]) => !world.inside(x, z, y) && !world.push({ x, z, y }, .36)); if (q.length < 3) continue; const id = `${name} at ${mid(q).map(Math.round)}`;
        for (const way of [q, [...q].reverse()]) {
          me.place(way[0][0], way[0][1], 0, way[0][2] + .3); let n = 1, t = 0, off = 0, last = me.y; for (; n < way.length && t < 60 * (way.length * 2 + 10); t++) { const to = way[n], dx = to[0] - me.x, dz = to[1] - me.z, d = Math.hypot(dx, dz); if (d < .8) { n++; continue; } me.step(1 / 60, { x: dx / d, z: dz / d, run: true }); if (t > 5) off = Math.max(off, Math.abs(me.y - last)); last = me.y; }
          sum.walked++; if (n < way.length || off > .3) bad.push(`on foot ${id}: point ${n} of ${way.length}, steps up to ${off.toFixed(2)} m`);
        }
        const wide = Math.min(...q.slice(2, -2).map(([x, z], i) => { const a = q[i + 1], b = q[i + 3], h = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / h, (b[0] - a[0]) / h]; let w = 0; while (w < 4 && l.has(x + n[0] * w, z + n[1] * w) && l.has(x - n[0] * w, z - n[1] * w)) w += .25; return w; }));
        if (wide >= 2.6 && wide < 9 && l.d.rails.length === 0) {
          const c = world.cars.near(me.x, me.z, 400); if (c) {
            ride.enter(c); let off = 0, tilt = 0, n = 2, t = 0; const h = Math.atan2(q[2][0] - q[0][0], q[2][1] - q[0][1]); ride.place(q[0][0], q[0][1], h); ride.car.y = q[0][2] + .2; ride.car.place(q[0][0], q[0][1], h);
            for (; n < q.length && t < 60 * (q.length + 20); t++) { const { car } = ride, to = q[n], d = Math.hypot(to[0] - car.x, to[1] - car.z); if (d < 3.5) { off = Math.max(off, d < 3.5 && n > 3 && n < q.length - 3 ? Math.abs(car.y - to[2]) : 0); n++; continue; } const turn = wrap(Math.atan2(to[0] - car.x, to[1] - car.z) - car.heading); ride.step(1 / 60, { ...none, gas: car.speed < 9 ? .6 : 0, right: Math.max(-1, Math.min(1, -turn * 4)) }); if (t > 30) tilt = Math.max(tilt, Math.abs(car.pitch), Math.abs(car.roll)); }
            sum.driven++; tilt *= 57.3; if (n < q.length || off > 1.2 || tilt > 16) bad.push(`driving ${id}: point ${n} of ${q.length}, up to ${off.toFixed(2)} m from its height, ${tilt.toFixed(0)} degrees`);
            for (let t = 0; t < 200; t++) ride.step(1 / 60, { ...none, hand: true }); ride.settle(.02); const at = ride.car.y; if (!ride.leave()) { bad.push(`driving ${id}: no way out of the car`); ride.place(q[0][0], q[0][1], 0); ride.car.vx = ride.car.vz = 0; ride.leave(); } else if (Math.abs(me.y - at) > 1) bad.push(`driving ${id}: got out ${(me.y - at).toFixed(1)} m off`);
          }
        }
        if (l.tunnel) continue; // and below it
        const m = mid(q), a = q[(q.length >> 1) - 1], h = Math.atan2(m[0] - a[0], m[1] - a[1]) + Math.PI / 2, g = l.ground(m[0], m[1]); if (m[2] - g < 3) continue;
        me.place(m[0] - Math.sin(h) * .5, m[1] - Math.cos(h) * .5, h, g); let high = me.y; for (let t = 0; t < 240; t++) { me.step(1 / 60, { x: Math.sin(h), z: Math.cos(h) }); if (l.has(me.x, me.z)) high = Math.max(high, me.y); } sum.below++; if (high > m[2] - 1.5) bad.push(`below ${id}: lifted to ${high.toFixed(1)}`);
      }
    }
  }
  return { ...sum, bad };
});
console.log(JSON.stringify(sum, null, 1)); process.exitCode = failed || sum.bad.length ? 1 : 0; await b.close();
