// Photographs the scenes for the loading screens in the game itself; tools/ink_splash.py then draws them as comic panels.
// Every scene of tools/splash.json becomes OUTDIR/NAME.png and OUTDIR/NAME.far (how far away each pixel is, as 32-bit floats: ink_splash.py finds its outlines there).
// usage (playwright comes from tests/): CHROME=... node tools/take_splash.mjs URL OUTDIR [NAME ...]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../tests/', import.meta.url))('playwright');
const [url, out, ...only] = process.argv.slice(2), { shots } = JSON.parse(readFileSync(new URL('./splash.json', import.meta.url)));
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } }); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 120000 });
await p.evaluate(async () => {
  const T = await import('three'), { world, me, ride, renderer, scene } = game, none = { right: 0, up: 0, gas: 0, brake: 0, hand: false, lookX: 0, lookY: 0, zoom: 0 };
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: null }, r: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform highp sampler2D d; uniform vec2 r; void main(){ gl_FragColor = vec4(r.x * r.y / (r.y - texture2D(d, u).r * (r.y - r.x))); }' })), eye = new T.Camera(), stage = new T.Scene(); quad.frustumCulled = false; stage.add(quad);
  let drawn = null; const render = renderer.render.bind(renderer); renderer.render = (s, c) => { const t = renderer.getRenderTarget(); if (s === scene && t?.depthTexture) drawn = t; render(s, c); };
  const S = window.S = { run: (n, i) => { for (let k = 0; k < n; k++) game.tick(1 / 60, { ...none, ...i }); }, frame: null, // frame: where and which way the thing in front looks; eye and at are then measured from it
    async figure(name, x, z, heading) { await me.dress(name); await world.arrive(x, z, 360); me.place(x, z, heading); S.run(40); me.heading = heading; me.settle(.02); me.object.visible = true; S.frame = { x: me.x, y: me.y, z: me.z, h: heading }; },
    async car(model, street) {
      for (const [x, z] of [[-28, -30], [-300, -200], [200, 100], [100, -400], [-600, 0], [500, 300]]) { await game.go(x, z, 300); for (let k = 0; k < 400; k++) { const q = world.cars.near(x + (k * 37 % 500) - 250, z + (k * 91 % 500) - 250, 40); if (q && world.cars.model(q).id === model) { ride.enter(q); break; } } if (ride.car) break; }
      if (!ride.car) throw new Error(`no ${model} found`); const l = world.names.get(street), q = l[l.length >> 1]; await game.go((q.ax + q.bx) / 2, (q.az + q.bz) / 2, 360); S.run(50, { gas: 1 }); const o = ride.object.position; S.frame = { x: o.x, y: o.y, z: o.z, h: ride.car.heading };
    },
    async train(ahead, beside, up) { const now = 1766649600 - 30; world.trains.time = () => now; await world.arrive(-440, 70, 360); me.place(-440, 70, 0); for (let i = 0; i < 60; i++) world.trains.step(.1, me, null); S.run(4); const l = world.trains.lines[0], side = l.stops.at(-1).side, q = l.point(l.state(now).s), f = [-Math.sin(q.h), -Math.cos(q.h)], s = [-Math.cos(q.h) * side, Math.sin(q.h) * side]; me.object.visible = false; S.cam = [q.x + f[0] * ahead + s[0] * beside, q.y + up, q.z + f[1] * ahead + s[1] * beside, q.x, q.y + 2.2, q.z]; },
    async towers() { S.cam = await S.over(-2560, 70, 17, -2440, -95, 21); },
    async over(x, z, up, tx, tz, tu) { await world.arrive(x, z, 420); me.place(x, z, 0); S.run(10); me.object.visible = false; return [x, world.height(x, z) + up, z, tx, world.height(tx, tz) + tu, tz]; },
    async take(s) {
      if (ride.car) { ride.car.vx = ride.car.vz = 0; S.run(60, { hand: true }); ride.leave(); } S.frame = S.cam = null; me.object.visible = true; world.trains.time = () => 1766649600 + 200;
      const { figure, car, train, towers } = S; if (s.do) await new Function('figure', 'car', 'train', 'towers', `return (async()=>{${s.do}})()`)(figure, car, train, towers); else S.cam = await S.over(s.eye[0], s.eye[2], s.eye[1], s.at[0], s.at[2], s.at[1]);
      await Promise.all(world.group.children.map((o) => o.userData.ready)); const f = S.frame, put = ([x, y, z]) => [f.x + Math.cos(f.h) * x + Math.sin(f.h) * z, f.y + y, f.z - Math.sin(f.h) * x + Math.cos(f.h) * z], c = f ? [...put(s.eye), ...put(s.at)] : S.cam, k = game.camera;
      for (const q of world.places) q.sign.visible = false; k.aspect = s.w / s.h; k.fov = s.fov; k.updateProjectionMatrix(); k.position.set(...c.slice(0, 3)); k.lookAt(...c.slice(3)); k.updateMatrixWorld(); for (let i = 0; i < 6; i++) { game.world.thin(k.position); game.draw(); for (const q of world.places) q.sign.visible = false; }
      const png = document.createElement('canvas'); png.width = s.w; png.height = s.h; png.getContext('2d').drawImage(renderer.domElement, 0, 0, s.w, s.h);
      const t = new T.WebGLRenderTarget(s.w, s.h, { type: T.FloatType, depthBuffer: false }), a = new Float32Array(s.w * s.h * 4); quad.material.uniforms.d.value = drawn.depthTexture; quad.material.uniforms.r.value.set(k.near, k.far); renderer.setRenderTarget(t); render(stage, eye); renderer.readRenderTargetPixels(t, 0, 0, s.w, s.h, a); renderer.setRenderTarget(null); t.dispose();
      const far = new Float32Array(s.w * s.h); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) far[y * s.w + x] = a[((s.h - 1 - y) * s.w + x) * 4];
      const bytes = new Uint8Array(far.buffer); let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return [png.toDataURL('image/png'), btoa(text)];
    } };
});
for (const [name, s] of Object.entries(shots)) if (!only.length || only.includes(name)) {
  const t = Date.now(); await p.setViewportSize({ width: s.w, height: s.h });
  try { const [png, far] = await p.evaluate((s) => S.take(s), s); writeFileSync(`${out}/${name}.png`, Buffer.from(png.split(',')[1], 'base64')); writeFileSync(`${out}/${name}.far`, Buffer.from(far, 'base64')); console.log(name, Math.round((Date.now() - t) / 1000), 's'); } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 400)); process.exitCode = 1; }
}
await b.close();
