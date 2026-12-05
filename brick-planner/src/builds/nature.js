// Trees, gardens and the lot planner that houses use for their yards.

import { Shape, clampInt, ladderOf, hash3, disc, circleRing } from '../geometry.js';

// Each tree: a 2 × 2 trunk and a canopy given as square sizes per layer
// (a 'cross' entry is a plus shape of that span). Every canopy layer
// overhangs the one below by one stud at most, so the tiler can anchor it.
export const TREE_SIZES = Object.freeze({
  small: { box: 4, trunk: 3, canopy: [4, 4, 2], label: 'Round (4 × 4)' },
  large: { box: 6, trunk: 5, canopy: [4, 6, 6, 4, 2], label: 'Big round (6 × 6)' },
  pine: { box: 6, trunk: 2, canopy: [4, 6, 4, 4, 2, 2, 2], label: 'Pine (6 × 6)' },
  palm: { box: 6, trunk: 6, canopy: [4, 'cross6'], label: 'Palm (6 × 6)' },
  bush: { box: 4, trunk: 0, canopy: [4, 2], label: 'Bush (4 × 4)' },
});
export const TREE_TYPES = Object.keys(TREE_SIZES);

/** Add a tree whose canopy box has its top-left corner at (x, y). */
export function addTree(s, x, y, size = 'small') {
  const t = TREE_SIZES[size] || TREE_SIZES.small;
  const c = Math.floor(t.box / 2) - 1; // trunk offset inside the box
  for (let z = 0; z < t.trunk; z++) s.rect(x + c, y + c, 2, 2, z, 'trunk');
  t.canopy.forEach((n, k) => {
    const z = t.trunk + k;
    if (n === 'cross6') {
      s.rect(x, y + c, 6, 2, z, 'leaves');
      s.rect(x + c, y, 2, 6, z, 'leaves');
      return;
    }
    const o = Math.floor((t.box - n) / 2);
    s.rect(x + o, y + o, n, n, z, 'leaves');
  });
}

const treeOptions = (types = TREE_TYPES) => types.map((t) => [t, TREE_SIZES[t].label]);

/**
 * Plant up to `count` trees on an n × n lot, one stud apart, away from the
 * rectangles in `keepOut`. Positions are chosen far-from-each-other first, so
 * a few trees spread across the yard instead of bunching in a corner.
 * `kind` 'mixed' alternates round, pine and big round. Returns how many were
 * planted and the boxes they took.
 */
export function plantTrees(s, n, count, keepOut, kind) {
  if (count <= 0) return { planted: 0, boxes: [] };
  const cycle = kind === 'mixed' ? ['small', 'pine', 'large'] : [kind in TREE_SIZES ? kind : 'small'];
  const chosen = [];
  const clear = (x, y, box) => keepOut.every(([kx, ky, kw, kd]) => x + box <= kx || x >= kx + kw || y + box <= ky || y >= ky + kd)
    && chosen.every(([cx, cy, cb]) => x + box + 1 <= cx || x >= cx + cb + 1 || y + box + 1 <= cy || y >= cy + cb + 1);
  while (chosen.length < count) {
    const type = cycle[chosen.length % cycle.length];
    const box = TREE_SIZES[type].box;
    let best = null, bestScore = -1;
    for (let y = 0; y + box <= n; y++) for (let x = 0; x + box <= n; x++) {
      if (!clear(x, y, box)) continue;
      // Farthest from trees already planted; the first goes to the front-left.
      const score = chosen.length
        ? Math.min(...chosen.map(([cx, cy, cb]) => (cx + cb / 2 - x - box / 2) ** 2 + (cy + cb / 2 - y - box / 2) ** 2))
        : (n - x) + (n - y);
      if (score > bestScore) { best = [x, y, box, type]; bestScore = score; }
    }
    if (!best) break;
    chosen.push(best);
  }
  for (const [x, y, , type] of chosen) addTree(s, x, y, type);
  return { planted: chosen.length, boxes: chosen.map(([x, y, b]) => [x - 1, y - 1, b + 2, b + 2]) };
}

/** Scatter 1 × 1 flowers on free ground cells, never touching each other. */
export function plantFlowers(s, n, count, keepOut) {
  const free = (x, y) => !s.has(x, y, 0) && keepOut.every(([kx, ky, kw, kd]) => x < kx || x >= kx + kw || y < ky || y >= ky + kd);
  const spots = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (free(x, y)) spots.push([x, y, hash3(x, y, 7)]);
  spots.sort((a, b) => a[2] - b[2]);
  let planted = 0;
  for (const [x, y] of spots) {
    if (planted >= count) break;
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) if (s.has(x + i, y + j, 0)) { near = true; break; }
    if (near) continue;
    s.add(x, y, 0, planted % 3 === 2 ? 'flower2' : 'flower');
    planted++;
  }
  return planted;
}

/** A round pond: water ringed with stones. Returns its keep-out box. */
export function addPond(s, x0, y0, D) {
  disc(s, x0 + D / 2, y0 + D / 2, D - 2, 0, 'water');
  circleRing(s, x0 + D / 2, y0 + D / 2, D, 1, 0, 'stone');
  return [x0 - 1, y0 - 1, D + 2, D + 2];
}

const PLATE_OPTIONS = [[16, '16 × 16'], [32, '32 × 32'], [48, '48 × 48']];

export const NATURE_BUILDS = [
  {
    id: 'garden',
    name: 'Garden',
    group: 'nature',
    blurb: 'A baseplate planted with trees and flowers, with an optional path and pond.',
    params: [
      { key: 'plate', label: 'Baseplate', type: 'select', options: PLATE_OPTIONS, default: 32 },
      { key: 'trees', label: 'Trees', type: 'int', min: 0, max: 30, default: 5 },
      { key: 'treeSize', label: 'Kind of tree', type: 'select', options: [...treeOptions(), ['mixed', 'Mixed (round, pine, big)']], default: 'small' },
      { key: 'flowers', label: 'Flowers', type: 'int', min: 0, max: 60, default: 8 },
      { key: 'pond', label: 'Pond', type: 'bool', default: false },
      { key: 'path', label: 'Path through the middle', type: 'bool', default: true },
    ],
    build(p) {
      const n = Number(p.plate) || 32;
      const s = new Shape(n, n);
      s.baseplate = n;
      const keepOut = [];
      const px = Math.floor(n / 2) - 1;
      if (p.path) {
        for (let y = 0; y < n; y++) for (let x = px; x < px + 2; x++) s.add(x, y, 0, 'path');
        keepOut.push([px - 1, 0, 4, n]);
      }
      if (p.pond) {
        const D = n >= 32 ? 8 : 6;
        keepOut.push(addPond(s, p.path ? px + 3 : Math.floor((n - D) / 2), Math.floor((n - D) / 2), D));
      }
      const t = plantTrees(s, n, clampInt(p.trees, 0, 30), keepOut, String(p.treeSize));
      s.trees = t.planted;
      plantFlowers(s, n, clampInt(p.flowers, 0, 60), [...keepOut, ...t.boxes]);
      return s;
    },
    metrics(p) { const n = Number(p.plate) || 32; return { footprint: [n, n], interior: [0, 0], lot: n }; },
    ladder(p) { return ladderOf(p, 'trees', 0, 30); },
  },
  {
    id: 'tree',
    name: 'Tree',
    group: 'nature',
    blurb: 'One tree on a 2 × 2 trunk: round, big round, pine, palm or a bush.',
    params: [
      { key: 'treeSize', label: 'Kind of tree', type: 'select', options: treeOptions(), default: 'small' },
    ],
    build(p) {
      const size = TREE_SIZES[p.treeSize] ? p.treeSize : 'small';
      const box = TREE_SIZES[size].box;
      const s = new Shape(box, box);
      addTree(s, 0, 0, size);
      return s;
    },
    metrics(p) { const b = (TREE_SIZES[p.treeSize] || TREE_SIZES.small).box; return { footprint: [b, b], interior: [0, 0] }; },
    ladder(p) { return ['bush', 'small', 'pine', 'large', 'palm'].map((t) => ({ ...p, treeSize: t })); },
  },
  {
    id: 'xmastree',
    name: 'Christmas tree',
    group: 'nature',
    blurb: 'A tiered fir with baubles and a star on top.',
    params: [
      { key: 'size', label: 'Widest tier (studs)', type: 'int', min: 6, max: 16, default: 10 },
      { key: 'baubles', label: 'Baubles', type: 'bool', default: true },
    ],
    build(p) {
      const S = clampInt(p.size, 6, 16) & ~1;
      const s = new Shape(S, S);
      const c = S / 2;
      s.rect(c - 1, c - 1, 2, 2, 0, 'trunk');
      // Widths change by 2 per layer (one stud each side): grow to S, then
      // tiers that shrink twice and grow once, until the top.
      const widths = [];
      for (let w = 4; w <= S; w += 2) widths.push(w);
      let w = S;
      while (w > 2) { w -= 2; widths.push(w); if (w <= 2) break; w -= 2; widths.push(w); if (w <= 2) break; w += 2; widths.push(w); }
      widths.forEach((n, i) => s.rect(c - n / 2, c - n / 2, n, n, 1 + i, 'leaves'));
      const top = 1 + widths.length;
      s.rect(c - 1, c - 1, 2, 2, top, 'star');
      if (p.baubles) {
        for (let z = 2; z < top; z++) for (const [x, y] of edgeCells(s, z)) {
          if (s.has(x, y, z - 1) && hash3(x, y, z, 3) < 0.18) s.paint(x, y, z, 'light');
        }
      }
      return s;
    },
    metrics(p) { const S = clampInt(p.size, 6, 16) & ~1; return { footprint: [S, S], interior: [0, 0] }; },
    ladder(p) { return ladderOf(p, 'size', 6, 16, 2); },
  },
];

/** Cells on the outside edge of a layer (a missing 4-neighbour). */
export function edgeCells(s, z) {
  const out = [];
  for (const k of s.layers[z].keys()) {
    const x = k % 4096, y = Math.floor(k / 4096);
    if (!s.has(x - 1, y, z) || !s.has(x + 1, y, z) || !s.has(x, y - 1, z) || !s.has(x, y + 1, z)) out.push([x, y]);
  }
  return out;
}
