// Gets into parked cars all over the city, drives them about wildly and gets out again: no car may end in a house, no driver either. Then pictures.
// usage: CHROME=... node driving.mjs URL [OUTDIR]
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 640 } }); let failed = 0; p.on('pageerror', (e) => { failed = 1; console.log('pageerror', e.stack); }); p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const { me, world, ride, go } = game, none = { right: 0, up: 0, gas: 0, brake: 0, hand: false }; await world.group.children.find((o) => o.userData.ready)?.userData.ready; let n = 5; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647, sum = { runs: 0, noCar: 0, carInside: 0, driverInside: 0, noDoor: 0, metres: 0, topKmh: 0, stuck: 0, usPerStep: 0, worstTilt: 0 }; let took = 0, steps = 0; const cars = new Set();
  for (let k = 0; k < 20; k++) {
    await go(-1500 + rnd() * 2900, -1000 + rnd() * 2100, 260); const c = world.cars.near(me.x, me.z, 90); if (!c) { sum.noCar++; continue; }
    if (!ride.enter(c)) throw new Error('could not get in'); sum.runs++; cars.add(ride.name); let i = none, moved = 0; const x0 = me.x, z0 = me.z;
    for (let t = 0; t < 1200; t++) { if (t % 60 === 0) i = { ...none, gas: rnd() < .75 ? 1 : 0, brake: rnd() < .25 ? 1 : 0, right: Math.round(rnd() * 2 - 1), hand: rnd() < .08 }; const x = ride.x, z = ride.z, q = performance.now(); ride.step(1 / 60, i); took += performance.now() - q; steps += 4; moved += Math.hypot(ride.x - x, ride.z - z); sum.topKmh = Math.max(sum.topKmh, ride.car.speed * 3.6); sum.worstTilt = Math.max(sum.worstTilt, Math.abs(ride.car.pitch), Math.abs(ride.car.roll)); if (world.inside(ride.x, ride.z)) { sum.carInside++; break; } }
    if (moved < 8) sum.stuck++; sum.metres += moved; for (let t = 0; t < 600; t++) ride.step(1 / 60, { ...none, hand: true }); ride.settle(.02);
    if (!ride.leave()) { sum.noDoor++; ride.place(x0, z0, 0); ride.leave(); } if (world.inside(me.x, me.z)) sum.driverInside++; if (ride.car) throw new Error('still in the car');
  }
  sum.usPerStep = took / steps * 1000; for (const k in sum) sum[k] = Math.round(sum[k] * 100) / 100; return { ...sum, models: [...cars] };
});
console.log(JSON.stringify(r)); if (r.carInside || r.driverInside || r.runs < 10) failed = 1;
if (out) {
  const shot = async (name, code) => { const s = await p.evaluate(`(async()=>{const g=game,none={right:0,up:0,gas:0,brake:0,hand:false,lookX:0,lookY:0,zoom:0},run=(n,i)=>{for(let k=0;k<n;k++)g.tick(1/60,{...none,...i})};${code};for(let k=0;k<6;k++){g.tick(1/60,{...none,...(window.held??{})});g.draw();}const i=g.renderer.info.render;return [i.calls,i.triangles,document.getElementById('street').textContent,document.getElementById('hint').textContent]})()`); await p.screenshot({ path: `${out}/drive-${name}.jpg`, type: 'jpeg', quality: 86, timeout: 60000 }); console.log(name, s.join(' ')); };
  await shot('near', "await g.go(-28,-30,300);const c=g.world.cars.near(g.me.x,g.me.z,300);await g.go(c.x,c.z,300);g.me.place(c.x+Math.cos(c.heading)*1.9,c.z-Math.sin(c.heading)*1.9,c.heading);g.look(c.heading-.7,.2,1.2,false);run(20,{})");
  await shot('sitting', "run(1,{enter:true});run(60,{})");
  await shot('steer', "window.held={gas:1,right:1};run(50,{gas:1,right:1});g.ride.turned=2.4;g.ride.looked=0");
  await shot('street', "window.held={gas:1};const l=g.world.names.get('Odenthaler Straße'),q=l[l.length>>1];await g.go(q.ax,q.az,300);run(240,{gas:1})");
  await shot('brake', "window.held={brake:1};run(20,{brake:1})");
  await shot('driver', "window.held={gas:1};run(1,{swap:true});run(60,{gas:1})");
}
await b.close(); process.exitCode = failed;
