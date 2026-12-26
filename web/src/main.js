import { pace } from './pace.js';
import * as THREE from 'three';
import { loadCity, World, SEA } from './world.js';
import { Walker } from './walker.js';
import { Crowd } from './people.js';
import { Input } from './input.js';
import { CityMap } from './map.js';
import { sky } from './sky.js';
import { finish, crisp } from './finish.js';
import './film.js';
import { mirror } from './reflections.js';
import { Driving } from './driving.js';
import { thrift } from './thrift.js';
import { setup } from './press.js';
import { warm } from './warm.js';
import { shallow } from './materials/depth.js';
import { Passenger } from './passenger.js';
import { BusRide, Trips } from './busride.js';
import { Traffic } from './traffic.js';
import { Birds } from './birds.js';
import { Loose } from './loose.js';
import { Sound } from './sound.js';
import { Chase } from './chase.js';
import { Hud } from './hud.js';
import { Night, TIMES, GLOWS } from './night.js';

const LIGHT = .8; // how much light the film (film.js) gets on a sunny street

// The game: loads the city, draws it, and moves the player and the camera.
const $ = (id) => document.getElementById(id), STEP = 1 / 120, clamp = THREE.MathUtils.clamp;
const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch); thrift.on = touch; if (touch) shallow();

async function start() {
  let full = 0; const bar = (f) => { full = Math.max(full, f); $('bar').style.transform = `translateX(${(full - 1) * 100}%)`; }, data = await loadCity((f) => bar(f * .8)); bar(.88);
  $('note').textContent = 'Building the city'; await new Promise((r) => setTimeout(r, 30));
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: touch, powerPreference: 'high-performance' });
  const shown = Math.min(devicePixelRatio, touch ? 1.5 : 2); let ratio = touch ? shown : Math.min(shown, 1.45); // pixels of the picture, and those drawn for it each frame: on computers finish.js makes the one from a few of the other
  if (touch) renderer.capabilities.maxTextureSize = 2560; // larger pictures are made smaller
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = LIGHT * (touch ? 1.16 : 1); // no eye that gets used to the light there (finish.js)
  setup(renderer, new URLSearchParams(location.search).get('pack')); if (!touch) crisp();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .15, 9000), heaven = sky(renderer, scene, data.sky, touch); camera.layers.enable(GLOWS);
  scene.environmentIntensity = .88;
  let busy = false; // the wide shadows are drawn in this frame
  const signs = new THREE.Scene(), picture = touch ? null : finish(renderer, scene, camera, signs), reflect = touch ? null : mirror(renderer, scene), paint = () => { const plan = world.lawn.move(camera, me.x, me.z); world.wear(me.x, me.z); reflect?.(ride.car ? ride : me, busy || plan, paced.driving); if (picture) { const train = world.trains.at, { box } = trips; if (box) picture.follow(box, traffic.buses.half); else if (ride.car || !train) picture.follow(ride.car && ride.parts.body, ride.half); else picture.follow(train.box, train.half); picture.draw(); } else renderer.render(scene, camera); };
  const world = new World(data, { small: touch, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), renderer }); scene.add(world.group); world.warm = warm(renderer, scene, camera, picture?.target ?? null);
  const me = new Walker(world), map = new CityMap(world, $, { jump: (p) => jump(p), close: () => show(false) }), input = new Input($('view'), $('stick'), document.querySelectorAll('[data-do]')); const crowd = new Crowd(world, touch); scene.add(me.object, crowd.group); me.dress('Male_Adult_20'); const ride = new Driving(world, me, scene, $), rail = new Passenger(world, me, $), bus = new BusRide(world, me, $), trips = new Trips(rail, bus), traffic = world.traffic = new Traffic(world, touch), birds = new Birds(world, touch), loose = new Loose(world, touch), sound = new Sound(world, $), chase = new Chase(world), hud = new Hud($); scene.add(traffic.group, birds.mesh, loose.mesh); const night = new Night(renderer, scene, heaven, picture, touch);
  const later = () => { const name = night.turn(); $('time').title = $('time').ariaLabel = `${name} (L)`; hud.glance(); }; $('time').onclick = () => { later(); $('time').blur(); };
  for (const p of world.places) { // signs over the landmarks
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96; g.font = '600 52px Barlow, sans-serif'; const w = Math.min(500, g.measureText(p.name).width + 44);
    g.fillStyle = '#7a3b22'; g.beginPath(); g.roundRect(256 - w / 2, 6, w, 80, 12); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.name, 256, 48, 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = p.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.position.set(p.x, world.height(p.x, p.z) + p.h + 6, p.z); (picture ? signs : scene).add(s);
  }

  let yaw = 0, tilt = chase.rest(), zoom = 1, own = false, walked = false, open = false, named = '', jumpCamera = true;
  const level = () => (own ? 0 : trips.on ? .16 : chase.rest(ride.car)); // how the view starts
  const go = async (x, z, reach) => { // to the nearest street; where the city is not loaded yet, you stand still until it is
    if (trips.on) { trips.drop(); own = walked; } const s = world.spot(x, z); if (ride.car && s.w > 5) { s.x -= Math.cos(s.heading) * s.w / 4; s.z += Math.sin(s.heading) * s.w / 4; } const put = (heading) => { if (ride.car) ride.place(s.x, s.z, heading); else me.place(s.x, s.z, heading); }; put(s.heading); traffic.scatter(); yaw = s.heading; tilt = level(); jumpCamera = true;
    await world.arrive(s.x, s.z, reach); if (me.x === s.x && me.z === s.z) { put(me.heading); jumpCamera = true; }
  };
  const show = (v) => { open = v; $('atlas').hidden = !v; if (v) document.exitPointerLock?.(); else document.activeElement?.blur(); map.show(v, me); };
  const jump = (p) => { go(p.x, p.z); if (p.face) yaw = me.heading = Math.atan2(p.x - me.x, p.z - me.z); show(false); }; // map.js
  $('mini').onclick = () => show(true);
  if (!touch) $('view').addEventListener('click', () => { if (!document.pointerLockElement) $('view').requestPointerLock?.()?.catch?.(() => {}); });

  const target = new THREE.Vector3(), eye = new THREE.Vector3(), spot = new THREE.Vector3(), last = new THREE.Vector3(), from = new THREE.Vector3(); let thinned = 1, glide = 0; // glide: on the way from one view to another, 1 at its start
  const lens = () => (own || trips.on ? (innerWidth < innerHeight ? 74 : 62) + (ride.car ? Math.min(13, ride.car.speed * .3) : 0) : chase.lens(ride.car, me.pace));
  function view(dt, i) {
    const { car } = ride; if (car) yaw = ride.look(dt, i.lookX, own); else yaw += trips.turned - i.lookX * .0032; tilt = clamp(tilt + i.lookY * .0028, own ? -1.4 : -.6, 1.4); zoom = clamp(zoom * Math.exp(i.zoom * .001), .5, 6);
    const bob = own ? Math.abs(Math.cos(me.phase)) * .035 * Math.min(1, me.pace / 3) : 0; me.object.visible = !own && !car && !trips.on; if (car && ride.looked > 1.2 && car.speed > 1.5) tilt = level() + (tilt - level()) * Math.exp(-dt * 2.5);
    const wide = lens(); if (Math.abs(camera.fov - wide) > .02) { camera.fov = jumpCamera ? wide : camera.fov + (wide - camera.fov) * (1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix(); }
    if (trips.on && !own) { // the whole train from outside
      const far = (rail.on ? 24 : 15) * zoom, t = clamp(tilt, -.1, 1.4); target.set(me.x, me.y + (rail.on ? 2.6 : 1.6), me.z); spot.set(target.x - Math.sin(yaw) * Math.cos(t) * far, target.y + Math.sin(t) * far, target.z - Math.cos(yaw) * Math.cos(t) * far); const free = world.clear(target, spot); if (free < 1) spot.lerpVectors(target, spot, Math.max(.2, free - .02));
      spot.y = Math.max(spot.y, world.surface(spot.x, spot.z, Infinity) + .5); eye.copy(spot); camera.position.copy(spot);
    } else if (own) { if (trips.on) trips.eye(camera.position, bob); else if (car) ride.eye(camera.position); else camera.position.set(me.x, me.y + 1.66 + bob, me.z); target.set(me.x + Math.sin(yaw) * Math.cos(tilt), camera.position.y - Math.sin(tilt - (car ? car.pitch * Math.cos(yaw - car.heading) : 0)), me.z + Math.cos(yaw) * Math.cos(tilt)); if (car) { target.x += camera.position.x - me.x; target.z += camera.position.z - me.z; } eye.copy(camera.position); }
    else { chase.step(dt, camera, me, car, { yaw, tilt, zoom, snap: jumpCamera }); target.copy(chase.target); eye.copy(camera.position); }
    jumpCamera = false; if (glide > 0) { glide = Math.max(0, glide - dt / .4); camera.position.lerp(from, glide * glide * (3 - 2 * glide)); } last.copy(camera.position); camera.lookAt(target); if (car && !own) camera.rotateZ(chase.bank); busy = heaven.move(camera.position, me, yaw, dt);
    if ((thinned += dt) > .3) { thinned = 0; world.thin(camera.position); }
    for (const p of world.places) { const d = Math.hypot(p.x - eye.x, p.z - eye.z), s = Math.max(6, d * .16); p.sign.scale.set(s, s * .1875, 1); p.sign.material.opacity = clamp((500 - d) / 150, 0, .92) * clamp((d - 25) / 20, 0, 1); p.sign.visible = p.sign.material.opacity > 0; }
  }

  let told = 1, drawn = 1;
  function tick(dt, i) {
    if (i.map) show(!open); if (i.close && open) show(false); if (i.swap && !open) { own = !own; tilt = level(); if (trips.on && !own) yaw += 1.2; jumpCamera = true; }
    if (open) i = { ...i, enter: false, call: false, gas: 0, brake: 0, hand: !!ride.car, right: 0, steer: 0, up: 0, reset: false, jump: false, lookX: 0, lookY: 0, zoom: 0 }; if (i.reset) go(me.x, me.z);
    if (i.pick >= 0 && !ride.car && !open) bus.pick(i.pick); if (i.close) bus.close(); if (i.help) hud.help(); else if (i.close) hud.help(false); if (i.info) hud.numbers();
    if (i.call && !ride.car) { trips.call(); if (bus.faced) { bus.faced = false; yaw = me.heading; tilt = .05; } }
    if (i.enter && trips.on) { if (trips.leave()) { own = walked; yaw = me.heading; tilt = level(); jumpCamera = true; } } else if (i.enter && !ride.car && trips.enter()) { walked = own; own = true; yaw = me.heading; tilt = 0; zoom = 1; jumpCamera = true; }
    else if (i.enter) { if (ride.car ? ride.leave() : ride.enter()) { tilt = level(); if (!ride.car) yaw = me.heading; jumpCamera = own || !ride.car; zoom = 1; } else if (ride.car?.speed > 1.5) ride.say('Stop first to get out'); }
    const s = Math.sin(yaw), c = Math.cos(yaw); let jump = i.jump; const wish = { x: s * i.up - c * i.right, z: c * i.up + s * i.right, run: i.run }, change = () => { from.copy(last); glide = 1; jumpCamera = true; };
    if (ride.car) { ride.step(dt, i); ride.settle(dt); } else if (trips.on) { if (trips.step(dt, wish)) { own = walked; if (!own) tilt = level(); change(); } } else if (trips.through(wish)) { walked = own; own = true; if (!walked) tilt = 0; change(); } else for (let k = 0, t = Math.min(dt, .1), n = Math.max(1, Math.ceil(t / STEP - 1e-6)); k < n; k++) { me.step(t / n, { ...wish, jump }); jump = false; } // steps that fill the frame exactly
    world.trains.inside = own; world.trains.step(dt, me, ride.car); trips.follow(); const edge = trips.border(); if (edge) { go(edge.x, edge.z).then(() => { yaw = me.heading; }); trips.say(edge.text ?? 'This is the edge of the city. The train goes on to Köln without you.'); }
    if (!ride.car) { if (!trips.on) { me.settle(dt); ride.search(dt); } else if (ride.near) { ride.near = null; ride.show(); } } trips.search(dt, !!ride.car); if (!open) { crowd.step(Math.min(dt, .1), ride.car ? ride : me); traffic.step(Math.min(dt, .1), ride.car ? ride : me, me, ride, crowd.list, { x: camera.position.x, z: camera.position.z, yaw }); birds.step(Math.min(dt, .1), ride.car ? ride : me, crowd, traffic); loose.step(Math.min(dt, .1), ride.car ? ride : me); } bus.follow(dt); view(dt, i); if (i.time) later(); night.step(dt, camera.position, renderer.domElement.height, open ? [] : traffic.shining(), ride.car && { x: ride.car.x, y: ride.car.y, z: ride.car.z, heading: ride.car.heading, long: ride.car.spec.length, lamps: ride.lamps, brake: ride.car.brake > .05 }); if (i.sound) { sound.toggle(); hud.glance(); } sound.step(dt, { me, ride, rail: trips, traffic, birds }, { x: camera.position.x, z: camera.position.z, yaw, own });
    hud.step(dt, ride.car ? 'car' : trips.on ? 'train' : 'foot', open);
    if ((told += dt) > .1) { const since = told; told = 0; const near = world.street(me.x, me.z, 25, (q) => q.name)?.s.name; if (near && near !== named) $('street').textContent = named = near; $('street').hidden = !named; if (hud.info) $('alt').textContent = `${Math.round(me.y + SEA)} m above sea level`; map.guide(since, me, !!ride.car); }
    if (!open && (drawn += dt) > (touch ? .1 : .03)) { map.drawMini(me, yaw, ride.car?.speed ?? me.pace, drawn); drawn = 0; }
    if (open) map.step(dt, me);
  }
  const paced = touch ? pace(ratio, .75, Math.min(1.2, ratio)) : pace(ratio, Math.min(1, ratio)); // phones show the drawn pixels as they are, without the blend of frames that makes up for fewer of them on computers
  function sharpen() { ratio = paced.ratio; if (picture) picture.resize(ratio / shown); else renderer.setPixelRatio(ratio); } // leaves the canvas alone where it can, since setting its size empties it
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(picture ? shown : ratio); renderer.setSize(w, h, false); picture?.resize(ratio / shown); camera.aspect = w / h; camera.fov = lens(); camera.updateProjectionMatrix(); if (open) map.redraw(); }
  addEventListener('resize', resize); resize();
  $('note').textContent = 'Building the streets around you'; bar(1);
  const s = window.claude?.hot?.data;
  const preview = new URLSearchParams(location.search).get('view');
  if (preview === 'ncg') {
    await world.arrive(-534, -626, 160);
    yaw = -2.61;
    me.place(-534, -626, yaw);
    own = true; tilt = -.085;
  } else if (preview === 'pw39') {
    const x = -2604, z = -24;
    await world.arrive(x, z, 160);
    yaw = Math.atan2(-2606.3 - x, -5.7 - z);
    me.place(x, z, yaw);
    own = true; tilt = -.14;
  } else if (s?.x !== undefined) await go(s.x, s.z, 160); else { await go(-28, -30, 160); yaw = me.heading = 2.1; } world.drawn = true;
  window.claude?.hot?.snapshot?.(() => ({ x: me.x, z: me.z }));
  let then = performance.now(), roamed = 1; const rate = { n: 0, t: 0, most: 0 }; // pictures of the last second
  const frame = (now) => {
    if (paced.early((now - then) / 1000)) return; const took = (now - then) / 1000, dt = clamp(took, .001, .1); then = now; if (!open && !document.hidden && paced.step(dt, ride.car?.speed ?? null)) sharpen(); if ((roamed += dt) > .25) { roamed = 0; const v = ride.car ?? trips.motion(), s = v ? Math.min(4, 130 / (v.speed + 1)) : 0; world.roam(me.x + (v?.vx ?? 0) * s, me.z + (v?.vz ?? 0) * s); } world.build(paced.driving ? 3 : 5); tick(dt, input.read()); if (!open) paint(); // the map covers everything
    rate.n++; rate.t += took; rate.most = Math.max(rate.most, took); if (rate.t > 1) { if (hud.info) $('fps').textContent = `${Math.round(rate.n / rate.t)} fps, slowest ${Math.round(rate.most * 1000)} ms, ${picture ? `${shown.toFixed(2)} from ` : ''}${ratio.toFixed(2)}${paced.driving ? `, ${Math.round(paced.late * 100)} % late` : ''}`; rate.n = rate.t = rate.most = 0; }
  };
  { const t = new URLSearchParams(location.search).get('time'); if (TIMES[t]) night.set(t); }
  window.game = { night, mood: (t) => night.set(t), input, traffic, birds, loose, sound, crowd, map, me, ride, rail, bus, trips, world, paced, camera, renderer, scene, tick, go, show, draw: () => { world.thin(camera.position); paint(); }, look: (y, t, z = 1, first = own) => { yaw = y; tilt = t; zoom = z; own = first; jumpCamera = true; } };
  renderer.compile(scene, camera); if (!window.__still) { world.running = true; renderer.setAnimationLoop(frame); }
  requestAnimationFrame(() => requestAnimationFrame(() => { $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 800); })); /* once the city is drawn below */ document.body.classList.add('ready'); map.load().then(() => map.router && traffic.start(map.router));
}
start().catch((e) => { console.error(e); $('note').textContent = `The city could not be loaded (${e.message}). Reload the page to try again.`; });
