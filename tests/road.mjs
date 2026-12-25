// Goes through every tile and lists what a car would hit on a carriageway: posts, bollards, tables, blocks. usage: CHROME=... node road.mjs URL [all]   (all: every place, not just the first)
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
await p.goto(process.argv[2]); await p.waitForFunction(() => window.game, null, { timeout: 40000 });
const { count, places } = await p.evaluate(async () => {
  const { THINGS, FLAT } = await import(new URL('./src/clutter.js', location.href)), { world } = game, { tile, off, tiles } = world.city, count = {}, places = [], seen = new Set();
  const low = (x, z) => world.tileAt(x, z) && world.height(x, z) - world.lie(x, z) < -.1; // the carriageway lies 12 cm lower, a dropped kerb at most 9
  for (const key of Object.keys(tiles)) {
    const [i, j] = key.split('_').map(Number), X = i * tile + tile / 2, Z = j * tile + off + tile / 2; await world.arrive(X, Z, 10); world.roam(X, Z); const t = world.tiles.get(key);
    const at = (what, x, z) => { const k = `${what} ${Math.round(x * 2)} ${Math.round(z * 2)}`; if (seen.has(k)) return; seen.add(k); count[what] = (count[what] ?? 0) + 1; places.push([what, +x.toFixed(1), +z.toFixed(1)]); };
    const names = new Map(); t.group.traverse((o) => { for (const q of o.places ?? []) { const what = String(q.what ?? '?'); names.set(`${q.x.toFixed(2)} ${q.z.toFixed(2)}`, what); if (!FLAT.has(what) && !what.startsWith('sign ') && what in THINGS && low(q.x, q.z)) at(what, q.x, q.z); } });
    for (const l of t.trunks.m.values()) for (const q of l) if (low(q.x, q.z) && !names.has(`${q.x.toFixed(2)} ${q.z.toFixed(2)}`)) at('other trunk', q.x, q.z);
  }
  return { count, places };
});
console.log('on a carriageway:', places.length, JSON.stringify(count)); for (const q of process.argv[3] ? places : places.slice(0, 8)) console.log(q.join(' '));
await b.close(); process.exit(places.length ? 1 : 0);
