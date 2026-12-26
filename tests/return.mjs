// Walks away until the first tiles are gone and comes back: the same place must look the same as before. usage: CHROME=... node return.mjs URL OUTDIR
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.addInitScript(() => { window.__still = true; }); p.on('pageerror', (e) => console.log('pageerror', e.stack));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_|404/.test(m.text()) && console.log(m.text().slice(0, 500)));
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
const [r, a, c] = await p.evaluate(async () => {
  const { world: w, camera: k, renderer: R, scene } = game, gl = R.getContext(), size = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const see = async () => { await game.go(0, 0, 420); game.people && (game.people.visible = false); game.draw(); k.position.set(-28, w.height(-28, -30) + 1.8, -30); k.lookAt(40, w.height(40, -45) + 2, -45); k.updateMatrixWorld(); w.thin(k.position); R.shadowMap.needsUpdate = true; R.setRenderTarget(null); R.render(scene, k); const px = new Uint8Array(size[0] * size[1] * 4); gl.readPixels(0, 0, ...size, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px, document.querySelector('canvas').toDataURL('image/jpeg', .85)]; };
  const memory = () => ({ tiles: w.tiles.size, ...R.info.memory }), first = await see(), before = memory(), kept = new Set(w.tiles.keys());
  await game.go(-2140, -900, 420); for (let i = 0; i < 60; i++) w.roam(-2140, -900); game.draw(); const left = [...w.tiles.keys()].filter((t) => kept.has(t)).length, away = memory(); const then = await see(); for (let i = 0; i < 60; i++) w.roam(0, 0); const after = memory();
  let sum = 0, off = 0; for (let i = 0; i < first[0].length; i++) { const d = Math.abs(first[0][i] - then[0][i]); sum += d; if (d > 24) off++; }
  return [{ meanDifference: +(sum / first[0].length).toFixed(2), percentClearlyDifferent: +(off / first[0].length * 100).toFixed(2), firstTilesStillThereWhenAway: left, before, away, after }, first[1], then[1]];
});
console.log(JSON.stringify(r)); const fs = await import('node:fs'); for (const [n, u] of [['before', a], ['after', c]]) fs.writeFileSync(`${out}/return-${n}.jpg`, Buffer.from(u.split(',')[1], 'base64')); await b.close();
