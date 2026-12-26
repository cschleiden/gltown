// The small map in the corner and the large one: zoom, drag, look something up, pick a place and be shown the way, or jump there.
import { Paper, PALE, NIGHT } from './paper.js';
import { KINDS, badge, symbol } from './symbols.js';
import { Router } from './route.js';
import { fetchPacked } from './world.js';
import { t as say, number } from './texts.js';

const FONT = 'Barlow, "DIN Alternate", sans-serif', INK = '#272320', RED = '#c8322b', WAY = '#2166e0', MOST = 8, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const fold = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').replace(/str\.|strasse/g, 'str').replace(/[^a-z0-9]+/g, ' ').trim(); // Hauptstr. is Hauptstraße, Loewe is Löwe
const far = (m) => (m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${number(m / 1000)} km`), WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const lasts = (s) => (s < 45 ? say('less than a minute') : s < 3600 ? say('{0} min', Math.round(s / 60)) : say('{0} h {1} min', Math.floor(s / 3600), Math.round(s % 3600 / 60))), MAIN = ['landmark', 'church', 'pool', 'train'];
const short = (s) => (s.length > 34 ? `${s.slice(0, 32).trimEnd()}…` : s);

export class CityMap {
  #widths = new Map(); #hits = []; #hands = new Map(); #flight = null; #late = 0; #found = []; #choice = -1; #stale = true; #lost = 0; #asked = null; #said = 0;
  constructor(world, $, { jump, close }) {
    this.world = world; this.$ = $; this.jump = jump; this.close = close; this.goal = this.route = null; this.car = false; this.mini = $('mini').querySelector('canvas'); this.big = $('big'); this.view = { x: 0, z: 0, k: .9 }; this.near = 300; this.open = false; this.me = { x: 0, z: 0, heading: 0 };
    this.streets = [...world.names.keys()]; this.#gestures(); this.#search();
    $('shut').onclick = close; $('closer').onclick = () => this.zoom(2); $('wider').onclick = () => this.zoom(.5); $('locate').onclick = () => this.fly(this.me.x, this.me.z, Math.max(this.view.k, 1.4)); $('whole').onclick = () => this.fit();
    $('start').onclick = close; $('jump').onclick = () => this.#jump(); $('unpick').onclick = () => { if (this.picked === this.goal) this.aim(null); this.pick(this.goal); }; $('sources').onclick = () => { const c = $('credits'); c.hidden = !c.hidden; $('sources').setAttribute('aria-expanded', !c.hidden); };
    addEventListener('keydown', (e) => {
      if (!this.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input')) return;
      const step = 120 / this.view.k, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (move) this.fly((this.#flight?.x ?? this.view.x) + move[0], (this.#flight?.z ?? this.view.z) + move[1], this.#flight?.k ?? this.view.k, .18);
      else if (e.key === '+' || e.key === '=') this.zoom(1.6); else if (e.key === '-') this.zoom(1 / 1.6); else if (e.key === '0') this.fit(); else if (e.key === '/') $('where').focus();
      else if (e.key === 'Enter' && this.goal && !e.target.closest?.('button,a')) close(); else if (e.key === 'Escape' && !$('credits').hidden) $('sources').click(); else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }

  // The outlines come after the city has appeared; where that failed, opening the map tries again.
  load() { return this.loading ??= fetchPacked('./data/map.json').then((d) => { this.paper = new Paper(d, this.world.city, this.world.small, (k) => fetchPacked(`./data/map/${k}.json`), () => { this.#stale = true; }); this.router = new Router(d.ways); this.#prepare(d); this.#stale = true; this.$('wait').hidden = true; }).catch((e) => { this.loading = null; this.$('wait').textContent = say('The map could not be loaded. Close it and open it again to retry.'); console.error(e); }); }
  #prepare(d) {
    this.spots = d.spots.map(([kind, x, z, name]) => ({ kind, x, z, name })); this.districts = d.districts.map(([large, x, z, name]) => ({ kind: 'district', large, x, z, name })); const order = Object.keys(KINDS); this.spots.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    this.index = [...this.streets.map((name) => ({ kind: 'street', name })), ...this.districts, ...this.spots].map((p) => ({ p, key: fold(p.name) }));
  }
  #named(part) { // the streets with names in a part of the map (paper.js)
    return part.named ??= part.roads.filter((r) => r.name && r.kind < 5).map((r) => { const s = new Float32Array(r.q.length / 2); for (let i = 1; i < s.length; i++) s[i] = s[i - 1] + Math.hypot(r.q[i * 2] - r.q[i * 2 - 2], r.q[i * 2 + 1] - r.q[i * 2 - 1]); return { ...r, s, long: s.at(-1) }; }).sort((a, b) => a.kind - b.kind || b.long - a.long);
  }

  show(v, me) {
    this.open = v; if (!v) { this.$('where').blur(); this.#hands.clear(); return; }
    this.me = me; this.#flight = null; this.view.x = me.x; this.view.z = me.z; this.view.k = Math.max(this.view.k, this.#least()); this.#find(); this.pick(this.goal); this.$('credits').hidden = true; this.$('sources').setAttribute('aria-expanded', false); this.load(); this.redraw(1e4); this.$('atlas').focus({ preventScroll: true });
  }

  // Moving about
  #size() { return [this.big.clientWidth || 1, this.big.clientHeight || 1]; }
  #least() { const [w, h] = this.#size(), c = this.world; return Math.min(w / (c.x1 - c.x0 + 300), h / (c.z1 - c.z0 + 300)); }
  #keep(v) { const c = this.world; v.k = clamp(v.k, this.#least() * .92, MOST); v.x = clamp(v.x, c.x0, c.x1); v.z = clamp(v.z, c.z0, c.z1); return v; }
  at(x, z) { const [w, h] = this.#size(), v = this.view; return [(x - v.x) * v.k + w / 2, (z - v.z) * v.k + h / 2]; }
  from(a, b) { const [w, h] = this.#size(), v = this.view; return { x: v.x + (a - w / 2) / v.k, z: v.z + (b - h / 2) / v.k }; }
  fly(x, z, k, time = .55) { const to = this.#keep({ x, z, k }); if (calm) { Object.assign(this.view, to); this.#flight = null; this.#stale = true; return; } this.#flight = { ...to, from: { ...this.view }, t: 0, time }; }
  fit() { const c = this.world; this.fly((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, this.#least()); }
  zoom(f, a, b) { // by a factor; the place at (a, b) stays where it is
    const [w, h] = this.#size(); a ??= w / 2; b ??= h / 2; const k = clamp((this.#flight?.goal ?? this.view.k) * f, this.#least() * .92, MOST); this.#flight = { goal: k, a, b, still: this.from(a, b) }; if (calm) this.#move(1);
  }
  #hold(k, { a, b, still }) { const [w, h] = this.#size(), v = this.view; v.k = k; v.x = still.x - (a - w / 2) / k; v.z = still.z - (b - h / 2) / k; this.#keep(v); }
  #move(dt) {
    const f = this.#flight, v = this.view; if (!f) return; this.#stale = true;
    if (f.goal) { const k = Math.exp(Math.log(v.k) + (Math.log(f.goal) - Math.log(v.k)) * (1 - Math.exp(-dt * 16))), there = Math.abs(k / f.goal - 1) < .002; this.#hold(there ? f.goal : k, f); if (there) this.#flight = null; } else if (f.vx !== undefined) { v.x += f.vx * dt; v.z += f.vz * dt; const s = Math.exp(-dt * 5); f.vx *= s; f.vz *= s; this.#keep(v); if (Math.hypot(f.vx, f.vz) * v.k < 12) this.#flight = null; } else {
      f.t = Math.min(1, f.t + dt / f.time); const e = 1 - (1 - f.t) ** 3, k = Math.exp(Math.log(f.from.k) + (Math.log(f.k) - Math.log(f.from.k)) * e), same = Math.abs(f.k / f.from.k - 1) < .01, u = same ? e : (1 / k - 1 / f.from.k) / (1 / f.k - 1 / f.from.k); // so that zoom and way fit together
      v.k = k; v.x = f.from.x + (f.x - f.from.x) * u; v.z = f.from.z + (f.z - f.from.z) * u; if (f.t === 1) this.#flight = null;
    }
  }
  #gestures() {
    const c = this.big, hands = this.#hands, spot = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let pinch = null, start = null, last = null, speed = [0, 0], tap = null;
    const two = () => { const [p, q] = [...hands.values()]; return { a: (p[0] + q[0]) / 2, b: (p[1] + q[1]) / 2, d: Math.max(20, Math.hypot(p[0] - q[0], p[1] - q[1])) }; }, begin = () => { if (hands.size === 2) { const t = two(); pinch = { ...t, k: this.view.k, still: this.from(t.a, t.b) }; start = null; } else pinch = null; };
    c.addEventListener('pointerdown', (e) => { if (e.button > 1) return; c.setPointerCapture(e.pointerId); const p = spot(e); hands.set(e.pointerId, p); this.#flight = null; speed = [0, 0]; start = hands.size === 1 ? p : null; last = e.timeStamp; begin(); document.activeElement?.blur?.(); this.#list([]); });
    c.addEventListener('pointermove', (e) => {
      const p = spot(e), was = hands.get(e.pointerId); if (!was) { c.style.cursor = e.pointerType === 'mouse' && this.#hit(p) ? 'pointer' : ''; return; }
      if (start && Math.hypot(p[0] - start[0], p[1] - start[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return; if (start) { start = null; c.style.cursor = 'grabbing'; }
      hands.set(e.pointerId, p); this.#stale = true;
      if (pinch) { const t = two(); this.#hold(clamp(pinch.k * t.d / pinch.d, this.#least() * .92, MOST), { ...t, still: pinch.still }); return; }
      const v = this.view, dx = (was[0] - p[0]) / v.k, dz = (was[1] - p[1]) / v.k, dt = Math.max(.004, (e.timeStamp - last) / 1000); last = e.timeStamp; v.x += dx; v.z += dz; this.#keep(v); speed = [speed[0] * .6 + dx / dt * .4, speed[1] * .6 + dz / dt * .4];
    });
    const up = (e) => {
      if (!hands.delete(e.pointerId)) return; const p = spot(e); c.style.cursor = ''; if (hands.size) { begin(); return; }
      if (pinch) { pinch = null; return; } if (e.type === 'pointercancel') return;
      if (start) { start = null; if (tap && e.timeStamp - tap.t < 320 && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) < 24) { tap = null; this.zoom(2, ...p); return; } tap = { t: e.timeStamp, p }; this.#choose(p); return; }
      if (!calm && e.timeStamp - last < 60 && Math.hypot(...speed) * this.view.k > 80) this.#flight = { vx: speed[0], vz: speed[1] };
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); this.zoom(Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? .01 : .0026)), ...spot(e)); }, { passive: false });
    for (const t of ['gesturestart', 'gesturechange']) c.addEventListener(t, (e) => e.preventDefault()); // Safari would zoom the page
  }

  // Picking a place
  #hit([a, b]) { let best = null; for (const h of this.#hits) { const d = Math.hypot(h.a - a, h.b - b); if (d < h.r && (!best || d < best.d)) best = { d, p: h.p }; } return best?.p; }
  #choose(p) {
    this.$('where').value = ''; this.$('empty').hidden = true;
    const hit = this.#hit(p); if (hit) { this.aim(hit); this.pick(hit); return; } if (!this.paper) return;
    const { x, z } = this.from(...p), s = this.world.street(x, z, 60, (q) => q.name), ours = this.paper.built(x, z); const at = { kind: s?.on ? 'street' : 'point', x, z, name: !ours ? say('Not built yet') : s ? (s.on ? s.s.name : say('Near {0}', s.s.name)) : say('This spot'), closed: !ours }; this.aim(at); this.pick(at);
  }
  pick(p) { // shows its card
    const { $ } = this; this.picked = p; this.#stale = true; $('card').hidden = !p; if (!p) return;
    const dx = p.x - this.me.x, dz = p.z - this.me.z, d = Math.hypot(dx, dz), wind = WINDS[Math.round(Math.atan2(dx, -dz) / Math.PI * 4 + 8) % 8], out = this.#closed(p), kind = say({ street: 'Street', district: 'District', point: '' }[p.kind] ?? KINDS[p.kind][1]), r = p === this.goal && this.route;
    $('sign').replaceChildren(badge(p.kind, 38)); $('what').textContent = p.name; $('start').hidden = !r; $('jump').hidden = out;
    $('how').textContent = (out ? [p.closed ? '' : kind, say('Outside the part of the city you can walk in')] : r ? [kind, far(r.long - r.at), say(this.car ? '{0} by car' : '{0} on foot', lasts(r.seconds * (1 - r.at / (r.long || 1))))] : [kind, d < 15 ? say('you are here') : say(`{0} ${wind} of you`, far(d))]).filter(Boolean).join(' · ');
  }
  #closed(p) { return p.closed || !!this.paper && !this.paper.built(p.x, p.z); }
  #jump() { const p = this.picked; if (p) this.jump({ x: p.x, z: p.z, face: p.kind in KINDS }); }

  // The way there. aim() sets where you want to go; guide() is called a few times a second and keeps the way up to date.
  aim(p) { if (p && this.#closed(p)) return; this.goal = p; this.route = null; this.#stale = true; if (p) this.#find(); else this.$('nav').hidden = true; }
  #find() { if (!this.goal || !this.router) return; this.#asked = { x: this.me.x, z: this.me.z }; this.#lost = 0; this.route = this.router.find(this.me, this.goal, this.car); this.#stale = true; }
  guide(dt, me, car) {
    this.me = me; const { $ } = this, nav = $('nav'); if (this.#said > 0 && (this.#said -= dt) <= 0) nav.hidden = true; if (!this.goal) { this.car = car; return; }
    if (car !== this.car || !this.route) { this.car = car; this.#find(); if (!this.route) return; }
    let at = this.route.follow(me); if (at.off > (car ? 28 : 22)) { if ((this.#lost += dt) > 1 && Math.hypot(me.x - this.#asked.x, me.z - this.#asked.z) > 15) { this.#find(); if (!this.route) return; at = this.route.follow(me); } } else this.#lost = 0;
    const there = Math.hypot(me.x - this.goal.x, me.z - this.goal.z) < (car ? 18 : 10) || at.left < (car ? 20 : 8) && at.off < 25; nav.hidden = false; nav.classList.toggle('there', there);
    if (there) { $('turn').textContent = say('You have arrived'); $('onto').textContent = this.goal.name; $('left').textContent = ''; this.goal = this.route = null; this.#said = 6; this.#stale = true; return; }
    const on = this.route.point(this.route.at + 12), here = this.route.point(this.route.at), way = Math.atan2(on.x - here.x, on.z - here.z) - me.heading, round = at.left > 15 && Math.cos(way) < -.6 && (!car || !(me.speed > 1)), turn = round ? { bend: 3, name: '', kind: 0 } : at.turn; if (round) at.ahead = 0; // the way begins behind you
    const soon = turn && at.ahead < (car ? 400 : 200), right = turn?.bend < 0, side = right ? 'right' : 'left', sharp = Math.abs(turn?.bend ?? 0); this.#said = 0;
    $('arrow').style.transform = soon ? `scaleX(${right ? 1 : -1})` : ''; $('arrow').firstElementChild.setAttribute('d', !soon ? 'M12 21V4M5.5 10.5L12 4l6.5 6.5' : sharp > 2.6 ? 'M7 21V9a4.5 4.5 0 0 1 9 0v9M11 13.5l5 5 5-5' : sharp < .8 ? 'M8 21v-7l8-8M8.5 5.5H16.500v8' : 'M6 21v-8a4 4 0 0 1 4-4h9M14 3.500L19.5 9 14 14.5');
    $('turn').textContent = !soon ? (turn ? say('Straight on for {0}', far(at.ahead)) : say('Straight on')) : round ? say('Turn round') : at.ahead < 12 ? say(`Now ${sharp > 2.6 ? 'turn round' : side}`) : say(`${sharp > 2.6 ? 'Turn round' : side[0].toUpperCase() + side.slice(1)} in {0}`, far(at.ahead));
    $('onto').textContent = soon && !round ? turn.name || say(turn.kind > 4 ? 'onto the path' : turn.kind === 3 ? 'into the pedestrian street' : 'onto the side road') : say('to {0}', this.goal.name); $('left').textContent = `${far(at.left)} · ${lasts(at.seconds)}`;
  }
  #trail(g, to, w, end) { // the way still ahead, dots from its ends to you and to the place itself, and the pin
    if (!this.goal) return; const l = this.route?.rest() ?? [], pts = l.map(([x, z]) => to(x, z)), a = to(this.me.x, this.me.z), b = to(this.goal.x, this.goal.z); g.save(); g.lineJoin = g.lineCap = 'round';
    const dots = (p, q) => { if (Math.hypot(p[0] - q[0], p[1] - q[1]) < w * 2.2) return; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.setLineDash([.01, w * 1.7]); g.strokeStyle = '#fff'; g.lineWidth = w * 1.3; g.stroke(); g.strokeStyle = WAY; g.lineWidth = w * .85; g.stroke(); g.setLineDash([]); };
    if (pts.length) { dots(a, pts[0]); dots(pts.at(-1), b); g.beginPath(); for (const p of pts) g.lineTo(...p); g.strokeStyle = '#fff'; g.lineWidth = w * 1.65; g.stroke(); g.strokeStyle = WAY; g.lineWidth = w; g.stroke(); } g.restore(); if (end) this.#pin(g, ...b, end);
  }
  #pin(g, a, b, r) { const s = r / 13; g.save(); g.translate(a, b); g.scale(s, s); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4, -11, -13, -15, -13, -25); g.arc(0, -25, 13, Math.PI, 0); g.bezierCurveTo(13, -15, 4, -11, 0, 0); g.fillStyle = WAY; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.shadowColor = '#0005'; g.shadowBlur = 6; g.fill(); g.shadowColor = 'transparent'; g.stroke(); g.beginPath(); g.arc(0, -25, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); }

  // Looking something up
  #search() {
    const { $ } = this, q = $('where'), list = $('found'), find = () => { const t = fold(q.value); $('empty').hidden = !q.value; this.#list(t ? this.#match(t) : this.#around(), t); };
    q.addEventListener('focus', find); q.addEventListener('input', find); $('empty').onclick = () => { q.value = ''; q.focus(); find(); };
    q.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = this.#found.length; if (n) this.#mark((this.#choice + (e.key === 'ArrowDown' ? 1 : -1) + n) % n); } else if (e.key === 'Escape') { e.preventDefault(); if (q.value) { q.value = ''; find(); } else { this.#list([]); this.$('atlas').focus(); } }
    });
    $('find').onsubmit = (e) => { e.preventDefault(); const p = this.#found[Math.max(0, this.#choice)]; if (p) this.#take(p); };
    list.addEventListener('pointerdown', (e) => e.preventDefault()); list.addEventListener('click', (e) => { const i = e.target.closest('li[data-i]')?.dataset.i; if (i !== undefined) this.#take(this.#found[i]); });
  }
  #place(p) { // a street: where it is closest to you, but on the street itself
    if (p.kind !== 'street') return p; let best = null; for (const s of this.world.names.get(p.name)) { const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2, d = Math.hypot(x - this.me.x, z - this.me.z); if (!best || d < best.d) best = { ...p, x, z, d }; } return best;
  }
  #match(t) {
    const all = []; for (const { p, key } of this.index ?? this.streets.map((name) => ({ p: { kind: 'street', name }, key: fold(name) }))) { const i = key.indexOf(t); if (i < 0) continue; const rank = key === t ? 0 : i === 0 ? 1 : key[i - 1] === ' ' ? 2 : 3, a = this.#place(p), kind = { street: 0, district: 0, landmark: 0, church: 0, pool: 0, train: 0 }[p.kind] ?? 1; all.push({ p: a, by: [0, 3, 6, 20][rank] + kind * 8 + Math.min(3, Math.hypot(a.x - this.me.x, a.z - this.me.z) / 1500) }); }
    return all.sort((a, b) => a.by - b.by).slice(0, 7).map((a) => a.p);
  }
  #around() { const d = (p) => Math.hypot(p.x - this.me.x, p.z - this.me.z); return (this.spots ?? []).filter((p) => MAIN.includes(p.kind)).sort((a, b) => d(a) - d(b)).slice(0, 6); }
  #list(found, t) {
    const { $ } = this, list = $('found'); this.#found = found; list.hidden = !found.length && !t; $('where').setAttribute('aria-expanded', !list.hidden);
    list.replaceChildren(...found.map((p, i) => { const l = document.createElement('li'), n = document.createElement('b'), d = document.createElement('span'); l.dataset.i = i; l.id = `found-${i}`; l.role = 'option'; n.textContent = p.name; d.textContent = `${say({ street: 'Street', district: 'District' }[p.kind] ?? KINDS[p.kind][1])} · ${far(Math.hypot(p.x - this.me.x, p.z - this.me.z))}`; l.append(badge(p.kind), n, d); return l; }));
    if (!found.length && t) { const l = document.createElement('li'); l.className = 'none'; l.textContent = say('Nothing with that name in this part of the city.'); list.append(l); } this.#mark(found.length && t ? 0 : -1);
  }
  #mark(i) { this.#choice = i; [...this.$('found').children].forEach((l, k) => { l.setAttribute('aria-selected', k === i); }); if (i < 0) this.$('where').removeAttribute('aria-activedescendant'); else this.$('where').setAttribute('aria-activedescendant', `found-${i}`); }
  #take(p) { // the card comes up, and the map shows the whole way
    this.#list([]); this.$('where').value = p.name; this.$('empty').hidden = false; this.$('where').blur(); this.aim(p); this.pick(p); const xs = [p.x], zs = [p.z]; if (this.route && this.goal === p) for (const [x, z] of [...this.route.p, [this.me.x, this.me.z]]) { xs.push(x); zs.push(z); } else if (p.kind === 'street') { const e = this.#extent(p.name); xs.push(e.x0, e.x1); zs.push(e.z0, e.z1); }
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], [w, h] = this.#size(); this.fly((x0 + x1) / 2, (z0 + z1) / 2, clamp(Math.min(w * .7 / (x1 - x0 + 1), h * .5 / (z1 - z0 + 1)), this.#least(), 2.6));
  }
  #extent(name) { const b = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (const s of this.world.names.get(name)) { b.x0 = Math.min(b.x0, s.ax, s.bx); b.x1 = Math.max(b.x1, s.ax, s.bx); b.z0 = Math.min(b.z0, s.az, s.bz); b.z1 = Math.max(b.z1, s.az, s.bz); } return b; }

  // Drawing. step() is called for every picture while the map is open.
  step(dt, me) { this.me = me; this.#move(dt); if ((this.#late += dt) > .2) this.#stale = true; if (this.#stale) this.redraw(this.#flight || this.#hands.size ? 7 : 14); }
  redraw(ms = 14) {
    const c = this.big, d = Math.min(2, devicePixelRatio || 1), [w, h] = this.#size(), g = c.getContext('2d', { alpha: false }), v = this.view; this.#late = 0; this.#stale = false; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    if (!this.paper) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = PALE; g.fillRect(0, 0, c.width, c.height); return; }
    if (!this.paper.draw(g, { x: v.x, z: v.z, k: v.k * d }, c.width, c.height, ms)) this.#stale = true; g.setTransform(d, 0, 0, d, 0, 0); g.lineJoin = g.lineCap = 'round';
    if (this.picked?.kind === 'street') { g.beginPath(); for (const s of this.world.names.get(this.picked.name) ?? []) { g.moveTo(...this.at(s.ax, s.az)); g.lineTo(...this.at(s.bx, s.bz)); } g.strokeStyle = '#cf6a45'; g.globalAlpha = .4; g.lineWidth = Math.max(5, 7 * v.k); g.stroke(); g.globalAlpha = 1; }
    const to = (x, z) => this.at(x, z); this.#trail(g, to, clamp(4 + v.k, 5, 8)); this.#names(g, w, h); this.#trains(g, v.k, 10); const [x, y] = this.at(this.me.x, this.me.z); g.save(); g.translate(x, y); this.#you(g, Math.PI - this.me.heading, 11); g.restore();
    if (this.goal) this.#pin(g, ...this.at(this.goal.x, this.goal.z), 13); else if (this.picked) this.#pin(g, ...this.at(this.picked.x, this.picked.z), 13);
    this.#scale(v.k);
  }
  #scale(k) { const m = [10, 20, 50, 100, 200, 500, 1000].reduce((a, b) => (b * k <= 120 ? b : a)); const s = this.$('scale'); if (this.scaled !== m) { this.scaled = m; s.lastElementChild.textContent = m < 1000 ? `${m} m` : `${m / 1000} km`; } s.firstElementChild.style.width = `${m * k}px`; }

  #wide(g, text) { const key = g.font + text; let w = this.#widths.get(key); if (w === undefined) this.#widths.set(key, w = g.measureText(text).width); return w; }
  // Names and symbols, the important ones first; one that would cover another is left out.
  #names(g, w, h) {
    const v = this.view, { k } = v, taken = new Map(), hits = this.#hits = [], cell = (a, b) => `${Math.floor(a / 40)},${Math.floor(b / 40)}`;
    const free = (l) => l.every(([a, b, r]) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of taken.get(cell(a + i * 40, b + j * 40)) ?? []) if (Math.hypot(o[0] - a, o[1] - b) < o[2] + r) return false; return true; }), take = (l) => { for (const o of l) { const c = cell(o[0], o[1]); if (!taken.has(c)) taken.set(c, []); taken.get(c).push(o); } };
    const row = (a, b, wide, r, turn = 0) => { const n = Math.max(1, Math.ceil(wide / (r * 1.6))), out = []; for (let i = 0; i < n; i++) { const t = (n === 1 ? 0 : i / (n - 1) - .5) * Math.max(0, wide - r); out.push([a + Math.cos(turn) * t, b + Math.sin(turn) * t, r]); } return out; };
    const seen = (a, b, m = 140) => a > -m && b > -m && a < w + m && b < h + m, write = (text, a, b, colour, halo = 3.5) => { g.strokeStyle = '#fffdf7'; g.lineWidth = halo; g.strokeText(text, a, b); g.fillStyle = colour; g.fillText(text, a, b); };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; take([[...this.at(this.me.x, this.me.z), 14]]); const pinned = this.goal ?? this.picked; if (pinned) { const [a, b] = this.at(pinned.x, pinned.z); take([[a, b - 24, 15]]); }
    if (k < 1.3) for (const p of this.districts) { // districts, in spaced capitals
      if (!p.large && k < .32) continue; const [a, b] = this.at(p.x, p.z); if (!seen(a, b)) continue; g.font = `700 ${p.large ? 16 : 12.5}px ${FONT}`; if ('letterSpacing' in g) g.letterSpacing = p.large ? '2.5px' : '1.5px'; const t = p.name.toUpperCase(), l = row(a, b, this.#wide(g, t) + 8, 11);
      if (free(l)) { take(l); g.globalAlpha = clamp((1.3 - k) / .3, 0, 1) * (this.paper.built(p.x, p.z) ? .85 : .45); write(t, a, b, '#6d5f50', 4); g.globalAlpha = 1; } if ('letterSpacing' in g) g.letterSpacing = '0px';
    }
    const spots = [], small = w < 700 ? .85 : 1; for (const p of this.spots) { const [, , sign, from, named] = KINDS[p.kind], chosen = this.picked === p; if (k * small < from && !chosen) continue; const [a, b] = this.at(p.x, p.z); if (seen(a, b)) spots.push([p, a, b, sign, k * small >= named || chosen]); }
    const mark = ([p, a, b, sign, named]) => {
      const main = p.kind === 'landmark' || p.kind === 'church' || p.kind === 'pool' || p.kind === 'train', r = p.kind === 'train' ? 10.5 : main ? 9.5 : 8.5, dot = [[a, b, r + 2]]; g.font = `${main ? 700 : 600} ${main ? 13.5 : 12.5}px ${FONT}`;
      const text = short(p.name), wide = this.#wide(g, text), colour = main ? '#6e2f18' : p.kind === 'park' || p.kind === 'cemetery' ? '#3f6a2c' : p.kind === 'hospital' || p.kind === 'pharmacy' ? '#9c2520' : '#4a423b';
      if (!sign) { const l = row(a, b, wide, 8); if (named && free(l)) { take(l); write(text, a, b, colour); hits.push({ a, b, r: 16, p }); } return; }
      if (!free(dot)) return; take(dot); symbol(g, p.kind, a, b, r); hits.push({ a, b, r: 17, p }); if (!named) return; g.font = `${main ? 700 : 600} ${main ? 13.5 : 12.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [x, y] of [[a, b + r + 10], [a + r + 5 + wide / 2, b], [a - r - 5 - wide / 2, b], [a, b - r - 10]]) { const l = row(x, y, wide, 7.5); if (free(l)) { take(l); write(text, x, y, colour); return; } }
    };
    const first = spots.findIndex(([p]) => !['train', 'landmark', 'church', 'pool', 'hospital'].includes(p.kind)); for (const s of first < 0 ? spots : spots.slice(0, first)) mark(s);
    const streets = this.#along(g, k), names = []; for (const n of streets) { const [a, b] = this.at(n.x, n.z); if (seen(a, b, 60)) names.push([n, a, b]); }
    const run = ([n, a, b]) => { g.font = n.font; const l = row(a, b, n.wide, n.size * .62, n.turn); if (!free(l)) return; if (names.some((o) => o[0].drawn && o[0].name === n.name && Math.hypot(o[1] - a, o[2] - b) < 240)) return; n.drawn = true; take(l); g.save(); g.translate(a, b); g.rotate(n.turn); write(n.name, 0, .5, '#4d443b', 3); g.restore(); };
    for (const n of streets) n.drawn = false; for (const n of names) if (n[0].kind < 2) run(n); if (first >= 0) for (const s of spots.slice(first)) if (s[0].kind !== 'shop') mark(s); for (const n of names) if (n[0].kind >= 2) run(n); if (first >= 0) for (const s of spots.slice(first)) if (s[0].kind === 'shop') mark(s);
  }
  // Where the names of streets can stand at this zoom: along the straightest stretches, every 420 pixels. Worked out once for every half step of zoom and part of the map.
  #along(g, k) { return this.paper.parts.flatMap((p) => this.#labels(g, k, p)); }
  #labels(g, k, part) {
    const step = Math.floor(Math.log2(k) * 2), all = part.labels ??= new Map(), have = all.get(step); if (have) return have; const s = 2 ** (step / 2), out = [];
    for (const r of this.#named(part)) {
      if (r.kind === 1 && s < .24 || r.kind > 1 && s < .7 || r.kind === 4 && s < 1.4) continue; const size = r.kind === 0 ? 13 : r.kind === 1 ? 12.5 : 12, font = `600 ${size}px ${FONT}`; g.font = font; const wide = this.#wide(g, r.name) + 6, need = wide / s; if (r.long < need) continue;
      const at = (t) => { let i = 1; while (i < r.s.length - 1 && r.s[i] < t) i++; const f = clamp((t - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1), 0, 1), a = i * 2; return [r.q[a - 2] + (r.q[a] - r.q[a - 2]) * f, r.q[a - 1] + (r.q[a + 1] - r.q[a - 1]) * f]; }, n = Math.max(1, Math.round(r.long / (420 / s)));
      for (let i = 0; i < n; i++) {
        const a = r.long * i / n, b = r.long * (i + 1) / n, room = Math.max(0, b - a - need); let best = null;
        for (let j = 0; j <= 6; j++) { const t = Math.min(r.long - need, a + room * j / 6), p = at(t), q = at(t + need), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let off = 0; for (let m = 1; m < 6; m++) { const o = at(t + need * m / 6); off = Math.max(off, Math.abs((o[0] - p[0]) * (q[1] - p[1]) - (o[1] - p[1]) * (q[0] - p[0])) / l * s); } off += Math.abs(j - 3) * .25; if (!best || off < best.off) best = { off, p, q }; }
        if (best.off > 5) continue; const { p, q } = best; let turn = Math.atan2(q[1] - p[1], q[0] - p[0]); if (turn > Math.PI / 2) turn -= Math.PI; else if (turn <= -Math.PI / 2) turn += Math.PI; const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; out.push({ name: r.name, kind: r.kind, x: m[0], z: m[1], turn, wide, size, font });
      }
    }
    all.set(step, out); return out;
  }

  #trains(g, k, r, to = (x, z) => this.at(x, z), turn = 0) { for (const { now } of this.world.trains.trains) if (now && !now.away) { const [a, b] = to(now.x, now.z); g.save(); g.translate(a, b); g.rotate(turn); g.shadowColor = '#0006'; g.shadowBlur = r * .5; g.beginPath(); g.roundRect(-r * 1.15, -r * .8, r * 2.3, r * 1.6, r * .5); g.fillStyle = '#d2202e'; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#fff'; g.lineWidth = r * .22; g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${r * 1.05}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('S11', 0, r * .07); g.restore(); } }
  #you(g, a, r) { g.save(); g.rotate(a); const f = g.createRadialGradient(0, 0, r, 0, 0, r * 4.2); f.addColorStop(0, '#c8322b66'); f.addColorStop(1, '#c8322b00'); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 4.2, -Math.PI / 2 - .5, -Math.PI / 2 + .5); g.closePath(); g.fillStyle = f; g.fill(); g.beginPath(); g.moveTo(0, -r * 1.15); g.lineTo(r * .8, r * .85); g.lineTo(0, r * .42); g.lineTo(-r * .8, r * .85); g.closePath(); g.fillStyle = RED; g.strokeStyle = '#fff'; g.lineWidth = r * .36; g.lineJoin = 'round'; g.shadowColor = '#0006'; g.shadowBlur = r * .5; g.stroke(); g.shadowColor = 'transparent'; g.fill(); g.restore(); }

  // The small one is turned so that ahead is up, and shows more when you go faster.
  drawMini(me, yaw, speed = 0, dt = .1) {
    const c = this.mini, d = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (!w) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.near += (clamp(230 + speed * 17, 230, 620) - this.near) * (1 - Math.exp(-dt * 1.3)); const g = c.getContext('2d', { alpha: false }), k = Math.max(w, h * 1.3) / this.near, turn = yaw - Math.PI, cx = w / 2, cy = h * .66; g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.paper) this.paper.draw(g, { x: me.x, z: me.z, k, turn }, w, h, 4, cx, cy, NIGHT); else { g.fillStyle = NIGHT.pale; g.fillRect(0, 0, w, h); } g.setTransform(1, 0, 0, 1, 0, 0);
    const co = Math.cos(turn), si = Math.sin(turn), to = (x, z) => { const a = (x - me.x) * k, b = (z - me.z) * k; return [cx + co * a - si * b, cy + si * a + co * b]; };
    const rim = (u, v, e) => { const f = Math.min((u > 0 ? w - cx - e : cx - e) / Math.abs(u || 1e-6), (v > 0 ? h - cy - e : cy - e) / Math.abs(v || 1e-6)); return [f, cx + u * f, cy + v * f]; }; // where the way from you in that direction meets the edge
    for (const p of this.spots ?? []) { if (!MAIN.includes(p.kind)) continue; const [a, b] = to(p.x, p.z); if (a > 0 && b > 0 && a < w && b < h) symbol(g, p.kind, a, b, 7.5 * d); }
    this.#trail(g, to, 5 * d); this.#trains(g, k, 7.5 * d, to);
    const [, a, b] = rim(si, -co, 13 * d); g.beginPath(); g.arc(a, b, 8.5 * d, 0, 7); g.fillStyle = '#0d1113d9'; g.fill(); g.fillStyle = '#fff'; g.font = `700 ${12 * d}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', a, b + .5 * d); // north
    if (this.goal) { const [a, b] = to(this.goal.x, this.goal.z), [f, u, v] = rim(a - cx, b - cy, 13 * d); if (f > 1) this.#pin(g, a, b, 8 * d); else { g.beginPath(); g.arc(u, v, 6.5 * d, 0, 7); g.fillStyle = WAY; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * d; g.stroke(); g.fill(); } } // out of sight: a dot at the rim
    g.translate(cx, cy); this.#you(g, yaw - me.heading, 9 * d);
  }
}
