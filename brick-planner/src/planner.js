// Planning on top of the tiler: plan a build against an inventory (with a
// shopping list), find the largest version of a build the inventory supports,
// and assemble the gallery of everything the app can build.

import { BRICKS, BRICK_BY_ID, BASEPLATE_BY_SIZE, areaFromStuds, interiorArea, stackHeightMM } from './bricks.js';
import { BUILDS, BUILD_BY_ID, sanitizeParams, defaultParams, houseLot } from './shapes.js';
import { tile, validate } from './tiler.js';

const count = (inv, id) => Math.max(0, Math.floor(Number(inv[id]) || 0));
const UNLIMITED = Object.fromEntries(BRICKS.map((b) => [b.id, Infinity]));

export function inventoryStuds(inv) {
  let n = 0;
  for (const b of BRICKS) n += count(inv, b.id) * b.studs;
  return n;
}

export function inventoryCount(inv) {
  let n = 0;
  for (const b of BRICKS) n += count(inv, b.id);
  return n;
}

/**
 * For a house with yard "auto", prefer the smallest baseplate you own that
 * fits, so the plan uses your plates before suggesting one to buy.
 */
function resolveParams(build, params, inventory) {
  if (build.id !== 'house' || params.yard !== 'auto') return params;
  for (const size of [16, 32, 48]) {
    const plate = BASEPLATE_BY_SIZE[size];
    if (count(inventory, plate.id) > 0 && houseLot({ ...params, yard: String(size) })) return { ...params, yard: String(size) };
  }
  return params;
}

function baseplateInfo(shape, inventory) {
  if (!shape.baseplate) return null;
  const plate = BASEPLATE_BY_SIZE[shape.baseplate];
  return { ...plate, owned: count(inventory, plate.id) > 0 };
}

function summarize(build, params, shape, result, inventory) {
  const m = build.metrics(params);
  const bounds = shape.bounds();
  const plate = baseplateInfo(shape, inventory);
  const footprintStuds = plate ? [plate.size, plate.size] : [bounds.w, bounds.d];
  const usedCount = Object.values(result.used).reduce((a, b) => a + b, 0);
  const boughtCount = Object.values(result.bought).reduce((a, b) => a + b, 0);
  const building = m.footprint;
  const lot = plate ? areaFromStuds(plate.size, plate.size) : null;
  const buildingArea = areaFromStuds(building[0], building[1]);
  return {
    buildId: build.id,
    params,
    footprintStuds,
    footprint: areaFromStuds(footprintStuds[0], footprintStuds[1]),
    buildingStuds: building,
    buildingArea,
    lot,
    yardStuds: plate && build.id === 'house' ? plate.size * plate.size - building[0] * building[1] : 0,
    interior: interiorArea(m.interior[0], m.interior[1]),
    interiorStuds: m.interior,
    trees: shape.trees || 0,
    layers: shape.height,
    heightMM: stackHeightMM(shape.height, true),
    baseplate: plate,
    bricks: result.bricks,
    used: result.used,
    bought: result.bought,
    usedCount,
    boughtCount,
  };
}

/**
 * Plan one build. Uses your bricks first; anything missing goes on the
 * shopping list (`bought`, plus the baseplate if you don't own it).
 * `buildable` is true when nothing must be bought.
 */
export function planBuild(buildId, rawParams, inventory) {
  const build = BUILD_BY_ID[buildId];
  if (!build) throw new Error(`Unknown build: ${buildId}`);
  const params = resolveParams(build, sanitizeParams(build, rawParams), inventory);
  const shape = build.build(params);
  let result = tile(shape, inventory, { buy: true });
  if (!result.ok) {
    // Stretching a small pile can exhaust the search. Plan as if every brick
    // were available, then charge only the difference to the shopping list.
    result = tile(shape, UNLIMITED);
    if (result.ok) {
      result.bought = {};
      for (const b of BRICKS) {
        const extra = (result.used[b.id] || 0) - count(inventory, b.id);
        if (extra > 0) result.bought[b.id] = extra;
      }
    }
  }
  if (!result.ok) return { ok: false, buildId, params, reason: `No arrangement found at layer ${result.layer + 1}.` };
  const errors = validate(shape, result, inventory, { buy: true });
  if (errors.length) return { ok: false, buildId, params, reason: `Internal check failed: ${errors[0]}` };
  const plan = summarize(build, params, shape, result, inventory);
  const plateOk = !plan.baseplate || plan.baseplate.owned;
  return { ok: true, buildable: plan.boughtCount === 0 && plateOk, ...plan };
}

/** Strict tiling: only your bricks and plates. Returns the plan or null. */
function tryStrict(build, params, inventory) {
  const shape = build.build(params);
  if (shape.baseplate && count(inventory, BASEPLATE_BY_SIZE[shape.baseplate].id) === 0) return null;
  const result = tile(shape, inventory, { buy: false });
  if (!result.ok) return null;
  if (validate(shape, result, inventory).length) return null;
  return summarize(build, params, shape, result, inventory);
}

/**
 * Largest version of a build along its size ladder that your bricks can make
 * without buying anything. Walks down from the largest size whose cell count
 * fits in your total studs; stops after `maxAttempts` real tiling attempts.
 */
export function fitLargest(buildId, rawParams, inventory, { maxAttempts = 14 } = {}) {
  const build = BUILD_BY_ID[buildId];
  const params = sanitizeParams(build, rawParams);
  const budget = inventoryStuds(inventory);
  if (budget === 0) return null;
  const ladder = build.ladder(params).map((p) => resolveParams(build, sanitizeParams(build, p), inventory));
  // Cheap necessary condition first: the shape cannot need more studs than you own.
  const sized = ladder.map((p) => ({ p, cells: build.build(p).cellCount() })).filter((e) => e.cells > 0 && e.cells <= budget);
  let attempts = 0;
  for (let i = sized.length - 1; i >= 0 && attempts < maxAttempts; i--) {
    attempts++;
    const plan = tryStrict(build, sized[i].p, inventory);
    if (plan) return { ok: true, buildable: true, ...plan };
  }
  return null;
}

// ------------------------------------------------------------------ gallery

export const GROUPS = Object.freeze([
  ['houses', 'Houses'],
  ['yards', 'Yards & gardens'],
  ['castles', 'Castles & towers'],
  ['other', 'More builds'],
]);

const HOUSE = { thick: 1, door: true, windows: true, floor: false, yard: 'none', trees: 0, path: false };

/** Every design in the gallery, at its full catalogue size. */
export const GALLERY = Object.freeze([
  { key: 'cottage', label: 'Cottage', buildId: 'house', params: { ...HOUSE, width: 12, depth: 10, wallHeight: 5, roof: 'gable' } },
  { key: 'family', label: 'Family house', buildId: 'house', params: { ...HOUSE, width: 16, depth: 12, wallHeight: 6, roof: 'gable' } },
  { key: 'longhouse', label: 'Long house', buildId: 'house', params: { ...HOUSE, width: 24, depth: 12, wallHeight: 6, roof: 'hip' } },
  { key: 'stonehouse', label: 'Stone house', buildId: 'house', params: { ...HOUSE, width: 16, depth: 16, wallHeight: 6, thick: 2, roof: 'gable' } },
  { key: 'hut', label: 'Tiny hut', buildId: 'house', params: { ...HOUSE, width: 6, depth: 6, wallHeight: 3, thick: 2, roof: 'none', door: false, windows: false } },
  { key: 'yardhouse', label: 'House with a yard', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 6, roof: 'gable', yard: 'auto', trees: 3, path: true } },
  { key: 'farmhouse', label: 'Farmhouse with a big yard', buildId: 'house', params: { ...HOUSE, width: 20, depth: 14, wallHeight: 6, roof: 'hip', yard: '48', trees: 7, path: true } },
  { key: 'garden', label: 'Garden', buildId: 'garden', params: { plate: 32, trees: 5, treeSize: 'small', path: true } },
  { key: 'orchard', label: 'Orchard', buildId: 'garden', params: { plate: 48, trees: 12, treeSize: 'small', path: false } },
  { key: 'tree', label: 'Tree', buildId: 'tree', params: { treeSize: 'small' } },
  { key: 'bigtree', label: 'Big tree', buildId: 'tree', params: { treeSize: 'large' } },
  { key: 'castle', label: 'Castle', buildId: 'castle', params: { size: 20, wallHeight: 5, towerExtra: 3 } },
  { key: 'bigcastle', label: 'Great castle', buildId: 'castle', params: { size: 32, wallHeight: 7, towerExtra: 4 } },
  { key: 'watchtower', label: 'Watchtower', buildId: 'tower', params: { size: 6, height: 12, thick: 2 } },
  { key: 'spire', label: 'Thin spire', buildId: 'tower', params: { size: 4, height: 14, thick: 1 } },
  { key: 'pyramid', label: 'Step pyramid', buildId: 'pyramid', params: { base: 12, hollow: true } },
  { key: 'solidpyramid', label: 'Solid pyramid', buildId: 'pyramid', params: { base: 8, hollow: false } },
  { key: 'bridge', label: 'Arch bridge', buildId: 'bridge', params: { length: 20, width: 4, railings: true } },
  { key: 'stairs', label: 'Grand staircase', buildId: 'stairs', params: { steps: 6, width: 4 } },
]);

/**
 * The gallery for an inventory: every design at full size with what it needs,
 * plus, when the full size is out of reach, the biggest version your pile can
 * make right now (or null if none).
 */
export function buildGallery(inventory, { onProgress } = {}) {
  const total = inventoryCount(inventory);
  const out = [];
  GALLERY.forEach((item, i) => {
    const build = BUILD_BY_ID[item.buildId];
    const full = planBuild(item.buildId, item.params, inventory);
    let fit = null;
    if (full.ok && !full.buildable && total > 0) fit = fitLargest(item.buildId, item.params, inventory, { maxAttempts: 6 });
    out.push({ key: item.key, label: item.label, group: build.group, name: build.name, full, fit });
    if (onProgress) onProgress(i + 1, GALLERY.length);
  });
  return out;
}

/** Ranked ideas: designs you can build right now, biggest share of your pile first. */
export function buildIdeas(inventory, opts) {
  const total = inventoryCount(inventory);
  return buildGallery(inventory, opts)
    .map((g) => {
      const plan = g.full.ok && g.full.buildable ? g.full : g.fit;
      return plan ? { ...plan, label: g.label, name: g.name, share: total ? plan.usedCount / total : 0 } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.share - a.share || b.usedCount - a.usedCount);
}

export { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams, BRICK_BY_ID };
