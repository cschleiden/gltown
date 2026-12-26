// What the city sounds like, all of it made here from noise and tones, no recordings: the hum of the city, birds, fountains, cars, buses and trains that pass, your own steps and engine, and the bells.
// Browsers only allow sound after a click or a key, so it begins with the first one. N turns it off and on.
import { t as say } from './texts.js';
import { chosen } from './settings.js';

const VOICES = 6, LOUD = 2.4, KEY = 'gladbach-sound', clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Sound {
  constructor(world, $) {
    this.world = world; this.button = $('sound'); this.on = true; try { this.on = localStorage.getItem(KEY) !== 'off'; } catch { /* no storage here */ } this.late = 0; this.next = { bird: 1, coo: 4 }; this.steps = 0; this.show();
    this.button.onclick = () => { this.toggle(); this.button.blur(); }; const go = () => { if (this.on) this.#begin(); }; for (const e of ['pointerdown', 'keydown']) addEventListener(e, go); document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.on && this.ctx.resume(); });
  }
  show() { this.button.setAttribute('aria-pressed', this.on); this.button.title = this.button.ariaLabel = say(this.on ? 'Sound is on (N)' : 'Sound is off (N)'); }
  toggle() { this.on = !this.on; try { localStorage.setItem(KEY, this.on ? 'on' : 'off'); } catch { /* no storage here */ } this.show(); if (this.on) this.#begin(); else if (this.ctx) this.all.gain.setTargetAtTime(0, this.ctx.currentTime, .1); }

  louder() { if (this.ctx && this.on) this.all.gain.setTargetAtTime(LOUD * chosen.volume / 100, this.ctx.currentTime, .05); } // after a change in the settings

  #begin() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); this.all.gain.setTargetAtTime(LOUD * chosen.volume / 100, this.ctx.currentTime, .3); return; } const Ctx = window.AudioContext ?? window.webkitAudioContext; if (!Ctx) return;
    const c = this.ctx = new Ctx(), n = c.sampleRate * 3, white = this.white = c.createBuffer(1, n, c.sampleRate), brown = c.createBuffer(1, n, c.sampleRate), w = white.getChannelData(0), b = brown.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { w[i] = Math.random() * 2 - 1; last = (last + .03 * w[i]) / 1.03; b[i] = last * 3; } for (let i = 0; i < 4000; i++) { const t = i / 4000; b[n - 4000 + i] = b[n - 4000 + i] * (1 - t) + b[i] * t; } // so that the loop has no click
    this.all = c.createGain(); this.all.gain.value = 0; this.all.gain.setTargetAtTime(LOUD * chosen.volume / 100, c.currentTime, .8); const squeeze = c.createDynamicsCompressor(); this.all.connect(squeeze).connect(c.destination); this.brown = brown;
    const loop = this.loop = (buffer, rate = 1) => { const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 2); return s; }, filter = this.filter = (type, f, q = .7) => { const o = c.createBiquadFilter(); o.type = type; o.frequency.value = f; o.Q.value = q; return o; }, gain = this.gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    this.hum = gain(0); loop(brown, .8).connect(filter('lowpass', 260)).connect(this.hum).connect(this.all); this.wind = gain(0); loop(white, .6).connect(filter('bandpass', 900, .4)).connect(this.wind).connect(this.all);
    this.voices = Array.from({ length: VOICES }, () => { const tyres = gain(0), motor = gain(0), pan = c.createStereoPanner(), band = filter('bandpass', 700, .5), o = c.createOscillator(), low = filter('lowpass', 240); o.type = 'sawtooth'; o.frequency.value = 50; o.start(); loop(white, .9 + Math.random() * .2).connect(band).connect(tyres).connect(pan); o.connect(low).connect(motor).connect(pan); pan.connect(this.all); return { tyres, motor, pan, band, o, low, of: null }; });
    { const out = gain(0), low = filter('lowpass', 500, 1), a = c.createOscillator(), d = c.createOscillator(), h = gain(.5); a.type = 'sawtooth'; d.type = 'square'; a.connect(low); d.connect(h).connect(low); low.connect(out).connect(this.all); a.start(); d.start(); const road = gain(0), band = filter('lowpass', 500); loop(brown, 1.4).connect(band).connect(road).connect(this.all); const skid = gain(0); loop(white, .7).connect(filter('bandpass', 1500, 3)).connect(skid).connect(this.all); this.mine = { out, low, a, d, road, band, skid }; }
    { const out = gain(0), pan = c.createStereoPanner(); loop(white, .8).connect(filter('bandpass', 2600, .5)).connect(out).connect(pan); loop(white, .45).connect(filter('bandpass', 750, .8)).connect(out); pan.connect(this.all); this.splash = { out, pan }; } // the nearest fountain
    { const out = gain(0), pan = c.createStereoPanner(), whine = gain(0), o = c.createOscillator(); o.type = 'triangle'; o.start(); o.connect(whine).connect(pan); loop(brown, 1.1).connect(filter('lowpass', 420)).connect(out).connect(pan); pan.connect(this.all); this.train = { out, pan, whine, o }; }
  }

  #set(param, v, slow = .08) { param.setTargetAtTime(v, this.ctx.currentTime, slow); }
  #ear(x, z) { const { eye } = this, d = Math.hypot(x - eye.x, z - eye.z), a = Math.atan2(x - eye.x, z - eye.z) - eye.yaw; return { d, pan: clamp(-Math.sin(a) * Math.min(1, d / 6), -.85, .85) }; } // left is where the heading grows
  #out(pan, v) { const p = this.ctx.createStereoPanner(), g = this.gain(v); p.pan.value = pan; g.connect(p).connect(this.all); return g; }

  // One moment of sound. eye: { x, z, yaw } of the camera
  step(dt, { me, ride, rail, traffic, birds, crowd }, eye) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return; this.eye = eye; this.#steps(me, ride, rail); if (traffic.honks.length) for (const h of traffic.honks.splice(0)) this.#honk(h);
    if ((this.late += dt) < .08) return; const since = this.late; this.late = 0; const c = this.ctx, { mine } = this, inside = ride.car && eye.own ? .45 : rail.on ? .25 : 1;
    const near = traffic.list.filter((o) => !o.shape.bike).map((o) => ({ o, ...this.#ear(o.x, o.z) })).filter((q) => q.d < 110).sort((a, b) => a.d - b.d), chosen = near.slice(0, VOICES), busy = near.reduce((s, q) => s + q.o.v / (20 + q.d), 0);
    this.#set(this.hum.gain, (.05 + Math.min(.09, busy * .05)) * inside, .8); this.#set(this.wind.gain, (.006 + .005 * Math.sin(c.currentTime * .23) * Math.sin(c.currentTime * .11)) * inside, 1);
    for (const v of this.voices) if (v.of && !chosen.some((q) => q.o === v.of)) v.of = null; for (const q of chosen) if (!this.voices.some((v) => v.of === q.o)) { const v = this.voices.find((v) => !v.of); if (v) v.of = q.o; }
    for (const v of this.voices) { const q = chosen.find((q) => q.o === v.of); if (!q) { this.#set(v.tyres.gain, 0, .15); this.#set(v.motor.gain, 0, .15); continue; } const { o } = q, bus = !!o.shape.bus, k = 1 / (1 + (q.d / 7) ** 1.7) * inside; this.#set(v.pan.pan, q.pan); this.#set(v.tyres.gain, Math.min(.3, (o.v / 13) ** 1.4 * .34) * k); this.#set(v.band.frequency, 450 + o.v * 45); this.#set(v.motor.gain, (bus ? .16 : .06) * (.5 + Math.max(0, o.a) * .5) * k); this.#set(v.o.frequency, (bus ? 32 : 44) + (o.v * (bus ? 9 : 11)) % (bus ? 40 : 62) + Math.max(0, o.a) * 6, .15); this.#set(v.low.frequency, 160 + o.v * 22); }
    const car = ride.car; if (car) { const f = car.engine / 60 * 2, e = car.spec.electric, k = eye.own ? .8 : 1; this.#set(mine.a.frequency, e ? 180 + car.speed * 38 : f, .04); this.#set(mine.d.frequency, e ? 90 + car.speed * 19 : f / 2, .04); this.#set(mine.low.frequency, (e ? 500 : 180) + car.gas * 700 + car.engine * .08); this.#set(mine.out.gain, (e ? .012 : .055 + car.gas * .07) * k); this.#set(mine.road.gain, Math.min(.4, car.speed / 40) * k); this.#set(mine.band.frequency, 250 + car.speed * 25); this.#set(mine.skid.gain, Math.min(.12, Math.max(0, car.slide - .8) * .05)); } else for (const g of [mine.out, mine.road, mine.skid]) this.#set(g.gain, 0, .1);
    { let best = null; for (const t of this.world.trains.trains) if (t.group.visible) for (const w of t.cars) { const q = this.#ear(w.x, w.z); if (!best || q.d < best.d) best = { ...q, v: t.speed }; } const k = best && best.d < 260 ? 1 / (1 + (best.d / 22) ** 1.8) : 0, v = best?.v ?? 0; this.#set(this.train.out.gain, k * (.05 + Math.min(.75, v / 22)), .15); this.#set(this.train.whine.gain, k * (v > .4 && v < 14 ? .03 : .004), .2); this.#set(this.train.o.frequency, 190 + v * 42, .1); if (best) this.#set(this.train.pan.pan, best.pan * .8); }
    { let best = null; for (const t of this.world.tiles.values()) for (const [x, z] of t.fountains ?? []) { const q = this.#ear(x, z); if (!best || q.d < best.d) best = q; } this.#set(this.splash.out.gain, best && best.d < 60 ? .11 / (1 + (best.d / 7) ** 2) * inside : 0, .2); if (best) this.#set(this.splash.pan.pan, best.pan * .7); }
    if ((this.next.bird -= since) < 0) { this.next.bird = .5 + Math.random() * 3.6; if (inside === 1 || Math.random() < .2) this.#song(busy); }
    const flock = birds.flocks.find((f) => this.#ear(f.x, f.z).d < 18); if (flock && (this.next.coo -= since) < 0) { this.next.coo = 5 + Math.random() * 9; this.#coo(this.#ear(flock.x, flock.z)); } if (birds.flap && birds.flap !== this.flapped) { this.flapped = birds.flap; const q = this.#ear(birds.flap.x, birds.flap.z); if (q.d < 25) for (let i = 0; i < 16; i++) this.#puff(i * .07 + Math.random() * .03, 1100 + Math.random() * 500, .05, .05 / (1 + q.d / 8) * (1 - i / 18), q.pan); }
    this.#bells();
  }

  #puff(wait, f, long, loud, pan, q = 1) { const c = this.ctx, s = c.createBufferSource(), t = c.currentTime + wait, o = this.#out(pan, 0), b = this.filter('bandpass', f, q); s.buffer = this.white; o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(loud, t + .006); o.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(b).connect(o); s.start(t, Math.random() * 2, long + .05); }
  #tone(wait, long, loud, pan, bend, type = 'sine') { const c = this.ctx, t = c.currentTime + wait, s = c.createOscillator(), o = this.#out(pan, 0); s.type = type; s.frequency.setValueAtTime(bend[0], t); bend.slice(1).forEach((f, i) => s.frequency.exponentialRampToValueAtTime(f, t + long * (i + 1) / (bend.length - 1))); o.gain.setValueAtTime(0, t); o.gain.linearRampToValueAtTime(loud, t + Math.min(.02, long / 4)); o.gain.setValueAtTime(loud, t + long * .6); o.gain.linearRampToValueAtTime(0, t + long); s.connect(o); s.start(t); s.stop(t + long + .02); }
  #song(busy) { // a few phrases, after the birds one hears in a German town
    const pan = Math.random() * 1.6 - .8, loud = (.012 + Math.random() * .02) / (1 + busy), kind = Math.random(); let t = 0;
    if (kind < .3) for (let i = 0; i < 3 + Math.random() * 3; i++) { this.#tone(t, .13, loud, pan, [4900, 4700]); this.#tone(t + .17, .16, loud, pan, [3700, 3600]); t += .38; } // great tit
    else if (kind < .6) for (let i = 0; i < 4 + Math.random() * 7; i++) { const f = 3600 + Math.random() * 900; this.#tone(t, .07, loud, pan, [f, f * 1.25, f * .85]); t += .14 + Math.random() * .28; } // sparrow
    else { let f = 1900; for (let i = 0; i < 6; i++) { const long = .12 + Math.random() * .2; const g = 1500 + Math.random() * 1300; this.#tone(t, long, loud * 1.2, pan, [f, g]); f = g; t += long + .03; } this.#tone(t, .12, loud * .6, pan, [5200, 6400, 5000]); } // blackbird
  }
  #coo({ d, pan }) { const l = .05 / (1 + d / 5); [[0, .3, 330, 360], [.36, .55, 400, 345], [.98, .3, 340, 320]].forEach(([t, long, a, b]) => this.#tone(t, long, l, pan, [a, b], 'triangle')); }
  #honk({ x, z, bus }) { const q = this.#ear(x, z), l = .11 / (1 + q.d / 14); for (const f of bus ? [220, 277] : [392, 494]) this.#tone(0, .32, l, q.pan, [f, f], 'sawtooth'); }
  #steps(me, ride, rail) { if (ride.car) return; const n = Math.floor(me.phase / Math.PI + .5); if (n !== this.steps && me.pace > .6 && !me.air) { const hard = Math.min(1, me.pace / 5), soft = rail.on ? 300 : 520 + Math.random() * 260; this.#puff(0, soft, .07 + hard * .03, .1 + hard * .12, n % 2 ? .08 : -.08, .8); this.#puff(.012, 2600, .03, .02 + hard * .02, 0); } this.steps = n; }

  #bells() { // of St. Laurentius: the quarters, then the hour, by the computer's clock
    const now = new Date(), quarter = Math.floor(now.getTime() / 9e5); if (this.quarter === undefined) { this.quarter = quarter; this.church = this.world.places.find((p) => /Laurentius/.test(p.name)); } if (quarter === this.quarter) return; this.quarter = quarter; if (!this.church) return;
    const q = this.#ear(this.church.x, this.church.z), l = .16 / (1 + q.d / 160), k = Math.floor(now.getMinutes() / 15) || 4, strike = (t, f, v) => [[.5, 1, 5], [1, .8, 3.6], [1.19, .5, 2.6], [1.5, .35, 2], [2, .5, 1.6], [2.66, .2, .9]].forEach(([r, a, long]) => { const c = this.ctx, s = c.createOscillator(), o = this.#out(q.pan * .6, 0), at = c.currentTime + t; s.frequency.value = f * r; o.gain.setValueAtTime(0, at); o.gain.linearRampToValueAtTime(v * a * .4, at + .006); o.gain.exponentialRampToValueAtTime(.0001, at + long); s.connect(o); s.start(at); s.stop(at + long); });
    for (let i = 0; i < k; i++) { strike(i * 1.9, 587, l); strike(i * 1.9 + .75, 494, l); } if (k === 4) for (let i = 0; i < (now.getHours() % 12 || 12); i++) strike(9.5 + i * 2.1, 330, l * 1.3);
  }
}
