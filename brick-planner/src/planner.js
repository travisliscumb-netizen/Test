// Planning on top of the tiler: plan a build against an inventory (with a
// shopping list), find the largest version of a build the inventory supports,
// and assemble the gallery of everything the app can build.

import { BRICKS, BRICK_BY_ID, BASEPLATE_BY_SIZE, WHEEL_SET, areaFromStuds, interiorArea, stackHeightMM } from './bricks.js';
import { BUILDS, BUILD_BY_ID, sanitizeParams, defaultParams, houseLot } from './shapes.js';
import { tile, validate, components } from './tiler.js';
import { assignColors, stockTotals, cleanStock } from './stock.js';
import { SPECIES_NAMES, SPECIES_LABEL, BIRD_NAMES, BIRD_LABEL } from './builds/animals.js';

const count = (inv, id) => Math.max(0, Math.floor(Number(inv[id]) || 0));
const UNLIMITED = Object.fromEntries(BRICKS.map((b) => [b.id, Infinity]));

/**
 * The pile a plan works from: brick counts by size (for the tiler) and the
 * same bricks by colour (for colour matching). With a colour stock, the size
 * counts come from it, so the two always agree; without one, every brick's
 * colour is "not set". Baseplates and wheel sets come from `inventory`.
 */
function pileOf(inventory, stock) {
  const inv = inventory || {};
  if (!stock) {
    // Size counts only (presets, tests): kept exactly, Infinity included.
    const s = Object.fromEntries(BRICKS.map((b) => [b.id, count(inv, b.id) ? { any: count(inv, b.id) } : {}]));
    return { inv, stock: s };
  }
  const s = cleanStock(stock);
  return { inv: { ...inv, ...stockTotals(s) }, stock: s };
}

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

function wheelInfo(shape, inventory) {
  const need = shape.wheels.length;
  if (!need) return null;
  const have = count(inventory, WHEEL_SET.id);
  return { need, have, short: Math.max(0, need - have), axles: shape.wheels.map((w) => ({ ...w })) };
}

// Free-standing builds should hold together as one piece; on a baseplate the
// plate joins everything.
const tileOpts = (shape, extra) => ({ ...extra, connected: !shape.baseplate });

function summarize(build, params, shape, result, inventory, stock) {
  const m = build.metrics(params);
  const colored = assignColors(result.bricks, stock);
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
    wheels: wheelInfo(shape, inventory),
    pieces: components(shape, result.bricks),
    interior: interiorArea(m.interior[0], m.interior[1]),
    interiorStuds: m.interior,
    trees: shape.trees || 0,
    layers: shape.height,
    heightMM: stackHeightMM(shape.height, true),
    baseplate: plate,
    bricks: colored.bricks,
    colors: colored.report,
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
export function planBuild(buildId, rawParams, inventoryIn, stockIn) {
  const build = BUILD_BY_ID[buildId];
  if (!build) throw new Error(`Unknown build: ${buildId}`);
  const { inv: inventory, stock } = pileOf(inventoryIn, stockIn);
  const params = resolveParams(build, sanitizeParams(build, rawParams), inventory);
  const shape = build.build(params);
  // Your bricks alone first: buy mode is free to reach for a brick you lack
  // even when another arrangement would need nothing bought.
  let result = tile(shape, inventory, tileOpts(shape, { buy: false }));
  if (!result.ok || validate(shape, result, inventory).length) result = tile(shape, inventory, tileOpts(shape, { buy: true }));
  if (!result.ok) {
    // Stretching a small pile can exhaust the search. Plan as if every brick
    // were available, then charge only the difference to the shopping list.
    result = tile(shape, UNLIMITED, tileOpts(shape));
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
  const plan = summarize(build, params, shape, result, inventory, stock);
  const plateOk = !plan.baseplate || plan.baseplate.owned;
  const wheelsOk = !plan.wheels || plan.wheels.short === 0;
  return { ok: true, buildable: plan.boughtCount === 0 && plateOk && wheelsOk, ...plan };
}

/**
 * Strict tiling: only your bricks and plates. Returns the plan or null.
 * With `whole`, a free-standing plan that comes apart counts as not fitting.
 * With `deadline` (a `Date.now()` time), tiling that runs past it counts as
 * not fitting too.
 */
function tryStrict(build, params, inventory, stock, { whole = false, deadline } = {}) {
  const shape = build.build(params);
  if (shape.baseplate && count(inventory, BASEPLATE_BY_SIZE[shape.baseplate].id) === 0) return null;
  if (shape.wheels.length > count(inventory, WHEEL_SET.id)) return null;
  const result = tile(shape, inventory, tileOpts(shape, { buy: false, deadline }));
  if (!result.ok) return null;
  if (validate(shape, result, inventory).length) return null;
  const plan = summarize(build, params, shape, result, inventory, stock);
  return whole && plan.pieces > 1 ? null : plan;
}

/**
 * Largest version of a build along its size ladder that your bricks can make
 * without buying anything. Sizes whose cell count is more than your total
 * studs are dropped at once; the rest, smallest to largest, are searched by
 * halving (whether a size fits is close to "every size up to some point"),
 * so even a long ladder takes about log2(n) tiling attempts. Attempts left
 * over try the sizes just above the best one, in case a bigger size happens
 * to suit the pile better. At most `maxAttempts` real tiling attempts.
 * With `whole`, only sizes that hold together as one piece count. With
 * `deadline` (a `Date.now()` time), no attempt starts after it, and one that
 * runs past it counts as not fitting.
 */
export function fitLargest(buildId, rawParams, inventoryIn, { maxAttempts = 14, stock: stockIn, whole = false, deadline } = {}) {
  const build = BUILD_BY_ID[buildId];
  const { inv: inventory, stock } = pileOf(inventoryIn, stockIn);
  const params = sanitizeParams(build, rawParams);
  const budget = inventoryStuds(inventory);
  if (budget === 0) return null;
  const ladder = build.ladder(params).map((p) => resolveParams(build, sanitizeParams(build, p), inventory));
  // Cheap necessary condition first: the shape cannot need more studs than you own.
  const sized = ladder
    .map((p) => ({ p, cells: build.build(p).cellCount() }))
    .filter((e) => e.cells > 0 && e.cells <= budget)
    .sort((a, b) => a.cells - b.cells);
  const tried = new Map();
  const attempt = (i) => {
    if (!tried.has(i)) tried.set(i, tryStrict(build, sized[i].p, inventory, stock, { whole, deadline }));
    return tried.get(i);
  };
  const open = () => tried.size < maxAttempts && !(deadline !== undefined && Date.now() > deadline);
  let lo = 0, hi = sized.length - 1, best = -1;
  while (lo <= hi && open()) {
    const mid = (lo + hi) >> 1;
    if (attempt(mid)) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  for (let i = best + 1; i < sized.length && open(); i++) if (!tried.has(i) && attempt(i)) best = i;
  return best >= 0 ? { ok: true, buildable: true, ...attempt(best) } : null;
}

/**
 * The plan for exactly these options if your bricks make it without buying
 * anything (baseplate and wheel sets included), else null. For the ideas feed.
 * With `whole`, a plan that comes apart is null too; with `deadline` (a
 * `Date.now()` time), so is one whose tiling runs past it.
 */
export function planIfBuildable(buildId, rawParams, inventoryIn, stockIn, { whole = false, deadline } = {}) {
  const build = BUILD_BY_ID[buildId];
  const { inv: inventory, stock } = pileOf(inventoryIn, stockIn);
  const params = resolveParams(build, sanitizeParams(build, rawParams), inventory);
  const plan = tryStrict(build, params, inventory, stock, { whole, deadline });
  return plan ? { ok: true, buildable: true, ...plan } : null;
}

/** Your bricks as counts per size, from the counts and the colour stock. */
export const pileCounts = (inventory, stock) => pileOf(inventory, stock).inv;

// ------------------------------------------------------------------ gallery

export const GROUPS = Object.freeze([
  ['houses', 'Houses'],
  ['castles', 'Castles'],
  ['towers', 'Towers'],
  ['vehicles', 'Vehicles'],
  ['nature', 'Gardens & nature'],
  ['fun', 'Fun & more'],
  ['town', 'Town & landmarks'],
  ['space', 'Space & robots'],
  ['animals', 'Animals'],
]);

const HOUSE = {
  storeys: 1, thick: 1, style: 'plain', roof: 'gable', door: 'single', windows: true, chimney: false,
  garage: false, floor: false, yard: 'none', trees: 0, treeSize: 'small', path: false,
};
const CASTLE = { size: 24, wallHeight: 5, towerExtra: 3, towerShape: 'square', towerTop: 'battlements', keep: false, ruined: false };
const GARDEN = { plate: 32, trees: 5, treeSize: 'small', flowers: 8, pond: false, path: true };

/** Every design in the gallery, at its full catalogue size. */
export const GALLERY = Object.freeze([
  // Houses
  { key: 'cottage', label: 'Cottage', buildId: 'house', params: { ...HOUSE, width: 12, depth: 10, wallHeight: 5, chimney: true } },
  { key: 'family', label: 'Two-storey family house', buildId: 'house', params: { ...HOUSE, width: 16, depth: 12, wallHeight: 5, storeys: 2, style: 'brick', chimney: true } },
  { key: 'longhouse', label: 'Long house', buildId: 'house', params: { ...HOUSE, width: 24, depth: 12, wallHeight: 6, roof: 'hip' } },
  { key: 'stonehouse', label: 'Stone house', buildId: 'house', params: { ...HOUSE, width: 16, depth: 16, wallHeight: 6, thick: 2, style: 'stone' } },
  { key: 'logcabin', label: 'Log cabin', buildId: 'house', params: { ...HOUSE, width: 12, depth: 10, wallHeight: 4, style: 'log', chimney: true } },
  { key: 'aframe', label: 'A-frame cabin', buildId: 'house', params: { ...HOUSE, width: 10, depth: 12, wallHeight: 2, style: 'log', windows: false } },
  { key: 'tudor', label: 'Timber-frame house', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 4, storeys: 2, style: 'timber' } },
  { key: 'barn', label: 'Barn', buildId: 'house', params: { ...HOUSE, width: 16, depth: 12, wallHeight: 6, style: 'barn', roof: 'gambrel', door: 'double' } },
  { key: 'garagehouse', label: 'House with a garage', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 5, roof: 'hip', garage: true, chimney: true } },
  { key: 'mansion', label: 'Brick mansion', buildId: 'house', params: { ...HOUSE, width: 24, depth: 16, wallHeight: 5, storeys: 3, style: 'brick', roof: 'hip', door: 'double', chimney: true } },
  { key: 'hut', label: 'Tiny hut', buildId: 'house', params: { ...HOUSE, width: 6, depth: 6, wallHeight: 3, thick: 2, roof: 'none', door: 'none', windows: false } },
  { key: 'flatroof', label: 'Flat-roofed bungalow', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 5, roof: 'flat' } },
  { key: 'yardhouse', label: 'House with a yard', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 6, yard: 'auto', trees: 3, path: true } },
  { key: 'suburban', label: 'Suburban home', buildId: 'house', params: { ...HOUSE, width: 14, depth: 10, wallHeight: 5, style: 'brick', garage: true, chimney: true, yard: '32', trees: 4, path: true } },
  { key: 'farmhouse', label: 'Farmhouse with a big yard', buildId: 'house', params: { ...HOUSE, width: 20, depth: 14, wallHeight: 6, roof: 'hip', yard: '48', trees: 7, treeSize: 'mixed', path: true } },
  { key: 'villa', label: 'Modern villa', buildId: 'modern', params: { width: 14, depth: 12, levels: 2, glass: true } },
  { key: 'modernbox', label: 'Modern bungalow', buildId: 'modern', params: { width: 12, depth: 10, levels: 1, glass: true } },
  { key: 'terrace', label: 'Row houses', buildId: 'rowhouses', params: { count: 3, depth: 10, storeys: 2, wallHeight: 4 } },
  { key: 'street', label: 'Terraced street', buildId: 'rowhouses', params: { count: 5, depth: 10, storeys: 3, wallHeight: 4 } },
  // Castles
  { key: 'castle', label: 'Castle', buildId: 'castle', params: { ...CASTLE } },
  { key: 'roundcastle', label: 'Round-tower castle', buildId: 'castle', params: { ...CASTLE, towerShape: 'round', towerTop: 'cone' } },
  { key: 'greatcastle', label: 'Great castle with a keep', buildId: 'castle', params: { ...CASTLE, size: 32, wallHeight: 7, towerExtra: 4, keep: true } },
  { key: 'fairytale', label: 'Fairy-tale castle', buildId: 'castle', params: { ...CASTLE, size: 28, wallHeight: 6, towerExtra: 5, towerShape: 'round', towerTop: 'cone', keep: true } },
  { key: 'ruins', label: 'Castle ruins', buildId: 'castle', params: { ...CASTLE, wallHeight: 6, ruined: true } },
  { key: 'keep', label: 'Fortress keep', buildId: 'keep', params: { size: 12, height: 14 } },
  { key: 'bigkeep', label: 'Great keep', buildId: 'keep', params: { size: 16, height: 24 } },
  { key: 'gatehouse', label: 'Gatehouse', buildId: 'gatehouse', params: { width: 20, height: 8, towerShape: 'round' } },
  { key: 'squaregate', label: 'Square gatehouse', buildId: 'gatehouse', params: { width: 24, height: 10, towerShape: 'square' } },
  // Towers
  { key: 'watchtower', label: 'Watchtower', buildId: 'tower', params: { size: 6, height: 12, thick: 2, top: 'battlements', windows: true } },
  { key: 'spire', label: 'Thin spire', buildId: 'tower', params: { size: 4, height: 14, thick: 1, top: 'roof', windows: false } },
  { key: 'roundtower', label: 'Round tower', buildId: 'roundtower', params: { diameter: 8, height: 14, thick: 2, top: 'battlements', windows: true } },
  { key: 'wizard', label: 'Wizard’s tower', buildId: 'roundtower', params: { diameter: 6, height: 16, thick: 2, top: 'tall', windows: true } },
  { key: 'lighthouse', label: 'Lighthouse', buildId: 'lighthouse', params: { diameter: 10, height: 18, stripe: 3 } },
  { key: 'tallighthouse', label: 'Tall lighthouse', buildId: 'lighthouse', params: { diameter: 12, height: 30, stripe: 4 } },
  { key: 'skyscraper', label: 'Skyscraper', buildId: 'skyscraper', params: { width: 12, depth: 12, tiers: 3, tierHeight: 9, glass: true } },
  { key: 'office', label: 'Office tower', buildId: 'skyscraper', params: { width: 16, depth: 12, tiers: 2, tierHeight: 15, glass: true } },
  { key: 'clocktower', label: 'Clock tower', buildId: 'clocktower', params: { size: 8, height: 16 } },
  // Vehicles
  { key: 'hatchback', label: 'Hatchback', buildId: 'car', params: { style: 'hatchback', length: 10, width: 4 } },
  { key: 'sedan', label: 'Sedan', buildId: 'car', params: { style: 'sedan', length: 12, width: 4 } },
  { key: 'pickup', label: 'Pickup truck', buildId: 'car', params: { style: 'pickup', length: 12, width: 4 } },
  { key: 'van', label: 'Van', buildId: 'car', params: { style: 'van', length: 12, width: 6 } },
  { key: 'racecar', label: 'Race car', buildId: 'car', params: { style: 'race', length: 12, width: 4 } },
  { key: 'convertible', label: 'Convertible', buildId: 'car', params: { style: 'convertible', length: 10, width: 4 } },
  { key: 'boxtruck', label: 'Box truck', buildId: 'truck', params: { cargo: 'box', length: 16 } },
  { key: 'flatbed', label: 'Flatbed truck', buildId: 'truck', params: { cargo: 'flatbed', length: 14 } },
  { key: 'tanker', label: 'Tanker', buildId: 'truck', params: { cargo: 'tanker', length: 18 } },
  { key: 'firetruck', label: 'Fire engine', buildId: 'firetruck', params: { length: 18 } },
  { key: 'bus', label: 'City bus', buildId: 'bus', params: { length: 20, decks: 1 } },
  { key: 'doubledecker', label: 'Double-decker bus', buildId: 'bus', params: { length: 24, decks: 2 } },
  { key: 'tractor', label: 'Tractor', buildId: 'tractor', params: { length: 9 } },
  { key: 'train', label: 'Steam train', buildId: 'train', params: { length: 14 } },
  { key: 'plane', label: 'Propeller plane', buildId: 'plane', params: { length: 16, span: 20, wings: 'straight' } },
  { key: 'jet', label: 'Jet', buildId: 'plane', params: { length: 20, span: 24, wings: 'swept' } },
  { key: 'boat', label: 'Motor boat', buildId: 'boat', params: { length: 16, width: 8, top: 'cabin' } },
  { key: 'sailboat', label: 'Sailing boat', buildId: 'boat', params: { length: 18, width: 8, top: 'sail' } },
  { key: 'rocket', label: 'Rocket', buildId: 'rocket', params: { diameter: 6, height: 16 } },
  { key: 'bigrocket', label: 'Big rocket', buildId: 'rocket', params: { diameter: 8, height: 28 } },
  // Gardens & nature
  { key: 'tree', label: 'Tree', buildId: 'tree', params: { treeSize: 'small' } },
  { key: 'bigtree', label: 'Big tree', buildId: 'tree', params: { treeSize: 'large' } },
  { key: 'pine', label: 'Pine tree', buildId: 'tree', params: { treeSize: 'pine' } },
  { key: 'palm', label: 'Palm tree', buildId: 'tree', params: { treeSize: 'palm' } },
  { key: 'garden', label: 'Garden', buildId: 'garden', params: { ...GARDEN } },
  { key: 'park', label: 'Park with a pond', buildId: 'garden', params: { ...GARDEN, trees: 4, treeSize: 'mixed', flowers: 12, pond: true } },
  { key: 'forest', label: 'Pine forest', buildId: 'garden', params: { ...GARDEN, trees: 9, treeSize: 'pine', flowers: 0, path: false } },
  { key: 'orchard', label: 'Orchard', buildId: 'garden', params: { ...GARDEN, plate: 48, trees: 12, flowers: 0, path: false } },
  { key: 'xmastree', label: 'Christmas tree', buildId: 'xmastree', params: { size: 10, baubles: true } },
  { key: 'bigxmas', label: 'Giant Christmas tree', buildId: 'xmastree', params: { size: 14, baubles: true } },
  // Fun & more
  { key: 'pyramid', label: 'Step pyramid', buildId: 'pyramid', params: { base: 12, hollow: true } },
  { key: 'solidpyramid', label: 'Solid pyramid', buildId: 'pyramid', params: { base: 8, hollow: false } },
  { key: 'bridge', label: 'Arch bridge', buildId: 'bridge', params: { length: 20, width: 4, railings: true } },
  { key: 'stairs', label: 'Grand staircase', buildId: 'stairs', params: { steps: 6, width: 4 } },
  { key: 'snowman', label: 'Snowman', buildId: 'snowman', params: { size: 8, hat: true } },
  { key: 'well', label: 'Wishing well', buildId: 'well', params: { diameter: 6 } },
  { key: 'sign', label: 'Name sign', buildId: 'sign', params: { text: 'HELLO' } },
  { key: 'heart', label: 'Heart mosaic', buildId: 'mosaic', params: { pattern: 'heart', plate: 16 } },
  { key: 'star', label: 'Star mosaic', buildId: 'mosaic', params: { pattern: 'star', plate: 16 } },
  { key: 'smiley', label: 'Smiley mosaic', buildId: 'mosaic', params: { pattern: 'smiley', plate: 16 } },
  { key: 'flowermosaic', label: 'Flower mosaic', buildId: 'mosaic', params: { pattern: 'flower', plate: 16 } },
  { key: 'rainbow', label: 'Rainbow mosaic', buildId: 'mosaic', params: { pattern: 'rainbow', plate: 32 } },
  { key: 'heart3d', label: 'Heart sculpture', buildId: 'heart', params: { size: 12 } },
  { key: 'pawn', label: 'Giant pawn', buildId: 'chess', params: { piece: 'pawn', color: 'chess-w' } },
  { key: 'rook', label: 'Giant rook', buildId: 'chess', params: { piece: 'rook', color: 'chess-b' } },
  { key: 'king', label: 'Giant king', buildId: 'chess', params: { piece: 'king', color: 'chess-w' } },
  { key: 'queen', label: 'Giant queen', buildId: 'chess', params: { piece: 'queen', color: 'chess-b' } },
  { key: 'trophy', label: 'Trophy', buildId: 'trophy', params: { size: 8, handles: true } },
  { key: 'vase', label: 'Blue vase', buildId: 'vase', params: { shape: 'classic', color: 'body2' } },
  { key: 'amphora', label: 'Amphora', buildId: 'vase', params: { shape: 'amphora', color: 'body' } },
  { key: 'tent', label: 'Camping tent', buildId: 'tent', params: { length: 10, width: 6 } },
  // Vehicles (more)
  { key: 'containership', label: 'Container ship', buildId: 'ship', params: { kind: 'cargo', length: 24, width: 6 } },
  { key: 'liner', label: 'Cruise liner', buildId: 'ship', params: { kind: 'liner', length: 28, width: 8 } },
  { key: 'submarine', label: 'Yellow submarine', buildId: 'submarine', params: { length: 18 } },
  // Nature (more)
  { key: 'igloo', label: 'Igloo', buildId: 'igloo', params: { diameter: 10, tunnel: true } },
  { key: 'toadstool', label: 'Toadstool', buildId: 'mushroom', params: { size: 'small', spots: true } },
  { key: 'bigtoadstool', label: 'Giant toadstool', buildId: 'mushroom', params: { size: 'big', spots: true } },
  { key: 'cactus', label: 'Potted cactus', buildId: 'cactus', params: { height: 9, arms: 2, pot: true } },
  { key: 'volcano', label: 'Volcano', buildId: 'volcano', params: { size: 16, lava: true } },
  // Town & landmarks
  { key: 'windmill', label: 'Windmill', buildId: 'windmill', params: { height: 14, size: 6, sails: true } },
  { key: 'shop', label: 'Corner shop', buildId: 'shop', params: { width: 12, depth: 8, storeys: 2, awning: 'stripe' } },
  { key: 'fountain', label: 'Fountain', buildId: 'fountain', params: { diameter: 10, tiers: 2 } },
  { key: 'streetlamp', label: 'Street lamp', buildId: 'streetlamp', params: { height: 7, lamps: 2 } },
  { key: 'stall', label: 'Market stall', buildId: 'stall', params: { width: 6, roof: 'striped' } },
  { key: 'flats', label: 'Block of flats', buildId: 'flats', params: { width: 12, depth: 8, floors: 4, balconies: true } },
  { key: 'church', label: 'Village church', buildId: 'church', params: { length: 14, width: 8, spire: true } },
  { key: 'amphitheatre', label: 'Amphitheatre', buildId: 'amphitheatre', params: { diameter: 14, rows: 4 } },
  // Space & robots
  { key: 'robot', label: 'Robot', buildId: 'robot', params: { pose: 'up', color: 'body2', scale: 1 } },
  { key: 'bigrobot', label: 'Big robot', buildId: 'robot', params: { pose: 'down', color: 'metal', scale: 2 } },
  { key: 'ufo', label: 'Flying saucer', buildId: 'ufo', params: { diameter: 14, legs: true } },
  { key: 'telescope', label: 'Radio telescope', buildId: 'telescope', params: { dish: 12, height: 4 } },
  { key: 'moonbase', label: 'Moon base', buildId: 'moonbase', params: { domes: 2, size: 8, solar: true } },
  { key: 'rover', label: 'Moon rover', buildId: 'rover', params: { length: 10, mast: true } },
  // Animals
  ...SPECIES_NAMES.map((k) => ({ key: `animal-${k}`, label: SPECIES_LABEL[k], buildId: 'animal', params: { species: k, scale: 1 } })),
  { key: 'bigdog', label: 'Big dog', buildId: 'animal', params: { species: 'dog', scale: 2 } },
  ...BIRD_NAMES.map((k) => ({ key: `bird-${k}`, label: BIRD_LABEL[k], buildId: 'bird', params: { species: k, scale: 1 } })),
]);

/**
 * The gallery for an inventory: every design at full size with what it needs,
 * plus, when the full size is out of reach, the biggest version your pile can
 * make right now (or null if none).
 */
export function buildGallery(inventoryIn, { onProgress, stock: stockIn } = {}) {
  const { inv: inventory, stock } = pileOf(inventoryIn, stockIn);
  const total = inventoryCount(inventory);
  const out = [];
  GALLERY.forEach((item, i) => {
    const build = BUILD_BY_ID[item.buildId];
    const full = planBuild(item.buildId, item.params, inventory, stock);
    let fit = null;
    if (full.ok && !full.buildable && total > 0) fit = fitLargest(item.buildId, item.params, inventory, { maxAttempts: 6, stock });
    out.push({ key: item.key, label: item.label, group: build.group, name: build.name, full, fit });
    if (onProgress) onProgress(i + 1, GALLERY.length);
  });
  return out;
}

/** Ranked ideas: designs you can build right now, biggest share of your pile first. */
export function buildIdeas(inventoryIn, opts = {}) {
  const total = inventoryCount(pileOf(inventoryIn, opts.stock).inv);
  return buildGallery(inventoryIn, opts)
    .map((g) => {
      const plan = g.full.ok && g.full.buildable ? g.full : g.fit;
      return plan ? { ...plan, label: g.label, name: g.name, share: total ? plan.usedCount / total : 0 } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.share - a.share || b.usedCount - a.usedCount);
}

export { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams, BRICK_BY_ID };
