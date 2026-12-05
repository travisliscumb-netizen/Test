// Layer tiler: turns a target voxel shape into a list of real bricks.
//
// A shape is a stack of layers; each layer is a set of grid cells (one stud
// square, one brick tall). For every layer the tiler finds an exact cover of
// those cells with rectangular bricks, subject to:
//
//   * inventory: never use more of a type than is available (unless buying
//     is allowed, in which case extra bricks are recorded as a shopping list);
//   * support: every brick above the ground sits on at least one stud of the
//     layer below, so the model is connected to the ground by induction;
//   * strength: prefer bricks that bridge two or more bricks below and avoid
//     joints that line up with joints below (running bond).
//
// The cover is found by depth-first search over the first uncovered cell in
// scan order. Because every earlier cell is already covered, that cell must be
// the top-left corner of whichever brick covers it, so only one anchor per
// brick type and orientation needs to be tried. Scan order alternates between
// row-major and column-major on alternate layers, which makes corners overlap
// the way a bricklayer would lay them.
//
// The search is heuristic across layers: a layer is committed before the next
// is attempted. If a later layer runs out of a type, the whole shape is retried
// with a different strategy. A reported failure therefore means "no
// arrangement was found", which is almost always a true shortage.

import { BRICKS, BRICK_BY_ID } from './bricks.js';

export const KEY = 4096;
export const key = (x, y) => y * KEY + x;
export const unkey = (k) => [k % KEY, Math.floor(k / KEY)];

const STRATEGIES = [
  { name: 'balanced', area: 3, bridge: 4, seam: 16, small: 2, plenty: 2 },
  { name: 'save-small', area: 6, bridge: 2, seam: 6, small: 8, plenty: 1 },
  { name: 'use-plenty', area: 2, bridge: 2, seam: 6, small: 1, plenty: 8 },
  { name: 'compact', area: 8, bridge: 1, seam: 0, small: 4, plenty: 0 },
];

const NODE_BUDGET_PER_LAYER = 6000;
const BUY_PENALTY = 40;

/** Orientations of a brick type as [dx, dy] footprints (dx along x). */
function orientations(brick) {
  return brick.w === brick.l ? [[brick.l, brick.w, 0]] : [[brick.l, brick.w, 0], [brick.w, brick.l, 1]];
}

const TYPES = BRICKS.map((b) => ({ brick: b, orients: orientations(b) }));

/**
 * Tile a shape.
 * @param {{layers: Map<number,string>[]}} shape
 * @param {Record<string, number>} inventory  count per brick id; missing ids are 0.
 * @param {{buy?: boolean, allowed?: string[]}} [opts]
 *   buy: allow using more than owned, recorded in `bought`.
 *   allowed: restrict to these brick ids (default: all).
 */
export function tile(shape, inventory, opts = {}) {
  let last = null;
  for (const strategy of STRATEGIES) {
    const result = tileWith(shape, inventory, opts, strategy);
    if (result.ok) return result;
    last = last && last.layer >= result.layer ? last : result;
  }
  return last;
}

function tileWith(shape, inventory, opts, w) {
  const allowed = new Set(opts.allowed || BRICKS.map((b) => b.id));
  const owned = {};
  for (const b of BRICKS) owned[b.id] = allowed.has(b.id) ? Math.max(0, Math.floor(Number(inventory[b.id]) || 0)) : 0;
  const remaining = { ...owned };
  const bought = {};
  const used = {};
  const bricks = [];
  const types = TYPES.filter((t) => allowed.has(t.brick.id));

  let below = null; // Map<cellKey, brickIndex> for the previous layer
  for (let z = 0; z < shape.layers.length; z++) {
    const cells = shape.layers[z];
    if (cells.size === 0) { below = new Map(); continue; }
    const order = [...cells.keys()].sort(z % 2 === 0
      ? (a, b) => a - b
      : (a, b) => (a % KEY) - (b % KEY) || a - b);
    const covered = new Map(); // cellKey -> index into `placed`
    const placed = [];
    let nodes = 0;
    let maxPlenty = 1;
    for (const t of types) if (Number.isFinite(remaining[t.brick.id])) maxPlenty = Math.max(maxPlenty, remaining[t.brick.id]);

    const candidatesAt = (ax, ay) => {
      const out = [];
      for (const t of types) {
        const id = t.brick.id;
        const have = remaining[id] > 0;
        if (!have && !opts.buy) continue;
        for (const [dx, dy, rot] of t.orients) {
          let fits = true, supported = z === 0;
          const belowIds = new Set();
          for (let j = 0; j < dy && fits; j++) {
            for (let i = 0; i < dx; i++) {
              const k = key(ax + i, ay + j);
              if (!cells.has(k) || covered.has(k)) { fits = false; break; }
              if (below && below.has(k)) { supported = true; belowIds.add(below.get(k)); }
            }
          }
          if (!fits || !supported) continue;
          let score = w.area * t.brick.studs;
          if (z > 0) score += w.bridge * Math.min(belowIds.size - 1, 2);
          if (below && w.seam) score -= w.seam * seamHits(ax, ay, dx, dy, cells, below);
          if (t.brick.studs === 1) score -= w.small;
          else if (t.brick.studs === 2) score -= w.small / 2;
          if (w.plenty) score += w.plenty * (Number.isFinite(remaining[id]) ? Math.max(0, remaining[id]) / maxPlenty : 1);
          if (!have) score -= BUY_PENALTY + t.brick.studs;
          out.push({ id, dx, dy, rot, score });
        }
      }
      // Stable tie-break on area then id keeps runs deterministic.
      out.sort((a, b) => b.score - a.score || (b.dx * b.dy) - (a.dx * a.dy) || (a.id < b.id ? -1 : 1));
      return out;
    };

    let cursor = 0;
    const solve = () => {
      while (cursor < order.length && covered.has(order[cursor])) cursor++;
      if (cursor >= order.length) return true;
      if (++nodes > NODE_BUDGET_PER_LAYER) return false;
      const [ax, ay] = unkey(order[cursor]);
      const savedCursor = cursor;
      for (const c of candidatesAt(ax, ay)) {
        const idx = placed.length;
        placed.push({ type: c.id, x: ax, y: ay, z, rot: c.rot, dx: c.dx, dy: c.dy });
        for (let j = 0; j < c.dy; j++) for (let i = 0; i < c.dx; i++) covered.set(key(ax + i, ay + j), idx);
        remaining[c.id]--;
        if (solve()) return true;
        remaining[c.id]++;
        for (let j = 0; j < c.dy; j++) for (let i = 0; i < c.dx; i++) covered.delete(key(ax + i, ay + j));
        placed.pop();
        cursor = savedCursor;
        if (nodes > NODE_BUDGET_PER_LAYER) return false;
      }
      return false;
    };

    if (!solve()) {
      const firstGap = order.find((k) => !covered.has(k));
      const [gx, gy] = firstGap === undefined ? [0, 0] : unkey(firstGap);
      return { ok: false, layer: z, cell: { x: gx, y: gy, z }, strategy: w.name, bricks, used, bought };
    }

    const base = bricks.length;
    below = new Map();
    for (const [k, idx] of covered) below.set(k, base + idx);
    for (const p of placed) {
      const role = cells.get(key(p.x, p.y));
      bricks.push({ type: p.type, x: p.x, y: p.y, z: p.z, rot: p.rot, dx: p.dx, dy: p.dy, role });
      used[p.type] = (used[p.type] || 0) + 1;
    }
  }

  for (const b of BRICKS) {
    const extra = (used[b.id] || 0) - owned[b.id];
    if (extra > 0) bought[b.id] = extra;
  }
  return { ok: true, layer: shape.layers.length, strategy: w.name, bricks, used, bought };
}

/** Count rows/columns where this brick's edge would sit directly on a joint below. */
function seamHits(ax, ay, dx, dy, cells, below) {
  let hits = 0;
  const edge = (inX, inY, outX, outY) => {
    const kin = key(inX, inY), kout = key(outX, outY);
    if (!cells.has(kout)) return; // shape boundary, not a joint
    const a = below.get(kin), b = below.get(kout);
    if (a !== undefined && b !== undefined && a !== b) hits++;
  };
  for (let j = 0; j < dy; j++) { edge(ax, ay + j, ax - 1, ay + j); edge(ax + dx - 1, ay + j, ax + dx, ay + j); }
  for (let i = 0; i < dx; i++) { edge(ax + i, ay, ax + i, ay - 1); edge(ax + i, ay + dy - 1, ax + i, ay + dy); }
  return hits;
}

/**
 * Independent checker: proves a tiling is an exact, supported cover that
 * respects inventory. Used by tests and as a guard before showing a plan.
 */
export function validate(shape, result, inventory, { buy = false } = {}) {
  const errors = [];
  const occ = shape.layers.map(() => new Map());
  const counts = {};
  result.bricks.forEach((b, i) => {
    const t = BRICK_BY_ID[b.type];
    if (!t) { errors.push(`brick ${i}: unknown type ${b.type}`); return; }
    const [dx, dy] = b.rot ? [t.w, t.l] : [t.l, t.w];
    if (dx !== b.dx || dy !== b.dy) errors.push(`brick ${i}: footprint mismatch`);
    counts[b.type] = (counts[b.type] || 0) + 1;
    const layer = shape.layers[b.z];
    if (!layer) { errors.push(`brick ${i}: layer ${b.z} out of range`); return; }
    for (let j = 0; j < dy; j++) for (let k = 0; k < dx; k++) {
      const c = key(b.x + k, b.y + j);
      if (!layer.has(c)) errors.push(`brick ${i}: covers (${b.x + k},${b.y + j},${b.z}) outside shape`);
      if (occ[b.z].has(c)) errors.push(`brick ${i}: overlaps brick ${occ[b.z].get(c)}`);
      occ[b.z].set(c, i);
    }
  });
  shape.layers.forEach((layer, z) => {
    for (const c of layer.keys()) if (!occ[z].has(c)) { const [x, y] = unkey(c); errors.push(`cell (${x},${y},${z}) not covered`); }
  });
  result.bricks.forEach((b, i) => {
    if (b.z === 0) return;
    let ok = false;
    for (let j = 0; j < b.dy && !ok; j++) for (let k = 0; k < b.dx && !ok; k++) if (occ[b.z - 1].has(key(b.x + k, b.y + j))) ok = true;
    if (!ok) errors.push(`brick ${i} at z=${b.z} has nothing under it`);
  });
  if (!buy) for (const [id, n] of Object.entries(counts)) {
    const have = Math.floor(Number(inventory[id]) || 0);
    if (n > have) errors.push(`uses ${n} × ${id} but only ${have} available`);
  }
  return errors;
}

/** Total stud-cells a shape needs. */
export function cellCount(shape) {
  let n = 0;
  for (const l of shape.layers) n += l.size;
  return n;
}
