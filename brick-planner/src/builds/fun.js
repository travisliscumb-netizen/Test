// Fun and more: pyramids, a bridge, a staircase, a snowman, a wishing well,
// a name sign in a pixel font and flat mosaics on a baseplate.

import { Shape, clampInt, ladderOf, disc, circleRing } from '../geometry.js';

// 3 × 5 pixel font, top row first.
const FONT = {
  A: ['###', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['###', '#..', '#.#', '#.#', '###'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '###'], K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['##.', '#.#', '#.#', '#.#', '#.#'], O: ['###', '#.#', '#.#', '#.#', '###'],
  P: ['###', '#.#', '###', '#..', '#..'], Q: ['###', '#.#', '#.#', '###', '..#'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['###', '#..', '###', '..#', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'], U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'], W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '..#', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'], ' ': ['...', '...', '...', '...', '...'], '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '?': ['###', '..#', '.##', '...', '.#.'], '-': ['...', '...', '###', '...', '...'], '&': ['.#.', '#.#', '.#.', '#.#', '.##'],
  '.': ['...', '...', '...', '...', '.#.'], "'": ['.#.', '.#.', '...', '...', '...'],
};
export const SIGN_CHARS = Object.keys(FONT).join('');
export const SIGN_MAX = 12;

/** Keep only characters the pixel font can draw, upper-cased, at most SIGN_MAX long. */
export function cleanSignText(raw) {
  const t = String(raw ?? '').toUpperCase().split('').filter((ch) => FONT[ch]).join('').replace(/\s+/g, ' ').trim().slice(0, SIGN_MAX);
  return t || 'HELLO';
}

// Mosaic patterns on a unit square (u, v in -1..1, v up). Each returns a role or null.
const MOSAICS = {
  heart: (u, v) => {
    const x = u * 1.25, y = v * 1.25 + 0.25;
    return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0 ? 'm-red' : null;
  },
  star: (u, v) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 0.98;
      pts.push([r * Math.cos(a), r * Math.sin(a) - 0.05]);
    }
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > v) !== (yj > v) && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside ? 'm-yellow' : null;
  },
  smiley: (u, v) => {
    const r = Math.hypot(u, v);
    if (r > 0.95) return null;
    if (Math.hypot(u + 0.35, v - 0.3) < 0.14 || Math.hypot(u - 0.35, v - 0.3) < 0.14) return 'm-black';
    if (r > 0.45 && r < 0.65 && v < -0.15) return 'm-black';
    return 'm-yellow';
  },
  flower: (u, v) => {
    if (Math.hypot(u, v - 0.25) < 0.2) return 'm-yellow';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      if (Math.hypot(u - 0.36 * Math.cos(a), v - 0.25 - 0.36 * Math.sin(a)) < 0.2) return 'm-pink';
    }
    if (Math.abs(u) < 0.07 && v < 0 && v > -0.95) return 'm-green';
    if (Math.hypot(u - 0.25, v + 0.55) < 0.16) return 'm-green';
    return null;
  },
  rainbow: (u, v) => {
    const r = Math.hypot(u, v + 0.6);
    if (v < -0.6) return null;
    const bands = ['m-purple', 'm-blue', 'm-green', 'm-yellow', 'm-orange', 'm-red'];
    const i = Math.floor((r - 0.5) / 0.083);
    return i >= 0 && i < bands.length ? bands[i] : null;
  },
};
export const MOSAIC_NAMES = Object.keys(MOSAICS);

/**
 * A snowball as discs per layer. It never widens going up: a disc laid on a
 * smaller disc leaves diagonal edge cells that no brick can hold, so each ball
 * is flat underneath and rounded on top.
 */
function ball(s, cx, cy, sizes, z0, role) {
  sizes.forEach((d, i) => disc(s, cx, cy, d, z0 + i, role));
  return z0 + sizes.length;
}

export const FUN_BUILDS = [
  {
    id: 'pyramid',
    name: 'Step pyramid',
    group: 'fun',
    blurb: 'A ziggurat that steps in one stud per layer. Solid uses lots of bricks; hollow saves them.',
    params: [
      { key: 'base', label: 'Base (studs)', type: 'int', min: 2, max: 48, default: 12 },
      { key: 'hollow', label: 'Hollow', type: 'bool', default: true },
    ],
    build(p) {
      const n = clampInt(p.base, 2, 48);
      const s = new Shape(n, n);
      for (let k = 0; n - 2 * k > 0; k++) {
        const m = n - 2 * k;
        if (p.hollow && m > 4) s.ring(k, k, m, m, 2, k, 'sand'); else s.rect(k, k, m, m, k, 'sand');
      }
      return s;
    },
    metrics(p) { const n = clampInt(p.base, 2, 48); return { footprint: [n, n], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'base', 2, 48); },
  },
  {
    id: 'bridge',
    name: 'Arch bridge',
    group: 'fun',
    blurb: 'A corbelled arch: each course reaches one stud further over the gap until it closes, then a deck with railings.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 8, max: 64, default: 20 },
      { key: 'width', label: 'Deck width (studs)', type: 'int', min: 2, max: 16, default: 4 },
      { key: 'railings', label: 'Railings', type: 'bool', default: true },
    ],
    build(p) {
      const L = clampInt(p.length, 8, 64), W = clampInt(p.width, 2, 16);
      const pier = 2, span = L - 2 * pier;
      const closeAt = Math.ceil(span / 2);
      const s = new Shape(L, W);
      for (let z = 0; z <= closeAt; z++) {
        const lo = pier + z, hi = L - pier - z; // opening [lo, hi)
        for (let x = 0; x < L; x++) {
          if (z < closeAt && x >= lo && x < hi) continue;
          for (let y = 0; y < W; y++) s.add(x, y, z, z === closeAt ? 'deck' : 'stone');
        }
      }
      if (p.railings && W >= 2) {
        for (let x = 0; x < L; x++) if (x % 3 !== 2 || x === L - 1) { s.add(x, 0, closeAt + 1, 'crenel'); s.add(x, W - 1, closeAt + 1, 'crenel'); }
      }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 8, 64), clampInt(p.width, 2, 16)], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 8, 64); },
  },
  {
    id: 'stairs',
    name: 'Staircase',
    group: 'fun',
    blurb: 'Solid steps, one brick tall and two studs deep each. A good use for a big pile of one type.',
    params: [
      { key: 'steps', label: 'Steps', type: 'int', min: 1, max: 24, default: 6 },
      { key: 'width', label: 'Width (studs)', type: 'int', min: 1, max: 16, default: 4 },
    ],
    build(p) {
      const n = clampInt(p.steps, 1, 24), W = clampInt(p.width, 1, 16);
      const s = new Shape(2 * n, W);
      for (let z = 0; z < n; z++) s.rect(2 * z, 0, 2 * n - 2 * z, W, z, 'stone');
      return s;
    },
    metrics(p) { return { footprint: [2 * clampInt(p.steps, 1, 24), clampInt(p.width, 1, 16)], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'steps', 1, 24); },
  },
  {
    id: 'snowman',
    name: 'Snowman',
    group: 'fun',
    blurb: 'Three stacked snowballs with coal eyes and buttons, a carrot nose and a top hat.',
    params: [
      { key: 'size', label: 'Bottom ball (studs)', type: 'select', options: [[8, '8 studs'], [10, '10 studs'], [12, '12 studs']], default: 8 },
      { key: 'hat', label: 'Top hat', type: 'bool', default: true },
    ],
    build(p) {
      const D = [8, 10, 12].includes(Number(p.size)) ? Number(p.size) : 8;
      const s = new Shape(D, D);
      const c = D / 2;
      let z = ball(s, c, c, [D, D, D, D - 2], 0, 'snow');
      const zMid = z;
      z = ball(s, c, c, [D - 2, D - 2, D - 2, D - 4], z, 'snow');
      z = ball(s, c, c, [D - 4, D - 4, D - 4], z, 'snow');
      // The front faces -y (towards the viewer). Coal buttons on the middle
      // ball; eyes on the head's top course and a carrot nose below them.
      // Only cells with snow underneath are painted, so each stays held.
      const front = (zz) => {
        const cells = [...s.layers[zz].keys()].map((k) => [k % 4096, Math.floor(k / 4096)]);
        const y0 = Math.min(...cells.map(([, y]) => y));
        return cells.filter(([x, y]) => y === y0 && s.has(x, y, zz - 1)).sort((a, b) => a[0] - b[0]);
      };
      for (const zz of [zMid + 1, zMid + 2]) {
        const f = front(zz);
        if (f.length) { const [x, y] = f[Math.floor((f.length - 1) / 2)]; s.paint(x, y, zz, 'hat'); }
      }
      const eyes = front(z - 1);
      if (eyes.length >= 2) { s.paint(...eyes[0], z - 1, 'hat'); s.paint(...eyes[eyes.length - 1], z - 1, 'hat'); }
      const nose = front(z - 2);
      if (nose.length) { const [x, y] = nose[Math.floor((nose.length - 1) / 2)]; s.paint(x, y, z - 2, 'carrot'); }
      if (p.hat) {
        disc(s, c, c, D - 4, z, 'hat');
        for (let k = 1; k <= 2; k++) s.rect(c - 1, c - 1, 2, 2, z + k, 'hat');
        s.ring(c - 1, c - 1, 2, 2, 1, z + 1, 'stripe');
      }
      return s;
    },
    metrics(p) { const D = Number(p.size) || 8; return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return [8, 10, 12].map((n) => ({ ...p, size: n })); },
  },
  {
    id: 'well',
    name: 'Wishing well',
    group: 'fun',
    blurb: 'A round stone well with water inside, two posts, a beam and a little pitched roof.',
    params: [
      { key: 'diameter', label: 'Diameter (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 6 },
    ],
    build(p) {
      const D = Number(p.diameter) === 8 ? 8 : 6;
      const s = new Shape(D, D);
      const c = D / 2;
      // A solid floor holds the water bricks and the wall together.
      disc(s, c, c, D, 0, 'stone');
      disc(s, c, c, D - 2, 1, 'water');
      for (let z = 1; z < 4; z++) circleRing(s, c, c, D, 1, z, 'stone');
      const py = c - 1;
      for (let z = 4; z < 8; z++) { s.add(0, py, z, 'timber'); s.add(D - 1, py, z, 'timber'); }
      for (let x = 0; x < D; x++) s.add(x, py, 8, 'timber');
      for (let x = 0; x < D; x++) for (let y = py - 1; y <= py + 1; y++) s.add(x, y, 9, 'roof');
      for (let x = 0; x < D; x++) s.add(x, py, 10, 'roof');
      return s;
    },
    metrics(p) { const D = Number(p.diameter) === 8 ? 8 : 6; return { footprint: [D, D], interior: [D - 2, D - 2] }; },
    ladder(p) { return [{ ...p, diameter: 6 }, { ...p, diameter: 8 }]; },
  },
  {
    id: 'sign',
    name: 'Name sign',
    group: 'fun',
    blurb: `Your word in blocky letters on a standing sign. Letters, numbers, spaces and ! ? - & . ' (up to ${SIGN_MAX}).`,
    params: [
      { key: 'text', label: 'Text', type: 'text', maxLength: SIGN_MAX, default: 'HELLO' },
    ],
    build(p) {
      const text = cleanSignText(p.text);
      const L = text.length * 4 + 1; // border, 3-wide glyphs with 1-stud gaps, border
      const s = new Shape(L, 4);
      s.rect(0, 0, L, 4, 0, 'trim');
      const H = 5 + 2;
      for (let z = 1; z <= H; z++) { s.rect(0, 1, L, 2, z, 'sign'); }
      [...text].forEach((ch, i) => {
        const g = FONT[ch];
        for (let r = 0; r < 5; r++) for (let col = 0; col < 3; col++) {
          if (g[r][col] === '#') s.paint(1 + i * 4 + col, 1, 1 + 1 + (4 - r), 'letter');
        }
      });
      return s;
    },
    metrics(p) { const n = cleanSignText(p.text).length; return { footprint: [n * 4 + 1, 4], interior: [0, 0] }; },
    ladder(p) { return [p]; },
  },
  {
    id: 'mosaic',
    name: 'Mosaic',
    group: 'fun',
    blurb: 'A flat picture one brick high on a baseplate: a heart, a star, a smiley, a flower or a rainbow.',
    params: [
      { key: 'pattern', label: 'Picture', type: 'select', options: [['heart', 'Heart'], ['star', 'Star'], ['smiley', 'Smiley'], ['flower', 'Flower'], ['rainbow', 'Rainbow']], default: 'heart' },
      { key: 'plate', label: 'Baseplate', type: 'select', options: [[16, '16 × 16'], [32, '32 × 32']], default: 16 },
    ],
    build(p) {
      const n = Number(p.plate) === 32 ? 32 : 16;
      const fn = MOSAICS[p.pattern] || MOSAICS.heart;
      const s = new Shape(n, n);
      s.baseplate = n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const role = fn(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1); // v up = towards the back
        if (role) s.add(x, y, 0, role);
      }
      return s;
    },
    metrics(p) { const n = Number(p.plate) === 32 ? 32 : 16; return { footprint: [n, n], interior: [0, 0], lot: n }; },
    ladder(p) { return [{ ...p, plate: 16 }, { ...p, plate: 32 }]; },
  },
];
