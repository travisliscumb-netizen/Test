// Parametric build generators. Each returns a voxel Shape (layers of cells,
// each cell tagged with a role used for colouring) that the tiler turns into
// bricks. Geometry is chosen so every overhang is at most one stud, which a
// brick can always bridge from the layer below.

import { key, KEY } from './tiler.js';

export class Shape {
  constructor(width, depth) {
    this.width = width;
    this.depth = depth;
    this.layers = [];
    this.baseplate = 0; // stud size of the baseplate under the build, 0 = none
    this.trees = 0;     // trees actually planted (may be fewer than asked)
  }
  layer(z) {
    while (this.layers.length <= z) this.layers.push(new Map());
    return this.layers[z];
  }
  add(x, y, z, role) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.depth) return;
    this.layer(z).set(key(x, y), role);
  }
  remove(x, y, z) {
    if (z < this.layers.length) this.layers[z].delete(key(x, y));
  }
  has(x, y, z) {
    return z >= 0 && z < this.layers.length && this.layers[z].has(key(x, y));
  }
  rect(x0, y0, w, d, z, role) {
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) this.add(x, y, z, role);
  }
  ring(x0, y0, w, d, t, z, role) {
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) {
      if (x < x0 + t || x >= x0 + w - t || y < y0 + t || y >= y0 + d - t) this.add(x, y, z, role);
    }
  }
  get height() { return this.layers.length; }
  cellCount() { let n = 0; for (const l of this.layers) n += l.size; return n; }
  /** Footprint bounding box of occupied cells across all layers. */
  bounds() {
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
    for (const l of this.layers) for (const k of l.keys()) {
      const x = k % KEY, y = Math.floor(k / KEY);
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
    return maxX < 0 ? { x: 0, y: 0, w: 0, d: 0 } : { x: minX, y: minY, w: maxX - minX + 1, d: maxY - minY + 1 };
  }
}

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Walk a rectangle's perimeter cells in order (clockwise from top-left). */
function perimeter(x0, y0, w, d) {
  const out = [];
  for (let x = x0; x < x0 + w; x++) out.push([x, y0]);
  for (let y = y0 + 1; y < y0 + d; y++) out.push([x0 + w - 1, y]);
  for (let x = x0 + w - 2; x >= x0; x--) out.push([x, y0 + d - 1]);
  for (let y = y0 + d - 2; y > y0; y--) out.push([x0, y]);
  return out;
}

/** Crenellations along a rectangle's outer edge: 2 on, 2 off, corners always on. */
function battlements(s, x0, y0, w, d, z, role) {
  const corners = new Set([key(x0, y0), key(x0 + w - 1, y0), key(x0, y0 + d - 1), key(x0 + w - 1, y0 + d - 1)]);
  perimeter(x0, y0, w, d).forEach(([x, y], i) => {
    if (corners.has(key(x, y)) || Math.floor(i / 2) % 2 === 0) s.add(x, y, z, role);
  });
}

/** Stepped hip roof: 2-wide rings stepping in one stud per layer, capped solid. */
function hipRoof(s, x0, y0, w, d, z0, role) {
  for (let k = 0; ; k++) {
    const iw = w - 2 * k, id = d - 2 * k;
    if (iw <= 0 || id <= 0) return z0 + k;
    if (Math.min(iw, id) <= 4) { s.rect(x0 + k, y0 + k, iw, id, z0 + k, role); return z0 + k + 1; }
    s.ring(x0 + k, y0 + k, iw, id, 2, z0 + k, role);
  }
}

/** Stepped gable roof, ridge along the longer side; gable ends are wall-thick. */
function gableRoof(s, x0, y0, w, d, t, z0, roofRole, wallRole) {
  const alongX = w >= d;
  const span = alongX ? d : w;
  const run = alongX ? w : d;
  const put = (along, across, z, role) => (alongX ? s.add(x0 + along, y0 + across, z, role) : s.add(x0 + across, y0 + along, z, role));
  for (let k = 0; ; k++) {
    const lo = k, hi = span - k; // [lo, hi) across the span
    if (hi - lo <= 0) return z0 + k;
    const z = z0 + k;
    if (hi - lo <= 4) {
      for (let a = 0; a < run; a++) for (let c = lo; c < hi; c++) put(a, c, z, roofRole);
      return z + 1;
    }
    for (let a = 0; a < run; a++) for (const c of [lo, lo + 1, hi - 2, hi - 1]) put(a, c, z, roofRole);
    for (let c = lo; c < hi; c++) for (let a = 0; a < t; a++) { put(a, c, z, wallRole); put(run - 1 - a, c, z, wallRole); }
  }
}

function windowRows(H) {
  const z0 = Math.max(1, Math.round(H / 2) - 1);
  return z0 + 2 <= H - 1 ? [z0, z0 + 2] : null;
}

/** Window x-ranges (start positions, width 2) along a wall of `len` studs. */
function windowSlots(len, t) {
  const usable = len - 2 * (t + 1);
  const count = Math.floor((usable + 4) / 6);
  if (count <= 0) return [];
  const pitch = usable / count;
  const out = [];
  for (let i = 0; i < count; i++) out.push(Math.round(t + 1 + pitch * (i + 0.5) - 1));
  return out;
}

// ------------------------------------------------------------------ house, yard, trees

/** Walls, door, windows and roof of a house with its front-left corner at (ox, oy). */
function addHouse(s, p, ox, oy) {
  const w = clampInt(p.width, 4, 64), d = clampInt(p.depth, 4, 64);
  const H = clampInt(p.wallHeight, 2, 20), t = clampInt(p.thick, 1, 2);
  const base = p.floor ? 1 : 0;
  if (p.floor) s.rect(ox, oy, w, d, 0, 'floor');
  for (let z = 0; z < H; z++) s.ring(ox, oy, w, d, t, base + z, 'wall');

  const doorX = Math.floor(w / 2) - 1;
  const hasDoor = p.door && H >= 2 && w >= 2 * t + 4;
  if (hasDoor) {
    const doorH = H >= 4 ? H - 2 : H - 1;
    for (let z = 0; z < doorH; z++) for (let x = doorX; x < doorX + 2; x++) for (let y = 0; y < t; y++) s.remove(ox + x, oy + y, base + z);
  }
  const rows = p.windows ? windowRows(H) : null;
  if (rows) {
    // A window is a 2-stud gap two courses tall, cut through the wall's full thickness.
    const cut = (len, alongX, far, isFront) => {
      for (const a of windowSlots(len, t)) {
        if (isFront && hasDoor && a + 2 > doorX - 1 && a < doorX + 3) continue;
        for (let z = rows[0]; z < rows[1]; z++) for (let i = 0; i < 2; i++) for (let j = 0; j < t; j++) {
          if (alongX) s.remove(ox + a + i, oy + (far ? d - 1 - j : j), base + z);
          else s.remove(ox + (far ? w - 1 - j : j), oy + a + i, base + z);
        }
      }
    };
    cut(w, true, false, true);
    cut(w, true, true, false);
    cut(d, false, false, false);
    cut(d, false, true, false);
  }
  if (p.roof === 'hip') hipRoof(s, ox, oy, w, d, base + H, 'roof');
  else if (p.roof === 'gable') gableRoof(s, ox, oy, w, d, t, base + H, 'roof', 'wall');
}

const PLATE_SIZES = [16, 32, 48];

/**
 * Where a house sits on its baseplate: centred left to right, near the back,
 * leaving the front for the yard. Returns null for no yard, or when the house
 * is too big for the chosen plate (the caller then builds it without one).
 */
export function houseLot(p) {
  const yard = String(p.yard ?? 'none');
  if (yard === 'none') return null;
  const w = clampInt(p.width, 4, 64), d = clampInt(p.depth, 4, 64);
  const fits = (n) => n - w >= 2 && n - d >= 4;
  // "Auto" also leaves a front yard deep enough for a tree (4 studs plus a
  // stud of space each side) when trees were asked for.
  const roomy = (n) => fits(n) && (clampInt(p.trees, 0, 16) === 0 || n - d >= 2 + TREE_SIZES.small.box + 2);
  const size = yard === 'auto' ? (PLATE_SIZES.find(roomy) || PLATE_SIZES.find(fits)) : Number(yard);
  if (!size || !fits(size)) return null;
  const back = Math.min(2, size - d - 4);
  return { size, ox: Math.floor((size - w) / 2), oy: size - d - back };
}

// Trees: a 2 × 2 trunk with a stepped canopy. Every canopy course overhangs
// the course below by one stud at most, so the tiler can always anchor it.
export const TREE_SIZES = Object.freeze({
  small: { box: 4, trunk: 3, canopy: [4, 4, 2] },
  large: { box: 6, trunk: 5, canopy: [4, 6, 6, 4, 2] },
});

/** Add a tree whose canopy box has its top-left corner at (x, y). */
export function addTree(s, x, y, size = 'small') {
  const t = TREE_SIZES[size] || TREE_SIZES.small;
  const c = Math.floor(t.box / 2) - 1; // trunk offset inside the box
  for (let z = 0; z < t.trunk; z++) s.rect(x + c, y + c, 2, 2, z, 'trunk');
  t.canopy.forEach((n, k) => {
    const o = Math.floor((t.box - n) / 2);
    s.rect(x + o, y + o, n, n, t.trunk + k, 'leaves');
  });
}

/**
 * Plant up to `count` trees on an n × n lot, one stud apart, away from the
 * rectangles in `keepOut`. Positions are chosen far-from-each-other first, so
 * a few trees spread across the yard instead of bunching in a corner.
 * Returns how many were planted.
 */
function plantTrees(s, n, count, keepOut, size) {
  if (count <= 0) return 0;
  const box = TREE_SIZES[size].box;
  const clear = (x, y) => keepOut.every(([kx, ky, kw, kd]) => x + box <= kx || x >= kx + kw || y + box <= ky || y >= ky + kd);
  const spots = [];
  for (let y = 0; y + box <= n; y++) for (let x = 0; x + box <= n; x++) if (clear(x, y)) spots.push([x, y]);
  const chosen = [];
  while (chosen.length < count) {
    let best = null, bestScore = -1;
    for (const [x, y] of spots) {
      if (chosen.some(([cx, cy]) => Math.abs(cx - x) < box + 1 && Math.abs(cy - y) < box + 1)) continue;
      // Farthest from trees already planted; the first goes to the front-left.
      const score = chosen.length ? Math.min(...chosen.map(([cx, cy]) => (cx - x) ** 2 + (cy - y) ** 2)) : (n - x) + (n - y);
      if (score > bestScore) { best = [x, y]; bestScore = score; }
    }
    if (!best) break;
    chosen.push(best);
  }
  for (const [x, y] of chosen) addTree(s, x, y, size);
  return chosen.length;
}

// ------------------------------------------------------------------ builds

export const BUILDS = [
  {
    id: 'house',
    name: 'House',
    group: 'houses',
    blurb: 'Four walls, a door, windows with lintels and a stepped roof. Put it on a baseplate to add a yard with trees and a path to the door.',
    params: [
      { key: 'width', label: 'Width (studs)', type: 'int', min: 4, max: 64, default: 16 },
      { key: 'depth', label: 'Depth (studs)', type: 'int', min: 4, max: 64, default: 12 },
      { key: 'wallHeight', label: 'Wall height (bricks)', type: 'int', min: 2, max: 20, default: 6 },
      { key: 'thick', label: 'Wall thickness', type: 'select', options: [[1, '1 stud'], [2, '2 studs']], default: 1 },
      { key: 'roof', label: 'Roof', type: 'select', options: [['hip', 'Hip (stepped)'], ['gable', 'Gable (stepped)'], ['none', 'None (open top)']], default: 'gable' },
      { key: 'door', label: 'Door', type: 'bool', default: true },
      { key: 'windows', label: 'Windows', type: 'bool', default: true },
      { key: 'floor', label: 'Solid floor layer', type: 'bool', default: false },
      { key: 'yard', label: 'Yard (baseplate)', type: 'select', options: [['none', 'No yard'], ['auto', 'Smallest baseplate that fits'], ['16', '16 × 16 baseplate'], ['32', '32 × 32 baseplate'], ['48', '48 × 48 baseplate']], default: 'none' },
      { key: 'trees', label: 'Trees in the yard', type: 'int', min: 0, max: 16, default: 3 },
      { key: 'path', label: 'Path to the door', type: 'bool', default: true },
    ],
    build(p) {
      const w = clampInt(p.width, 4, 64), d = clampInt(p.depth, 4, 64);
      const lot = houseLot(p);
      if (!lot) {
        const s = new Shape(w, d);
        addHouse(s, p, 0, 0);
        return s;
      }
      const s = new Shape(lot.size, lot.size);
      s.baseplate = lot.size;
      addHouse(s, p, lot.ox, lot.oy);
      const doorX = lot.ox + Math.floor(w / 2) - 1;
      const keepOut = [[lot.ox - 1, lot.oy - 1, w + 2, d + 2]];
      if (p.path && p.door) {
        for (let y = 0; y < lot.oy; y++) for (let x = doorX; x < doorX + 2; x++) s.add(x, y, 0, 'path');
        keepOut.push([doorX - 1, 0, 4, lot.oy]);
      }
      s.trees = plantTrees(s, lot.size, clampInt(p.trees, 0, 16), keepOut, 'small');
      return s;
    },
    metrics(p) {
      const t = clampInt(p.thick, 1, 2), w = clampInt(p.width, 4, 64), d = clampInt(p.depth, 4, 64);
      const lot = houseLot(p);
      return { footprint: [w, d], interior: [w - 2 * t, d - 2 * t], lot: lot ? lot.size : 0 };
    },
    // Size ladder for "biggest that fits": scale width, keep the depth ratio.
    ladder(p) {
      const ratio = clampInt(p.depth, 4, 64) / clampInt(p.width, 4, 64);
      const out = [];
      for (let w = 4; w <= 64; w++) {
        const d = Math.max(4, Math.min(64, Math.round(w * ratio)));
        out.push({ ...p, width: w, depth: d });
      }
      return out;
    },
  },
  {
    id: 'castle',
    name: 'Castle',
    group: 'castles',
    blurb: 'A walled courtyard with four corner towers, battlements and a gatehouse opening.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 12, max: 64, default: 20 },
      { key: 'wallHeight', label: 'Wall height (bricks)', type: 'int', min: 3, max: 16, default: 5 },
      { key: 'towerExtra', label: 'Towers taller by', type: 'int', min: 1, max: 10, default: 3 },
    ],
    build(p) {
      const S = clampInt(p.size, 12, 64), H = clampInt(p.wallHeight, 3, 16), E = clampInt(p.towerExtra, 1, 10);
      const T = S >= 28 ? 6 : 4; // tower footprint
      const s = new Shape(S, S);
      for (let z = 0; z < H; z++) s.ring(0, 0, S, S, 2, z, 'stone');
      const towers = [[0, 0], [S - T, 0], [0, S - T], [S - T, S - T]];
      for (const [tx, ty] of towers) for (let z = 0; z < H + E; z++) s.ring(tx, ty, T, T, T >= 6 ? 2 : 1, z, 'tower');
      for (const [tx, ty] of towers) battlements(s, tx, ty, T, T, H + E, 'crenel');
      // Battlements on the outer row of each wall run between towers.
      const runs = [[T, 0, S - 2 * T, 1], [T, S - 1, S - 2 * T, 1], [0, T, 1, S - 2 * T], [S - 1, T, 1, S - 2 * T]];
      for (const [x0, y0, w, d] of runs) {
        const len = Math.max(w, d);
        for (let i = 0; i < len; i++) if (Math.floor(i / 2) % 2 === 0) s.add(x0 + (w > 1 ? i : 0), y0 + (d > 1 ? i : 0), H, 'crenel');
      }
      // Gate: 4 wide, leaves two courses above as the lintel.
      const gx = Math.floor(S / 2) - 2, gateH = Math.max(1, H - 2);
      for (let z = 0; z < gateH; z++) for (let x = gx; x < gx + 4; x++) for (let y = 0; y < 2; y++) s.remove(x, y, z);
      return s;
    },
    metrics(p) { const S = clampInt(p.size, 12, 64); return { footprint: [S, S], interior: [S - 4, S - 4] }; },
    ladder(p) { const out = []; for (let n = 12; n <= 64; n++) out.push({ ...p, size: n }); return out; },
  },
  {
    id: 'tower',
    name: 'Tower',
    group: 'castles',
    blurb: 'A hollow square tower with battlements, the classic way to stack a pile of one brick type high.',
    params: [
      { key: 'size', label: 'Size (studs)', type: 'int', min: 3, max: 24, default: 6 },
      { key: 'height', label: 'Height (bricks)', type: 'int', min: 2, max: 60, default: 12 },
      { key: 'thick', label: 'Wall thickness', type: 'select', options: [[1, '1 stud'], [2, '2 studs']], default: 2 },
    ],
    build(p) {
      const n = clampInt(p.size, 3, 24), H = clampInt(p.height, 2, 60), t = Math.min(clampInt(p.thick, 1, 2), Math.floor(n / 2));
      const s = new Shape(n, n);
      for (let z = 0; z < H; z++) s.ring(0, 0, n, n, t, z, 'stone');
      battlements(s, 0, 0, n, n, H, 'crenel');
      return s;
    },
    metrics(p) { const n = clampInt(p.size, 3, 24), t = clampInt(p.thick, 1, 2); return { footprint: [n, n], interior: [Math.max(0, n - 2 * t), Math.max(0, n - 2 * t)] }; },
    ladder(p) { const out = []; for (let h = 2; h <= 60; h++) out.push({ ...p, height: h }); return out; },
  },
  {
    id: 'pyramid',
    name: 'Step pyramid',
    group: 'other',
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
    ladder(p) { const out = []; for (let n = 2; n <= 48; n++) out.push({ ...p, base: n }); return out; },
  },
  {
    id: 'bridge',
    name: 'Arch bridge',
    group: 'other',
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
    ladder(p) { const out = []; for (let n = 8; n <= 64; n++) out.push({ ...p, length: n }); return out; },
  },
  {
    id: 'stairs',
    name: 'Staircase',
    group: 'other',
    blurb: 'Solid steps, one brick tall and two studs deep each. Makes a good use of a big pile of one type.',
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
    ladder(p) { const out = []; for (let n = 1; n <= 24; n++) out.push({ ...p, steps: n }); return out; },
  },
  {
    id: 'garden',
    name: 'Garden',
    group: 'yards',
    blurb: 'A baseplate planted with trees, with an optional path through the middle.',
    params: [
      { key: 'plate', label: 'Baseplate', type: 'select', options: [[16, '16 × 16'], [32, '32 × 32'], [48, '48 × 48']], default: 32 },
      { key: 'trees', label: 'Trees', type: 'int', min: 1, max: 30, default: 5 },
      { key: 'treeSize', label: 'Tree size', type: 'select', options: [['small', 'Small (4 × 4)'], ['large', 'Large (6 × 6)']], default: 'small' },
      { key: 'path', label: 'Path through the middle', type: 'bool', default: true },
    ],
    build(p) {
      const n = Number(p.plate) || 32;
      const s = new Shape(n, n);
      s.baseplate = n;
      const keepOut = [];
      if (p.path) {
        const px = Math.floor(n / 2) - 1;
        for (let y = 0; y < n; y++) for (let x = px; x < px + 2; x++) s.add(x, y, 0, 'path');
        keepOut.push([px - 1, 0, 4, n]);
      }
      s.trees = plantTrees(s, n, clampInt(p.trees, 1, 30), keepOut, p.treeSize === 'large' ? 'large' : 'small');
      return s;
    },
    metrics(p) { const n = Number(p.plate) || 32; return { footprint: [n, n], interior: [0, 0], lot: n }; },
    ladder(p) { const out = []; for (let t = 1; t <= 30; t++) out.push({ ...p, trees: t }); return out; },
  },
  {
    id: 'tree',
    name: 'Tree',
    group: 'yards',
    blurb: 'One tree: a 2 × 2 trunk with a stepped canopy. Stands on its own or on a baseplate.',
    params: [
      { key: 'treeSize', label: 'Tree size', type: 'select', options: [['small', 'Small (4 × 4, 6 high)'], ['large', 'Large (6 × 6, 10 high)']], default: 'small' },
    ],
    build(p) {
      const size = p.treeSize === 'large' ? 'large' : 'small';
      const box = TREE_SIZES[size].box;
      const s = new Shape(box, box);
      addTree(s, 0, 0, size);
      return s;
    },
    metrics(p) { const b = TREE_SIZES[p.treeSize === 'large' ? 'large' : 'small'].box; return { footprint: [b, b], interior: [0, 0] }; },
    ladder(p) { return [{ ...p, treeSize: 'small' }, { ...p, treeSize: 'large' }]; },
  },
];

export const BUILD_BY_ID = Object.fromEntries(BUILDS.map((b) => [b.id, b]));

export function defaultParams(build) {
  return Object.fromEntries(build.params.map((p) => [p.key, p.default]));
}

/** Coerce user input into a valid parameter set for a build. */
export function sanitizeParams(build, raw = {}) {
  const out = {};
  for (const p of build.params) {
    const v = raw[p.key];
    if (p.type === 'int') out[p.key] = v === undefined || v === '' ? p.default : clampInt(v, p.min, p.max);
    else if (p.type === 'bool') out[p.key] = v === undefined ? p.default : v === true || v === 'true' || v === 1;
    else if (p.type === 'select') {
      const hit = p.options.find(([val]) => String(val) === String(v));
      out[p.key] = hit ? hit[0] : p.default;
    }
  }
  return out;
}
