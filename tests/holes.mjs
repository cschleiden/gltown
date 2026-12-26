// Walks along the named streets and looks at both sides for holes in façades: the back of a wall must never show. Backs are painted magenta and counted.
// usage: CHROME=... node holes.mjs URL OUTDIR [STREET ...]   (saves the worst views; all named streets when none is given takes long)
import { chromium } from 'playwright';
const [url, out, ...streets] = process.argv.slice(2), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number); // PART=0/3 looks at the first third of the spots, to run three side by side
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 300 } }); p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.addInitScript(() => { window.__still = true; }); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
const found = await p.evaluate(async ([streets, part, parts]) => {
  const { world, camera: k, renderer: r, scene } = game, spots = [];
  world.group.traverse((o) => { if (o.isInstancedMesh) o.visible = false; });
  for (const m of new Set(Object.values(world.mats))) if (m.isMaterial && m.side === 0) { // 0: only the front is drawn, so a back is a hole
    const old = m.onBeforeCompile; m.side = 2; m.onBeforeCompile = (s, x) => { old.call(m, s, x); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor = vec4(1., 0., 1., 1.);'); };
    m.customProgramCacheKey = () => m.uuid; m.needsUpdate = true;
  }
  for (const n of streets.length ? streets : world.names.keys()) for (const s of world.names.get(n) ?? []) {
    const l = Math.hypot(s.bx - s.ax, s.bz - s.az), dx = (s.bx - s.ax) / l, dz = (s.bz - s.az) / l;
    for (let d = Math.min(l / 2, 6); d < l; d += 12) for (const e of [-1, 1]) spots.push([n, s.ax + dx * d, s.az + dz * d, dz * e, -dx * e]);
  }
  const gl = r.getContext(), size = [gl.drawingBufferWidth, gl.drawingBufferHeight], px = new Uint8Array(size[0] * size[1] * 4); r.shadowMap.autoUpdate = false; k.fov = 75; k.updateProjectionMatrix();
  const look = window.look = ([, x, z, a, b]) => { const y = world.height(x, z); k.position.set(x, y + 1.8, z); k.lookAt(x + a * 10, y + 5, z + b * 10); k.updateMatrixWorld(); r.setRenderTarget(null); r.render(scene, k); };
  const bad = []; for (const s of spots.slice(Math.floor(spots.length * part / parts), Math.floor(spots.length * (part + 1) / parts))) { await world.arrive(s[1], s[2], 120); world.roam(s[1], s[2]); look(s); gl.readPixels(0, 0, ...size, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 240 && px[i + 1] < 12 && px[i + 2] > 240) n++; if (n > 30) bad.push([n, ...s]); }
  return { looked: Math.ceil(spots.length / parts), bad: bad.sort((a, b) => b[0] - a[0]) };
}, [streets, part, parts]);
console.log(JSON.stringify({ looked: found.looked, holes: found.bad.length })); for (const f of found.bad.slice(0, 40)) console.log(f.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)).join(' '));
for (const [i, f] of found.bad.slice(0, 8).entries()) { await p.evaluate(async (f) => { const [, ...s] = f; await game.world.arrive(s[1], s[2], 120); look(s); document.querySelectorAll('body > :not(canvas)').forEach((e) => { e.style.visibility = 'hidden'; }); }, f); const u = await p.evaluate((f) => { look(f.slice(1)); return document.querySelector('canvas').toDataURL('image/jpeg', .85); }, f); (await import('node:fs')).writeFileSync(`${out}/hole${part}${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
await b.close();
