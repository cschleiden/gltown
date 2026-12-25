// Checks that streets and lawns lie on the ground rather than sink into it. usage: CHROME=... node ground.mjs URL
// It asks for the height of somebody a metre lower, since paving goes on under the platforms of the station.
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 25000 });
console.log(JSON.stringify(await p.evaluate(async () => {
  const { world } = game, out = {};
  for (const [x, z] of [[0, 0], [-2140, -900], [-2900, 300]]) { await game.go(x, z, 200); // the centre, Paffrath and Hand
  for (const [name, m] of Object.entries(world.mats)) world.group.traverse((o) => {
    if (o.material !== m || !['street', 'walk', 'path', 'zone', 'grass', 'square', 'parking', 'line', 'town', 'band_', 'lane', 'gutter', 'kerb', 'setts_', 'guide', 'mended'].includes(name)) return;
    const q = o.geometry.attributes.position.array, ix = o.geometry.index?.array, n = ix ? ix.length : q.length / 3; const sum = out[name] ??= { triangles: 0, sunk: 0, area: 0, worst: 0 }; let sunk = 0, worst = 0, count = 0, area = 0;
    for (let i = 0; i < n; i += 3) { let x = 0, y = 0, z = 0; const P = [0, 1, 2].map((k) => (ix ? ix[i + k] : i + k) * 3); for (const k of P) { x += q[k] / 3; y += q[k + 1] / 3; z += q[k + 2] / 3; }
      const A = Math.abs((q[P[1]] - q[P[0]]) * (q[P[2] + 2] - q[P[0] + 2]) - (q[P[2]] - q[P[0]]) * (q[P[1] + 2] - q[P[0] + 2])) / 2, d = y - world.height(x, z, y - 1); area += A; if (d < 0) sunk += A; worst = Math.min(worst, d); count++; }
    sum.triangles += count; sum.sunk += sunk; sum.area += area; sum.worst = Math.min(sum.worst, worst); // a surface is drawn in blocks
  }); }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { triangles: v.triangles, sunkPercent: +(v.sunk / v.area * 100).toFixed(2), worst: +v.worst.toFixed(2) }]));
}))); await b.close();
