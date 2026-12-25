// Measures how the car drives, without drawing. usage: node drive.mjs URL
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.addInitScript(() => { window.__still = true; }); await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(() => {
  const { car, walker, world } = game, D = 1 / 120, out = {};
  const flat = Object.create(world); flat.height = () => 0; flat.push = () => null; flat.street = () => ({ on: true, s: {} }); // an endless car park
  Object.assign(flat, { x0: -1e6, x1: 1e6, z0: -1e6, z1: 1e6 });
  car.world = flat; car.place({ x: 0, z: 0, heading: 0 });
  let t = 0; while (car.speed < 27.8 && t < 60) { car.step(D, { gas: 1 }); t += D; } out.to100 = +t.toFixed(1);
  for (let i = 0; i < 6000; i++) car.step(D, { gas: 1 }); out.top = Math.round(car.speed * 3.6);
  car.place({ x: 0, z: 0, heading: 0 }); car.vz = 13.9; t = 0; while (car.speed > .1 && t < 20) { car.step(D, { brake: car.forward > .5 ? 1 : 0, hand: car.forward <= .5 ? 1 : 0 }); t += D; } out.stopFrom50 = +car.z.toFixed(1);
  for (const v of [5, 13.9, 27.8]) { car.place({ x: 0, z: 0, heading: 0 }); car.vz = v; for (let i = 0; i < 240; i++) car.step(D, { gas: .3, steer: 1 }); out['radius' + Math.round(v * 3.6)] = +(car.speed / Math.abs(car.yawRate)).toFixed(1); }
  car.place({ x: 0, z: 0, heading: 0 }); car.vz = 15; const h0 = car.heading; for (let i = 0; i < 130; i++) car.step(D, { steer: 1, hand: 1 }); out.handbrakeTurnDeg = Math.round((car.heading - h0) * 57.3);
  car.world = world;
  // Full speed at walls from many places: never ends up inside a building.
  let stuck = 0, runs = 0, n = 1; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) { const s = world.spot(-1300 + rnd() * 2600, -900 + rnd() * 1900); if (world.inside(s.x, s.z)) continue; car.place({ ...s, heading: rnd() * 6.28 }); car.vx = Math.sin(car.heading) * 45; car.vz = Math.cos(car.heading) * 45; for (let i = 0; i < 360; i++) { car.step(D, { gas: 1, steer: rnd() - .5 }); if (i % 2) car.settle(D * 2); } runs++; if (world.inside(car.x, car.z)) stuck++; }
  out.wallRuns = runs; out.endedInside = stuck;
  // Steepest named street, driven up from standing.
  let steep = { g: 0 }; for (const [name, l] of world.names) for (const s of l) { const len = Math.hypot(s.bx - s.ax, s.bz - s.az); if (len < 40) continue; const g = (world.height(s.bx, s.bz) - world.height(s.ax, s.az)) / len; if (Math.abs(g) > steep.g) steep = { g: Math.abs(g), name, len: Math.round(len), s, up: g > 0 }; }
  { const { s, up } = steep, d = Math.atan2(s.bx - s.ax, s.bz - s.az); car.place({ x: up ? s.ax : s.bx, z: up ? s.az : s.bz, heading: up ? d : d + Math.PI }); for (let i = 0; i < 480; i++) { car.step(D, { gas: 1 }); if (i % 2) car.settle(D * 2); } out.steepest = `${steep.name} ${(steep.g * 100).toFixed(0)}% over ${steep.len} m, ${Math.round(car.speed * 3.6)} km/h after 4 s uphill`; }
  walker.place(40, 60, 0); let into = 0; for (let k = 0; k < 4000; k++) { const a = Math.floor(k / 200) * 2.4; walker.step(D * 2, { x: Math.sin(a), z: Math.cos(a), run: true }); if (world.inside(walker.x, walker.z)) into++; } out.walkerInside = into;
  const q = performance.now(); car.place(world.spot(0, 0)); for (let i = 0; i < 1200; i++) { car.step(D, { gas: 1, steer: .3 }); } out.msPerStep = +((performance.now() - q) / 1200).toFixed(4);
  return out;
}), null, 1)); await b.close();
