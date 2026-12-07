// Space and robots: a robot, a flying saucer, a radio telescope, a moon base
// and a moon rover.

import { Shape, clampInt, ladderOf, lathe, ringCells, scaleShape } from '../geometry.js';

const pickNum = (v, list, fallback) => (list.includes(Number(v)) ? Number(v) : fallback);

const ROBOT_COLORS = [['body2', 'Blue'], ['body', 'Red'], ['body3', 'Yellow'], ['metal', 'Grey'], ['trim', 'White']];

export const SPACE_BUILDS = [
  {
    id: 'robot',
    name: 'Robot',
    group: 'space',
    blurb: 'A chunky robot with big feet, a glowing chest light, a visor and an antenna. Arms up or down; big doubles every stud.',
    params: [
      { key: 'pose', label: 'Arms', type: 'select', options: [['up', 'Raised'], ['down', 'At its sides']], default: 'up' },
      { key: 'color', label: 'Colour', type: 'select', options: ROBOT_COLORS, default: 'body2' },
      { key: 'scale', label: 'Size', type: 'select', options: [[1, 'Small'], [2, 'Big']], default: 1 },
    ],
    build(p) {
      const body = ROBOT_COLORS.some(([k]) => k === p.color) ? p.color : 'body2';
      const up = p.pose !== 'down';
      const s = new Shape(8, 4);
      // Feet, then legs as deep as the body (x 1..2 and 5..6), so the hips
      // only span sideways between the legs.
      s.rect(0, 0, 3, 4, 0, 'metal'); s.rect(5, 0, 3, 4, 0, 'metal');
      for (let z = 1; z < 4; z++) { s.rect(1, 0, 2, 4, z, 'iron'); s.rect(5, 0, 2, 4, z, 'iron'); }
      // hips: across both legs, and one stud wider each side when the arms hang down
      if (up) s.rect(1, 0, 6, 4, 4, body); else s.rect(0, 0, 8, 4, 4, body);
      for (let z = 5; z < 8; z++) {
        s.rect(1, 0, 6, 4, z, body);
        if (!up) { s.rect(0, 1, 1, 2, z, 'metal'); s.rect(7, 1, 1, 2, z, 'metal'); }
      }
      s.paint(3, 0, 6, 'light'); s.paint(4, 0, 6, 'light');
      s.rect(0, 0, 8, 4, 8, body); // shoulders
      if (up) for (let z = 9; z < 12; z++) { s.rect(0, 1, 1, 2, z, z === 11 ? 'iron' : 'metal'); s.rect(7, 1, 1, 2, z, z === 11 ? 'iron' : 'metal'); }
      s.rect(2, 1, 4, 2, 9, 'iron'); // neck, as wide as the head so it only overhangs front and back
      for (let z = 10; z < 13; z++) s.rect(2, 0, 4, 4, z, 'metal'); // head
      for (let x = 2; x < 6; x++) s.paint(x, 0, 11, x === 2 || x === 5 ? 'metal' : 'light');
      s.add(4, 1, 13, 'iron'); s.add(4, 1, 14, 'light');
      return scaleShape(s, pickNum(p.scale, [1, 2], 1));
    },
    metrics(p) { const k = pickNum(p.scale, [1, 2], 1); return { footprint: [8 * k, 4 * k], interior: [0, 0] }; },
    ladder(p) { return [{ ...p, scale: 1 }, { ...p, scale: 2 }]; },
  },
  {
    id: 'ufo',
    name: 'Flying saucer',
    group: 'space',
    blurb: 'A saucer that widens to a rim with a ring of lights, a see-through dome on top, and landing legs or a single stand.',
    params: [
      { key: 'diameter', label: 'Saucer (studs)', type: 'select', options: [[10, '10 studs'], [14, '14 studs'], [18, '18 studs']], default: 14 },
      { key: 'legs', label: 'Landing legs', type: 'bool', default: true },
    ],
    build(p) {
      const D = pickNum(p.diameter, [10, 14, 18], 14);
      const s = new Shape(D, D);
      const c = D / 2;
      // A 2 × 2 column, then a saucer that widens one stud a side per layer
      // from a 4 × 4 (see lathe: courses that grow are laid square).
      for (let z = 0; z < 2; z++) s.rect(c - 1, c - 1, 2, 2, z, 'iron');
      const prof = [];
      for (let d = 4; d <= D; d += 2) prof.push(d);
      prof.push(D - 2);
      const z = lathe(s, c, c, prof, 2, 'metal');
      // Lights round the rim of the top course, which rests on the widest one.
      ringCells(c, c, D - 2).forEach(([x, y], i) => { if (i % 3 === 0) s.paint(x, y, z - 1, 'light'); });
      lathe(s, c, c, [D - 6, D - 6, Math.max(2, D - 8)], z, 'glass2');
      if (p.legs) {
        // Landing legs: 1 × 2 posts at the middle of each side (a growing
        // square needs its corners for itself), just outside the course
        // below the one that covers them, so they only meet the saucer there.
        const P = D - 4, lo = c - P / 2, hi = c + P / 2 - 1;
        const zTop = 2 + prof.indexOf(P);
        for (let zz = 0; zz < zTop; zz++) {
          s.rect(c - 1, lo, 2, 1, zz, 'iron'); s.rect(c - 1, hi, 2, 1, zz, 'iron');
          s.rect(lo, c - 1, 1, 2, zz, 'iron'); s.rect(hi, c - 1, 1, 2, zz, 'iron');
        }
      }
      return s.trim();
    },
    metrics(p) { const D = pickNum(p.diameter, [10, 14, 18], 14); return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return [10, 14, 18].map((d) => ({ ...p, diameter: d })); },
  },
  {
    id: 'telescope',
    name: 'Radio telescope',
    group: 'space',
    blurb: 'A big white dish on a grey tower, with a receiver in the middle. The dish widens one stud per layer.',
    params: [
      { key: 'dish', label: 'Dish (studs)', type: 'select', options: [[8, '8 studs'], [12, '12 studs'], [16, '16 studs']], default: 12 },
      { key: 'height', label: 'Tower (bricks)', type: 'int', min: 2, max: 12, default: 4 },
    ],
    build(p) {
      const D = pickNum(p.dish, [8, 12, 16], 12), H = clampInt(p.height, 2, 12);
      const s = new Shape(D, D);
      const c = D / 2;
      s.rect(c - 2, c - 2, 4, 4, 0, 'metal');
      for (let z = 1; z <= H; z++) s.rect(c - 1, c - 1, 2, 2, z, 'metal');
      const rings = [];
      for (let d = 4; d <= D; d += 2) rings.push(d);
      // Rings two studs thick, so each overlaps the smaller one below.
      const top = lathe(s, c, c, rings, H + 1, 'trim', 2);
      for (let z = H + 2; z < top + 1; z++) s.rect(c - 1, c - 1, 2, 2, z, 'iron');
      s.rect(c - 1, c - 1, 2, 2, top + 1, 'light');
      return s;
    },
    metrics(p) { const D = pickNum(p.dish, [8, 12, 16], 12); return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return [8, 12, 16].map((d) => ({ ...p, dish: d })); },
  },
  {
    id: 'moonbase',
    name: 'Moon base',
    group: 'space',
    blurb: 'Domes in a row joined by tunnels, with see-through tops and a solar panel on a mast.',
    params: [
      { key: 'domes', label: 'Domes', type: 'int', min: 1, max: 4, default: 2 },
      { key: 'size', label: 'Dome (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 8 },
      { key: 'solar', label: 'Solar panel', type: 'bool', default: true },
    ],
    build(p) {
      const n = clampInt(p.domes, 1, 4), S = pickNum(p.size, [6, 8], 8), gap = 3;
      const L = n * S + (n - 1) * gap;
      const s = new Shape(L, S);
      const cy = S / 2;
      for (let i = 0; i < n; i++) {
        const cx = i * (S + gap) + S / 2;
        // A floor disc, then 2-thick rings closing in: grey walls, glass top.
        lathe(s, cx, cy, [S, S, S], 0, 'metal', 2);
        lathe(s, cx, cy, [S - 2, S - 4, Math.max(2, S - 6)], 3, 'glass2', 2);
        if (i < n - 1) {
          // Tunnel: floor and walls running into both domes' floors.
          const x0 = cx + S / 2 - 2, x1 = cx + S / 2 + gap + 2;
          for (let x = x0; x < x1; x++) {
            for (let y = cy - 2; y < cy + 2; y++) s.add(x, y, 0, 'metal');
            for (const z of [1, 2]) { s.add(x, cy - 2, z, 'metal'); s.add(x, cy + 1, z, 'metal'); }
            for (let y = cy - 2; y < cy + 2; y++) s.add(x, y, 3, 'trim');
          }
        }
      }
      if (p.solar) {
        // A mast on the last dome's 2 × 2 top, the panel one stud wider each way.
        const cx = (n - 1) * (S + gap) + S / 2, z0 = s.height;
        for (let z = z0; z < z0 + 3; z++) s.rect(cx - 1, cy - 1, 2, 1, z, 'iron');
        s.rect(cx - 2, cy - 2, 4, 3, z0 + 3, 'solar');
      }
      return s;
    },
    metrics(p) {
      const n = clampInt(p.domes, 1, 4), S = pickNum(p.size, [6, 8], 8);
      return { footprint: [n * S + (n - 1) * 3, S], interior: [0, 0] };
    },
    ladder(p) { return ladderOf(p, 'domes', 1, 4); },
  },
  {
    id: 'rover',
    name: 'Moon rover',
    group: 'space',
    wheeled: true,
    blurb: 'A six-wheeled rover (three wheel sets) with a solar-panel roof, a camera mast and a light.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 8, max: 14, default: 10 },
      { key: 'mast', label: 'Camera mast', type: 'bool', default: true },
    ],
    build(p) {
      const L = clampInt(p.length, 8, 14), W = 6;
      const s = new Shape(L, W);
      s.rect(0, 0, L, W, 0, 'chassis');
      s.rect(1, 1, L - 2, W - 2, 1, 'metal');
      s.paint(L - 2, 2, 1, 'light'); s.paint(L - 2, 3, 1, 'light');
      s.rect(0, 0, L, W, 2, 'solar');
      if (p.mast) {
        for (const z of [3, 4]) s.rect(L - 3, 2, 2, 2, z, 'iron');
        s.rect(L - 4, 2, 4, 2, 5, 'metal');
        s.add(L - 2, 2, 6, 'light'); s.add(L - 2, 3, 6, 'light');
      }
      s.addWheel(1, 0, W);
      s.addWheel(Math.floor(L / 2) - 1, 0, W);
      s.addWheel(L - 3, 0, W);
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 8, 14), 6], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 8, 14); },
  },
];
