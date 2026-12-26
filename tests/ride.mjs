// Riding the S-Bahn: call a train at both stations, get on, walk through it, get off, send it off, and be set down at the edge of the city. Also saves pictures. usage: CHROME=... node ride.mjs URL [OUTDIR]
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1100, height: 640 } }); let failed = 0; p.on('pageerror', (e) => { failed = 1; console.log('pageerror', e.stack); }); p.on('console', (m) => m.type() === 'error' && !/ERR_|404/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
await p.evaluate(() => {
  const { world, me, rail } = game, still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; let now = 1766649600 + 130; world.trains.time = () => now; const l = world.trains.lines[0];
  window.T = {
    l, says: () => [...document.querySelectorAll('#rail p')].map((e) => e.textContent), hurry: (s) => { now += s; }, now: () => now,
    run(sec, i = {}, until) { let first = { ...still, ...i }; for (let t = 0; t < sec; t += 1 / 30) { now += 1 / 30; game.tick(1 / 30, first); first = { ...still, ...i, enter: false, call: false, swap: false }; if (until?.()) return +t.toFixed(1); } return sec; },
    async stand(stop, off = 4) { const s = (stop.a + stop.b) / 2, q = l.point(s); const x = q.x - Math.cos(q.h) * off * stop.side, z = q.z + Math.sin(q.h) * off * stop.side; await world.arrive(x, z, 300); me.place(x, z, q.h); T.run(.4); return q; },
  };
});
const shot = async (n) => { if (!out) return; await p.evaluate(() => { game.draw(); game.draw(); game.draw(); }); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }); };
const step = (f, a) => p.evaluate(f, a), r = {};
// At the terminus: call it, get on, look, send it off
r.elsewhere = await step(async () => { // no train to call from a street beside the line, nor from a car
  const o = {}, { rail, world, me } = game; await T.stand(T.l.stops.at(-1), 60); o.street = T.says(); const q = T.l.point(2900); await world.arrive(q.x + 30, q.z + 30, 200); me.place(q.x + 30, q.z + 30, 0); T.run(.4); o.line = T.says(); await T.stand(T.l.stops.at(-1)); o.platform = !!rail.stop; rail.search(1, true); o.car = T.says(); return o;
});
r.call = await step(async () => { const { rail, me, world } = game, o = {}; await T.stand(T.l.stops.at(-1)); o.offer = T.says(); T.run(.2, { call: true }); T.run(.3); o.told = T.says(); o.called = T.run(120, {}, () => rail.door); o.board = T.says(); game.look(me.heading + .7, .1); return o; });
await step(() => { T.run(.1); }); await shot('ride-platform');
// On foot: through the open door into the train, across to the other side, back out onto the platform, and against its side between two doors
r.foot = await step(() => {
  const { rail, me, look } = game, o = {}, d = rail.door, inward = () => Math.atan2(d.x, d.z), c = d.train.cars[(d.unit < 0 ? 0 : 4) + d.train.joints.slice(1).findIndex((j) => d.u < j)], at = (u, off) => { const w = u - d.at, y = me.y, X = d.x * (d.off - off) + c.sin * w, Z = d.z * (d.off - off) + c.cos * w; me.place(me.x + X, me.z + Z, inward(), y); }; window.T.at = at;
  at(d.u, 1.6); look(inward(), .16, 1, false); T.run(.3); o.on = T.run(4, { up: 1 }, () => rail.on); T.run(.15, { up: 1 }); return o;
}); await shot('ride-sill');
await step(() => { T.run(.6, { up: 1 }); game.look(game.rail.on.h, .05, 1, true); T.run(.1); }); await shot('ride-inside');
Object.assign(r.foot, await step(() => {
  const { rail, me, look } = game, o = {}, side = rail.open, out = rail.on.h + side * Math.PI / 2; T.run(2, { up: 0 }); look(out + Math.PI, .05, 1, true); T.run(3, { up: 1 }); o.across = +(rail.on.v * side).toFixed(2); look(out, .05, 1, true); o.off = T.run(5, { up: 1 }, () => !rail.on); T.run(1); o.stays = !rail.on; o.height = +(me.y - T.l.point(T.l.places.at(-1)).y).toFixed(2); look(out + Math.PI, .16, 1, false); T.run(.3); const d = rail.door; if (!d) return { ...o, noDoor: true };
  T.at = null; const w = 2.6, k = d.train.cars[0]; me.place(me.x + k.sin * w, me.z + k.cos * w, me.heading, me.y); T.run(2, { up: 1 }); o.wall = !rail.on; me.place(me.x - k.sin * w, me.z - k.cos * w, me.heading, me.y); T.run(.3); return o;
}));
r.aboard = await step(() => { const { rail, me } = game, o = {}; T.run(.3, { enter: true }); o.on = !!rail.on; o.says = T.says(); return o; }); await shot('ride-entrance');
r.away = await step(() => { const { rail, me } = game, o = {}; T.run(.2, { call: true }); o.leaves = T.run(60, {}, () => rail.on.train.speed > 1); game.look(rail.on.h, 0, 1, true); const u = rail.on.u; T.run(6, { up: 1 }); o.walked = +(rail.on.u - u).toFixed(1); o.aside = +rail.on.v.toFixed(2); T.run(3, { right: 1 }); o.window = +rail.on.v.toFixed(2); T.run(12); o.speed = Math.round(rail.on.train.speed * 3.6); T.run(.2, { enter: true }); o.noExit = [!!rail.on, T.says()]; return o; });
await shot('ride-front'); await step(() => { T.run(5, { up: -1 }); game.look(game.rail.on.h + Math.PI + .12, .08, 1, true); T.run(.1); }); await shot('ride-aisle'); await step(() => { game.look(game.rail.on.h + 1.35, .02, 1, true); T.run(.1); }); await shot('ride-window');
await step(async () => { const { world, me, rail } = game; T.run(8); await world.arrive(me.x, me.z, 500); T.run(.1); game.look(rail.on.h + 2.5, .22, 1, false); T.run(.05); }); await shot('ride-outside');
r.stop = await step(async () => { const { rail, me, world } = game, o = {}; o.next = T.says(); o.arrives = T.run(200, {}, () => rail.state.stop && rail.state.doors > .9); await world.arrive(me.x, me.z, 300); o.at = T.says(); T.run(.3, { enter: true }); o.off = !rail.on; const q = T.l.point((T.l.stops[0].a + T.l.stops[0].b) / 2); o.height = +(me.y - q.y).toFixed(2); T.run(1, { up: 1 }); return o; }); await shot('ride-off');
r.other = await step(async () => { const o = {}; await T.stand(T.l.stops[0], 3.2); T.run(3); o.here = T.says(); T.run(40); o.offer = T.says(); T.run(.2, { call: true }); T.run(.3); o.one = T.says(); T.run(.2, { call: true }); T.run(.3); o.two = T.says(); const c = game.world.trains.called; if (c.way > 0) { T.run(.2, { call: true }); T.run(.3); o.three = T.says(); } o.wait = T.run(240, {}, () => game.rail.door && !game.world.trains.called); o.board = T.says(); return o; }).catch((e) => ({ error: e.message }));
r.edge = await step(async () => { const { rail, me, world } = game, o = {}; if (!rail.door) return 'no door'; T.run(.3, { enter: true }); T.run(.2, { call: true }); let far = 0; for (let i = 0; i < 90 && rail.on; i++) { await world.arrive(me.x, me.z, 120); T.run(1); if (rail.on) far = me.x; } o.lastSeen = Math.round(far); await world.arrive(me.x, me.z, 300); T.run(1); o.on = !!rail.on; o.at = [me.x, me.y, me.z].map(Math.round); o.inTheCity = !!world.tileAt(me.x, me.z); o.stuck = world.inside(me.x, me.z, me.y); o.says = T.says(); return o; }); await shot('ride-edge');
r.back = await step(() => { T.run(1); const st = T.l.state(T.now()); return { shift: Math.round(T.l.shift), after: (T.run(700), Math.round(T.l.shift)), s: Math.round(st.s) }; });
const wrong = Object.entries({ onlyAtThePlatform: !r.elsewhere.street.length && !r.elsewhere.line.length && !r.elsewhere.car.length && r.elsewhere.platform, called: r.call.called < 60, walkedOn: r.foot.on < 4, across: r.foot.across < -.9, walkedOff: r.foot.off < 5 && r.foot.stays, stoppedByTheSide: r.foot.wall, aboard: r.aboard.on, walked: Math.abs(r.away.walked) > 3, stays: r.away.noExit[0], stops: r.stop.off, height: Math.abs(r.stop.height - 1) < .25, other: r.other.wait < 240, edge: r.edge.on === false && r.edge.inTheCity && !r.edge.stuck, timetable: r.back.after === 0 }).filter(([, ok]) => !ok).map(([k]) => k); if (wrong.length) failed = 1;
console.log(JSON.stringify(r), 'wrong:', wrong.join(', ') || 'nothing'); await b.close(); process.exitCode = failed;
