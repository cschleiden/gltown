import * as THREE from 'three';
import { loadCity, World, SEA } from './world.js';
import { Walker } from './walker.js';
import { Crowd } from './people.js';
import { Input } from './input.js';
import { CityMap } from './map.js';
import { sky } from './sky.js';
import { finish } from './finish.js';
import { mirror } from './reflections.js';
import { Driving } from './driving.js';

// The game: loads the city, draws it, and moves the player and the camera.
const $ = (id) => document.getElementById(id), STEP = 1 / 120, clamp = THREE.MathUtils.clamp;
const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);

async function start() {
  const data = await loadCity((f) => { $('bar').style.width = `${f * 100}%`; });
  $('note').textContent = 'Building the city'; await new Promise((r) => setTimeout(r, 30));
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: touch, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .86;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .15, 9000), heaven = sky(renderer, scene, data.sky, touch);
  scene.environmentIntensity = .88;
  const signs = new THREE.Scene(), picture = touch ? null : finish(renderer, scene, camera, signs), reflect = touch ? null : mirror(renderer, scene), paint = () => { reflect?.(ride.car ? ride : me); if (picture) { const train = world.trains.at; if (ride.car || !train) picture.follow(ride.car && ride.object, ride.half); else picture.follow(train.box, train.half); picture.draw(); } else renderer.render(scene, camera); };
  const world = new World(data, { small: touch, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), renderer }); scene.add(world.group);
  const me = new Walker(world), map = new CityMap(world, $('mini'), $('big')), input = new Input($('view'), $('stick'), document.querySelectorAll('[data-do]')); const crowd = new Crowd(world, data.city.tiles, touch); scene.add(me.object, crowd.group); me.dress('Male_Adult_20'); const ride = new Driving(world, me, scene, $);
  for (const p of world.places) { // signs over the landmarks
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96; g.font = '600 52px Barlow, sans-serif'; const w = Math.min(500, g.measureText(p.name).width + 44);
    g.fillStyle = '#7a3b22'; g.beginPath(); g.roundRect(256 - w / 2, 6, w, 80, 12); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.name, 256, 48, 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = p.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.position.set(p.x, world.height(p.x, p.z) + p.h + 6, p.z); (picture ? signs : scene).add(s);
  }

  let yaw = 0, tilt = .16, zoom = 1, own = false, left = 0, open = false, slow = 0, seen = 0, named = '', jumpCamera = true;
  const go = async (x, z, reach) => { // to the nearest street; where the city is not loaded yet, you stand still until it is
    const s = world.spot(x, z); if (ride.car && s.w > 5) { s.x -= Math.cos(s.heading) * s.w / 4; s.z += Math.sin(s.heading) * s.w / 4; } const put = (heading) => { if (ride.car) ride.place(s.x, s.z, heading); else me.place(s.x, s.z, heading); }; put(s.heading); yaw = s.heading; tilt = own ? 0 : .16; jumpCamera = true;
    await world.arrive(s.x, s.z, reach); if (me.x === s.x && me.z === s.z) { put(me.heading); jumpCamera = true; }
  };
  const show = (v) => { open = v; $('atlas').hidden = !v; if (v) { document.exitPointerLock?.(); map.drawBig(me); if (!touch) $('where').focus(); } else document.activeElement?.blur(); };
  $('big').style.setProperty('--wide', (world.x1 - world.x0) / (world.z1 - world.z0));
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
    const { car } = ride; if (car) yaw = ride.look(dt, i.lookX, own); else yaw -= i.lookX * .0032; tilt = clamp(tilt + i.lookY * .0028, own ? -1.4 : -.6, 1.4); zoom = clamp(zoom * Math.exp(i.zoom * .001), .5, 6);
    const bob = own ? Math.abs(Math.cos(me.phase)) * .035 * Math.min(1, me.pace / 3) : 0; me.object.visible = !own && !car; if (car && own && ride.looked > 1.2 && car.speed > 1.5) tilt *= Math.exp(-dt * 2.5);
    const wide = (innerWidth < innerHeight ? 74 : 62) + (car ? Math.min(13, car.speed * .3) : 0); if (Math.abs(camera.fov - wide) > .05) { camera.fov += (wide - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
    if (own) { if (car) ride.eye(camera.position); else camera.position.set(me.x, me.y + 1.66 + bob, me.z); target.set(me.x + Math.sin(yaw) * Math.cos(tilt), camera.position.y - Math.sin(tilt - (car ? car.pitch * Math.cos(yaw - car.heading) : 0)), me.z + Math.cos(yaw) * Math.cos(tilt)); if (car) { target.x += camera.position.x - me.x; target.z += camera.position.z - me.z; } eye.copy(camera.position); }
    else {
      const far = car ? (car.spec.length * .9 + 1.6 + car.spec.height * .5) * zoom : 3.1 * zoom, t = Math.max(tilt, -.35); side.set(-Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(car ? 0 : .45 * Math.min(1, zoom)); target.set(me.x, me.y + (car ? car.spec.height * .5 + .65 : 1.55), me.z);
      const s2 = spot.copy(target).add(side), ok = car ? 1 : world.clear(target, s2); target.addScaledVector(side, Math.max(0, ok - .15));
      spot.set(target.x - Math.sin(yaw) * Math.cos(t) * far, target.y + Math.sin(t) * far + .12, target.z - Math.cos(yaw) * Math.cos(t) * far);
      const free = world.clear(target, spot); if (free < 1) spot.lerpVectors(target, spot, Math.max(.08, free - .25 / far));
      spot.y = Math.min(Math.max(spot.y, world.surface(spot.x, spot.z, me.y) + .3), world.levels.ceiling(spot.x, spot.z, me.y) - .3); if (jumpCamera) eye.copy(spot); else eye.lerp(spot, 1 - Math.exp(-dt * 24)); camera.position.copy(eye);
      if (tilt < t) target.y += (t - tilt) * 4;
    }
    jumpCamera = false; camera.lookAt(target); heaven.move(camera.position, me, yaw, dt);
    if ((thinned += dt) > .3) { thinned = 0; world.thin(camera.position); }
    for (const p of world.places) { const d = Math.hypot(p.x - eye.x, p.z - eye.z), s = Math.max(6, d * .16); p.sign.scale.set(s, s * .1875, 1); p.sign.material.opacity = clamp((500 - d) / 150, 0, .92) * clamp((d - 25) / 20, 0, 1); p.sign.visible = p.sign.material.opacity > 0; }
  }

  let hud = 1;
  function tick(dt, i) {
    if (i.map) show(!open); if (i.close && open) show(false); if (i.swap && !open) { own = !own; tilt = own ? 0 : .16; jumpCamera = true; }
    if (open) i = { ...i, enter: false, gas: 0, brake: 0, hand: !!ride.car, right: 0, up: 0, reset: false, jump: false, lookX: 0, lookY: 0, zoom: 0 }; if (i.reset) go(me.x, me.z);
    if (i.enter) { if (ride.car ? ride.leave() : ride.enter()) { tilt = own && ride.car ? 0 : .16; if (!ride.car) yaw = me.heading; jumpCamera = own || !ride.car; zoom = 1; } else if (ride.car?.speed > 1.5) ride.say('Stop first to get out'); }
    const s = Math.sin(yaw), c = Math.cos(yaw); let jump = i.jump;
    if (ride.car) { ride.step(dt, i); ride.settle(dt); } else for (left = Math.min(left + dt, .1); left >= STEP; left -= STEP) { me.step(STEP, { x: s * i.up - c * i.right, z: c * i.up + s * i.right, run: i.run, jump }); jump = false; }
    world.trains.step(dt, me, ride.car); if (!ride.car) { me.settle(dt); ride.search(dt); } if (!open) crowd.step(Math.min(dt, .1), ride.car ? ride : me); view(dt, i);
    if ((hud += dt) > .1) { hud = 0; const near = world.street(me.x, me.z, 25, (q) => q.name)?.s.name; if (near && near !== named) $('street').textContent = named = near; $('street').hidden = !named; $('alt').textContent = `${Math.round(me.y + SEA)} m above sea level`; map.drawMini(me, yaw); }
  }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture?.resize(); camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix(); if (open) map.drawBig(me); }
  addEventListener('resize', resize); resize();
  $('note').textContent = 'Building the streets around you';
  const s = window.claude?.hot?.data; if (s?.x !== undefined) await go(s.x, s.z, 160); else { await go(-28, -30, 160); yaw = me.heading = 2.1; } world.drawn = true;
  window.claude?.hot?.snapshot?.(() => ({ x: me.x, z: me.z }));
  let then = performance.now(), roamed = 1;
  const frame = (now) => {
    const dt = clamp((now - then) / 1000, .001, .1); then = now; if ((roamed += dt) > .25) { roamed = 0; const v = ride.car, s = v ? Math.min(4, 130 / (v.speed + 1)) : 0; world.roam(me.x + (v?.vx ?? 0) * s, me.z + (v?.vz ?? 0) * s); } world.build(5); tick(dt, input.read()); paint();
    slow += (dt - slow) * .03; if (++seen % 90 === 0) { if (slow > 1 / 42 && ratio > .8) { ratio = Math.max(.75, ratio * .8); resize(); } $('fps').textContent = `${Math.round(1 / slow)} fps`; }
  };
  window.game = { me, ride, world, camera, renderer, scene, tick, go, show, draw: () => { world.thin(camera.position); paint(); }, look: (y, t, z = 1, first = own) => { yaw = y; tilt = t; zoom = z; own = first; jumpCamera = true; } };
  renderer.compile(scene, camera); if (!window.__still) { world.running = true; renderer.setAnimationLoop(frame); }
  $('load').remove(); document.body.classList.add('ready');
}
start().catch((e) => { console.error(e); $('note').textContent = `The city could not be loaded (${e.message}). Reload the page to try again.`; });
