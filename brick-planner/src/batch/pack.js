// The model pack: the batch's frozen plans as one JSON file
// ("brick-planner-model-pack-v1"), and what the app needs to read it.
//
// A pack holds every model as planned and checked by tools/check-batch.mjs:
// each brick's place, size and colour family, the building steps and the
// bill of materials. The app shows a pack as it is; it never re-plans, so
// what you see is exactly what passed the checks.
//
// Brick rows are [x, y, z, dx, dy, family, module]: the brick covers x..x+dx
// and y..y+dy on layer z (studs and bricks, origin at the front-left corner,
// y running from the front to the back). Steps are [start, end) ranges into
// the brick list, in building order.

import { BRICK_BY_ID } from '../bricks.js';
import { MIXED_GROUPS, ANY } from '../stock.js';
import { FAMILIES, EXACT_FAMILIES, familyHex } from './families.js';

export const PACK_FORMAT = 'brick-planner-model-pack-v1';
export const SIDES = Object.freeze(['front', 'right', 'back', 'left']);

export const typeOf = (dx, dy) => `${Math.min(dx, dy)}x${Math.max(dx, dy)}`;

/** A pack model as a plan the viewers draw: bricks with colours, steps, modules. */
export function planFromPack(m) {
  const modules = m.modules.map((x) => ({ ...x }));
  const bricks = m.bricks.map(([x, y, z, dx, dy, role, module]) => ({
    x, y, z, dx, dy, role, module, type: typeOf(dx, dy), color: familyHex(role), lz: z - modules[module].at[2],
  }));
  const steps = m.steps.map(([start, end]) => {
    const b = bricks[start];
    return { start, end, module: b.module, z: b.z, lz: b.lz };
  });
  return {
    ok: true,
    batch: true,
    buildId: m.id,
    bricks,
    steps,
    modules,
    footprintStuds: m.footprint,
    layers: m.layers,
    heightMM: m.heightMM,
    baseplate: null,
    wheels: null,
    usedCount: bricks.length,
    coreCount: m.coreBricks,
    features: m.features,
    facing: m.facing,
  };
}

// ---------------------------------------------------------------- the side to look from

/**
 * The side of a model its entrance is on. The entrance is the first door
 * that isn't a back door; its outside is the side you can see out of it to
 * the edge of the model, along the middle of the doorway and its bottom two
 * layers (the inside runs into the room's far wall). Open both ways (an
 * archway), the nearer side; blocked both ways, the nearer outside wall. No
 * door: the front. Features and bricks are in plan coordinates; with
 * `modules`, separate models and add-ons (a parked rover) don't block the view.
 */
export function facingOf(features, [W, D], bricks = [], modules = null) {
  const door = (features || []).find((f) => f.type === 'door' && !/^back\b/i.test(f.label || '') && !/^back/i.test(f.id));
  if (!door) return 'front';
  const t = door.t || 1;
  const filled = new Set();
  // Separate models and add-ons can be moved out of the way: only the building counts.
  const fixedPart = (b) => !modules || ['main', 'liftoff'].includes(modules[b.module].kind);
  for (const b of bricks) if (fixedPart(b)) for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) filled.add(`${b.x + k},${b.y + j},${b.z}`);
  const zs = [door.z, door.z + 1].filter((z) => z < door.z + door.h);
  const clear = (cells) => cells.every(([x, y]) => zs.every((z) => !filled.has(`${x},${y},${z}`)));
  const run = (from, to, at) => { const out = []; for (let v = from; from <= to ? v <= to : v >= to; v += from <= to ? 1 : -1) out.push(at(v)); return out; };
  if (door.axis === 'x') {
    const x = door.x + Math.floor(door.w / 2);
    const front = clear(run(door.y - 1, 0, (y) => [x, y])), back = clear(run(door.y + t, D - 1, (y) => [x, y]));
    const nearFront = door.y <= D - (door.y + t);
    if (front !== back) return front ? 'front' : 'back';
    return nearFront ? 'front' : 'back';
  }
  const y = door.y + Math.floor(door.w / 2);
  const left = clear(run(door.x - 1, 0, (x) => [x, y])), right = clear(run(door.x + t, W - 1, (x) => [x, y]));
  const nearLeft = door.x <= W - (door.x + t);
  if (left !== right) return left ? 'left' : 'right';
  return nearLeft ? 'left' : 'right';
}

/**
 * The plan turned so that `side` becomes the front (y = 0), keeping the
 * footprint at the origin: the iso pictures always look at the front-right
 * corner, so this is how they look at an entrance on another side. A turn,
 * never a mirror image.
 */
export function turnPlan(plan, side = 'front') {
  if (side === 'front' || !SIDES.includes(side)) return plan;
  const [W, D] = plan.footprintStuds;
  const turn = {
    back: (b) => ({ x: W - b.x - b.dx, y: D - b.y - b.dy, dx: b.dx, dy: b.dy }),
    left: (b) => ({ x: D - b.y - b.dy, y: b.x, dx: b.dy, dy: b.dx }),
    right: (b) => ({ x: b.y, y: W - b.x - b.dx, dx: b.dy, dy: b.dx }),
  }[side];
  const fp = side === 'back' ? [W, D] : [D, W];
  return { ...plan, footprintStuds: fp, bricks: plan.bricks.map((b) => ({ ...b, ...turn(b) })) };
}

// ---------------------------------------------------------------- your pile, by family

// Exact LEGO colours that belong to one family only: those named in
// EXACT_FAMILIES (their own family, even if a mixed group also holds them),
// then any colour that sits in just one mixed group. 191 (Bright Light
// Orange) is in both the yellow and the orange groups, so only its own
// family counts it.
const EXACT_FAMILY = (() => {
  const m = new Map(EXACT_FAMILIES);
  const seen = new Map();
  for (const g of MIXED_GROUPS) for (const id of g.members) seen.set(id, seen.has(id) && seen.get(id) !== g.name ? null : g.name);
  for (const [id, fam] of seen) if (fam && FAMILIES[fam] && !m.has(id)) m.set(id, fam);
  return m;
})();
const GROUP_FAMILY = new Map(MIXED_GROUPS.filter((g) => FAMILIES[g.name]).map((g) => [g.key, g.name]));

/**
 * The app's stock ({ size: { colourKey: n } }) as family piles
 * ({ "Red|2x4": n }). Bricks with no colour set, and exact colours that
 * belong to no family the packs use, can't be counted for a colour: they
 * are totalled in `unknown` so the caller can say so.
 */
export function poolsFromStock(stock) {
  const pools = {};
  let unknown = 0;
  for (const [size, row] of Object.entries(stock || {})) {
    if (!BRICK_BY_ID[size] || !row) continue;
    for (const [k, n] of Object.entries(row)) {
      if (!(n > 0)) continue;
      const fam = k === ANY ? null : GROUP_FAMILY.get(k) || EXACT_FAMILY.get(Number(k)) || null;
      if (!fam) { unknown += n; continue; }
      pools[`${fam}|${size}`] = (pools[`${fam}|${size}`] || 0) + n;
    }
  }
  return { pools, unknown };
}

/** What a bill of materials needs beyond a pile: [{ fam, type, need, have }], biggest gap first. */
export function shortfall(bom, pools) {
  const out = [];
  for (const [k, need] of Object.entries(bom)) {
    const have = pools[k] || 0;
    if (need > have) { const [fam, type] = k.split('|'); out.push({ fam, type, need, have }); }
  }
  return out.sort((a, b) => (b.need - b.have) - (a.need - a.have) || a.type.localeCompare(b.type) || a.fam.localeCompare(b.fam));
}

/** Bricks a step adds, by size and family: [{ type, fam, n }], biggest first. */
export function stepParts(plan, step) {
  const counts = new Map();
  for (let i = step.start; i < step.end; i++) {
    const b = plan.bricks[i], k = `${b.type}|${b.role}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const area = (t) => { const s = BRICK_BY_ID[t]; return s.w * s.l; };
  return [...counts].map(([k, n]) => { const [type, fam] = k.split('|'); return { type, fam, n }; })
    .sort((a, b) => area(b.type) - area(a.type) || a.type.localeCompare(b.type) || a.fam.localeCompare(b.fam));
}

/**
 * How far each brick is lifted to show the lift-off sections apart: each
 * lift-off section goes up `gap` layers more than the one below it, and a
 * separate model or add-on standing on a lifted section goes up with it.
 * Returns an array of layer offsets, one per brick.
 */
export function liftOffsets(plan, gap = 3) {
  const raise = new Array(plan.modules.length).fill(0);
  const base = plan.modules.map(() => Infinity);
  for (const b of plan.bricks) base[b.module] = Math.min(base[b.module], b.z);
  const lifts = plan.modules.map((m, i) => i).filter((i) => plan.modules[i].kind === 'liftoff').sort((a, b) => base[a] - base[b] || a - b);
  lifts.forEach((mi, k) => { raise[mi] = (k + 1) * gap; });
  // Riders: a separate model or add-on goes with whatever its bottom stands on.
  const owner = new Map();
  for (const b of plan.bricks) for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) owner.set(`${b.x + k},${b.y + j},${b.z}`, b.module);
  // Lowest first, so a rider on a rider takes the lift of the one under it.
  const riders = plan.modules.map((m, i) => i).filter((i) => ['separate', 'addon'].includes(plan.modules[i].kind)).sort((a, b) => base[a] - base[b] || a - b);
  riders.forEach((mi) => {
    let best = 0;
    for (const b of plan.bricks) {
      if (b.module !== mi || b.z !== base[mi] || b.z === 0) continue;
      for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) {
        const u = owner.get(`${b.x + k},${b.y + j},${b.z - 1}`);
        if (u !== undefined && u !== mi) best = Math.max(best, raise[u]);
      }
    }
    raise[mi] = best;
  });
  return plan.bricks.map((b) => raise[b.module]);
}
