// Keyboard, mouse, touch and gamepad, all told to the game as the same few wishes.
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
    const knob = stick.firstElementChild, move = (e) => {
      const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
      this.stick.x = x; this.stick.y = y; knob.style.transform = `translate(${x * R * .6}px,${y * R * .6}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); move(e); });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) move(e); });
    for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { this.stick.x = this.stick.y = 0; knob.style.transform = ''; });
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
      enter: t('KeyE', 'enter') || press(2), sound: t('KeyN'), help: t('KeyH'), info: t('KeyI'), call: t('KeyT', 'call') || press(12), gas: Math.max(k('KeyW', 'ArrowUp'), h('gas'), b(7)), brake: Math.max(k('KeyS', 'ArrowDown'), h('brake'), b(6)), hand: !!(k('Space') || h('hand') || b(0) > .5), // for a car
      lookX: this.look.x + dead(pad?.axes[2]) * 14, lookY: this.look.y + dead(pad?.axes[3]) * 9, zoom: this.zoom,
    };
    if (pad) this.padWas = pad.buttons.map((x) => x.pressed);
    this.taps.clear(); this.look.x = this.look.y = this.zoom = 0;
    o.right = Math.max(-1, Math.min(1, o.right)); o.up = Math.max(-1, Math.min(1, o.up)); return o;
  }
}
