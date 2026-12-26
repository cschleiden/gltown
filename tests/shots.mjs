// Opens the game without its draw loop and saves views of it. usage: CHROME=... node shots.mjs URL OUTDIR [touch]
import { chromium } from 'playwright';
const [url, out, mode] = process.argv.slice(2), phone = mode === 'touch';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 720 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_/.test(m.text()) && console.log(m.type(), m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('pageerror', e.stack));
await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
const t = Date.now(); await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 }); console.log('loaded in', Date.now() - t, 'ms');
const shot = async (name, code) => { const s = Date.now(), r = await p.evaluate(`(async()=>{const g=game,none={right:0,up:0,lookX:0,lookY:0,zoom:0},run=(n,i)=>{for(let k=0;k<n;k++)g.tick(1/60,{...none,...i})};${code};await g.world.arrive(g.me.x,g.me.z,320);run(8,{});g.draw();const i=g.renderer.info.render;return [i.calls,i.triangles,document.getElementById('street').textContent]})()`); await p.screenshot({ path: `${out}/${phone ? 'phone-' : ''}${name}.jpg`, type: 'jpeg', quality: 84, timeout: 60000 }); console.log(name, r.join(' '), Date.now() - s, 'ms'); };
const g0 = "Irlenfelder Weg"; const street = (n) => `const l=g.world.names.get(${JSON.stringify(n)}),q=l[l.length>>1];await g.go((q.ax+q.bx)/2,(q.az+q.bz)/2,320);`;
await shot('start', 'run(40,{up:1})');
if (!phone) {
  await shot('hauptstrasse', street('Hauptstraße') + 'run(30,{up:1})');
  await shot('first', 'await g.go(120,-40);g.look(4.4,-.05,1,true)');
  await shot('homes', street(g0) + 'g.look(g.me.heading,.1,1.4,false)');
  await shot('hill', street('Irlenfelder Weg') + 'run(200,{up:1});g.look(g.me.heading,.3,5,false)');
  await shot('slope', street('Quirlsberg') + 'run(60,{up:1})');
  await shot('zanders', 'await g.go(-380,420);g.look(1.2,.2,5,false)');
  await shot('above', 'await g.go(0,0);g.look(2.6,.55,6,false)');
  await shot('rathaus', 'await g.world.arrive(-22,0,320);g.me.place(-22,0,0);g.look(3.3,-.22,1.6,true)');
  await shot('kirche', 'await g.world.arrive(8,2,320);g.me.place(8,2,0);g.look(2.3,-.3,1,true)');
  await shot('loewe', 'await g.world.arrive(18,58,320);g.me.place(18,58,0);g.look(1.65,-.08,1,true)');
  await shot('villa', 'await g.world.arrive(-6,48,320);g.me.place(-6,48,0);g.look(.45,-.12,1,true)');
  await shot('gnaden', 'await g.world.arrive(318,34,320);g.me.place(318,34,0);g.look(.62,-.15,1,true)');
  await shot('paffrath', street('Paffrather Straße').replace('l.length>>1', '0') + 'run(60,{up:1})');
  await shot('hand', 'await g.go(-2800,190,320);g.look(3,.1,2,false)');
  await shot('clemens', 'await g.go(-2140,-900,320);g.look(4.4,.1,1,true)');
  await shot('kombibad', 'await g.world.arrive(-3002,-866,320);g.me.place(-3002,-866,0);g.look(2.3,.08,4,false)');
  await shot('turm', 'await g.world.arrive(190,150,320);g.me.place(190,150,0);g.look(.95,-.15,1,true)');
}
await shot('map', 'await g.map.load();g.show(true);await g.map.paper.arrived();g.map.redraw(1e4)');
await b.close();
