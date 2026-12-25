// The S-Bahn: does it keep its timetable, stop at the platforms, and stay on the rails? Also saves pictures. usage: CHROME=... node train.mjs URL OUTDIR ['{"name":[seconds after the train left the terminus, x,y,z, tx,ty,tz]}']
import { chromium } from 'playwright';
const [url, out, views] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 540 } }); p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && console.log(m.text().slice(0, 700))); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 40000 });
console.log(JSON.stringify(await p.evaluate(() => game.world.trains.lines.map((l) => {
  let was = l.state(0), v = 0, top = 0, hard = 0, jump = 0, wrong = 0; const stands = {}; for (let t = .5; t <= l.period; t += .5) { const s = l.state(t); if (s.away || was.away || s.s < 140) { was = s; v = null; continue; } const w = (s.s - was.s) / .5; top = Math.max(top, Math.abs(w)); if (Math.abs(was.s - s.s) > 20) jump++; hard = Math.max(hard, v === null ? 0 : Math.abs(w - v) / .5); if (s.doors > 0 && w) wrong++; if (s.stop) stands[s.stop.name] = (stands[s.stop.name] ?? 0) + .5; v = w; was = s; }
  return { line: l.name, every: l.period, stands, topKmh: Math.round(top * 3.6), hardest: +hard.toFixed(2), jumps: jump, doorsOpenWhileMoving: wrong, plan: l.plan.map((q) => [Math.round(q.from), Math.round(q.to), q.away ? 'away' : q.stop === undefined ? (q.way > 0 ? 'to the terminus' : 'leaves') : l.stops[q.stop].name]), next: l.stops.map((s) => [s.name, l.next(s, 1000)]) };
}))));
console.log('on foot', JSON.stringify(await p.evaluate(async () => { // up to the platform from the bus station, over its edge, and against a standing train
  const { world, me } = game, out = {}; let now = 1766649600 + 200; world.trains.time = () => now; await world.arrive(-440, 70, 200);
  const l = world.trains.lines[0], st = l.stops.at(-1), at = (s, off) => { const q = l.point(s); return [q.x - Math.cos(q.h) * off * st.side, q.z + Math.sin(q.h) * off * st.side, q.y]; }, s = 4330, go = (a, b, sec) => { const x = b[0] - a[0], z = b[1] - a[1]; for (let i = 0; i < sec * 60; i++) { me.step(1 / 60, { x, z }); world.trains.step(1 / 60, me, null); } }, off = () => { const q = l.point(s); return +(-(me.x - q.x) * Math.cos(q.h) * st.side + (me.z - q.z) * Math.sin(q.h) * st.side).toFixed(2); };
  const A = at(s, 12), B = at(s, 3); me.place(A[0], A[1], 0); out.busStation = +(me.y - A[2]).toFixed(2); go(A, B, 4.2); out.platform = [off(), +(me.y - A[2]).toFixed(2)]; go(B, at(s, -1), 2); out.overTheEdge = [off(), +(me.y - A[2]).toFixed(2)]; go(at(s, -1), A, 3); out.backFromTheTrack = [off(), +(me.y - A[2]).toFixed(2)];
  now = 1766649600 - 40; me.place(B[0], B[1], 0); world.trains.step(.1, me, null); go(B, at(s, -1), 4); out.againstTheTrain = [off(), +(me.y - A[2]).toFixed(2)]; const C = at(s, 0); now += 600 - 60 - 600 + 45 - 30; me.place(C[0], C[1], 0); world.trains.step(.1, me, null); out.underTheTrain = off(); return out;
})));
for (const [n, c] of Object.entries(JSON.parse(views ?? '{}'))) {
  await p.evaluate(async ([t, ...c]) => {
    const { world, me, camera: k } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; world.trains.time = () => 1766649600 + t; await world.arrive(c[0], c[2], 320); me.place(c[0], c[2], 0); me.visible = false; for (let i = 0; i < 90; i++) world.trains.step(.1, me, null);
    for (let i = 0; i < 4; i++) game.tick(1 / 60, still); const on = (x, y, z) => [x, world.lie(x, z) + y, z]; k.position.set(...on(c[0], c[1], c[2])); k.lookAt(...on(c[3], c[4], c[5])); k.updateMatrixWorld(); me.object.visible = false; game.draw(); game.draw();
  }, c); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 60000 });
}
await b.close();
