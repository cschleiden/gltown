// Walks from one end of the city to the other and back: the squares of 1 km within reach come, those far behind go, and nothing piles up. usage: CHROME=... node squares.mjs URL [touch]
import { chromium } from 'playwright';
const [url, mode] = process.argv.slice(2), touch = mode === 'touch', b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(touch ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 480, height: 270 } }); let wrong = 0; p.on('pageerror', (e) => { wrong++; console.log(e.stack); }); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_/.test(m.text())) { wrong++; console.log(m.text().slice(0, 300)); } });
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 }); await p.evaluate(() => game.map.load());
const at = (x, z) => p.evaluate(async ([x, z]) => {
  const w = game.world, n = w.city.square * w.city.tile, far = (k) => { const [i, j] = k.split('_').map(Number), a = i * n, b = j * n + w.city.off; return Math.hypot(Math.max(a - x, 0, x - a - n), Math.max(b - z, 0, z - b - n)); }; await w.arrive(x, z, 60); let most = 0;
  for (let i = 0; i < 1500; i++) { w.roam(x, z); const t = performance.now(); w.build(1); if (![...w.tiles.keys()].length) continue; most = Math.max(most, performance.now() - t); await new Promise((r) => setTimeout(r, 3)); if (i > 150 && [...w.squares].every(([k, s]) => s.there || far(k) >= w.FAR)) break; }
  const s = [...w.squares], there = s.filter(([, s]) => s.there); w.thin({ x, y: w.height(x, z), z, distanceTo: () => 1e9 }); game.draw(); const { geometries, textures } = game.renderer.info.memory;
  return { of: s.length, there: there.length, missing: s.filter(([k, s]) => !s.there && far(k) < w.FAR).length, behind: there.filter(([k]) => far(k) > w.FAR + 400).length, walks: Object.values(w.city.tiles).filter((t) => t.walks).length, tiles: there.reduce((n, [, s]) => n + s.tiles.length, 0), geometries, textures, longestStep: Math.round(most) };
}, [x, z]);
const seen = []; for (const [x, z] of [[1300, 800], [-3300, -1900], [1300, 800], [-3300, -1900]]) { const r = await at(x, z); seen.push(r); const ok = !r.missing && !r.behind && r.walks === r.tiles; if (!ok) wrong++; console.log(ok ? 'ok   ' : 'WRONG', x, z, JSON.stringify(r)); }
if (seen[3].geometries > seen[1].geometries * 1.03 + 5 || seen[3].textures > seen[1].textures * 1.03 + 5) { wrong++; console.log('WRONG something piles up'); }
await b.close(); console.log(wrong ? `${wrong} WRONG` : 'the squares come and go'); process.exit(wrong ? 1 : 0);
