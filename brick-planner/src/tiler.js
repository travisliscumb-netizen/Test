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
//     joints that line up with joints below (running bond);
//   * one colour per brick: a brick only covers cells of one role (wall,
//     roof, glass...), so the multicolour view never asks for a brick that is
//     half one colour and half another.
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

// Tried only with `bestBond`: the strategies above, then two that weigh
// running bond more heavily still.
const BOND_STRATEGIES = [
  ...STRATEGIES,
  { name: 'bond', area: 3, bridge: 4, seam: 40, small: 2, plenty: 2 },
  { name: 'bond-save-small', area: 6, bridge: 2, seam: 24, small: 8, plenty: 1 },
];

const NODE_BUDGET_PER_LAYER = 6000;
const BUY_PENALTY = 40;
const HELD_PENALTY = 60; // a ground brick nothing sits on (see `above`)
const RETILE_MAX = 4; // bricks `retileAcross` may lay over two bricks' cells

/** Orientations of a brick type as [dx, dy] footprints (dx along x). */
function orientations(brick) {
  return brick.w === brick.l ? [[brick.l, brick.w, 0]] : [[brick.l, brick.w, 0], [brick.w, brick.l, 1]];
}

const TYPES = BRICKS.map((b) => ({ brick: b, orients: orientations(b) }));

/**
 * Tile a shape.
 * @param {{layers: Map<number,string>[]}} shape
 * @param {Record<string, number>} inventory  count per brick id; missing ids are 0.
 * @param {{buy?: boolean, allowed?: string[], deadline?: number}} [opts]
 *   buy: allow using more than owned, recorded in `bought`.
 *   allowed: restrict to these brick ids (default: all).
 *   deadline: a `Date.now()` time. Past it, no further layer, strategy or
 *     repair round is started, and the best answer so far is returned (a
 *     failure marked `timedOut` if there is none). Not used with `bestBond`.
 */
export function tile(shape, inventory, opts = {}) {
  if (opts.bestBond) return tileBestBond(shape, inventory, opts);
  let last = null;
  let firstOk = null;
  for (const strategy of STRATEGIES) {
    if (late(opts)) break;
    const result = tileWith(shape, inventory, opts, strategy);
    if (result.ok) {
      // Models that must hold together on their own (vehicles, anything not on
      // a baseplate) need their bricks to form one connected piece.
      if (!opts.connected || isConnected(shape, result.bricks)) return result;
      const fixed = repairConnectivity(shape, result, inventory, opts);
      if (isConnected(shape, fixed.bricks)) return fixed;
      firstOk = firstOk || { ...fixed, disconnected: true };
      continue;
    }
    last = last && last.layer >= result.layer ? last : result;
  }
  // Still in pieces: the usual cause is a ground brick that nothing sits on
  // (the edge of a step or a rim). Try again with every ground brick made to
  // reach the layer above. Only shapes that came apart pay for this.
  if (firstOk && !shape.baseplate) {
    for (const strategy of STRATEGIES) {
      if (late(opts)) break;
      const result = tileWith(shape, inventory, opts, { ...strategy, heldGround: true });
      if (!result.ok) continue;
      if (isConnected(shape, result.bricks)) return result;
      const fixed = repairConnectivity(shape, result, inventory, opts);
      if (isConnected(shape, fixed.bricks)) return fixed;
    }
  }
  return firstOk || last || { ok: false, layer: 0, timedOut: true, bricks: [], used: {}, bought: {} };
}

/** Whether `opts.deadline` has passed. */
const late = (opts) => opts.deadline !== undefined && Date.now() > opts.deadline;

/**
 * `bestBond`: every strategy is tried, with and without held ground. Of the
 * arrangements that are exact (and, with `connected`, hold together as one
 * piece), the two with the fewest stacked joints are improved by
 * `improveBond`, and the better of those wins (ties: fewer bricks, then the
 * first tried). Much slower than `tile`, which returns the first arrangement
 * that works: for designs planned once and frozen. Falls back to `tile`'s
 * answer when no strategy gives an arrangement that qualifies.
 */
function tileBestBond(shape, inventory, opts) {
  const plain = { ...opts, bestBond: false };
  const found = [];
  const seen = new Set();
  const consider = (r) => {
    if (!r.ok || (!opts.buy && Object.keys(r.bought).length) || (opts.connected && !isConnected(shape, r.bricks))) return;
    const sig = r.bricks.map((b) => `${b.x},${b.y},${b.z},${b.dx},${b.dy}`).join(';');
    if (seen.has(sig)) return;
    seen.add(sig);
    found.push({ r, stacked: stackedJoints(shape, r.bricks).stacked });
  };
  for (const strategy of BOND_STRATEGIES) {
    const r = tileWith(shape, inventory, plain, strategy);
    if (!r.ok) continue;
    consider(r);
    if (opts.connected && !isConnected(shape, r.bricks)) consider(repairConnectivity(shape, r, inventory, plain));
  }
  // Held ground (every ground brick reaches the layer above) is often what
  // lets the better-bonded arrangements hold together, so try it too.
  if (opts.connected && !shape.baseplate) {
    for (const strategy of BOND_STRATEGIES) {
      const r = tileWith(shape, inventory, plain, { ...strategy, heldGround: true });
      if (!r.ok) continue;
      consider(r);
      if (!isConnected(shape, r.bricks)) consider(repairConnectivity(shape, r, inventory, plain));
    }
  }
  if (!found.length) return tile(shape, inventory, plain);
  // The local search is the slow part: run it on the two best starts.
  const better = (a, b) => a.stacked - b.stacked || a.r.bricks.length - b.r.bricks.length;
  found.sort(better);
  const polished = found.slice(0, 2).map(({ r }) => {
    const p = improveBond(shape, r, inventory, opts);
    return { r: p, stacked: stackedJoints(shape, p.bricks).stacked };
  });
  return polished.sort(better)[0].r;
}

/**
 * Local search for running bond on a finished arrangement. For each brick
 * on a stacked joint, the cells of that brick and one or two same-colour
 * neighbours in its layer are tiled again from the same pile (the bricks
 * taken out go back in). A new arrangement is kept only if it leaves fewer
 * stacked joints, every new brick rests on a stud below, it grips and
 * overhangs no worse than the bricks it replaces (and never breaks the batch
 * rules: 6+ studs on one stud, 3+ studs out on under 4), and the model still
 * holds together. Each change lowers the count, so it ends. Pinned bricks
 * stay put. Cells, colours and the shape are unchanged.
 */
export function improveBond(shape, result, inventory, opts = {}) {
  const slot = slotFn(opts);
  const owned = ownedSlots(shape, inventory, opts);
  const used = { ...result.used };
  const free = (sk) => (opts.buy ? Infinity : owned[sk] - (used[sk] || 0));
  let bricks = result.bricks.map((b) => ({ ...b }));
  const allowed = new Set(opts.allowed || BRICKS.map((b) => b.id));
  const kinds = TYPES.filter((t) => allowed.has(t.brick.id))
    .flatMap((t) => t.orients.map(([dx, dy, rot]) => ({ id: t.brick.id, dx, dy, rot })));
  const L = shape.layers.length;
  const at = shape.layers.map(() => new Map());
  const cellsOf = (b) => { const out = []; for (let j = 0; j < b.dy; j++) for (let i = 0; i < b.dx; i++) out.push(key(b.x + i, b.y + j)); return out; };
  bricks.forEach((b, i) => { for (const c of cellsOf(b)) at[b.z].set(c, i); });
  const role = (z, c) => shape.layers[z].get(c);
  const NB = [1, -1, KEY, -KEY];
  const stackedEdge = (z, c, n) => {
    if (z < 1 || z >= L) return false;
    const a = at[z].get(c), b = at[z].get(n);
    if (a === undefined || b === undefined || a === b) return false;
    if (role(z, c) !== role(z, n) || role(z - 1, c) === undefined || role(z - 1, c) !== role(z - 1, n)) return false;
    const p = at[z - 1].get(c), q = at[z - 1].get(n);
    return p !== undefined && q !== undefined && p !== q;
  };
  // Stacked joints that can change when the bricks on `cells` (layer z)
  // change: joints in layer z touching them, and joints in z + 1 over them.
  const localStacked = (z, cells) => {
    let n = 0;
    const seen = new Set();
    for (let zz = z; zz <= z + 1; zz++) for (const c of cells) for (let q = 0; q < 4; q++) {
      const o = c + NB[q];
      // An edge is its lower cell and its direction (x or y), in a layer.
      const e = ((zz * 2 + (q >> 1)) * KEY * KEY) + Math.min(c, o);
      if (seen.has(e)) continue;
      seen.add(e);
      if (stackedEdge(zz, c, o)) n++;
    }
    return n;
  };
  const onStacked = (b) => {
    for (const c of cellsOf(b)) for (const d of NB) if (stackedEdge(b.z, c, c + d) || stackedEdge(b.z + 1, c, c + d)) return true;
    return false;
  };
  // Grip and overhang of a brick at layer z, from the cells under it (as the
  // tiler and the batch QA measure them).
  const grip = (z, x, y, dx, dy) => {
    if (z === 0) return { ok: true, risk: 0 };
    let under = 0, lo = Infinity, hi = -1;
    for (let j = 0; j < dy; j++) for (let i = 0; i < dx; i++) {
      if (shape.layers[z - 1].has(key(x + i, y + j))) {
        under++;
        const a = dx >= dy ? i : j;
        if (a < lo) lo = a; if (a > hi) hi = a;
      }
    }
    if (!under) return { ok: false };
    const studs = dx * dy, over = Math.max(lo, Math.max(dx, dy) - 1 - hi);
    if (under === 1 && studs >= 6) return { ok: false };
    if (over >= 3 && under < 4) return { ok: false };
    const risk = (over >= 2 ? (over - 1) * (over - 1) : 0) + (under === 1 && studs >= 4 ? 4 : 0);
    return { ok: true, risk };
  };

  // Every way to cover `cells` (one colour) exactly with at most `maxN`
  // bricks the pile still has, given the bricks `freed` back to it.
  const covers = (z, cells, r, freed, maxN, cap) => {
    const want = new Set(cells);
    const order = [...cells].sort((a, b) => a - b);
    let w = 0, h = 0;
    { const xs = order.map((c) => c % KEY), ys = order.map((c) => Math.floor(c / KEY));
      w = Math.max(...xs) - Math.min(...xs) + 1; h = Math.max(...ys) - Math.min(...ys) + 1; }
    // Only sizes that fit the window and that the pile (with the bricks
    // taken out) still has.
    const fit = kinds.filter((k) => k.dx <= w && k.dy <= h && k.dx * k.dy <= cells.length)
      .map((k) => ({ ...k, sk: slot(k.id, r) }))
      .filter((k) => free(k.sk) + (freed[k.sk] || 0) > 0);
    const out = [], cur = [], taken = new Set(), spent = {};
    let from = 0;
    const go = () => {
      if (out.length >= cap) return;
      const saved = from;
      while (from < order.length && taken.has(order[from])) from++;
      if (from >= order.length) { out.push(cur.slice()); from = saved; return; }
      if (cur.length >= maxN) { from = saved; return; }
      const [x, y] = unkey(order[from]);
      for (const k of fit) {
        const sk = k.sk;
        if ((spent[sk] || 0) + 1 > free(sk) + (freed[sk] || 0)) continue;
        let fits = true;
        for (let j = 0; j < k.dy && fits; j++) for (let i = 0; i < k.dx; i++) {
          const c = key(x + i, y + j);
          if (!want.has(c) || taken.has(c)) { fits = false; break; }
        }
        if (!fits) continue;
        const g = grip(z, x, y, k.dx, k.dy);
        if (!g.ok) continue;
        const b = { type: k.id, x, y, z, rot: k.rot, dx: k.dx, dy: k.dy, role: r, risk: g.risk };
        const bc = cellsOf(b);
        for (const c of bc) taken.add(c);
        spent[sk] = (spent[sk] || 0) + 1;
        cur.push(b);
        go();
        cur.pop();
        spent[sk]--;
        for (const c of bc) taken.delete(c);
      }
      from = saved;
    };
    go();
    return out;
  };

  const tryWindow = (ids, cap = 400) => {
    const old = ids.map((i) => bricks[i]);
    const z = old[0].z, r = old[0].role;
    const cells = old.flatMap(cellsOf);
    const freed = {};
    let oldRisk = 0;
    for (const b of old) { const sk = slot(b.type, r); freed[sk] = (freed[sk] || 0) + 1; oldRisk += grip(z, b.x, b.y, b.dx, b.dy).risk || 0; }
    const before = localStacked(z, cells);
    if (!before) return false;
    const sig = (bs) => bs.map((b) => `${b.x},${b.y},${b.dx},${b.dy}`).sort().join('|');
    const oldSig = sig(old);
    let best = null;
    for (const cand of covers(z, cells, r, freed, ids.length + 1, cap)) {
      if (sig(cand) === oldSig) continue;
      if (cand.reduce((s, b) => s + b.risk, 0) > oldRisk) continue;
      // Lay the candidate in place, measure, put the old bricks back.
      cand.forEach((b, k) => { for (const c of cellsOf(b)) at[z].set(c, -1 - k); });
      const after = localStacked(z, cells);
      old.forEach((b, k) => { for (const c of cellsOf(b)) at[z].set(c, ids[k]); });
      if (after < before && (!best || after < best.after || (after === best.after && cand.length < best.cand.length))) best = { cand, after };
    }
    if (!best) return false;
    // Apply, then make sure the model still holds together.
    const next = bricks.slice();
    ids.forEach((i) => { next[i] = null; });
    const fresh = best.cand.map(({ risk, ...b }) => b);
    const trial = next.filter(Boolean).concat(fresh);
    if (opts.connected && !isConnected(shape, trial)) return false;
    for (const b of old) used[slot(b.type, r)]--;
    for (const b of fresh) used[slot(b.type, r)] = (used[slot(b.type, r)] || 0) + 1;
    // Keep indices: new bricks take the old slots first, extras go on the end.
    const slots = ids.slice();
    fresh.forEach((b) => {
      const i = slots.length ? slots.shift() : bricks.length;
      bricks[i] = b;
      for (const c of cellsOf(b)) at[z].set(c, i);
    });
    for (const i of slots) bricks[i] = null;
    return true;
  };

  let quads = cellCount(shape) <= 400 ? 150 : 0;
  for (let round = 0; round < 40; round++) {
    let changed = false;
    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (!b || b.pinned || !onStacked(b)) continue;
      const near = (set) => {
        const out = new Set();
        for (const id of set) for (const c of cellsOf(bricks[id])) for (const d of NB) {
          const o = at[b.z].get(c + d);
          if (o !== undefined && o >= 0 && !set.includes(o) && bricks[o] && !bricks[o].pinned && bricks[o].role === b.role) out.add(o);
        }
        return [...out];
      };
      let done = false;
      for (const j of near([i])) { if (tryWindow([i, j])) { done = true; break; } }
      if (!done) {
        outer: for (const j of near([i])) for (const k of near([i, j])) { if (tryWindow([i, j, k])) { done = true; break outer; } }
      }
      // Four-brick windows find more, at many times the cost: only for small
      // shapes, and on a fixed budget.
      if (!done && quads > 0) {
        outer4: for (const j of near([i])) for (const k of near([i, j])) for (const l of near([i, j, k])) {
          if (--quads < 0) break outer4;
          if (tryWindow([i, j, k, l], 60)) { done = true; break outer4; }
        }
      }
      if (done) changed = true;
    }
    if (!changed) break;
  }
  bricks = bricks.filter(Boolean).sort((a, b) => a.z - b.z);
  return { ...result, bricks, used };
}

/**
 * Running bond, measured: a joint is a boundary between two bricks of one
 * layer where both cells have one role (colour), and both cells under it
 * have one role too (where colours meet, a joint is forced in every course,
 * so those are left out). It is stacked when the two cells under it belong
 * to two different bricks: a straight seam two courses tall.
 * @returns {{joints: number, stacked: number}}
 */
export function stackedJoints(shape, bricks) {
  const at = shape.layers.map(() => new Map());
  bricks.forEach((b, i) => { for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) at[b.z].set(key(b.x + k, b.y + j), i); });
  const role = (z, c) => shape.layers[z].get(c);
  let joints = 0, stacked = 0;
  for (let z = 1; z < shape.layers.length; z++) {
    for (const [c, id] of at[z]) {
      for (const n of [c + 1, c + KEY]) {
        if (!at[z].has(n) || at[z].get(n) === id) continue;
        if (role(z, c) !== role(z, n) || role(z - 1, c) === undefined || role(z - 1, c) !== role(z - 1, n)) continue;
        joints++;
        const a = at[z - 1].get(c), b = at[z - 1].get(n);
        if (a !== undefined && b !== undefined && a !== b) stacked++;
      }
    }
  }
  return { joints, stacked };
}

/**
 * Where a brick's count is kept: by size, or with `byColor`, by colour and
 * size ("Red|2x4"), where a shape's roles are the colours themselves. Then a
 * brick is only ever taken from the pile of its own colour.
 */
const slotFn = (opts) => (opts.byColor ? (id, role) => `${role}|${id}` : (id) => id);

/** Owned count for every slot the shape could use. */
function ownedSlots(shape, inventory, opts) {
  const allowed = new Set(opts.allowed || BRICKS.map((b) => b.id));
  const slot = slotFn(opts);
  const owned = {};
  const roles = opts.byColor ? new Set(shape.layers.flatMap((l) => [...l.values()])) : [null];
  for (const r of roles) for (const b of BRICKS) {
    const k = slot(b.id, r);
    owned[k] = allowed.has(b.id) ? Math.max(0, Math.floor(Number(inventory[k]) || 0)) : 0;
  }
  return owned;
}

function tileWith(shape, inventory, opts, w) {
  const allowed = new Set(opts.allowed || BRICKS.map((b) => b.id));
  const slot = slotFn(opts);
  const owned = ownedSlots(shape, inventory, opts);
  const remaining = { ...owned };
  // Pinned bricks are set aside before any layer is laid, so a lower layer
  // can't use up the one long brick a span higher up needs.
  for (const p of opts.pins || []) {
    const t = typeFor(p.dx, p.dy), layer = shape.layers[p.z];
    const role = layer && layer.get(key(p.x, p.y));
    if (t && role !== undefined) remaining[slot(t.type, role)]--;
  }
  const bought = {};
  const used = {};
  const bricks = [];
  const types = TYPES.filter((t) => allowed.has(t.brick.id));

  let below = null; // Map<cellKey, brickIndex> for the previous layer
  for (let z = 0; z < shape.layers.length; z++) {
    if (late(opts)) return { ok: false, layer: z, timedOut: true, strategy: w.name, bricks, used, bought };
    const cells = shape.layers[z];
    if (cells.size === 0) { below = new Map(); continue; }
    const order = [...cells.keys()].sort(z % 2 === 0
      ? (a, b) => a - b
      : (a, b) => (a % KEY) - (b % KEY) || a - b);
    // Ground bricks of a free-standing model are joined to the rest only by
    // the bricks laid on them, so prefer ground bricks that reach a cell of
    // the layer above: a brick that nothing will sit on (an exposed step or
    // rim) would be a loose piece.
    const above = z === 0 && opts.connected && !shape.baseplate && shape.layers[1] && shape.layers[1].size ? shape.layers[1] : null;
    const covered = new Map(); // cellKey -> index into `placed`
    const placed = [];
    let nodes = 0;
    let maxPlenty = 1;
    for (const k of Object.keys(remaining)) if (Number.isFinite(remaining[k])) maxPlenty = Math.max(maxPlenty, remaining[k]);
    // Bricks fixed in place by the design on this layer (a lintel that must
    // span a door in one piece), laid before the search.
    const pinned = (opts.pins || []).filter((p) => p.z === z);

    const candidatesAt = (ax, ay) => {
      const out = [];
      const role0 = cells.get(key(ax, ay));
      for (const t of types) {
        const id = t.brick.id, sk = slot(id, role0);
        const have = remaining[sk] > 0;
        if (!have && !opts.buy) continue;
        for (const [dx, dy, rot] of t.orients) {
          let fits = true, supported = z === 0;
          const role = cells.get(key(ax, ay));
          const belowIds = new Set();
          let held = false;
          // Held studs along the brick's length: the first and last tell how
          // far it sticks out past what holds it.
          let lo = Infinity, hi = -1, nHeld = 0;
          for (let j = 0; j < dy && fits; j++) {
            for (let i = 0; i < dx; i++) {
              const k = key(ax + i, ay + j);
              if (cells.get(k) !== role || covered.has(k)) { fits = false; break; }
              if (below && below.has(k)) {
                supported = true; belowIds.add(below.get(k)); nHeld++;
                const a = dx >= dy ? i : j;
                if (a < lo) lo = a; if (a > hi) hi = a;
              }
              if (above && above.has(k)) held = true;
            }
          }
          if (!fits || !supported) continue;
          if (above && !held && w.heldGround) continue;
          let score = w.area * t.brick.studs;
          if (above && !held) score -= HELD_PENALTY;
          if (z > 0) score += w.bridge * Math.min(belowIds.size - 1, 2);
          if (opts.overhang && z > 0 && hi >= 0) {
            // Batch designs: a brick reaching 2+ studs past its last support
            // is weak; prefer one that spans to the next support instead.
            const over = Math.max(lo, Math.max(dx, dy) - 1 - hi);
            if (over >= 2) score -= opts.overhang * (over - 1) * (over - 1);
            // The batch QA rules, as strong preferences: no brick of 4+
            // studs on a single stud, no 3+ stud overhang on under 4 studs.
            if (nHeld === 1 && dx * dy >= 6) continue;
            if (over >= 3 && nHeld < 4) continue;
            if (nHeld === 1 && dx * dy >= 4) score -= opts.overhang * 4;
          }
          if (below && w.seam) score -= w.seam * seamHits(ax, ay, dx, dy, cells, below);
          if (t.brick.studs === 1) score -= w.small;
          else if (t.brick.studs === 2) score -= w.small / 2;
          if (w.plenty) score += w.plenty * (Number.isFinite(remaining[sk]) ? Math.max(0, remaining[sk]) / maxPlenty : 1);
          if (!have) score -= BUY_PENALTY + t.brick.studs;
          out.push({ id, sk, dx, dy, rot, score });
        }
      }
      // Stable tie-break on area then id keeps runs deterministic.
      out.sort((a, b) => b.score - a.score || (b.dx * b.dy) - (a.dx * a.dy) || (a.id < b.id ? -1 : 1));
      return out;
    };

    // Forward check: after placing a brick, every uncovered neighbour that has
    // nothing underneath must still be coverable by some brick that reaches a
    // supported cell. Overhangs are where the search dead-ends, and catching
    // them at once instead of many cells later keeps the search small.
    // `holds` is the set a brick must reach: the layer below, or on the
    // ground in held-ground mode, the layer above.
    const holds = z === 0 ? (w.heldGround ? above : null) : below;
    const coverable = (cx, cy) => {
      const role = cells.get(key(cx, cy));
      for (const t of types) {
        if (remaining[slot(t.brick.id, role)] <= 0 && !opts.buy) continue;
        for (const [dx, dy] of t.orients) {
          for (let oy = 0; oy < dy; oy++) for (let ox = 0; ox < dx; ox++) {
            const ax = cx - ox, ay = cy - oy;
            let fits = true, sup = false;
            for (let j = 0; j < dy && fits; j++) for (let i = 0; i < dx; i++) {
              const k = key(ax + i, ay + j);
              if (cells.get(k) !== role || covered.has(k)) { fits = false; break; }
              if (holds.has(k)) sup = true;
            }
            if (fits && sup) return true;
          }
        }
      }
      return false;
    };
    const neighboursOk = (ax, ay, dx, dy) => {
      if (!holds) return true;
      for (let i = -1; i <= dx; i++) for (let j = -1; j <= dy; j++) {
        if ((i >= 0 && i < dx && j >= 0 && j < dy) || ((i < 0 || i >= dx) && (j < 0 || j >= dy))) continue;
        const k = key(ax + i, ay + j);
        if (cells.has(k) && !covered.has(k) && !holds.has(k) && !coverable(ax + i, ay + j)) return false;
      }
      return true;
    };

    let pinFail = null;
    for (const p of pinned) {
      const t = typeFor(p.dx, p.dy);
      const role = cells.get(key(p.x, p.y));
      let ok = !!t && role !== undefined;
      for (let j = 0; j < p.dy && ok; j++) for (let i = 0; i < p.dx; i++) {
        const k = key(p.x + i, p.y + j);
        if (cells.get(k) !== role || covered.has(k)) { ok = false; break; }
      }
      const sk = t && slot(t.type, role);
      if (ok && !(remaining[sk] >= 0) && !opts.buy) ok = false;
      if (!ok) { pinFail = p; break; }
      const idx = placed.length;
      placed.push({ type: t.type, x: p.x, y: p.y, z, rot: t.rot, dx: p.dx, dy: p.dy, pinned: true });
      for (let j = 0; j < p.dy; j++) for (let i = 0; i < p.dx; i++) covered.set(key(p.x + i, p.y + j), idx);
    }
    if (pinFail) return { ok: false, layer: z, cell: { x: pinFail.x, y: pinFail.y, z }, strategy: w.name, bricks, used, bought, pin: pinFail };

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
        remaining[c.sk]--;
        if (neighboursOk(ax, ay, c.dx, c.dy) && solve()) return true;
        remaining[c.sk]++;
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
      const b = { type: p.type, x: p.x, y: p.y, z: p.z, rot: p.rot, dx: p.dx, dy: p.dy, role };
      if (p.pinned) b.pinned = true;
      bricks.push(b);
      const sk = slot(p.type, role);
      used[sk] = (used[sk] || 0) + 1;
    }
  }

  for (const k of Object.keys(owned)) {
    const extra = (used[k] || 0) - owned[k];
    if (extra > 0) bought[k] = extra;
  }
  return { ok: true, layer: shape.layers.length, strategy: w.name, bricks, used, bought };
}

/** Brick type and rotation for a dx × dy footprint, or null. */
function typeFor(dx, dy) {
  for (const b of BRICKS) {
    if (b.l === dx && b.w === dy) return { type: b.id, rot: 0 };
    if (b.w === dx && b.l === dy && b.w !== b.l) return { type: b.id, rot: 1 };
  }
  return null;
}

/** Union-find roots for every brick (see `components`). */
function componentRoots(shape, bricks) {
  const parent = bricks.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const layers = [];
  bricks.forEach((b, i) => {
    const m = layers[b.z] || (layers[b.z] = new Map());
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) m.set(key(b.x + k, b.y + j), i);
  });
  let ground = -1;
  bricks.forEach((b, i) => {
    if (b.z === 0 && shape.baseplate) { if (ground < 0) ground = i; else parent[find(i)] = find(ground); }
    const under = layers[b.z - 1];
    if (!under) return;
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
      const o = under.get(key(b.x + k, b.y + j));
      if (o !== undefined) { const a = find(i), c = find(o); if (a !== c) parent[a] = c; }
    }
  });
  return { roots: bricks.map((_, i) => find(i)), layers };
}

/**
 * Join separate pieces by moving the joint between two neighbouring bricks
 * of one colour. Two bricks side by side in a line (say a 1 × 4 and a 1 × 4)
 * are re-cut into another pair covering the same strip (a 1 × 2 and a 1 × 6),
 * so the joint no longer lines up with the joints above and below; or, when
 * a brick that long exists, merged into one (a 1 × 1 and a 1 × 3 into a
 * 1 × 4), which removes the joint. Only changes that keep every brick
 * supported and within the inventory (unless buying is allowed) are made,
 * and only when they reduce the piece count.
 */
function repairConnectivity(shape, result, inventory, opts) {
  const bricks = result.bricks.map((b) => ({ ...b }));
  const used = { ...result.used };
  const allowed = new Set(opts.allowed || BRICKS.map((b) => b.id));
  const ownedMap = ownedSlots(shape, inventory, opts);
  const owned = (sk) => ownedMap[sk] || 0;
  const slot = slotFn(opts);
  for (let round = 0; round < 60 && !late(opts); round++) {
    const { roots, layers } = componentRoots(shape, bricks);
    const pieces = new Set(roots).size;
    if (pieces <= 1) break;
    let improved = false;
    for (let i = 0; i < bricks.length && !improved && !late(opts); i++) {
      const a = bricks[i];
      const layer = layers[a.z];
      if (a.pinned) continue;
      for (const horizontal of [true, false]) {
        const nk = horizontal ? key(a.x + a.dx, a.y) : key(a.x, a.y + a.dy);
        const j = layer.get(nk);
        if (j === undefined || roots[j] === roots[i]) continue;
        const b = bricks[j];
        if (b.role !== a.role || b.z !== a.z || b.pinned) continue;
        const S = (id) => slot(id, a.role);
        if (horizontal ? (b.y !== a.y || b.dy !== a.dy || b.x !== a.x + a.dx) : (b.x !== a.x || b.dx !== a.dx || b.y !== a.y + a.dy)) continue;
        const n = horizontal ? a.dx + b.dx : a.dy + b.dy, cross = horizontal ? a.dy : a.dx;
        const lenA = horizontal ? a.dx : a.dy;
        // Merge: one brick over the whole strip (it rests on whatever held
        // either brick, so support is kept).
        const tm = horizontal ? typeFor(n, cross) : typeFor(cross, n);
        if (tm && allowed.has(tm.type)) {
          const merged = { ...a, ...tm, dx: horizontal ? n : a.dx, dy: horizontal ? a.dy : n };
          const delta = { ...used };
          delta[S(a.type)]--; delta[S(b.type)]--; delta[S(merged.type)] = (delta[S(merged.type)] || 0) + 1;
          if (opts.buy || delta[S(merged.type)] <= owned(S(merged.type))) {
            const trial = bricks.filter((_, k) => k !== j);
            trial[i < j ? i : i - 1] = merged;
            if (components(shape, trial) < pieces) {
              bricks.splice(0, bricks.length, ...trial);
              Object.assign(used, delta);
              improved = true;
              break;
            }
          }
        }
        for (let cut = 1; cut < n && !improved; cut++) {
          if (cut === lenA) continue;
          const ta = horizontal ? typeFor(cut, cross) : typeFor(cross, cut);
          const tb = horizontal ? typeFor(n - cut, cross) : typeFor(cross, n - cut);
          if (!ta || !tb || !allowed.has(ta.type) || !allowed.has(tb.type)) continue;
          const na = { ...a, ...ta, dx: horizontal ? cut : a.dx, dy: horizontal ? a.dy : cut };
          const nb = { ...a, ...tb, x: horizontal ? a.x + cut : a.x, y: horizontal ? a.y : a.y + cut, dx: horizontal ? n - cut : a.dx, dy: horizontal ? a.dy : n - cut };
          const delta = { ...used };
          delta[S(a.type)]--; delta[S(b.type)]--; delta[S(na.type)] = (delta[S(na.type)] || 0) + 1; delta[S(nb.type)] = (delta[S(nb.type)] || 0) + 1;
          if (!opts.buy && [na.type, nb.type].some((id) => delta[S(id)] > owned(S(id)))) continue;
          if (a.z > 0) {
            const under = layers[a.z - 1];
            const rests = (q) => { for (let y = q.y; y < q.y + q.dy; y++) for (let x = q.x; x < q.x + q.dx; x++) if (under && under.has(key(x, y))) return true; return false; };
            if (!rests(na) || !rests(nb)) continue;
          }
          const trial = bricks.slice();
          trial[i] = na; trial[j] = nb;
          if (components(shape, trial) < pieces) {
            bricks[i] = na; bricks[j] = nb;
            Object.assign(used, delta);
            improved = true;
          }
        }
      }
    }
    if (!improved) improved = retileAcross(shape, bricks, used, owned, allowed, opts, pieces, slot);
    if (!improved) break;
  }
  for (const id of Object.keys(used)) if (!used[id]) delete used[id];
  const bought = {};
  for (const k of Object.keys(used)) {
    const extra = used[k] - owned(k);
    if (extra > 0) bought[k] = extra;
  }
  return { ...result, bricks, used, bought };
}

/**
 * The last resort of `repairConnectivity`: take a brick of a loose piece and
 * a neighbouring brick of the same colour in another piece, and lay their
 * cells again from scratch with at most `RETILE_MAX` bricks (any arrangement,
 * not just a straight strip: an L of a 1 × 1 beside a 2 × 6 can become a
 * 1 × 3 and a 2 × 4 and a 1 × 2, or, with no 1 × 3 left, a 2 × 4, two 1 × 2
 * and a 1 × 1). The first new arrangement that keeps every
 * brick supported and in stock and leaves fewer pieces is kept. Changes
 * `bricks` and `used` in place; returns whether it did.
 */
function retileAcross(shape, bricks, used, owned, allowed, opts, pieces, slot = (id) => id) {
  const { roots, layers } = componentRoots(shape, bricks);
  const size = new Map();
  for (const r of roots) size.set(r, (size.get(r) || 0) + 1);
  const main = [...size.entries()].sort((p, q) => q[1] - p[1])[0][0];
  const kinds = TYPES.filter((t) => allowed.has(t.brick.id));
  for (let i = 0; i < bricks.length && !late(opts); i++) {
    if (roots[i] === main || bricks[i].pinned) continue;
    const a = bricks[i], layer = layers[a.z], under = layers[a.z - 1];
    const S = (id) => slot(id, a.role);
    const partners = new Set();
    for (let y = a.y; y < a.y + a.dy; y++) for (let x = a.x; x < a.x + a.dx; x++) {
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = layer.get(key(nx, ny));
        if (j !== undefined && j !== i && roots[j] !== roots[i] && bricks[j].role === a.role && !bricks[j].pinned) partners.add(j);
      }
    }
    for (const j of partners) {
      const b = bricks[j];
      const cells = new Set();
      for (const q of [a, b]) for (let y = q.y; y < q.y + q.dy; y++) for (let x = q.x; x < q.x + q.dx; x++) cells.add(key(x, y));
      const order = [...cells].sort((p, q) => p - q);
      const taken = new Set();
      const cover = [];
      let tried = 0, found = null;
      const search = () => {
        if (found || ++tried > 4000) return;
        const k = order.find((c) => !taken.has(c));
        if (k === undefined) {
          const same = cover.length === 2 && cover.every((c) => [a, b].some((q) => q.x === c.x && q.y === c.y && q.dx === c.dx && q.dy === c.dy));
          if (same) return;
          const delta = { ...used };
          delta[S(a.type)]--; delta[S(b.type)]--;
          for (const c of cover) delta[S(c.type)] = (delta[S(c.type)] || 0) + 1;
          if (!opts.buy && cover.some((c) => delta[S(c.type)] > owned(S(c.type)))) return;
          const trial = bricks.filter((_, n) => n !== i && n !== j).concat(cover.map((c) => ({ ...c, z: a.z, role: a.role })));
          if (components(shape, trial) < pieces) found = { trial, delta };
          return;
        }
        if (cover.length >= RETILE_MAX) return;
        const [ax, ay] = unkey(k);
        for (const t of kinds) for (const [dx, dy, rot] of t.orients) {
          let fits = true, held = a.z === 0;
          for (let y = ay; y < ay + dy && fits; y++) for (let x = ax; x < ax + dx; x++) {
            const c = key(x, y);
            if (!cells.has(c) || taken.has(c)) { fits = false; break; }
            if (under && under.has(c)) held = true;
          }
          if (!fits || !held) continue;
          for (let y = ay; y < ay + dy; y++) for (let x = ax; x < ax + dx; x++) taken.add(key(x, y));
          cover.push({ type: t.brick.id, x: ax, y: ay, rot, dx, dy });
          search();
          cover.pop();
          for (let y = ay; y < ay + dy; y++) for (let x = ax; x < ax + dx; x++) taken.delete(key(x, y));
          if (found) return;
        }
      };
      search();
      if (found) {
        bricks.splice(0, bricks.length, ...found.trial);
        Object.assign(used, found.delta);
        return true;
      }
    }
  }
  return false;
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
export function validate(shape, result, inventory, { buy = false, byColor = false } = {}) {
  const errors = [];
  const occ = shape.layers.map(() => new Map());
  const counts = {};
  result.bricks.forEach((b, i) => {
    const t = BRICK_BY_ID[b.type];
    if (!t) { errors.push(`brick ${i}: unknown type ${b.type}`); return; }
    const [dx, dy] = b.rot ? [t.w, t.l] : [t.l, t.w];
    if (dx !== b.dx || dy !== b.dy) errors.push(`brick ${i}: footprint mismatch`);
    const ck = byColor ? `${b.role}|${b.type}` : b.type;
    counts[ck] = (counts[ck] || 0) + 1;
    const layer = shape.layers[b.z];
    if (!layer) { errors.push(`brick ${i}: layer ${b.z} out of range`); return; }
    for (let j = 0; j < dy; j++) for (let k = 0; k < dx; k++) {
      const c = key(b.x + k, b.y + j);
      if (!layer.has(c)) errors.push(`brick ${i}: covers (${b.x + k},${b.y + j},${b.z}) outside shape`);
      if (occ[b.z].has(c)) errors.push(`brick ${i}: overlaps brick ${occ[b.z].get(c)}`);
      if (layer.has(c) && layer.get(c) !== b.role) errors.push(`brick ${i}: role ${b.role} covers a ${layer.get(c)} cell`);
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

/**
 * Connected pieces of a tiled model. Two bricks are joined when one sits on
 * the other with at least one stud overlapping. Bricks on a baseplate all
 * join through the plate. Returns the number of separate pieces.
 */
export function components(shape, bricks) {
  const parent = bricks.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  const layers = [];
  bricks.forEach((b, i) => {
    const m = layers[b.z] || (layers[b.z] = new Map());
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) m.set(key(b.x + k, b.y + j), i);
  });
  let ground = -1;
  bricks.forEach((b, i) => {
    if (b.z === 0 && shape.baseplate) { if (ground < 0) ground = i; else join(ground, i); }
    const under = layers[b.z - 1];
    if (!under) return;
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
      const o = under.get(key(b.x + k, b.y + j));
      if (o !== undefined) join(i, o);
    }
  });
  const roots = new Set();
  bricks.forEach((_, i) => roots.add(find(i)));
  return roots.size;
}

export const isConnected = (shape, bricks) => bricks.length === 0 || components(shape, bricks) === 1;

/** Total stud-cells a shape needs. */
export function cellCount(shape) {
  let n = 0;
  for (const l of shape.layers) n += l.size;
  return n;
}
