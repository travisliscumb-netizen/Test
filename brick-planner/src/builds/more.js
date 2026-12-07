// More designs for the existing groups: ships (vehicles), an igloo, a
// mushroom, a cactus and a volcano (nature), and sculptures: a heart, chess
// pieces, a trophy, a vase and a tent (fun).

import { Shape, clampInt, ladderOf, hash3, disc, circleRing, lathe, ringCells } from '../geometry.js';

const pickNum = (v, list, fallback) => (list.includes(Number(v)) ? Number(v) : fallback);
const CONTAINERS = ['m-red', 'm-blue', 'm-green', 'm-orange', 'm-yellow'];

/**
 * Keep only the cells of each row that can be held: a run of cells in a row
 * is cut to one stud either side of the cells with something under them,
 * and a run with nothing under it is dropped (and so is everything that
 * stood on it). rows[z] is a Set of x; returns the cleaned rows.
 */
export function holdRows(rows) {
  const out = [];
  rows.forEach((row, z) => {
    const xs = [...row].sort((a, b) => a - b);
    const kept = new Set();
    for (let i = 0; i < xs.length;) {
      let j = i;
      while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++;
      const run = xs.slice(i, j + 1);
      const held = z === 0 ? run : run.filter((x) => out[z - 1].has(x));
      if (held.length) {
        const lo = Math.min(...held) - (z === 0 ? 0 : 1), hi = Math.max(...held) + (z === 0 ? 0 : 1);
        for (const x of run) if (x >= lo && x <= hi) kept.add(x);
      }
      i = j + 1;
    }
    out.push(kept);
  });
  return out;
}

export const MORE_BUILDS = [
  // ------------------------------------------------------------ vehicles
  {
    id: 'ship',
    name: 'Big ship',
    group: 'vehicles',
    blurb: 'A long ship with a hull that widens to the deck: a container ship with a bridge at the back, or a liner with decks of cabins and two funnels.',
    params: [
      { key: 'kind', label: 'Ship', type: 'select', options: [['cargo', 'Container ship'], ['liner', 'Cruise liner']], default: 'cargo' },
      { key: 'length', label: 'Length (studs)', type: 'int', min: 16, max: 40, default: 24 },
      { key: 'width', label: 'Width (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 6 },
    ],
    build(p) {
      const L = clampInt(p.length, 16, 40), W = pickNum(p.width, [6, 8], 6);
      const s = new Shape(L, W);
      s.rect(2, 1, L - 4, W - 2, 0, 'hull');
      s.rect(1, 0, L - 2, W, 1, 'hull');
      s.rect(0, 0, L, W, 2, 'stripe');
      s.rect(0, 0, L, W, 3, 'deck');
      if (p.kind === 'liner') {
        let z = 4;
        for (const [x0, x1] of [[1, L - 1], [3, L - 4]]) {
          for (let h = 0; h < 2; h++) {
            s.ring(x0, 1, x1 - x0, W - 2, 1, z + h, 'trim');
            if (h === 1) for (let x = x0 + 1; x < x1 - 1; x += 2) { s.paint(x, 1, z + h, 'glass'); s.paint(x, W - 2, z + h, 'glass'); }
          }
          s.rect(x0, 1, x1 - x0, W - 2, z + 2, 'trim');
          z += 3;
        }
        for (const fx of [Math.floor(L / 3), Math.floor((2 * L) / 3) - 2]) for (const h of [0, 1]) s.rect(fx, W / 2 - 1, 2, 2, z + h, 'stripe');
      } else {
        // Bridge at the back, containers in front of it.
        for (let h = 4; h < 8; h++) s.ring(1, 1, 4, W - 2, 1, h, 'trim');
        for (let y = 1; y < W - 1; y++) s.paint(4, y, 7, 'glass');
        s.rect(1, 1, 4, W - 2, 8, 'trim');
        for (const h of [9, 10]) s.rect(2, W / 2 - 1, 2, 2, h, 'stripe');
        let i = 0;
        for (let x = 6; x + 4 <= L - 2; x += 4, i++) {
          const high = i % 3 === 1 ? 3 : 2;
          for (let h = 0; h < high; h++) s.rect(x, 1, 4, W - 2, 4 + h, CONTAINERS[(i + h) % CONTAINERS.length]);
        }
      }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 16, 40), pickNum(p.width, [6, 8], 6)], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 16, 40, 2); },
  },
  {
    id: 'submarine',
    name: 'Submarine',
    group: 'vehicles',
    blurb: 'A rounded yellow submarine with portholes, a conning tower, a periscope and a tail fin.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 12, max: 30, default: 18 },
    ],
    build(p) {
      const L = clampInt(p.length, 12, 30);
      const s = new Shape(L, 4);
      s.rect(2, 1, L - 4, 2, 0, 'sub');
      s.rect(1, 0, L - 2, 4, 1, 'sub');
      s.rect(0, 0, L, 4, 2, 'sub');
      s.rect(1, 0, L - 2, 4, 3, 'sub');
      s.rect(2, 1, L - 4, 2, 4, 'sub');
      for (let x = 3; x < L - 2; x += 3) { s.paint(x, 0, 2, 'glass'); s.paint(x, 3, 2, 'glass'); }
      const tx = Math.floor(L / 2) - 2;
      for (let z = 5; z < 7; z++) s.rect(tx, 1, 4, 2, z, 'sub');
      s.add(tx + 1, 1, 7, 'iron'); s.add(tx + 1, 1, 8, 'iron'); s.add(tx + 2, 1, 8, 'iron');
      // Tail fin on the hull's widest course, at the back.
      for (const z of [3, 4, 5]) { s.add(0, 1, z, 'stripe'); s.add(0, 2, z, 'stripe'); }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 12, 30), 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 12, 30); },
  },
  // ------------------------------------------------------------ nature
  {
    id: 'igloo',
    name: 'Igloo',
    group: 'nature',
    blurb: 'A snow-brick dome that closes in one stud per layer, with a doorway and an optional entrance tunnel.',
    params: [
      { key: 'diameter', label: 'Diameter (studs)', type: 'select', options: [[8, '8 studs'], [10, '10 studs'], [12, '12 studs']], default: 10 },
      { key: 'tunnel', label: 'Entrance tunnel', type: 'bool', default: true },
    ],
    build(p) {
      const D = pickNum(p.diameter, [8, 10, 12], 10), T = p.tunnel ? 2 : 0;
      const s = new Shape(D, D + T);
      const cx = D / 2, cy = T + D / 2;
      const diams = [D, D];
      for (let d = D - 2; d >= 2; d -= 2) diams.push(d);
      lathe(s, cx, cy, diams, 0, 'snow', 2);
      // Doorway through the front of the wall, two studs wide and two high.
      for (const z of [1, 2]) for (let y = T; y < cy; y++) { s.remove(cx - 1, y, z); s.remove(cx, y, z); }
      if (T) {
        for (let y = 0; y < T + 1; y++) for (const z of [0, 1]) { s.add(cx - 2, y, z, 'snow'); s.add(cx + 1, y, z, 'snow'); }
        s.rect(cx - 2, 0, 4, T + 1, 2, 'snow');
      }
      return s;
    },
    metrics(p) { const D = pickNum(p.diameter, [8, 10, 12], 10); return { footprint: [D, D + (p.tunnel ? 2 : 0)], interior: [D - 4, D - 4] }; },
    ladder(p) { return [8, 10, 12].map((d) => ({ ...p, diameter: d })); },
  },
  {
    id: 'mushroom',
    name: 'Toadstool',
    group: 'nature',
    blurb: 'A pale stem under a big red cap with white spots. The cap widens one stud per layer, then closes.',
    params: [
      { key: 'size', label: 'Size', type: 'select', options: [['small', 'Small'], ['big', 'Big']], default: 'small' },
      { key: 'spots', label: 'White spots', type: 'bool', default: true },
    ],
    build(p) {
      const big = p.size === 'big';
      const D = big ? 12 : 8, c = D / 2;
      const s = new Shape(D, D);
      const stem = big ? 4 : 2, stemH = big ? 5 : 3;
      for (let z = 0; z < stemH; z++) s.rect(c - stem / 2, c - stem / 2, stem, stem, z, 'stem');
      const cap = big ? [6, 8, 10, 12, 12, 10, 8, 4] : [4, 6, 8, 8, 6, 2];
      const top = lathe(s, c, c, cap, stemH, 'cap');
      if (p.spots) {
        // Spots only on courses held all over by the course below: on a
        // course that widens, a spot would take a stud an overhang needs.
        const held = (z) => [...s.layers[z].keys()].every((k) => s.layers[z - 1].has(k));
        for (let z = stemH + 2; z < top; z++) if (held(z)) for (const k of s.layers[z].keys()) {
          const x = k % 4096, y = Math.floor(k / 4096);
          // A spot must be on the outside and have a stud under it.
          const edge = !s.has(x, y, z + 1) || !s.has(x - 1, y, z) || !s.has(x + 1, y, z) || !s.has(x, y - 1, z) || !s.has(x, y + 1, z);
          if (edge && s.has(x, y, z - 1) && hash3(x, y, z, 5) < 0.22) s.paint(x, y, z, 'trim');
        }
      }
      return s;
    },
    metrics(p) { const D = p.size === 'big' ? 12 : 8; return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return [{ ...p, size: 'small' }, { ...p, size: 'big' }]; },
  },
  {
    id: 'cactus',
    name: 'Cactus',
    group: 'nature',
    blurb: 'A tall cactus with arms that bend up, in a terracotta pot or straight from the sand.',
    params: [
      { key: 'height', label: 'Height (bricks)', type: 'int', min: 5, max: 16, default: 9 },
      { key: 'arms', label: 'Arms', type: 'select', options: [[0, 'None'], [1, 'One'], [2, 'Two']], default: 2 },
      { key: 'pot', label: 'Pot', type: 'bool', default: true },
    ],
    build(p) {
      const H = clampInt(p.height, 5, 16), arms = pickNum(p.arms, [0, 1, 2], 2);
      const s = new Shape(8, 4);
      const z0 = p.pot ? 2 : 0;
      if (p.pot) { s.rect(2, 0, 4, 4, 0, 'pot'); s.ring(2, 0, 4, 4, 1, 1, 'pot'); s.rect(3, 1, 2, 2, 1, 'cactus'); }
      for (let z = z0; z < z0 + H; z++) s.rect(3, 1, 2, 2, z, 'cactus');
      // An arm: a 2 × 2 elbow beside the trunk (reached by a brick from the trunk), then straight up.
      const arm = (x, z, up) => { s.rect(x, 1, 2, 2, z, 'cactus'); for (let k = 1; k <= up; k++) s.rect(x, 1, 2, 2, z + k, 'cactus'); };
      const a1 = z0 + Math.max(2, Math.floor(H / 3)), up = Math.max(1, Math.floor(H / 4));
      if (arms >= 1) arm(5, a1, up);
      if (arms >= 2) arm(1, Math.min(z0 + H - 2, a1 + 2), up);
      return s;
    },
    metrics() { return { footprint: [8, 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'height', 5, 16); },
  },
  {
    id: 'volcano',
    name: 'Volcano',
    group: 'nature',
    blurb: 'A stepped rock cone round a lava pipe, closing in one stud a side per layer, with lava bubbling in the crater and streams of lava down the front. Uses lots of bricks.',
    params: [
      { key: 'size', label: 'Base (studs)', type: 'int', min: 12, max: 32, default: 16 },
      { key: 'lava', label: 'Lava streams', type: 'bool', default: true },
    ],
    build(p) {
      const D = 2 * Math.round(clampInt(p.size, 12, 32) / 2);
      const s = new Shape(D, D);
      const c = D / 2;
      // Solid courses round a 4-stud pipe: a hollow cone would overhang
      // inwards, and a round course cannot hang over a round edge. The
      // ground course is laid twice so every ground brick has one on it.
      const courses = [D];
      for (let d = D; d >= 8; d -= 2) courses.push(d);
      courses.forEach((d, z) => circleRing(s, c, c, d, (d - 4) / 2, z, 'rock'));
      const z = courses.length;
      s.rect(c - 2, c - 2, 4, 4, z - 1, 'lava');
      circleRing(s, c, c, 6, 1, z, 'rock');
      if (p.lava) {
        // Streams down the front: outer studs of each course with a stud under them.
        for (let zz = 1; zz < z; zz++) for (const [x, y] of ringCells(c, c, courses[zz])) {
          if (y < c && s.has(x, y, zz - 1) && hash3(x, 0, 0, 3) < 0.25) s.paint(x, y, zz, 'lava');
        }
      }
      return s;
    },
    metrics(p) { const D = 2 * Math.round(clampInt(p.size, 12, 32) / 2); return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'size', 12, 32, 2); },
  },
  // ------------------------------------------------------------ fun
  {
    id: 'heart',
    name: 'Heart sculpture',
    group: 'fun',
    blurb: 'A standing red heart, two studs thick, with rounded lobes and a point on a little plinth.',
    params: [
      { key: 'size', label: 'Width (studs)', type: 'select', options: [[8, '8 studs'], [12, '12 studs'], [16, '16 studs']], default: 12 },
    ],
    build(p) {
      const N = pickNum(p.size, [8, 12, 16], 12), h = N / 2;
      // A pixel heart, top row first: rounded lobes, full rows, then a taper
      // of one stud a side per row down to a 2-stud point (built bottom up,
      // that is the one-stud overhang a course may have).
      const span = (a, b) => { const r = new Set(); for (let x = a; x <= b; x++) r.add(x); return r; };
      const top = [];
      if (N >= 12) top.push(new Set([...span(2, h - 3), ...span(h + 2, N - 3)]));
      top.push(new Set([...span(1, h - 2), ...span(h + 1, N - 2)]));
      for (let k = 0; k < Math.max(1, N / 4 - 1); k++) top.push(span(0, N - 1));
      for (let w = N - 2; w >= 2; w -= 2) top.push(span((N - w) / 2, (N + w) / 2 - 1));
      const rows = holdRows(top.reverse());
      const s = new Shape(N + 2, 4);
      s.rect(h - 2, 0, 6, 4, 0, 'plinth');
      rows.forEach((row, z) => { for (const x of row) { s.add(x + 1, 1, z + 1, 'heart'); s.add(x + 1, 2, z + 1, 'heart'); } });
      return s.trim();
    },
    metrics(p) { const N = pickNum(p.size, [8, 12, 16], 12); return { footprint: [N, 4], interior: [0, 0] }; },
    ladder(p) { return [8, 12, 16].map((n) => ({ ...p, size: n })); },
  },
  {
    id: 'chess',
    name: 'Chess piece',
    group: 'fun',
    blurb: 'A giant pawn, rook, bishop, queen or king, turned like a real piece: round discs that change by one stud a side per layer.',
    params: [
      { key: 'piece', label: 'Piece', type: 'select', options: [['pawn', 'Pawn'], ['rook', 'Rook'], ['bishop', 'Bishop'], ['queen', 'Queen'], ['king', 'King']], default: 'pawn' },
      { key: 'color', label: 'Colour', type: 'select', options: [['chess-w', 'White'], ['chess-b', 'Black']], default: 'chess-w' },
    ],
    build(p) {
      const role = p.color === 'chess-b' ? 'chess-b' : 'chess-w';
      const PROFILES = {
        pawn: [8, 8, 6, 4, 4, 4, 6, 6, 4],
        rook: [8, 8, 6, 6, 6, 6, 6, 6, 8, 8],
        bishop: [8, 8, 6, 4, 4, 4, 4, 6, 6, 4, 4, 2, 2],
        queen: [8, 8, 6, 4, 4, 4, 4, 4, 6, 6, 6, 4, 6],
        king: [8, 8, 6, 4, 4, 4, 4, 4, 6, 6, 4, 4, 2],
      };
      const prof = PROFILES[p.piece] || PROFILES.pawn;
      const s = new Shape(8, 8);
      const z = lathe(s, 4, 4, prof, 0, role);
      if (p.piece === 'rook') ringCells(4, 4, 8).forEach(([x, y], i) => { if (Math.floor(i / 2) % 2 === 0) s.add(x, y, z, role); });
      if (p.piece === 'queen') ringCells(4, 4, 6).forEach(([x, y], i) => { if (i % 3 === 0) s.add(x, y, z, role); });
      if (p.piece === 'king') {
        s.rect(3, 3, 2, 1, z, role); s.rect(2, 3, 4, 1, z + 1, role); s.rect(3, 3, 2, 1, z + 2, role);
      }
      return s;
    },
    metrics() { return { footprint: [8, 8], interior: [0, 0] }; },
    ladder(p) { return [p]; },
  },
  {
    id: 'trophy',
    name: 'Trophy',
    group: 'fun',
    blurb: 'A gold cup on a stem and a black plinth, open at the top, with handles on both sides.',
    params: [
      { key: 'size', label: 'Cup (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 8 },
      { key: 'handles', label: 'Handles', type: 'bool', default: true },
    ],
    build(p) {
      const D = pickNum(p.size, [6, 8], 8);
      const W = D + 2, c = W / 2;
      const s = new Shape(W, W);
      // The plinth's ground course is laid twice so every ground brick has one on it.
      lathe(s, c, c, [D, D, D - 2], 0, 'plinth');
      let z = lathe(s, c, c, [2, 2, 2, 4, D - 2, D], 3, 'gold');
      for (let h = 0; h < 2; h++) circleRing(s, c, c, D, 1, z + h, 'gold');
      if (p.handles) {
        for (const x of [c - D / 2 - 1, c + D / 2]) for (const zz of [z - 1, z, z + 1]) { s.add(x, c - 1, zz, 'gold'); s.add(x, c, zz, 'gold'); }
      }
      z += 2;
      return s;
    },
    metrics(p) { const D = pickNum(p.size, [6, 8], 8); return { footprint: [D + 2, D + 2], interior: [D - 2, D - 2] }; },
    ladder(p) { return [{ ...p, size: 6 }, { ...p, size: 8 }]; },
  },
  {
    id: 'vase',
    name: 'Vase',
    group: 'fun',
    blurb: 'A hollow vase turned on a lathe: classic, amphora, bowl or tall, in your choice of colour.',
    params: [
      { key: 'shape', label: 'Shape', type: 'select', options: [['classic', 'Classic'], ['amphora', 'Amphora'], ['bowl', 'Bowl'], ['tall', 'Tall']], default: 'classic' },
      { key: 'color', label: 'Colour', type: 'select', options: [['body2', 'Blue'], ['body', 'Red'], ['trim', 'White'], ['body4', 'Green'], ['body3', 'Yellow']], default: 'body2' },
    ],
    build(p) {
      const PROFILES = {
        classic: [6, 8, 8, 8, 6, 4, 4, 6],
        amphora: [4, 6, 8, 8, 8, 6, 4, 4, 4, 6],
        bowl: [6, 8, 10, 10],
        tall: [6, 6, 6, 6, 6, 6, 4, 4, 6],
      };
      const prof = PROFILES[p.shape] || PROFILES.classic;
      const role = ['body2', 'body', 'trim', 'body4', 'body3'].includes(p.color) ? p.color : 'body2';
      const W = Math.max(...prof), c = W / 2;
      const s = new Shape(W, W);
      lathe(s, c, c, prof, 0, role, 2);
      return s;
    },
    metrics(p) { return { footprint: [p.shape === 'bowl' ? 10 : 8, p.shape === 'bowl' ? 10 : 8], interior: [0, 0] }; },
    ladder(p) { return [p]; },
  },
  {
    id: 'tent',
    name: 'Tent',
    group: 'fun',
    blurb: 'A steep ridge tent with sloping sides, a closed back and a door at the front end.',
    params: [
      { key: 'length', label: 'Length (studs)', type: 'int', min: 8, max: 16, default: 10 },
      { key: 'width', label: 'Width (studs)', type: 'select', options: [[6, '6 studs'], [8, '8 studs']], default: 6 },
    ],
    build(p) {
      const L = clampInt(p.length, 8, 16), W = pickNum(p.width, [6, 8], 6);
      const s = new Shape(L, W);
      // A steep A-frame: two-stud-thick sides, each step in held for two
      // layers, closing to a ridge; closed at the back, a door at the front.
      let z = 0;
      for (let k = 0; W - 2 * k >= 2; k++) {
        const lo = k, hi = W - k;
        for (let rep = 0; rep < (hi - lo > 4 ? 2 : 1); rep++, z++) {
          for (let x = 0; x < L; x++) {
            if (hi - lo <= 4) { for (let y = lo; y < hi; y++) s.add(x, y, z, 'canvas'); continue; }
            for (const y of [lo, lo + 1, hi - 2, hi - 1]) s.add(x, y, z, 'canvas');
          }
          for (let y = lo + 2; y < hi - 2; y++) { s.add(0, y, z, 'canvas'); s.add(L - 1, y, z, 'canvas'); }
        }
      }
      for (const zz of [0, 1]) { s.remove(L - 1, W / 2 - 1, zz); s.remove(L - 1, W / 2, zz); }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.length, 8, 16), pickNum(p.width, [6, 8], 6)], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'length', 8, 16); },
  },
];
