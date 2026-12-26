// Drives a car fast across the city by itself while tiles come and go, with a late frame now and then, and measures jerks: how far the camera and the car are from where even motion would put them, in metres,
// and how long the scripts of a frame take. usage: CHROME=... node smooth.mjs URL [HZ]   HZ: pictures a second, 60 or 120
import { chromium } from 'playwright'; 
const pilot = () => { // drives a parked car along the way that the map finds, by itself
  window.pilot = async (from, to, top = 30, own = false) => {
  const { me, world, ride, map, go } = game; await world.cars.group.userData.ready; await map.load(); await go(from[0], from[1], 520);
  let c = null; for (let r = 20; !c && r < 400; r *= 1.6) c = world.cars.near(me.x, me.z, r); ride.enter(c); 
  const route = map.router.find({ x: from[0], z: from[1] }, { x: to[0], z: to[1] }, true); const a = route.point(1), b = route.point(8); ride.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z)); route.at = 0; if (own) game.look(ride.car.heading, 0, 1, true); else game.look(ride.car.heading, .16, 1, false);
  const wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q)); let stuck = 0;
  return { route, steer() { const car = ride.car, f = route.follow(car), s = route.at, v = car.speed, L = 5 + v * .45, p = route.point(s + L), e = wrap(Math.atan2(p.x - car.x, p.z - car.z) - car.heading), want = Math.atan(2 * car.spec.base * Math.sin(e) / L);
      let lim = top; for (let d = 4; d < 90; d += 6) { const q0 = route.point(s + d - 5), q1 = route.point(s + d), q2 = route.point(s + d + 5), k = Math.abs(wrap(Math.atan2(q2.x - q1.x, q2.z - q1.z) - Math.atan2(q1.x - q0.x, q1.z - q0.z))) / 5; const vc = Math.sqrt(5.5 / Math.max(k, .003)); lim = Math.min(lim, Math.sqrt(vc * vc + 2 * 5 * Math.max(0, d - 4))); }
      const most = Math.min(car.spec.lock, Math.atan(car.spec.base * 9 / Math.max(v * v, 1)) + .12);
      if (v < .5) stuck++; else stuck = 0; if (stuck > 90) { stuck = 0; const h = route.point(s + 6), g = route.point(s + 12); ride.place(h.x, h.z, Math.atan2(g.x - h.x, g.z - h.z)); this.jumped = true; }
      return { right: Math.max(-1, Math.min(1, -want / most)), up: 0, gas: v < lim ? 1 : 0, brake: v > lim + 1.5 ? Math.min(1, (v - lim) / 5) : 0, hand: false, lookX: 0, lookY: 0, zoom: 0, left: f.left, off: f.off }; } };
};
};
const [url, hz = '60'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } });
p.on('pageerror', (e) => console.log('pageerror', e.message)); await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.addInitScript(pilot);
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
const r = await p.evaluate(async ([hz, own]) => {
  const { world, ride, camera, traffic } = game; const still = traffic.step; traffic.step = () => {}; const P = await pilot([-28, -30], [-3000, -1200], 32, own); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, rows = [];
  let roamed = 1, t = 0, prev = 0; for (let n = 0; n < hz * 55; n++) {
    // frames of a screen at hz, timestamps rounded to .1 ms as the browser does; now and then a frame is missed
    t += 1000 / hz * (rnd() < .012 ? 3 : 1); const now = Math.round(t * 10) / 10, dt = Math.min(.1, Math.max(.001, (now - prev) / 1000)); prev = now;
    const q0 = performance.now(); if ((roamed += dt) > .25) { roamed = 0; const s = Math.min(4, 130 / (ride.car.speed + 1)); world.roam(ride.x + ride.car.vx * s, ride.z + ride.car.vz * s); } const q1 = performance.now(); world.build(5); const q2 = performance.now();
    const i = P.steer(); P.jumped = false; const q3 = performance.now(); game.tick(dt, i); const q4 = performance.now(); world.thin(camera.position); const q5 = performance.now();
    const c = ride.car, o = ride.object.position; rows.push([dt, c.x, c.z, c.y, c.heading, c.speed, camera.position.x, camera.position.y, camera.position.z, o.x, o.z, q1 - q0, q2 - q1, q4 - q3, q5 - q4, c.knock, i.off, P.jumped ? 1 : 0, world.tiles.size]);
    if (i.left < 15) break; if (n % 2 === 0) await new Promise((r) => setTimeout(r, 0));
  } return { rows, long: P.route.long, car: ride.name };
}, [+hz, false]);
await b.close(); const jerk = [], against = [], build = [];
for (let i = 2; i < r.rows.length; i++) {
  const a = r.rows[i - 1], b = r.rows[i], s = Math.sin(b[4]), c = Math.cos(b[4]), along = (k, l) => (b[k] - a[k]) * s + (b[l] - a[l]) * c; build.push(b[12]); if (b[5] < 12 || b[17]) continue; jerk.push(Math.abs(along(6, 8) - b[5] * b[0])); against.push(Math.abs(along(9, 10) - along(6, 8)));
}
const show = (l) => { l.sort((x, y) => x - y); return [.5, .95, .99, 1].map((q) => l[Math.min(l.length - 1, Math.floor(q * l.length))].toFixed(3)).join(' '); };
console.log(`${jerk.length} fast frames; half, 95 %, 99 % and all are below\ncamera, m: ${show(jerk)}\ncar against camera, m: ${show(against)}\nbuilding tiles, ms: ${show(build)}`); if (jerk.at(-1) > .06 || against.at(-1) > .06) process.exitCode = 1;
