// Planning on top of the tiler: plan a build against an inventory, find the
// largest version of a build the inventory supports, and rank build ideas.

import { BRICKS, BRICK_BY_ID, areaFromStuds, interiorArea, stackHeightMM } from './bricks.js';
import { BUILDS, BUILD_BY_ID, sanitizeParams, defaultParams } from './shapes.js';
import { tile, validate } from './tiler.js';

export function inventoryStuds(inv) {
  let n = 0;
  for (const b of BRICKS) n += (Math.max(0, Math.floor(Number(inv[b.id]) || 0))) * b.studs;
  return n;
}

export function inventoryCount(inv) {
  let n = 0;
  for (const b of BRICKS) n += Math.max(0, Math.floor(Number(inv[b.id]) || 0));
  return n;
}

function summarize(build, params, shape, result) {
  const m = build.metrics(params);
  const bounds = shape.bounds();
  const layers = shape.height;
  const usedCount = Object.values(result.used).reduce((a, b) => a + b, 0);
  const boughtCount = Object.values(result.bought).reduce((a, b) => a + b, 0);
  return {
    buildId: build.id,
    params,
    footprintStuds: [bounds.w, bounds.d],
    footprint: areaFromStuds(bounds.w, bounds.d),
    interior: interiorArea(m.interior[0], m.interior[1]),
    interiorStuds: m.interior,
    layers,
    heightMM: stackHeightMM(layers, true),
    bricks: result.bricks,
    used: result.used,
    bought: result.bought,
    usedCount,
    boughtCount,
  };
}

/**
 * Plan one build. Uses your bricks first; anything missing is listed in
 * `bought` (a shopping list). `buildable` is true when nothing must be bought.
 */
export function planBuild(buildId, rawParams, inventory) {
  const build = BUILD_BY_ID[buildId];
  if (!build) throw new Error(`Unknown build: ${buildId}`);
  const params = sanitizeParams(build, rawParams);
  const shape = build.build(params);
  const result = tile(shape, inventory, { buy: true });
  if (!result.ok) return { ok: false, buildId, params, reason: `No arrangement found at layer ${result.layer + 1}.` };
  const errors = validate(shape, result, inventory, { buy: true });
  if (errors.length) return { ok: false, buildId, params, reason: `Internal check failed: ${errors[0]}` };
  const plan = summarize(build, params, shape, result);
  return { ok: true, buildable: plan.boughtCount === 0, ...plan };
}

/** Strict tiling: only your bricks. Returns the plan or null. */
function tryStrict(build, params, inventory) {
  const shape = build.build(params);
  const result = tile(shape, inventory, { buy: false });
  if (!result.ok) return null;
  if (validate(shape, result, inventory).length) return null;
  return summarize(build, params, shape, result);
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
  const ladder = build.ladder(params).map((p) => sanitizeParams(build, p));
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

/**
 * Ranked build ideas for an inventory: the largest version of each build and
 * the share of your bricks it uses. Presets keep the ideas varied.
 */
export const IDEA_PRESETS = [
  { buildId: 'house', label: 'Tiny hut', params: { width: 6, depth: 6, wallHeight: 3, thick: 2, roof: 'none', door: false, windows: false, floor: false } },
  { buildId: 'house', label: 'Cottage', params: { width: 12, depth: 10, wallHeight: 5, thick: 1, roof: 'gable', door: true, windows: true, floor: false } },
  { buildId: 'house', label: 'Long house', params: { width: 24, depth: 12, wallHeight: 6, thick: 1, roof: 'hip', door: true, windows: true, floor: false } },
  { buildId: 'house', label: 'Fortified house', params: { width: 16, depth: 16, wallHeight: 6, thick: 2, roof: 'gable', door: true, windows: true, floor: false } },
  { buildId: 'castle', label: 'Castle', params: { size: 20, wallHeight: 5, towerExtra: 3 } },
  { buildId: 'tower', label: 'Watchtower', params: { size: 6, height: 12, thick: 2 } },
  { buildId: 'tower', label: 'Thin spire', params: { size: 4, height: 12, thick: 1 } },
  { buildId: 'pyramid', label: 'Hollow pyramid', params: { base: 12, hollow: true } },
  { buildId: 'pyramid', label: 'Solid pyramid', params: { base: 8, hollow: false } },
  { buildId: 'bridge', label: 'Arch bridge', params: { length: 20, width: 4, railings: true } },
  { buildId: 'stairs', label: 'Grand staircase', params: { steps: 6, width: 4 } },
];

export function buildIdeas(inventory, { onProgress } = {}) {
  const total = inventoryCount(inventory);
  const ideas = [];
  IDEA_PRESETS.forEach((preset, i) => {
    const plan = fitLargest(preset.buildId, preset.params, inventory, { maxAttempts: 8 });
    if (plan) {
      const name = BUILD_BY_ID[preset.buildId].name;
      ideas.push({ ...plan, label: preset.label, name, share: total ? plan.usedCount / total : 0 });
    }
    if (onProgress) onProgress(i + 1, IDEA_PRESETS.length);
  });
  ideas.sort((a, b) => b.share - a.share || b.usedCount - a.usedCount);
  return ideas;
}

export { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams, BRICK_BY_ID };
