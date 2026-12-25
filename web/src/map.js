// The small map in the corner and the large one that takes you places.
export class CityMap {
  constructor(world, mini, big) {
    this.world = world; this.mini = mini; this.big = big;
    const W = world.x1 - world.x0, H = world.z1 - world.z0, s = this.s = (world.small ? 2048 : 4096) / W, c = this.sheet = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.round(W * s); c.height = Math.round(H * s); g.drawImage(world.sheet, 0, 0, c.width, c.height); g.lineCap = g.lineJoin = 'round';
    for (const pass of [0, 1]) for (const [q, w, kind] of world.roads) {
      if (kind === 1 || kind === 3) continue; g.beginPath(); for (let i = 0; i < q.length; i += 2) g.lineTo((q[i] / 10 - world.x0) * s, (q[i + 1] / 10 - world.z0) * s);
      g.strokeStyle = pass ? (w > 6.5 ? '#f6d46b' : kind === 2 ? '#f0dcc4' : '#fff') : '#9a9488'; g.lineWidth = (w > 6.5 ? 9 : w > 4 ? 6 : 3) * s + (pass ? 0 : 1.6); g.stroke();
    }
    this.#line(g, 0);
  }
  #line(g, k) { g.save(); g.lineJoin = 'round'; for (const l of this.world.trains.lines) for (const [f, w] of [['#fff', 3.4], ['#3f4a45', 1.8]]) { g.beginPath(); for (let i = 0; i < l.x.length; i++) g.lineTo(...this.at(l.x[i], l.z[i])); g.strokeStyle = f; g.lineWidth = Math.max(w * this.s, w * .9 * k); g.stroke(); } g.restore(); } // the railway
  #trains(g, k, r, X = 0, Y = 0) { for (const { now } of this.world.trains.trains) if (now && !now.away) { const [a, b] = this.at(now.x, now.z); g.beginPath(); g.arc((a - X) * k, (b - Y) * k, r, 0, 7); g.fillStyle = '#3d8b45'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * .3; g.stroke(); g.fillStyle = '#fff'; g.font = `700 ${r * 1.5}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate((a - X) * k, (b - Y) * k); if (this.turn) g.rotate(-this.turn); g.fillText('S', 0, r * .1); g.restore(); g.textBaseline = 'alphabetic'; } }
  at(x, z) { return [(x - this.world.x0) * this.s, (z - this.world.z0) * this.s]; }
  #arrow(g, a, r) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .7, r * .8); g.lineTo(0, r * .4); g.lineTo(-r * .7, r * .8); g.closePath(); g.fillStyle = '#c8322b'; g.strokeStyle = '#fff'; g.lineWidth = r * .22; g.stroke(); g.fill(); g.restore(); }

  drawMini(me, yaw) { // turned so that ahead is up
    const c = this.mini, d = Math.min(2, devicePixelRatio), n = Math.round(c.clientWidth * d); if (!n) return; if (c.width !== n) c.width = c.height = n;
    const g = c.getContext('2d'), z = n / (300 * this.s); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#c6cda9'; g.fillRect(0, 0, n, n);
    g.translate(n / 2, n * .62); g.rotate(yaw - Math.PI); g.scale(z, z); const [x, y] = this.at(me.x, me.z); g.drawImage(this.sheet, -x, -y);
    g.fillStyle = '#cf6a45'; for (const p of this.world.places) { const [a, b] = this.at(p.x, p.z); g.beginPath(); g.arc(a - x, b - y, 4.5 * d / z, 0, 7); g.fill(); }
    this.turn = yaw - Math.PI; this.#trains(g, 1, 8 * d / z, x, y);
    g.setTransform(1, 0, 0, 1, n / 2, n * .62); this.#arrow(g, yaw - me.heading, n * .06);
  }

  drawBig(me) {
    const c = this.big, d = Math.min(2, devicePixelRatio), w = c.clientWidth; if (!w) return; c.width = w * d; c.height = w * d * this.sheet.height / this.sheet.width;
    const g = c.getContext('2d'), k = c.width / this.sheet.width; g.drawImage(this.sheet, 0, 0, c.width, c.height);
    const f = Math.max(12, Math.min(14, w / 50)) * d, used = []; g.font = `600 ${f}px Barlow, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
    for (const p of this.world.places) {
      const [x, y] = this.at(p.x, p.z).map((v) => v * k); g.fillStyle = '#cf6a45'; g.beginPath(); g.arc(x, y, 4.5 * d, 0, 7); g.fill();
      const t = g.measureText(p.name).width / 2, X = Math.min(c.width - t - 4, Math.max(t + 4, x));
      for (const Y of [y - 8 * d, y + f + 6 * d]) if (!used.some((u) => Math.abs(u[0] - X) < u[2] + t + 4 && Math.abs(u[1] - Y) < f * 1.35)) { used.push([X, Y, t]); g.strokeStyle = '#fff'; g.lineWidth = 4 * d; g.strokeText(p.name, X, Y); g.fillStyle = '#272320'; g.fillText(p.name, X, Y); break; }
    }
    this.turn = 0; this.#trains(g, k, 9 * d);
    const [x, y] = this.at(me.x, me.z).map((v) => v * k); g.translate(x, y); this.#arrow(g, Math.PI - me.heading, 11 * d);
  }
  fromBig(e) { const r = this.big.getBoundingClientRect(), w = this.world; return { x: w.x0 + (e.clientX - r.left) / r.width * (w.x1 - w.x0), z: w.z0 + (e.clientY - r.top) / r.height * (w.z1 - w.z0) }; }
}
