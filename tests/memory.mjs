// How much memory the game takes on the graphics card and in the page, as a phone and as a computer. A phone's browser closes a page that takes too much.
// usage: CHROME=... node memory.mjs URL [desktop]   START=1: only where the game starts
import { chromium } from 'playwright';
const [url, mode] = process.argv.slice(2), phone = mode !== 'desktop';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
const p = await b.newPage(phone ? { viewport: { width: 393, height: 760 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.route(/googleapis/, (r) => r.abort());
await p.addInitScript(() => {
  window.__still = true; const G = WebGL2RenderingContext.prototype, live = new Map(), bound = new Map(), sum = { texture: 0, buffer: 0, target: 0 }, m = window.__memory = { live, sum, peak: 0 };
  const unit = new Map(); let active = 0;
  const set = (o, key, kind, bytes, what) => { if (!o) return; let e = live.get(o); if (!e) live.set(o, e = { kind, parts: new Map(), bytes: 0, what }); const d = bytes - (e.parts.get(key) ?? 0); e.parts.set(key, bytes); e.bytes += d; e.what = what; sum[kind] += d; m.peak = Math.max(m.peak, sum.texture + sum.buffer + sum.target); };
  const drop = (o) => { const e = live.get(o); if (e) { sum[e.kind] -= e.bytes; live.delete(o); } };
  const wrap = (n, f) => { const old = G[n]; G[n] = function (...a) { f.call(this, a); return old.apply(this, a); }; };
  const SIZE = { 0x8e8c: 1, 0x8e8d: 1, 0x8dbd: 1, 0x9272: 1, 0x93b0: 1, 0x93d0: 1, 0x8058: 4, 0x8c43: 4, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x822e: 4, 0x8230: 8, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8d62: 2, 0x8051: 4, 0x8236: 4, 0x8234: 2, 0x8d7c: 4, 0x8d76: 8, 0x8d70: 16 }, size = (f) => SIZE[f] ?? 4;
  const at = (t) => unit.get(active + ':' + (t >= 0x8515 && t <= 0x851a ? 0x8513 : t));
  wrap('activeTexture', ([t]) => { active = t; }); wrap('bindTexture', ([t, o]) => unit.set(active + ':' + t, o)); wrap('bindBuffer', ([t, o]) => bound.set(t, o)); wrap('bindRenderbuffer', ([, o]) => bound.set('r', o));
  wrap('texStorage2D', ([t, l, f, w, h]) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i); set(at(t), 'all', 'texture', n * size(f) * (t === 0x8513 ? 6 : 1), `${w}x${h}${l > 1 ? ' mip' : ''} ${f.toString(16)}`); });
  wrap('texStorage3D', ([t, l, f, w, h, d]) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * d; set(at(t), 'all', 'texture', n * size(f), `${w}x${h}x${d} ${f.toString(16)}`); });
  wrap('texImage2D', (a) => { const [t, l, f] = a, src = a.length < 8 ? a[a.length - 1] : null, w = src ? src.width ?? 0 : a[3], h = src ? src.height ?? 0 : a[4]; set(at(t), t + ':' + l, 'texture', w * h * size(f), `${w}x${h} img ${f.toString(16)}`); });
  wrap('renderbufferStorage', ([, f, w, h]) => set(bound.get('r'), 'all', 'target', w * h * size(f), `${w}x${h} ${f.toString(16)}`));
  wrap('renderbufferStorageMultisample', ([, s, f, w, h]) => set(bound.get('r'), 'all', 'target', w * h * size(f) * Math.max(1, s), `${w}x${h} s${s} ${f.toString(16)}`));
  wrap('bufferData', ([t, d]) => { const n = typeof d === 'number' ? d : d.byteLength; set(bound.get(t), 'all', 'buffer', n, t === 0x8893 ? 'index' : 'vertex'); });
  for (const n of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(n, ([o]) => drop(o));
});
const cdp = await p.context().newCDPSession(p), MB = (n) => Math.round(n / 1048576);
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 }); await p.evaluate(() => Promise.all(game.world.group.children.map((o) => o.userData.ready)));
const say = async (name, top) => {
  await cdp.send('HeapProfiler.collectGarbage'); const { usedSize, embedderHeapUsedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
  const r = await p.evaluate(() => { const m = __memory, groups = {}; for (const e of m.live.values()) { const k = e.kind + ' ' + (e.kind === 'buffer' ? e.what : e.what), g = groups[k] ??= [0, 0]; g[0]++; g[1] += e.bytes; } return { sum: m.sum, peak: m.peak, tiles: Object.keys(game.world.tiles ?? {}).length || game.world.tiles?.size, groups: Object.entries(groups).sort((a, b) => b[1][1] - a[1][1]).slice(0, 28), calls: game.renderer.info.render.calls, tri: game.renderer.info.render.triangles, geo: game.renderer.info.memory }; });
  console.log(name, JSON.stringify({ card: MB(r.sum.texture + r.sum.buffer + r.sum.target), peak: MB(r.peak), textures: MB(r.sum.texture), buffers: MB(r.sum.buffer), targets: MB(r.sum.target), script: MB(usedSize), arrays: MB(backingStorageSize ?? 0), calls: r.calls, triangles: r.tri }));
  if (top) for (const [k, [n, s]] of r.groups) console.log('   ', String(MB(s)).padStart(5), 'MB', n, k);
};
const at = (x, z) => p.evaluate(async ([x, z]) => { for (let i = 0; i < 12; i++) game.world.roam(x, z); await game.go(x, z, 250); for (let i = 0; i < 12; i++) game.world.roam(x, z); const none = { right: 0, up: 0, lookX: 0, lookY: 0, zoom: 0 }; for (let i = 0; i < 10; i++) game.tick(1 / 60, none); game.draw(); game.draw(); }, [x, z]);
await at(-28, -30); await say('start', true);
if (!process.env.START) for (const [x, z] of [[318, 34], [-1100, -300], [-2800, 190], [-3002, -866], [-28, -30]]) { await at(x, z); await say(`${x},${z}`); }
if (process.env.WHERE) console.log(await p.evaluate(() => { const seen = new Set(), sum = {}, stack = [[game, 'game']]; while (stack.length) { const [o, path] = stack.pop(); if (!o || typeof o !== 'object' || seen.has(o)) continue; seen.add(o); try { if (ArrayBuffer.isView(o)) { if (seen.has(o.buffer)) continue; seen.add(o.buffer); const k = path.replace(/\d+/g, '#').split('.').slice(0, 9).join('.'); sum[k] = (sum[k] ?? 0) + o.buffer.byteLength; continue; } if (o instanceof Node || o instanceof WebGL2RenderingContext) continue; if (o instanceof Map) { let i = 0; for (const [k, v] of o) { stack.push([v, path + '.#']); stack.push([k, path + '.key']); } continue; } if (o instanceof Set) { for (const v of o) stack.push([v, path + '.#']); continue; } let names = []; try { names = Object.keys(o); } catch { /* */ } for (const k of names) { let v; try { v = o[k]; } catch { continue; } stack.push([v, path + '.' + (o.type && k === 'geometry' ? o.type + '>' : '') + k]); } } catch { continue; } } return Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => (n / 1048576).toFixed(1) + ' ' + k).join('\n'); }));
await p.evaluate(async () => { await game.map.load(); game.show(true); }); await say('map', true); await b.close();
