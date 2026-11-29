// Synthetic test route — NOT customer data.
//
//   node --experimental-strip-types tools/make-fixture.mjs [stops=40]
//
// The real route is sealed with a key that is never in this repository, so the
// app cannot be driven in a browser without it. This builds a made-up route on
// real Barrie residential streets (from public/data/roads.json), seals it with
// a throwaway key and writes:
//
//   .fixture/route.sealed.json   the sealed fake route
//   .fixture/route.key           its key
//   .fixture/route.json          the plaintext fake route (for test assertions)
//
// tools/serve-fixture.mjs serves dist/ with this route in place of the real
// one. Everything lives in .fixture/ (git-ignored) and never reaches dist/.

import fs from 'node:fs';
import path from 'node:path';
import { seal, newKey } from '../src/core/crypto.ts';
import { sha256Hex } from '../src/core/crypto.ts';
import { dist, lineLength, pointAlong, toXY, toLngLat, round7 } from '../src/core/geo.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, '.fixture');
const N = Number(process.argv[2] ?? 40);
// Same "home" point the end-to-end suite injects as the phone's GPS position.
const HOME = [-79.67987, 44.40065];

const roads = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/roads.json'), 'utf8'));
const longest = (s) => s.lines.reduce((a, l) => (lineLength(l) > lineLength(a) ? l : a), s.lines[0]);
const candidates = roads.segments
  .filter((s) => s.plowClass === 'R' && s.name && lineLength(longest(s)) > 120)
  .map((s) => ({ s, d: dist(HOME, pointAlong(longest(s), lineLength(longest(s)) / 2)) }))
  .sort((a, b) => a.d - b.d);

/** Point `metres` to the left (+) or right (-) of the line at `along`. */
function perp(line, along, metres) {
  const L = lineLength(line);
  const [ax, ay] = toXY(pointAlong(line, Math.max(0, along - 2)));
  const [bx, by] = toXY(pointAlong(line, Math.min(L, along + 2)));
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const [px, py] = toXY(pointAlong(line, Math.min(L, Math.max(0, along))));
  return round7(toLngLat([px - ((by - ay) / len) * metres, py + ((bx - ax) / len) * metres]));
}
function rect(line, along, near, far, half) {
  const ring = [perp(line, along - half, near), perp(line, along + half, near), perp(line, along + half, far), perp(line, along - half, far)];
  ring.push(ring[0]);
  return ring;
}

const NOTES = ['', '', '', 'CARFUL - basketball net at end of drvwy', '', 'do both sides of drvwy', '', 'gate on left (blue)', '', '', 'throw snow to right only', ''];
const stops = [];
const used = new Set();
for (const { s } of candidates) {
  if (stops.length >= N) break;
  if (used.has(s.name)) continue;
  used.add(s.name);
  const line = longest(s);
  const L = lineLength(line);
  let num = 10 + (stops.length % 7) * 2;
  for (let along = 25; along < L - 20 && stops.length < N; along += 36) {
    const seq = stops.length + 1;
    const side = (seq % 2) * 2 - 1; // alternate sides of the street
    const street = s.name;
    const address = `${num} ${street.replace(/\b(\w)(\w*)/g, (_m, a, b) => a + b.toLowerCase()).replace(/\bSt\b/, 'St')}`;
    const note = NOTES[seq % NOTES.length];
    const raw = `${num} ${street}${note ? '  ' + note : ''}`;
    const curb = round7(pointAlong(line, along));
    const off = (m) => perp(line, along, side * m);
    const entrance = off(6);
    const point = off(22);
    const dwPoly = rect(line, along, side * 6, side * 18, 2.5);
    const parcel = rect(line, along, side * 5, side * 40, 9);
    stops.push({
      seq,
      raw,
      address,
      number: String(num),
      street,
      note,
      flags: { driveways: 1, drivewayStreets: [], hazards: note.includes('CARFUL') ? ['basketball net'] : [], throwRule: note.includes('throw'), conditional: false },
      addressId: 900000 + seq,
      parcelId: `FIX-${seq}`,
      roll: null,
      point,
      stopPoint: curb,
      target: entrance,
      approachRoadId: s.id,
      frontRoadId: s.id,
      plowRoute: s.plowRoute,
      plowClass: s.plowClass,
      side: side > 0 ? 'L' : 'R',
      parcel,
      driveways: [{ id: 800000 + seq, area: 60, street, roadId: s.id, entrance, curb, polygon: dwPoly, share: 1, streetConfidence: 'clear', alternatives: [] }],
      checks: {},
      verified: true,
      issues: [],
    });
    num += 2;
  }
}
if (stops.length < N) throw new Error(`only ${stops.length} fixture stops could be placed`);

const doc = {
  schema: 'astra.route/1',
  id: 'fixture-route',
  title: 'TEST ROUTE (synthetic)',
  source: { kind: 'email', from: 'fixture@example.invalid', subject: 'TEST ROUTE', sentAt: new Date(0).toISOString(), rows: stops.length, sha256: await sha256Hex(stops.map((s) => s.raw).join('\n')) },
  builtAt: new Date().toISOString(),
  datasets: { roads: 'City of Barrie road segments (public)', fixture: 'synthetic stops, not customer data' },
  stops,
};
const text = JSON.stringify(doc);
const key = newKey();
const sealed = await seal(text, key, doc.title, stops.length);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'route.json'), text);
fs.writeFileSync(path.join(OUT, 'route.key'), key + '\n', { mode: 0o600 });
fs.writeFileSync(path.join(OUT, 'route.sealed.json'), JSON.stringify(sealed));
console.log(`fixture: ${stops.length} synthetic stops on ${used.size} streets -> .fixture/ (key in .fixture/route.key)`);
