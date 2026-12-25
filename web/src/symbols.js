// The small round symbols of the map, and what the things are called that they stand for.
const BRICK = '#b4532f', path = (d) => globalThis.Path2D && new Path2D(d), CROSS = path('M-1.7-5h3.4v3.3H5v3.4H1.7V5h-3.4V1.7H-5v-3.4h3.3z'), BAG = path('M-4.2-1.6h8.4l.7 6.8h-9.8zM-2.7-1.6a2.7 3.3 0 0 1 5.4 0H1.4a1.4 1.9 0 0 0-2.8 0z');
// colour, what it is, a drawing or a letter, from how many pixels a metre on it shows, and its name
export const KINDS = {
  train: ['#3d8b45', 'S-Bahn station', 'S', 0, 0], landmark: [BRICK, 'Landmark', path('M-5.4-1.4L0-5.4 5.4-1.4zM-4.2-.4h1.8v3.7h-1.8zM-.9-.4H.9v3.7H-.9zM2.4-.4h1.8v3.7H2.4zM-5.2 4.1H5.2v1.4H-5.2z'), 0, .16],
  church: [BRICK, 'Church', path('M-.9-6H.9v2.4h2.7v1.8H.9V5.6H-.9v-7.4h-2.7v-1.8h2.7z'), 0, .16], pool: ['#2b7fa3', 'Swimming pool', path('M-6-2.4q1.5-1.6 3 0t3 0 3 0 3 0v1.7q-1.5 1.6-3 0t-3 0-3 0-3 0zM-6 1.4q1.5-1.6 3 0t3 0 3 0 3 0v1.7q-1.5 1.6-3 0t-3 0-3 0-3 0z'), 0, .16],
  hospital: ['#c8322b', 'Hospital', CROSS, .3, .45], school: ['#7d6844', 'School', path('M0-4.4L6.6-1.2 0 2-6.6-1.2zM-3.7 1.3L0 3.1l3.7-1.8v2.2Q0 6-3.7 3.5z'), .5, .9], park: ['#4c7c36', 'Park', null, .35, .35], cemetery: ['#4c7c36', 'Cemetery', null, .45, .45],
  bus: ['#f7d117', 'Bus stop', 'H', 1.1, 2], parking: ['#1d4f91', 'Parking', 'P', .9, 2],
  food: ['#c0741a', 'Groceries', BAG, 1.6, 2.4], bakery: ['#c0741a', 'Bakery', path('M-5 1.2A3 3 0 0 1-3.6-4H3.6A3 3 0 0 1 5 1.2V4.4H-5z'), 1.6, 2.4], cafe: ['#c0741a', 'Café', path('M-5.2-2.4h7.6v1h1a2.1 2.1 0 0 1 0 4.2H2.2A3.4 3.4 0 0 1-1 4.8h-1A3.3 3.3 0 0 1-5.2 1.6zM2.4-.2v1.7h.9a.85.85 0 0 0 0-1.7zM-3.3-5.6h1.1v2h-1.1zM-.7-5.6H.4v2H-.7z'), 1.6, 2.4],
  restaurant: ['#c0741a', 'Food and drink', path('M-4.6-5.4h1v3h.6v-3h1v3h.6v-3h1v3.6A1.9 1.9 0 0 1-1.8-.1V5.4h-1.6V-.1a1.9 1.9 0 0 1-1.2-1.7zM1.8-5.4c1.9.5 2.6 2.7 2.6 5.8H3.4v5H1.8z'), 1.6, 2.4],
  pharmacy: ['#c8322b', 'Pharmacy', CROSS, 1.6, 2.4], bank: ['#5b6270', 'Bank', '€', 1.8, 2.6], shop: ['#5c62a3', 'Shop', BAG, 2, 2.8],
};
export function symbol(g, kind, x, y, r) {
  const [colour, , sign] = KINDS[kind], round = kind !== 'parking'; g.beginPath(); if (round) g.arc(x, y, r, 0, 7); else g.roundRect(x - r * .92, y - r * .92, r * 1.84, r * 1.84, r * .35);
  g.fillStyle = colour; g.strokeStyle = kind === 'bus' ? '#2f7a3a' : '#fff'; g.lineWidth = r * (kind === 'bus' ? .3 : .24); g.stroke(); g.fill(); g.fillStyle = kind === 'bus' ? '#2f7a3a' : '#fff';
  if (typeof sign === 'string') { g.font = `700 ${r * 1.45}px Barlow, "DIN Alternate", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign, x, y + r * .08); } else if (sign) { g.save(); g.translate(x, y); g.scale(r / 9, r / 9); g.fill(sign); g.restore(); }
}
export function badge(kind, size = 26) { const c = document.createElement('canvas'), d = 2; c.width = c.height = size * d; c.style.width = c.style.height = `${size}px`; const g = c.getContext('2d'); if (kind === 'street' || kind === 'district' || kind === 'point') { g.scale(size * d / 26, size * d / 26); g.fillStyle = kind === 'street' ? '#1d4f91' : '#6b6259'; g.beginPath(); g.arc(13, 13, 11.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fill(new Path2D(kind === 'street' ? 'M8.6 19L11.5 7h1v2.6h1V7h1l2.9 12h-3.9v-2.6h-1V19zM12.5 11.6v2.8h1v-2.8z' : 'M13 6a5 5 0 0 1 5 5c0 3.6-5 9-5 9s-5-5.4-5-9a5 5 0 0 1 5-5zm0 3.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z'), 'evenodd'); } else symbol(g, kind, size * d / 2, size * d / 2, size * d * .42); return c; }
