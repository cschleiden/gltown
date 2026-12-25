// Measures how each car drives, without drawing. usage: node drive.mjs [id]   With URL as well (CHROME=... node drive.mjs URL), see driving.mjs for the city.
import { readFileSync } from 'node:fs';
import { Vehicle, build, touches, TICK } from '../web/src/vehicle.js';
const { models } = JSON.parse(readFileSync(new URL('../web/cars/cars.json', import.meta.url))), only = process.argv[2], bad = [];
const plain = (o = {}) => ({ height: () => 0, grip: () => [1, 0], hits: () => [], free: () => true, ...o }), run = (v, n, i) => { for (let k = 0; k < n; k++) v.step(typeof i === 'function' ? i(k) : i); };
const check = (id, what, value, lo, hi) => { if (!(value >= lo && value <= hi)) bad.push(`${id}: ${what} is ${value}, expected ${lo} to ${hi}`); return value; }, r1 = (v) => Math.round(v * 10) / 10;
for (const m of models) {
  if (only && m.id !== only) continue; const spec = build(m), v = new Vehicle(spec, plain()), out = { car: m.id }, begin = (kmh = 0) => { v.place(0, 0, 0); v.vz = kmh / 3.6; if (kmh) v.still = false; };
  begin(); let t = 0; while (v.speed < 100 / 3.6 && t < 60) { v.step({ gas: 1 }); t += TICK; } out.to100 = check(m.id, '0 to 100 km/h (s)', r1(t), 4.5, 22);
  run(v, 240 * 70, { gas: 1 }); out.top = check(m.id, 'top speed', Math.round(v.speed * 3.6), m.drive.top * .88, m.drive.top * 1.1);
  begin(100); t = 0; while (v.speed > .1 && t < 20) { v.step({ brake: 1 }); t += TICK; } out.stopFrom100 = check(m.id, 'braking distance from 100 km/h (m)', r1(v.z), 34, 48);
  for (const kmh of [10, 50, 100]) { begin(kmh); let far = 0; run(v, 240 * 4, () => ({ steer: 1, gas: v.speed * 3.6 < kmh ? .5 : 0 })); out[`circle${kmh}`] = r1(v.speed / Math.abs(v.turn)); out[`side${kmh}`] = Math.round(v.speed * Math.abs(v.turn) / 9.81 * 100) / 100; out[`drift${kmh}`] = Math.round(Math.atan2(v.vx * Math.cos(v.heading) - v.vz * Math.sin(v.heading), v.forward) * 57.3); }
  check(m.id, 'turning circle radius', out.circle10, 3.3, 7.5); check(m.id, 'sideways g at 100', out.side100, .6, 1.02);
  begin(60); run(v, 100, { steer: 1 }); run(v, 160, { steer: 1, hand: true }); out.handbrakeTurn = Math.round(v.heading * 57.3);
  begin(); run(v, 480, { gas: 1, steer: 1 }); out.leanDeg = r1(v.roll * 57.3);
  const hill = new Vehicle(spec, plain({ height: (x, z) => z * .15 })); hill.place(0, 0, 0); run(hill, 240 * 5, {}); out.rolledOnHill = check(m.id, 'rolling back on a 15 % hill when standing', r1(hill.z), -.1, .1); run(hill, 240 * 5, { gas: 1 }); out.uphill = check(m.id, 'km/h after 5 s up a 15 % hill', Math.round(hill.speed * 3.6), 15, 110);
  begin(); run(v, 240 * 3, { brake: 1 }); out.back = Math.round(v.forward * 3.6); check(m.id, 'backwards', out.back, -48, -8);
  const kerb = new Vehicle(spec, plain({ height: (x, z) => (z > 10 ? .12 : 0) })); kerb.place(0, 0, 0); kerb.vz = 8; kerb.still = false; let jolt = 0; run(kerb, 480, () => { jolt = Math.max(jolt, Math.abs(kerb.pitch)); return {}; }); out.kerbPitch = r1(jolt * 57.3); check(m.id, 'height after a kerb', kerb.y, .09, .15);
  const wall = [{ ax: -30, az: 20, bx: 30, bz: 20, top: 9 }, { ax: -30, az: 20, bx: -30, bz: -30, top: 9 }], hit = new Vehicle(spec, plain({ hits: (c) => touches(c, wall, [{ x: 6, z: 5, r: .2 }]) })); for (const [name, h] of [['head-on', 0], ['at an angle', .7], ['the other way', -.9]]) { hit.place(0, 0, h); hit.vx = Math.sin(h) * 30; hit.vz = Math.cos(h) * 30; hit.still = false; run(hit, 480, { gas: 1 }); const nose = Math.max(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => hit.at(a * m.size[2] / 2, b * m.size[0] / 2 * .93)[1])); check(m.id, `front bumper after a crash ${name}`, r1(nose), -200, 20.25); }
  for (let s = 0, n = 7; s < 30; s++) { const rnd = () => (n = n * 16807 % 2147483647) / 2147483647; begin(rnd() * 150); let k = 0, i = {}; run(v, 1200, () => { if (k++ % 60 === 0) i = { gas: rnd(), brake: rnd() > .7 ? 1 : 0, steer: Math.sign(rnd() - .5), hand: rnd() > .85 }; return i; }); if (![v.x, v.z, v.y, v.heading, v.pitch, v.roll].every(Number.isFinite) || Math.abs(v.y) > .4) bad.push(`${m.id}: wild driving ends at ${v.y}`); }
  console.log(JSON.stringify(out));
}
{ const v = new Vehicle(build(models[0]), plain()), q = performance.now(); run(v, 24000, { gas: 1, steer: .3 }); console.log('ms a step', ((performance.now() - q) / 24000).toFixed(4)); }
console.log(bad.length ? 'FAILED\n' + bad.join('\n') : 'all cars within what is expected'); process.exitCode = bad.length ? 1 : 0;
