import * as THREE from 'three';
import { loadCity, World, SEA } from './world.js';
import { Walker } from './walker.js';
import { Crowd } from './people.js';
import { Input } from './input.js';
import { CityMap } from './map.js';
import { sky } from './sky.js';
import { finish } from './finish.js';

const $ = (id) => document.getElementById(id), STEP = 1 / 120, clamp = THREE.MathUtils.clamp;
const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);

async function start() {
  const data = await loadCity((f) => { $('bar').style.width = `${f * 100}%`; });
  $('note').textContent = 'Building the city'; await new Promise((r) => setTimeout(r, 30));
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: touch, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .82;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .15, 9000), aim = new THREE.Vector3(-105, 100, 80), heaven = sky(renderer, scene, aim);
  scene.environmentIntensity = .75;
  const sun = new THREE.DirectionalLight('#ffe2b8', 3.6), size = touch ? 1024 : 4096, SPAN = 85;
  sun.castShadow = true; sun.shadow.mapSize.set(size, size); Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 1, far: 420 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
  const picture = touch ? null : finish(renderer, scene, camera), paint = () => (picture ? picture.draw() : renderer.render(scene, camera));
  const world = new World(data, { small: touch, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); scene.add(world.group);
  const me = new Walker(world), map = new CityMap(world, $('mini'), $('big')), input = new Input($('view'), $('stick'), document.querySelectorAll('[data-do]')); const crowd = new Crowd(world, world.roads, touch); scene.add(me.object, crowd.group); me.dress('Male_Adult_20');
  for (const p of world.places) { // signs over the landmarks
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96; g.font = '600 52px Barlow, sans-serif'; const w = Math.min(500, g.measureText(p.name).width + 44);
    g.fillStyle = '#7a3b22'; g.beginPath(); g.roundRect(256 - w / 2, 6, w, 80, 12); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.name, 256, 48, 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = p.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.position.set(p.x, world.height(p.x, p.z) + p.h + 6, p.z); scene.add(s);
  }

  let yaw = 0, tilt = .16, zoom = 1, own = false, left = 0, open = false, slow = 0, seen = 0, named = '', jumpCamera = true;
  const go = (x, z) => { const s = world.spot(x, z); me.place(s.x, s.z, s.heading); yaw = s.heading; tilt = own ? 0 : .16; jumpCamera = true; };
  const show = (v) => { open = v; $('atlas').hidden = !v; if (v) { document.exitPointerLock?.(); map.drawBig(me); if (!touch) $('where').focus(); } else document.activeElement?.blur(); };
  $('mini').onclick = () => show(true); $('shut').onclick = () => show(false);
  $('big').onclick = (e) => { const p = map.fromBig(e); go(p.x, p.z); show(false); };
  if (!touch) $('view').addEventListener('click', () => { if (!document.pointerLockElement) $('view').requestPointerLock?.()?.catch?.(() => {}); });
  $('streets').append(...[...world.names.keys(), ...world.places.map((p) => p.name)].sort((a, b) => a.localeCompare(b, 'de')).map((n) => new Option(n)));
  $('find').onsubmit = (e) => {
    e.preventDefault(); const q = $('where').value.trim().toLowerCase(); if (!q) return;
    const all = [...world.names.keys()], place = world.places.find((p) => p.name.toLowerCase() === q) ?? world.places.find((p) => p.name.toLowerCase().includes(q)), n = all.find((s) => s.toLowerCase() === q) ?? (place ? null : all.find((s) => s.toLowerCase().includes(q)));
    if (n) { const l = world.names.get(n), s = l[l.length >> 1]; go((s.ax + s.bx) / 2, (s.az + s.bz) / 2); } else if (place) { go(place.x, place.z); yaw = me.heading = Math.atan2(place.x - me.x, place.z - me.z); } else { $('none').hidden = false; return; }
    $('none').hidden = true; $('where').value = ''; show(false);
  };

  const target = new THREE.Vector3(), eye = new THREE.Vector3(), spot = new THREE.Vector3(), side = new THREE.Vector3(); let thinned = 1;
  function view(dt, i) {
    yaw -= i.lookX * .0032; tilt = clamp(tilt + i.lookY * .0028, own ? -1.4 : -.6, 1.4); zoom = clamp(zoom * Math.exp(i.zoom * .001), .5, 6);
    const bob = own ? Math.abs(Math.cos(me.phase)) * .035 * Math.min(1, me.pace / 3) : 0; me.object.visible = !own;
    if (own) { camera.position.set(me.x, me.y + 1.66 + bob, me.z); target.set(me.x + Math.sin(yaw) * Math.cos(tilt), camera.position.y - Math.sin(tilt), me.z + Math.cos(yaw) * Math.cos(tilt)); eye.copy(camera.position); }
    else {
      const far = 3.1 * zoom, t = Math.max(tilt, -.35); side.set(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(.45 * Math.min(1, zoom)); target.set(me.x, me.y + 1.55, me.z);
      const s2 = spot.copy(target).add(side), ok = world.clear(target, s2); target.addScaledVector(side, Math.max(0, ok - .15));
      spot.set(target.x - Math.sin(yaw) * Math.cos(t) * far, target.y + Math.sin(t) * far + .12, target.z - Math.cos(yaw) * Math.cos(t) * far);
      const free = world.clear(target, spot); if (free < 1) spot.lerpVectors(target, spot, Math.max(.08, free - .25 / far));
      spot.y = Math.max(spot.y, world.height(spot.x, spot.z) + .3); if (jumpCamera) eye.copy(spot); else eye.lerp(spot, 1 - Math.exp(-dt * 24)); camera.position.copy(eye);
      if (tilt < t) target.y += (t - tilt) * 4;
    }
    jumpCamera = false; camera.lookAt(target); heaven.move(camera.position, dt);
    const g = SPAN * 2 / size * 16, sx = Math.round((me.x + Math.sin(yaw) * 45) / g) * g, sz = Math.round((me.z + Math.cos(yaw) * 45) / g) * g, sy = Math.round(me.y); sun.target.position.set(sx, sy, sz); sun.position.set(sx + aim.x, sy + aim.y, sz + aim.z); // the shadows lie mostly ahead
    if ((thinned += dt) > .3) { thinned = 0; world.thin(camera.position); }
    for (const p of world.places) { const d = Math.hypot(p.x - eye.x, p.z - eye.z), s = Math.max(6, d * .16); p.sign.scale.set(s, s * .1875, 1); p.sign.material.opacity = clamp((500 - d) / 150, 0, .92) * clamp((d - 25) / 20, 0, 1); p.sign.visible = p.sign.material.opacity > 0; }
  }

  let hud = 1;
  function tick(dt, i) {
    if (i.map) show(!open); if (i.close && open) show(false); if (i.swap && !open) { own = !own; tilt = own ? 0 : .16; jumpCamera = true; }
    if (open) i = { ...i, right: 0, up: 0, reset: false, jump: false, lookX: 0, lookY: 0, zoom: 0 }; if (i.reset) go(me.x, me.z);
    const s = Math.sin(yaw), c = Math.cos(yaw); let jump = i.jump;
    for (left = Math.min(left + dt, .1); left >= STEP; left -= STEP) { me.step(STEP, { x: s * i.up - c * i.right, z: c * i.up + s * i.right, run: i.run, jump }); jump = false; }
    me.settle(dt); if (!open) crowd.step(Math.min(dt, .1), me); view(dt, i);
    if ((hud += dt) > .1) { hud = 0; const near = world.street(me.x, me.z, 25, (q) => q.name)?.s.name; if (near && near !== named) $('street').textContent = named = near; $('street').hidden = !named; $('alt').textContent = `${Math.round(me.y + SEA)} m above sea level`; map.drawMini(me, yaw); }
  }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture?.resize(); camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix(); if (open) map.drawBig(me); }
  addEventListener('resize', resize); resize();
  const start = () => { const s = window.claude?.hot?.data; if (s?.x !== undefined) go(s.x, s.z); else { go(-28, -30); yaw = me.heading = 2.1; } }; start();
  window.claude?.hot?.snapshot?.(() => ({ x: me.x, z: me.z }));
  let then = performance.now();
  const frame = (now) => {
    const dt = clamp((now - then) / 1000, .001, .1); then = now; tick(dt, input.read()); paint();
    slow += (dt - slow) * .03; if (++seen % 90 === 0) { if (slow > 1 / 42 && ratio > .8) { ratio = Math.max(.75, ratio * .8); resize(); } $('fps').textContent = `${Math.round(1 / slow)} fps`; }
  };
  window.game = { me, world, camera, renderer, scene, tick, go, show, draw: () => { world.thin(camera.position); paint(); }, look: (y, t, z = 1, first = own) => { yaw = y; tilt = t; zoom = z; own = first; jumpCamera = true; } };
  renderer.compile(scene, camera); if (!window.__still) renderer.setAnimationLoop(frame);
  $('load').remove(); document.body.classList.add('ready');
}
start().catch((e) => { console.error(e); $('note').textContent = `The city could not be loaded (${e.message}). Reload the page to try again.`; });
