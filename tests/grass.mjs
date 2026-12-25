// Finds ground that is green but has no blades of grass on it, all over the city: looks down on the bare ground and on the blades alone, and compares them in squares of 2 m.
// usage: CHROME=... node grass.mjs URL [PLACES] [PART/PARTS]
import { chromium } from 'playwright';
const [url, places = 24, part = '0/1'] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', (e) => console.log('pageerror', e.stack)); await p.route(/googleapis/, (r) => r.abort()); await p.addInitScript(() => { window.__still = true; });
await p.goto(url); await p.waitForFunction(() => window.game, null, { timeout: 60000 });
const spots = await p.evaluate((n) => { let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, all = [...game.world.names.values()].flat(); return Array.from({ length: n }, () => { const q = all[Math.floor(r() * all.length)]; return [q.ax + r() * 30 - 15, q.az + r() * 30 - 15]; }); }, +places); // beside streets, drawn by chance
let green = 0, bare = 0, worst = []; const [k, of] = part.split('/').map(Number);
for (const [x, z] of spots.filter((_, i) => i % of === k)) {
  const r = await p.evaluate(async ([x, z]) => {
    const { world, renderer } = game, SIDE = 480, HALF = 15, THREE = await import('three'); await world.arrive(x, z, 60); const y = world.lie(x, z);
    const eye = new THREE.PerspectiveCamera(2 * Math.atan(HALF / 12) * 180 / Math.PI, 1, 1, 40); eye.up.set(0, 0, -1); eye.position.set(x, y + 12, z); eye.lookAt(x, y, z); eye.updateMatrixWorld(); world.lawn.move(eye, x, z);
    const target = new THREE.WebGLRenderTarget(SIDE, SIDE), scene = world.group.parent, hidden = [], hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } }, blades = world.lawn.group;
    world.group.traverse((o) => { if (o.isInstancedMesh || o.geometry?.isInstancedBufferGeometry || [world.mats.hedge, world.mats.conifer].includes(o.material)) hide(o); }); const shot = () => { const d = new Uint8Array(SIDE * SIDE * 4); renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.readRenderTargetPixels(target, 0, 0, SIDE, SIDE, d); renderer.setRenderTarget(null); return d; };
    for (const o of blades.children) if (o.geometry.instanceCount) o.visible = true; const m = blades.children[0].material; m.emissive.set(9, 0, 9); eye.layers.set(0); const ground = shot(); eye.layers.enable(1); const both = shot(); m.emissive.set(0); for (const o of hidden) o.visible = true; target.dispose();
    const squares = new Map(), mpp = 2 * HALF / SIDE; for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const n = (j * SIDE + i) * 4, key = `${Math.floor((x - HALF + i * mpp) / 2)},${Math.floor((z + HALF - j * mpp) / 2)}`, s = squares.get(key) ?? [0, 0, 0]; s[0]++; if (ground[n + 1] > ground[n] * 1.12 && ground[n + 1] > 6) s[1]++; if (both[n + 2] > ground[n + 2] + 60) s[2]++; squares.set(key, s); }
    const whole = [...squares].filter(([, s]) => s[0] > 800 && s[1] > s[0] * .7), none = whole.filter(([, s]) => s[2] < s[0] * .003); return [whole.length, none.length, none.slice(0, 3).map(([k]) => k.split(',').map((v) => v * 2 + 1)), world.nameAt?.(x, z)];
  }, [x, z]);
  green += r[0]; bare += r[1]; if (r[1]) worst.push([Math.round(x), Math.round(z), r[1], ...r[2]]);
}
console.log(JSON.stringify({ green, bare, worst })); if (bare > green * .02) process.exitCode = 1; await b.close();
