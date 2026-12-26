// What lies over the picture: the speedometer, the keys that fade once you have seen them, and the numbers for those who want them (I).
import { chosen } from './settings.js';

const SHOWN = 10, KEY = 'gltown-info'; // seconds that the keys stay, once for walking, driving and riding each
const NS = 'http://www.w3.org/2000/svg', FROM = 135, SPAN = 270; // the dial opens downward

const point = (r, a) => { const q = a * Math.PI / 180; return `${(100 + r * Math.cos(q)).toFixed(2)} ${(100 + r * Math.sin(q)).toFixed(2)}`; };
const arc = (r) => `M${point(r, FROM)}A${r} ${r} 0 1 1 ${point(r, FROM + SPAN)}`;

export class Dial {
  constructor($) {
    this.$ = $; this.svg = $('dial'); this.top = 0; const add = (name, d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', name); p.setAttribute('d', d); p.setAttribute('pathLength', 1); this.svg.append(p); return p; };
    add('bed', arc(88)); this.fast = add('fast', arc(88)); add('bed thin', arc(75)); this.revs = add('revs', arc(75)); this.ticks = add('ticks', '');
  }
  #scale(top) { this.top = top; let d = ''; for (let v = 0; v <= top; v += 20) { const a = FROM + SPAN * v / top; d += `M${point(97, a)}L${point(v % 40 ? 94 : 91.5, a)}`; } this.ticks.removeAttribute('pathLength'); this.ticks.setAttribute('d', d); }
  show(speed, engine, gear, most) { // km/h; engine: 0 to 1; most: km/h that the car can do
    const top = Math.ceil(most / 40 + .01) * 40; if (top !== this.top) this.#scale(top); const { $ } = this;
    this.fast.style.strokeDashoffset = 1 - Math.min(1, speed / top); this.revs.style.strokeDashoffset = 1 - engine; this.revs.classList.toggle('high', engine > .88);
    $('speed').textContent = Math.round(speed); $('gear').textContent = gear;
  }
}

export class Hud {
  #left = {}; #mode = null;
  constructor($) {
    this.$ = $; this.info = false; try { this.info = localStorage.getItem(KEY) === 'on'; } catch { /* no storage here */ } this.#mark();
    $('street').onclick = () => this.numbers(); $('more').onclick = () => this.help(); $('help').onclick = () => this.help(false);
    document.addEventListener('pointerlockchange', () => document.body.classList.toggle('locked', !!document.pointerLockElement));
  }
  #mark() { document.body.classList.toggle('info', this.info); }
  numbers() { this.info = !this.info; this.#mark(); try { localStorage.setItem(KEY, this.info ? 'on' : 'off'); } catch { /* no storage here */ } }
  help(v = this.$('help').hidden) { this.$('help').hidden = !v; }
  glance() { const { classList: l } = this.$('corner'); l.add('glance'); clearTimeout(this.late); this.late = setTimeout(() => l.remove('glance'), 2000); } // the sound button, when it was switched with the key
  step(dt, mode, open) { // mode: foot, car or train
    if (open) return; if (mode !== this.#mode) { this.#mode = mode; this.#left[mode] ??= SHOWN; } const left = this.#left[mode] = Math.max(0, this.#left[mode] - dt); this.$('keys').classList.toggle('done', !left || !chosen.keys);
  }
}
