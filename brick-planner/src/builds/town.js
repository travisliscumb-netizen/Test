// Town and landmarks: a windmill, a shop, a fountain, a street lamp, a
// market stall, a block of flats, a church and an amphitheatre.
//
// Like every generator, each course rests on the one below: overhangs are
// one stud, and wider spans (a stall roof, an awning) are only ever crossed
// by bricks that also reach a wall or post.

import { Shape, clampInt, ladderOf, hipRoof, gableRoof, flatRoof, disc, circleRing, ringCells, lathe } from '../geometry.js';

const pick = (v, options, fallback) => (options.some(([k]) => String(k) === String(v)) ? options.find(([k]) => String(k) === String(v))[0] : fallback);

const AWNINGS = [['stripe', 'Red'], ['body2', 'Blue'], ['body4', 'Green'], ['body3', 'Yellow']];

export const TOWN_BUILDS = [
  {
    id: 'windmill',
    name: 'Windmill',
    group: 'town',
    blurb: 'A square mill tower with a hipped cap and four big sails crossing on its front. The lower sails reach down to the ground.',
    params: [
      { key: 'height', label: 'Tower height (bricks)', type: 'int', min: 8, max: 24, default: 12 },
      { key: 'size', label: 'Tower (studs)', type: 'select', options: [[6, '6 × 6'], [8, '8 × 8']], default: 6 },
      { key: 'sails', label: 'Sails', type: 'bool', default: true },
    ],
    build(p) {
      const H = clampInt(p.height, 8, 24), S = Number(p.size) === 8 ? 8 : 6;
      const hub = H - 2;
      const half = p.sails ? Math.max(S / 2, hub + 2) : S / 2;
      const W = 2 * half, cx = half, x0 = cx - S / 2;
      const s = new Shape(W, S);
      for (let z = 0; z < H; z++) s.ring(x0, 0, S, S, 1, z, 'wall');
      for (const z of [0, 1]) { s.remove(cx - 1, 0, z); s.remove(cx, 0, z); }
      for (const z of [H - 5, H - 4]) { s.paint(x0, S / 2, z, 'glass'); s.paint(x0 + S - 1, S / 2, z, 'glass'); }
      hipRoof(s, x0, 0, S, S, H, 'roof');
      if (p.sails) {
        // Two crossing arms, 2 studs wide, stepping one stud per layer: each
        // course overlaps the one below by a stud.
        for (let d = 0; d <= hub; d++) {
          for (const z of d === 0 ? [hub] : [hub - d, hub + d]) {
            for (const x of [cx - 2 - d, cx - 1 - d, cx + d, cx + 1 + d]) s.add(x, 0, z, 'sail');
          }
        }
      }
      return s.trim();
    },
    metrics(p) {
      const H = clampInt(p.height, 8, 24), S = Number(p.size) === 8 ? 8 : 6;
      return { footprint: [p.sails ? 2 * Math.max(S / 2, H) : S, S], interior: [S - 2, S - 2] };
    },
    ladder(p) { return ladderOf(p, 'height', 8, 24); },
  },
  {
    id: 'shop',
    name: 'Corner shop',
    group: 'town',
    blurb: 'A shop with a big glass front, a striped awning over the window, flats above and a flat roof with a parapet.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 8, max: 24, default: 12 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 6, max: 12, default: 8 },
      { key: 'storeys', label: 'Storeys', type: 'int', min: 1, max: 4, default: 2 },
      { key: 'awning', label: 'Awning', type: 'select', options: AWNINGS, default: 'stripe' },
    ],
    build(p) {
      const W = clampInt(p.width, 8, 24), D = clampInt(p.depth, 6, 12), n = clampInt(p.storeys, 1, 4);
      const awning = pick(p.awning, AWNINGS, 'stripe');
      const s = new Shape(W, D + 1);
      const y0 = 1; // the awning sticks out one stud in front of the wall at y = 1
      const mid = Math.floor(W / 2) - 1;
      // Ground floor: shop window and a door.
      for (let z = 0; z < 4; z++) s.ring(0, y0, W, D, 1, z, 'wall');
      for (let z = 0; z < 3; z++) for (let x = 1; x < W - 1; x++) s.paint(x, y0, z, z === 2 ? 'trim' : 'glass');
      for (let z = 0; z < 2; z++) { s.remove(mid, y0, z); s.remove(mid + 1, y0, z); }
      // Awning: two studs deep, so every awning brick also sits on the front wall.
      for (let x = 0; x < W; x++) for (const y of [0, 1]) s.add(x, y, 3, x % 4 < 2 ? awning : 'trim');
      // Flats above: windows in pairs.
      let z = 4;
      for (let k = 1; k < n; k++) {
        for (let h = 0; h < 4; h++) s.ring(0, y0, W, D, 1, z + h, 'brick');
        for (let x = 2; x < W - 2; x += 4) for (const h of [1, 2]) { s.paint(x, y0, z + h, 'glass'); s.paint(x + 1, y0, z + h, 'glass'); }
        z += 4;
      }
      flatRoof(s, 0, y0, W, D, z, 'slab', 'trim');
      return s;
    },
    metrics(p) {
      const W = clampInt(p.width, 8, 24), D = clampInt(p.depth, 6, 12);
      return { footprint: [W, D + 1], interior: [W - 2, D - 2] };
    },
    ladder(p) { return ladderOf(p, 'width', 8, 24); },
  },
  {
    id: 'fountain',
    name: 'Fountain',
    group: 'town',
    blurb: 'A round stone basin with water, a centre column and stacked bowls, each holding a little pool.',
    params: [
      { key: 'diameter', label: 'Basin (studs)', type: 'select', options: [[8, '8 studs'], [10, '10 studs'], [12, '12 studs']], default: 10 },
      { key: 'tiers', label: 'Bowls', type: 'int', min: 1, max: 3, default: 2 },
    ],
    build(p) {
      const D = pick(p.diameter, [[8], [10], [12]], 10), T = clampInt(p.tiers, 1, 3);
      const s = new Shape(D, D);
      const c = D / 2;
      disc(s, c, c, D, 0, 'stone');
      disc(s, c, c, D - 2, 1, 'water');
      for (const z of [1, 2]) circleRing(s, c, c, D, 1, z, 'stone');
      let z = 2;
      for (let t = 0; t < T; t++) {
        for (let h = 0; h < 2; h++) s.rect(c - 1, c - 1, 2, 2, z + h, 'stone');
        z += 2;
        // A bowl: a 4 × 4 floor on the column, then square walls two studs
        // thick that widen one stud a side per layer, water in the top one.
        const b = Math.max(6, D - 4 - 2 * t);
        const prof = [4];
        for (let w = 6; w <= b; w += 2) prof.push(w);
        z = lathe(s, c, c, prof, z, 'stone', 2);
        s.rect(c - (b - 4) / 2, c - (b - 4) / 2, b - 4, b - 4, z - 1, 'water');
      }
      s.rect(c - 1, c - 1, 2, 2, z, 'water');
      return s;
    },
    metrics(p) { const D = pick(p.diameter, [[8], [10], [12]], 10); return { footprint: [D, D], interior: [0, 0] }; },
    ladder(p) { return [8, 10, 12].map((d) => ({ ...p, diameter: d })); },
  },
  {
    id: 'streetlamp',
    name: 'Street lamp',
    group: 'town',
    blurb: 'A lamp post on a 2 × 2 foot, with one or two lamps on an arm at the top. A good use for a few spare bricks.',
    params: [
      { key: 'height', label: 'Post height (bricks)', type: 'int', min: 3, max: 16, default: 7 },
      { key: 'lamps', label: 'Lamps', type: 'select', options: [[1, 'One'], [2, 'Two']], default: 2 },
    ],
    build(p) {
      const H = clampInt(p.height, 3, 16), two = Number(p.lamps) === 2;
      const s = new Shape(6, 2);
      s.rect(2, 0, 2, 2, 0, 'metal');
      for (let z = 1; z <= H; z++) s.rect(2, 0, 2, 1, z, 'iron');
      const a0 = two ? 1 : 2;
      for (let x = a0; x <= 4; x++) s.add(x, 0, H + 1, 'iron');
      for (const x of two ? [1, 4] : [4]) { s.add(x, 0, H + 2, 'light'); s.add(x, 0, H + 3, 'iron'); }
      return s;
    },
    metrics() { return { footprint: [6, 2], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'height', 3, 16); },
  },
  {
    id: 'stall',
    name: 'Market stall',
    group: 'town',
    blurb: 'A counter with posts, a back wall and a sloping striped roof. The roof bricks run front to back, so each one rests on the back wall.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 4, max: 12, default: 6 },
      { key: 'roof', label: 'Roof', type: 'select', options: [['striped', 'Red and white stripes'], ['plain', 'Plain red']], default: 'striped' },
    ],
    build(p) {
      const W = clampInt(p.width, 4, 12), striped = p.roof !== 'plain';
      const s = new Shape(W, 4);
      for (let z = 0; z < 2; z++) s.rect(0, 0, W, 2, z, 'timber');
      for (let z = 0; z < 4; z++) s.rect(0, 3, W, 1, z, 'timber');
      for (let z = 2; z < 4; z++) { s.add(0, 0, z, 'log'); s.add(W - 1, 0, z, 'log'); }
      const roofRole = (x) => (!striped || Math.floor(x / 2) % 2 === 0 ? 'roof' : 'trim');
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < 4; y++) s.add(x, y, 4, roofRole(x));
        for (let y = 1; y < 4; y++) s.add(x, y, 5, roofRole(x));
        for (let y = 2; y < 4; y++) s.add(x, y, 6, roofRole(x));
      }
      return s;
    },
    metrics(p) { return { footprint: [clampInt(p.width, 4, 12), 4], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'width', 4, 12); },
  },
  {
    id: 'flats',
    name: 'Block of flats',
    group: 'town',
    blurb: 'A tall block with rows of windows, a floor at every storey, balconies with railings on the front and a flat roof.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 8, max: 20, default: 12 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 6, max: 12, default: 8 },
      { key: 'floors', label: 'Floors', type: 'int', min: 2, max: 8, default: 4 },
      { key: 'balconies', label: 'Balconies', type: 'bool', default: true },
    ],
    build(p) {
      const W = clampInt(p.width, 8, 20), D = clampInt(p.depth, 6, 12), F = clampInt(p.floors, 2, 8);
      const s = new Shape(W, D + 1);
      const y0 = 1, mid = Math.floor(W / 2) - 1;
      let z = 0;
      for (let f = 0; f < F; f++) {
        for (let h = 0; h < 3; h++) s.ring(0, y0, W, D, 1, z + h, 'wall');
        for (let x = 2; x < W - 2; x += 3) for (const h of [1]) {
          s.paint(x, y0, z + h, 'glass'); s.paint(x, y0 + D - 1, z + h, 'glass');
        }
        if (f === 0) for (const h of [0, 1]) { s.remove(mid, y0, z + h); s.remove(mid + 1, y0, z + h); }
        z += 3;
        s.rect(0, y0, W, D, z, 'slab');
        if (p.balconies && f < F - 1) {
          // Balcony floors are two studs deep: the back stud sits on the wall.
          for (let x = 1; x < W - 1; x++) if (x % 6 !== 0) { s.add(x, 0, z, 'deck'); s.paint(x, y0, z, 'deck'); }
          for (let x = 1; x < W - 1; x++) if (x % 6 !== 0) s.add(x, 0, z + 1, 'crenel');
        }
        z += 1;
      }
      s.ring(0, y0, W, D, 1, z, 'trim');
      return s;
    },
    metrics(p) {
      const W = clampInt(p.width, 8, 20), D = clampInt(p.depth, 6, 12);
      return { footprint: [W, D + 1], interior: [W - 2, D - 2] };
    },
    ladder(p) { return ladderOf(p, 'floors', 2, 8); },
  },
  {
    id: 'church',
    name: 'Village church',
    group: 'town',
    blurb: 'A long nave with tall windows and a pitched roof, and a square bell tower with a spire at the front.',
    params: [
      { key: 'length', label: 'Nave length (studs)', type: 'int', min: 10, max: 24, default: 14 },
      { key: 'width', label: 'Nave width (studs)', type: 'select', options: [[8, '8 studs'], [10, '10 studs']], default: 8 },
      { key: 'spire', label: 'Spire', type: 'bool', default: true },
    ],
    build(p) {
      const L = clampInt(p.length, 10, 24), W = Number(p.width) === 10 ? 10 : 8;
      const T = 4, tx = W / 2 - 2, wallH = 6;
      const s = new Shape(W, T + L - 1);
      const ny = T - 1; // the nave's front wall is the tower's back wall
      for (let z = 0; z < wallH; z++) s.ring(0, ny, W, L, 1, z, 'stone');
      for (let y = ny + 2; y < ny + L - 2; y += 3) for (const z of [2, 3, 4]) { s.paint(0, y, z, 'glass'); s.paint(W - 1, y, z, 'glass'); }
      gableRoof(s, 0, ny, W, L, 1, wallH, 'roof', 'stone');
      const towerH = wallH + W / 2 + 4;
      for (let z = 0; z < towerH; z++) s.ring(tx, 0, T, T, 1, z, 'stone'); // same role as the nave, so the walls bond
      for (const z of [0, 1, 2]) { s.remove(tx + 1, 0, z); s.remove(tx + 2, 0, z); }
      for (const z of [towerH - 3, towerH - 2]) { s.paint(tx + 1, 0, z, 'glass'); s.paint(tx + 2, 0, z, 'glass'); }
      s.rect(tx, 0, T, T, towerH, 'tower');
      if (p.spire) {
        s.rect(tx, 0, T, T, towerH + 1, 'roof');
        for (let k = 2; k < 6; k++) s.rect(tx + 1, 1, 2, 2, towerH + k, 'roof');
        s.add(tx + 1, 1, towerH + 6, 'star');
      }
      return s;
    },
    metrics(p) {
      const L = clampInt(p.length, 10, 24), W = Number(p.width) === 10 ? 10 : 8;
      return { footprint: [W, L + 3], interior: [W - 2, L - 2] };
    },
    ladder(p) { return ladderOf(p, 'length', 10, 24); },
  },
  {
    id: 'amphitheatre',
    name: 'Amphitheatre',
    group: 'town',
    blurb: 'Round rows of seats on a solid bank, each row one stud further out and one brick higher, with an entrance at the front. Uses lots of bricks.',
    params: [
      { key: 'diameter', label: 'Arena (studs)', type: 'int', min: 8, max: 32, default: 14 },
      { key: 'rows', label: 'Rows of seats', type: 'int', min: 2, max: 8, default: 4 },
    ],
    build(p) {
      const A = 2 * Math.round(clampInt(p.diameter, 8, 32) / 2), R = clampInt(p.rows, 2, 8);
      const D = A + 2 * R + 2;
      const s = new Shape(D, D);
      const c = D / 2;
      // A ground course, then row k on layer k + 1: solid from the outer wall
      // in to one stud further out than the row below, so every row stands
      // on the rows under it. The ground course matches the first row, so
      // each ground brick has a brick on it (bricks are joined only that way).
      circleRing(s, c, c, D, (D - A) / 2, 0, 'stone');
      for (let k = 0; k < R; k++) {
        const inner = A + 2 * k;
        circleRing(s, c, c, D, (D - inner) / 2, k + 1, k % 2 ? 'sand' : 'stone');
      }
      // A gap through every row at the front, two studs wide.
      for (let z = 0; z <= R; z++) for (let y = 0; y < c; y++) { s.remove(c - 1, y, z); s.remove(c, y, z); }
      // Flags on top of the outer row, every few cells.
      ringCells(c, c, D).forEach(([x, y], i) => { if (i % 6 === 3 && s.has(x, y, R)) s.add(x, y, R + 1, 'stripe'); });
      return s;
    },
    metrics(p) {
      const A = 2 * Math.round(clampInt(p.diameter, 8, 32) / 2), R = clampInt(p.rows, 2, 8);
      const D = A + 2 * R + 2;
      return { footprint: [D, D], interior: [A, A] };
    },
    ladder(p) { return ladderOf(p, 'diameter', 8, 32, 2); },
  },
];
