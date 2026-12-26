// Where a frame's work goes at a place: draws, the pieces inside them (a graphics card gets each one on its own), corners and script time. usage: CHROME=... node profile.mjs URL X Z [YAW]
import { chromium } from 'playwright';
const [url, x, z, yaw = 0] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 480, height: 300 } });
p.on('pageerror', (e) => console.log('pageerror', e.message)); await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 }); await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
console.log(await p.evaluate(async ([x, z, yaw]) => {
  await game.go(x, z, 520); const still = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }, { renderer: r, scene } = game; game.look(yaw, .1, 1, true); for (let i = 0; i < 8; i++) { game.tick(1 / 60, still); game.draw(); }
  const gl = r.getContext(), rows = new Map(), names = new Map(); for (const [k, m] of Object.entries(game.world.mats)) if (m?.isMaterial) names.set(m, k);
  let now = null, pass = 'other'; const add = (n, tris) => { const k = `${pass}|${now ?? 'effects'}`, e = rows.get(k) ?? { draws: 0, pieces: 0, tris: 0 }; e.draws++; e.pieces += n; e.tris += tris; rows.set(k, e); };
  const wrap = (o, f, g) => { const was = o[f]; o[f] = function (...a) { g(a); return was.apply(o, a); }; return () => { o[f] = was; }; }, md = gl.getExtension('WEBGL_multi_draw');
  const undo = [wrap(gl, 'drawElements', (a) => add(1, a[1] / 3)), wrap(gl, 'drawArrays', (a) => add(1, a[2] / 3)), wrap(gl, 'drawElementsInstanced', (a) => add(1, a[1] / 3 * a[4])), wrap(gl, 'drawArraysInstanced', (a) => add(1, a[2] / 3 * a[3])),
    wrap(md, 'multiDrawElementsWEBGL', (a) => { let t = 0; for (let i = 0; i < a[6]; i++) t += a[1][a[2] + i]; add(a[6], t / 3); }), wrap(md, 'multiDrawArraysWEBGL', (a) => { let t = 0; for (let i = 0; i < a[5]; i++) t += a[3][a[4] + i]; add(a[5], t / 3); })];
  const direct = r.renderBufferDirect; r.renderBufferDirect = function (camera, sc, g, m, o, gr) { let q = o; while (q && !q.name && !names.get(q.material)) q = q.parent; now = (names.get(o.material) ?? o.name ?? '') || q?.name || `${o.type}:${o.material?.type}`; pass = camera.isOrthographicCamera ? (camera.right > 100 ? 'far shadow' : 'near shadow') : r.getRenderTarget()?.isWebGLCubeRenderTarget ? 'mirror' : 'picture'; direct.call(this, camera, sc, g, m, o, gr); now = null; };
  game.tick(1 / 60, still); game.draw(); r.renderBufferDirect = direct; undo.forEach((f) => f());
  const sum = {}; for (const [k, e] of rows) { const s = sum[k.split('|')[0]] ??= { draws: 0, pieces: 0, tris: 0 }; for (const f in s) s[f] += e[f]; } const line = (k, e) => `${String(e.draws).padStart(6)} draws ${String(e.pieces).padStart(6)} pieces ${String(Math.round(e.tris / 1e3)).padStart(7)}k triangles  ${k}`;
  const time = (f, n = 40) => { const t = []; for (let i = 0; i < n; i++) { const s = performance.now(); f(); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[n >> 1].toFixed(2); };
  const ms = { tick: time(() => game.tick(1 / 60, still)), thin: time(() => game.world.thin(game.camera.position)) };
  return [`${x}, ${z}, looking ${yaw}: script ms ${JSON.stringify(ms)}`, ...Object.entries(sum).map(([k, e]) => line(k, e)), '-- most pieces', ...[...rows].sort((a, b) => b[1].pieces - a[1].pieces).slice(0, 22).map(([k, e]) => line(k, e)), '-- most triangles', ...[...rows].sort((a, b) => b[1].tris - a[1].tris).slice(0, 22).map(([k, e]) => line(k, e))].join('\n');
}, [+x, +z, +yaw]));
await b.close();
