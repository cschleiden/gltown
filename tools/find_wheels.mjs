// Finds the wheels in the packed cars, so that a car that is driven can turn them, and copies how each car drives ("drive" in tools/cars.json) next to them.
// usage: node tools/find_wheels.mjs   after tools/pack_cars.mjs; changes web/cars/cars.json
import { readFileSync, writeFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const file = new URL('../web/cars/cars.json', import.meta.url), all = JSON.parse(readFileSync(file)), known = JSON.parse(readFileSync(new URL('cars.json', import.meta.url))).models;
const zip = gunzipSync(Buffer.from(JSON.parse(readFileSync(new URL('../web/cars/shapes.json', import.meta.url))), 'base64')), data = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length), round = (v) => Math.round(v * 1000) / 1000;
for (const m of all.models) {
  const [n, , at] = m.levels[0], q = new Int16Array(data, at, n * 3), points = []; for (let i = 0; i < n - 4; i++) points.push([Math.abs(q[i * 3]) / 1000, q[i * 3 + 1] / 1000, q[i * 3 + 2] / 1000]); // the last four are the floor
  const low = points.filter((p) => p[1] < .04), ends = (l, k) => [Math.min(...l.map((p) => p[k])), Math.max(...l.map((p) => p[k]))], mid = ([a, b]) => (a + b) / 2; // tyres are all that touches the ground
  const front = mid(ends(low.filter((p) => p[2] > 0), 2)), rear = mid(ends(low.filter((p) => p[2] < 0), 2)), [inside, outside] = ends(low, 0);
  // The tread: of all circles that touch the ground there, the one on which most points lie.
  const count = new Map(); for (const [x, y, z] of points) { if (x < inside || x > outside + .02 || y < .02) continue; const d = Math.min(Math.abs(z - front), Math.abs(z - rear)), r = (d * d + y * y) / 2 / y; if (d < .5 && r > .26 && r < .42) for (const k of [-1, 0, 1]) { const b = Math.round(r * 200) + k; count.set(b, (count.get(b) ?? 0) + (k ? 1 : 2)); } }
  const [bin, votes] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a)), radius = bin / 200;
  m.wheels = { front: round(front), rear: round(rear), radius: round(radius), track: round(inside + outside), inside: round(inside), outside: round(outside) }; m.drive = known.find((k) => k.id === m.id).drive;
  console.log(m.id, JSON.stringify(m.wheels), votes);
}
writeFileSync(file, JSON.stringify(all));
