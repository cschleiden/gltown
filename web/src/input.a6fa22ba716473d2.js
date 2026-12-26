// Keyboard, mouse, touch and gamepad, all told to the game as the same few wishes.
// In a car the thumbstick is everything: up is gas, down brakes and then reverses, sideways steers. Held sideways it only steers; halfway up there is full steering with most of the gas.
import { chosen } from './settings.js';

const push = (v) => Math.min(1, Math.max(0, (v - .18) / .5)), turn = (v) => Math.sign(v) * Math.min(1, Math.abs(v) / .9) ** 1.6; // gentle near the middle

export class Input {
  constructor(canvas, stick, buttons) {
    this.keys = new Set(); this.taps = new Set(); this.look = { x: 0, y: 0 }; this.zoom = 0; this.stick = { x: 0, y: 0 }; this.held = new Set();
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (!e.repeat) this.taps.add(e.code); this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    const drop = () => { this.keys.clear(); this.held.clear(); this.stick.x = this.stick.y = 0; };
    addEventListener('blur', drop); document.addEventListener('visibilitychange', drop);
    canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
    const last = new Map();
    canvas.addEventListener('pointermove', (e) => { const p = last.get(e.pointerId); if ((e.buttons && p && !document.pointerLockElement)) { this.look.x += e.clientX - p[0]; this.look.y += e.clientY - p[1]; } last.set(e.pointerId, [e.clientX, e.clientY]); });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => last.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom += e.deltaY; }, { passive: false });
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { this.look.x += e.movementX; this.look.y += e.movementY; } });
    // The thumbstick: its ring comes to where the thumb lands, and goes back when it is lifted.
    const ring = stick.firstElementChild, knob = ring.lastElementChild; let from = null;
    const move = (e) => {
      const R = ring.offsetWidth / 2; let x = (e.clientX - from[0]) / R, y = (e.clientY - from[1]) / R; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
      this.stick.x = x; this.stick.y = y; knob.style.transform = `translate(${x * R * .62}px,${y * R * .62}px)`; ring.classList.toggle('go', push(-y) > 0); ring.classList.toggle('stop', push(y) > 0);
    };
    stick.addEventListener('pointerdown', (e) => {
      if (from) return; stick.setPointerCapture(e.pointerId); const r = ring.getBoundingClientRect(), R = r.width / 2, x = Math.max(R + 6, e.clientX), y = Math.min(innerHeight - R - 6, e.clientY);
      ring.style.transform = `translate(${x - r.left - R}px,${y - r.top - R}px)`; ring.classList.add('held'); from = [x, y, e.pointerId]; move(e);
    });
    stick.addEventListener('pointermove', (e) => { if (from?.[2] === e.pointerId) move(e); });
    for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, (e) => { if (from?.[2] !== e.pointerId) return; from = null; this.stick.x = this.stick.y = 0; ring.style.transform = knob.style.transform = ''; ring.classList.remove('held', 'go', 'stop'); });
    for (const b of buttons) {
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); this.held.add(b.dataset.do); this.taps.add(b.dataset.do); });
      for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => this.held.delete(b.dataset.do));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  read() {
    const k = (...c) => c.some((x) => this.keys.has(x)) ? 1 : 0, h = (n) => this.held.has(n) ? 1 : 0, t = (...c) => c.some((x) => this.taps.has(x));
    const pad = navigator.getGamepads?.().find?.((p) => p?.connected && p.mapping === 'standard'), dead = (v) => Math.abs(v ?? 0) < .14 ? 0 : v, b = (i) => pad?.buttons[i]?.value ?? 0;
    const press = (i) => { const was = this.padWas?.[i]; return b(i) > .5 && !was; };
    const o = {
      right: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x + dead(pad?.axes[0]), up: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - this.stick.y - dead(pad?.axes[1]),
      run: !!(k('ShiftLeft', 'ShiftRight') || h('run') || b(1)), jump: t('Space', 'jump') || press(0), swap: t('KeyF', 'swap') || press(3), reset: t('KeyR', 'reset') || press(8), map: t('KeyM') || press(9), pick: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].findIndex((n) => t(`Digit${n}`, `Numpad${n}`)), close: t('Escape'),
      enter: t('KeyE', 'enter') || press(2), menu: t('KeyO'), sound: t('KeyN'), time: t('KeyL') || press(13), help: t('KeyH'), info: t('KeyI'), call: t('KeyT', 'call') || press(12), gas: Math.max(k('KeyW', 'ArrowUp'), b(7), push(-this.stick.y)), brake: Math.max(k('KeyS', 'ArrowDown'), b(6), push(this.stick.y)), hand: !!(k('Space') || h('hand') || b(0) > .5), // for a car
      lookX: this.look.x + dead(pad?.axes[2]) * 14, lookY: this.look.y + dead(pad?.axes[3]) * 9, zoom: this.zoom,
    };
    const pace = chosen.mouse / 100; o.lookX *= pace; o.lookY *= chosen.turned ? -pace : pace;
    o.steer = Math.max(-1, Math.min(1, o.right - this.stick.x + turn(this.stick.x)));
    if (pad) this.padWas = pad.buttons.map((x) => x.pressed);
    this.taps.clear(); this.look.x = this.look.y = this.zoom = 0;
    o.right = Math.max(-1, Math.min(1, o.right)); o.up = Math.max(-1, Math.min(1, o.up)); return o;
  }
}
