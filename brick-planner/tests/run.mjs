// Brick Planner logic tests. Pure modules only (no DOM, no network).
// Run: node tests/run.mjs

import assert from 'node:assert/strict';
import { BRICKS, BRICK_BY_ID, INVENTORY_PRESETS, WHEEL_SET, SYSTEM, TUBE_OUTER_DIAMETER, brickDimensions, spanMM, areaFromStuds, interiorArea, stackHeightMM } from '../src/bricks.js';
import { BUILDS, BUILD_BY_ID, Shape, defaultParams, sanitizeParams, houseLot } from '../src/shapes.js';
import { lathe, disc } from '../src/geometry.js';
import { ideaBatch, ideaTitle, shapeKey, seededRandom, randomParams } from '../src/ideas.js';
import { runPlannerJob } from '../src/jobs.js';
import { tile, validate, key, components, stackedJoints, improveBond, isConnected } from '../src/tiler.js';
import { planBuild, fitLargest, planIfBuildable, buildIdeas, buildGallery, GALLERY, GROUPS, inventoryStuds, inventoryCount } from '../src/planner.js';
import { colorFor, ROLE_COLORS, ROLE_LABELS, ROLE_LEGO, SWATCHES, WHITE, BASEPLATE_COLOR, DEFAULT_SOLID, isTrans, colorLabel, nearestSolid } from '../src/colors.js';
import { LEGO_COLORS, COLOR_BY_ID, SOLID_COLORS } from '../src/palette.js';
import { TYPE_COLORS, TYPE_LEGO } from '../src/bricks.js';
import { cleanSignText, SIGN_MAX } from '../src/builds/fun.js';
import { layerPlan, isoThumb, brickIcon, WHEEL } from '../src/svg.js';
import { load, save, cleanInventory, emptyInventory } from '../src/store.js';
import { analyzePlan, supportBand } from '../src/analysis.js';
import { ANY, MIXED_GROUPS, assignColors, cleanStock, colorDistance, colorInfo, isColorKey, stockFromSizes, stockTotals } from '../src/stock.js';
import { parseInventory, exportInventory, colorKeyFor, sizeKeyFor, describeImport } from '../src/importer.js';
import { MY_COLLECTION } from '../src/collection.js';
import { readFileSync, readdirSync } from 'node:fs';
import { PACK_FORMAT, planFromPack, facingOf, turnPlan, poolsFromStock, shortfall, stepParts, liftOffsets, typeOf } from '../src/batch/pack.js';
import { poolsFromFile } from '../src/batch/families.js';
import { STEP_GREY, NEW_STROKE } from '../src/svg.js';

let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log(`  ok   ${name}`); }
  catch (err) { fail++; failures.push([name, err]); console.log(`  FAIL ${name}\n       ${err.message}`); }
}
function group(name) { console.log(`\n${name}`); }
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

// Seeded PRNG so property tests are reproducible.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const UNLIMITED = Object.fromEntries(BRICKS.map((b) => [b.id, Infinity]));
// Bricks only (no plates or wheels), so tests choose those explicitly.
const bricksOnly = (inv) => Object.fromEntries(Object.entries(inv).filter(([id]) => BRICK_BY_ID[id]));
const TUB = bricksOnly(INVENTORY_PRESETS.tub);
const HUGE = INVENTORY_PRESETS.huge;

// ---------------------------------------------------------------- dimensions
group('dimensions');
test('2 × 4 brick is 31.8 × 15.8 × 9.6 mm', () => {
  const d = brickDimensions(BRICK_BY_ID['2x4']);
  near(d.length, 31.8, 1e-9); near(d.width, 15.8, 1e-9); near(d.height, 9.6);
  near(d.heightWithStuds, 11.3, 1e-9);
});
test('2 × 2 brick is 15.8 × 15.8 mm and 1 × 1 is 7.8 × 7.8 mm', () => {
  const a = brickDimensions(BRICK_BY_ID['2x2']), b = brickDimensions(BRICK_BY_ID['1x1']);
  near(a.length, 15.8, 1e-9); near(a.width, 15.8, 1e-9);
  near(b.length, 7.8, 1e-9); near(b.width, 7.8, 1e-9);
});
test('width : height is 5 : 6, and five plates equal two studs', () => {
  near(SYSTEM.studPitch / SYSTEM.brickHeight, 5 / 6, 1e-12);
  near(5 * SYSTEM.plateHeight, 2 * SYSTEM.studPitch, 1e-12);
  near(3 * SYSTEM.plateHeight, SYSTEM.brickHeight, 1e-12);
});
test('LDU: stud 20, brick 24, plate 8', () => {
  near(SYSTEM.studPitch / SYSTEM.ldu, 20, 1e-9);
  near(SYSTEM.brickHeight / SYSTEM.ldu, 24, 1e-9);
  near(SYSTEM.plateHeight / SYSTEM.ldu, 8, 1e-9);
});
test('bottom tube touches four studs: 8√2 − 4.8 ≈ 6.51 mm', () => near(TUBE_OUTER_DIAMETER, 6.5137, 1e-4));
test('catalog: 15 types, unique ids and part numbers, w ≤ l', () => {
  assert.equal(BRICKS.length, 15);
  assert.equal(new Set(BRICKS.map((b) => b.id)).size, 15);
  assert.equal(new Set(BRICKS.map((b) => b.part)).size, 15);
  for (const b of BRICKS) { assert.ok(b.w <= b.l); assert.equal(b.studs, b.w * b.l); }
  assert.equal(BRICK_BY_ID['2x4'].part, '3001');
  assert.equal(BRICK_BY_ID['2x2'].part, '3003');
  assert.equal(BRICK_BY_ID['1x1'].part, '3005');
  // The long bricks: design IDs from BrickLink and Rebrickable.
  assert.deepEqual(['1x10', '1x12', '1x16', '2x10'].map((id) => BRICK_BY_ID[id].part), ['6111', '6112', '2465', '3006']);
});
test('long bricks: 1 × 16 is 127.8 mm and 2 × 10 is 79.8 × 15.8 mm', () => {
  near(brickDimensions(BRICK_BY_ID['1x16']).length, 127.8, 1e-9);
  const d = brickDimensions(BRICK_BY_ID['2x10']);
  near(d.length, 79.8, 1e-9); near(d.width, 15.8, 1e-9);
});
test('long bricks tile: a 1 × 16 wall needs only one 1 × 16, a 2 × 10 slab one 2 × 10', () => {
  const wall = new Shape(16, 1); for (let x = 0; x < 16; x++) wall.add(x, 0, 0, 'wall');
  const a = tile(wall, { '1x16': 1 });
  assert.ok(a.ok); assert.deepEqual(a.used, { '1x16': 1 }); assert.deepEqual(validate(wall, a, { '1x16': 1 }), []);
  const slab = new Shape(2, 10); for (let y = 0; y < 10; y++) for (let x = 0; x < 2; x++) slab.add(x, y, 0, 'floor');
  const b = tile(slab, { '2x10': 1 });
  assert.ok(b.ok); assert.equal(b.bricks[0].rot, 1); assert.deepEqual(validate(slab, b, { '2x10': 1 }), []);
});
test('area conversions are consistent', () => {
  const a = areaFromStuds(32, 32);
  near(a.widthMM, 255.8, 1e-9);
  near(a.cm2, (255.8 * 255.8) / 100, 1e-9);
  near(a.in2, a.cm2 * 100 / 645.16, 1e-9);
  near(a.ft2, a.in2 / 144, 1e-12);
  assert.equal(areaFromStuds(0, 5).cm2, 0);
  near(interiorArea(14, 10).widthMM, 112.2, 1e-9);
  near(stackHeightMM(6), 6 * 9.6 + 1.7, 1e-9);
  assert.equal(stackHeightMM(0), 0);
  near(spanMM(1), 7.8, 1e-12);
});

// ---------------------------------------------------------------- tiler
group('tiler');
test('every default build tiles exactly with unlimited bricks', () => {
  for (const b of BUILDS) {
    const shape = b.build(defaultParams(b));
    const r = tile(shape, UNLIMITED);
    assert.ok(r.ok, `${b.id} failed at layer ${r.layer}`);
    assert.deepEqual(validate(shape, r, UNLIMITED), [], b.id);
  }
});
test('a lone cell needs a 1 × 1: fails without one, succeeds with one', () => {
  const s = new Shape(1, 1); s.add(0, 0, 0, 'wall');
  assert.equal(tile(s, { '2x4': 50 }).ok, false);
  const r = tile(s, { '1x1': 1 });
  assert.ok(r.ok); assert.deepEqual(r.used, { '1x1': 1 });
});
test('never uses more than the inventory', () => {
  const s = new Shape(8, 2); for (let z = 0; z < 3; z++) s.rect(0, 0, 8, 2, z, 'wall');
  const inv = { '2x4': 5, '2x2': 2 };
  const r = tile(s, inv);
  assert.ok(r.ok);
  assert.deepEqual(validate(s, r, inv), []);
  assert.ok((r.used['2x4'] || 0) <= 5 && (r.used['2x2'] || 0) <= 2);
});
test('buy mode records exactly the shortfall', () => {
  const shape = BUILD_BY_ID.tower.build(defaultParams(BUILD_BY_ID.tower));
  const inv = { '2x4': 3 };
  const r = tile(shape, inv, { buy: true });
  assert.ok(r.ok);
  for (const b of BRICKS) assert.equal(r.bought[b.id] || 0, Math.max(0, (r.used[b.id] || 0) - (inv[b.id] || 0)), b.id);
});
test('bricks over door and window openings rest on something', () => {
  const p = { ...defaultParams(BUILD_BY_ID.house), width: 20, depth: 14, wallHeight: 7 };
  const shape = BUILD_BY_ID.house.build(p);
  const r = tile(shape, UNLIMITED);
  assert.ok(r.ok);
  assert.deepEqual(validate(shape, r, UNLIMITED), []); // includes the support check
});
test('walls are laid in running bond: under 5% of same-colour joints sit on joints', () => {
  const cases = [
    { width: 24, depth: 16, wallHeight: 10, thick: 1, roof: 'none', door: 'none', windows: false, floor: false },
    { width: 16, depth: 12, wallHeight: 8, thick: 1, roof: 'gable', door: 'single', windows: true, floor: false },
    { width: 20, depth: 20, wallHeight: 8, thick: 2, roof: 'none', door: 'single', windows: true, floor: false },
  ];
  for (const p of cases) {
    const shape = BUILD_BY_ID.house.build(p);
    const r = tile(shape, TUB);
    assert.ok(r.ok);
    // A joint is a boundary between two different bricks in one layer. Count
    // the joints that also exist directly below (a "stacked" joint). Where
    // two colours meet (a window sill against the wall, say) a joint is
    // forced in every course, since one brick never spans two colours, so
    // those are left out.
    const role = (z, c) => shape.layers[z].get(c);
    const at = shape.layers.map(() => new Map());
    r.bricks.forEach((b, i) => { for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) at[b.z].set(key(b.x + k, b.y + j), i); });
    let joints = 0, stacked = 0;
    for (let z = 1; z < shape.layers.length; z++) {
      for (const [c, id] of at[z]) {
        for (const n of [c + 1, c + 4096]) {
          if (!at[z].has(n) || at[z].get(n) === id) continue;
          if (role(z, c) !== role(z, n) || role(z - 1, c) !== role(z - 1, n)) continue;
          joints++;
          const a = at[z - 1].get(c), b = at[z - 1].get(n);
          if (a !== undefined && b !== undefined && a !== b) stacked++;
        }
      }
    }
    assert.ok(joints > 0);
    assert.ok(stacked / joints < 0.05, `${JSON.stringify(p)}: ${stacked}/${joints} joints stacked`);
  }
});
test('stackedJoints: a straight stack counts, a running bond does not, colour boundaries are left out', () => {
  const s = new Shape(4, 1); for (let z = 0; z < 2; z++) s.rect(0, 0, 4, 1, z, 'wall');
  const b = (x, z, dx) => ({ type: `1x${dx}`, x, y: 0, z, rot: 0, dx, dy: 1, role: 'wall' });
  assert.deepEqual(stackedJoints(s, [b(0, 0, 2), b(2, 0, 2), b(0, 1, 2), b(2, 1, 2)]), { joints: 1, stacked: 1 });
  assert.deepEqual(stackedJoints(s, [b(0, 0, 2), b(2, 0, 2), b(0, 1, 1), b(1, 1, 2), b(3, 1, 1)]), { joints: 2, stacked: 0 });
  const two = new Shape(4, 1); for (let z = 0; z < 2; z++) { two.rect(0, 0, 2, 1, z, 'wall'); two.rect(2, 0, 2, 1, z, 'roof'); }
  assert.deepEqual(stackedJoints(two, [b(0, 0, 2), { ...b(2, 0, 2), role: 'roof' }, b(0, 1, 2), { ...b(2, 1, 2), role: 'roof' }]), { joints: 0, stacked: 0 });
});
test('improveBond: re-lays a straight-stacked wall in running bond from the same pile, cells and connection kept', () => {
  const s = new Shape(12, 1); for (let z = 0; z < 4; z++) s.rect(0, 0, 12, 1, z, 'Red');
  const inv = { 'Red|1x4': 12, 'Red|1x2': 4 };
  const bricks = [];
  for (let z = 0; z < 4; z++) for (let x = 0; x < 12; x += 4) bricks.push({ type: '1x4', x, y: 0, z, rot: 0, dx: 4, dy: 1, role: 'Red' });
  const start = { ok: true, bricks, used: { 'Red|1x4': 12 }, bought: {} };
  const opts = { byColor: true, connected: true };
  assert.deepEqual(validate(s, start, inv, { byColor: true }), []);
  assert.equal(stackedJoints(s, bricks).stacked, 6);
  const r = improveBond(s, start, inv, opts);
  assert.deepEqual(validate(s, r, inv, { byColor: true }), []);
  assert.equal(stackedJoints(s, r.bricks).stacked, 0);
  assert.ok(isConnected(s, r.bricks));
  // Nothing to improve: the result is the same arrangement.
  assert.deepEqual(improveBond(s, r, inv, opts).bricks, r.bricks);
  // Out of half bricks: it can only do what the pile allows, and stays exact.
  const tight = improveBond(s, start, { 'Red|1x4': 12 }, opts);
  assert.deepEqual(validate(s, tight, { 'Red|1x4': 12 }, { byColor: true }), []);
});
test('bestBond: never more stacked joints than the plain tiling, exact and in one piece; the plain path is unchanged', () => {
  const p = { ...defaultParams(BUILD_BY_ID.house), width: 16, depth: 12, wallHeight: 8, thick: 2, roof: 'none', door: 'single', windows: true, floor: false };
  const shape = BUILD_BY_ID.house.build(p);
  const plainA = tile(shape, TUB, { connected: true });
  const plainB = tile(shape, TUB, { connected: true, bestBond: false });
  assert.deepEqual(plainA.bricks, plainB.bricks);
  const best = tile(shape, TUB, { connected: true, bestBond: true });
  assert.ok(best.ok);
  assert.deepEqual(validate(shape, best, TUB), []);
  assert.ok(isConnected(shape, best.bricks));
  assert.ok(stackedJoints(shape, best.bricks).stacked <= stackedJoints(shape, plainA.bricks).stacked);
});
test('deterministic: same input, same plan', () => {
  const a = planBuild('castle', {}, TUB), b = planBuild('castle', {}, TUB);
  assert.deepEqual(a.bricks, b.bricks);
});

// ---------------------------------------------------------------- shapes
group('shapes');
test('house has a door gap in the front wall and windows', () => {
  const p = sanitizeParams(BUILD_BY_ID.house, { width: 16, depth: 12, wallHeight: 6, thick: 1, roof: 'none', door: 'single', windows: true, floor: false });
  const s = BUILD_BY_ID.house.build(p);
  assert.equal(s.has(7, 0, 0), false); assert.equal(s.has(8, 0, 0), false); // door
  assert.equal(s.has(7, 0, 5), true); // lintel course above the door
  let windowGaps = 0;
  for (let x = 0; x < 16; x++) if (!s.has(x, 11, 2)) windowGaps++;
  assert.ok(windowGaps >= 2, 'back wall has a window');
});
test('hip roof closes and every course overlaps the one below', () => {
  const s = BUILD_BY_ID.house.build({ width: 20, depth: 14, wallHeight: 4, thick: 1, roof: 'hip', door: false, windows: false, floor: false });
  for (let z = 1; z < s.height; z++) {
    let overlap = 0;
    for (const c of s.layers[z].keys()) if (s.layers[z - 1].has(c)) overlap++;
    assert.ok(overlap > 0, `layer ${z} floats`);
  }
  assert.ok(s.height > 4);
});
test('interior area for a 16 × 12 house with 1-stud walls is 14 × 10', () => {
  const m = BUILD_BY_ID.house.metrics({ width: 16, depth: 12, thick: 1 });
  assert.deepEqual(m.interior, [14, 10]);
});
test('sanitizeParams clamps and coerces', () => {
  const p = sanitizeParams(BUILD_BY_ID.house, { width: '999', depth: -3, thick: '2', roof: 'castle', door: 'revolving', windows: true });
  assert.equal(p.width, 64); assert.equal(p.depth, 4); assert.equal(p.thick, 2);
  assert.equal(p.roof, 'gable'); assert.equal(p.door, 'single'); assert.equal(p.windows, true);
});
test('sanitizeParams maps the old door checkbox onto the door choice', () => {
  assert.equal(sanitizeParams(BUILD_BY_ID.house, { door: false }).door, 'none');
  assert.equal(sanitizeParams(BUILD_BY_ID.house, { door: true }).door, 'single');
  assert.equal(sanitizeParams(BUILD_BY_ID.house, { door: 'double' }).door, 'double');
});
test('sign text is cleaned: upper case, allowed characters only, capped length', () => {
  assert.equal(cleanSignText('hello'), 'HELLO');
  assert.equal(cleanSignText('<b>hi</b>'), 'BHIB');
  assert.equal(cleanSignText('x'.repeat(40)).length, SIGN_MAX);
  assert.equal(sanitizeParams(BUILD_BY_ID.sign, { text: 'Go team!' }).text, 'GO TEAM!');
  const s = BUILD_BY_ID.sign.build({ text: 'AB' });
  const r = tile(s, UNLIMITED, { connected: true });
  assert.ok(r.ok); assert.deepEqual(validate(s, r, UNLIMITED), []);
});
test('every build, every option and every size limit tiles in one piece', () => {
  // One change at a time from the defaults: each int at its min and max, each
  // select option, each checkbox flipped, plus everything at its minimum.
  let n = 0;
  for (const b of BUILDS) {
    const def = defaultParams(b);
    const variants = [Object.fromEntries(b.params.map((d) => [d.key, d.type === 'int' ? d.min : d.default]))];
    for (const d of b.params) {
      if (d.type === 'int') variants.push({ ...def, [d.key]: d.min }, { ...def, [d.key]: d.max });
      if (d.type === 'select') for (const [v] of d.options) variants.push({ ...def, [d.key]: v });
      if (d.type === 'bool') variants.push({ ...def, [d.key]: !d.default });
    }
    for (const v of variants) {
      const p = sanitizeParams(b, v);
      const shape = b.build(p);
      const label = `${b.id} ${JSON.stringify(p)}`;
      assert.ok(shape.cellCount() > 0, `${label}: empty`);
      const r = tile(shape, UNLIMITED, { connected: !shape.baseplate });
      assert.ok(r.ok, `${label}: no tiling at layer ${r.layer}`);
      assert.deepEqual(validate(shape, r, UNLIMITED), [], label);
      if (!shape.baseplate) assert.equal(components(shape, r.bricks), 1, `${label}: comes apart`);
      n++;
    }
  }
  assert.ok(n > 200, `only ${n} variants`);
});
test('every brick colour role a build uses has a colour and a legend label', () => {
  const roles = new Set();
  for (const item of GALLERY) {
    const b = BUILD_BY_ID[item.buildId];
    for (const l of b.build(sanitizeParams(b, item.params)).layers) for (const r of l.values()) roles.add(r);
  }
  for (const r of roles) {
    assert.match(ROLE_COLORS[r] || '', /^#[0-9a-f]{6}$/i, `colour for ${r}`);
    assert.ok(ROLE_LABELS[r], `label for ${r}`);
  }
  assert.ok(roles.size > 30);
});

// ---------------------------------------------------------------- planner
group('planner');
test('empty pile: the whole build is the shopping list', () => {
  const p = planBuild('house', {}, {});
  assert.ok(p.ok); assert.equal(p.buildable, false);
  assert.deepEqual(p.bought, p.used);
  assert.equal(p.boughtCount, p.usedCount);
});
test('big pile: default house needs nothing bought', () => {
  const p = planBuild('house', {}, TUB);
  assert.ok(p.ok && p.buildable, JSON.stringify(p.bought));
});
test('your example pile (10 × 2×4, 4 × 2×2, 8 × 1×1) gets valid ideas', () => {
  const inv = { '2x4': 10, '2x2': 4, '1x1': 8 };
  const ideas = buildIdeas(inv);
  assert.ok(ideas.length > 0);
  for (const i of ideas) {
    assert.equal(i.boughtCount, 0);
    for (const [id, n] of Object.entries(i.used)) assert.ok(n <= (inv[id] || 0), `${i.label} uses ${n} × ${id}`);
  }
});
test('100 × 2×4 alone can make a house with 2-stud walls', () => {
  const plan = fitLargest('house', { width: 12, depth: 12, wallHeight: 4, thick: 2, roof: 'none', door: false, windows: false, floor: false }, { '2x4': 100 });
  assert.ok(plan, 'no house found');
  assert.deepEqual(Object.keys(plan.used), ['2x4']);
  assert.ok(plan.used['2x4'] <= 100);
  assert.ok(plan.interiorStuds[0] >= 4);
});
test('fitLargest output always validates against the pile (property, 40 random piles)', () => {
  const rand = rng(1234);
  for (let t = 0; t < 40; t++) {
    const inv = Object.fromEntries(BRICKS.map((b) => [b.id, rand() < 0.35 ? 0 : Math.floor(rand() * 60)]));
    const build = BUILDS[t % BUILDS.length];
    const plan = fitLargest(build.id, defaultParams(build), inv, { maxAttempts: 4 });
    if (!plan) continue;
    const shape = build.build(plan.params);
    assert.deepEqual(validate(shape, plan, inv), [], `pile ${t} ${build.id}`);
  }
});
test('ideas are ranked by share of the pile used', () => {
  const ideas = buildIdeas(TUB);
  for (let i = 1; i < ideas.length; i++) assert.ok(ideas[i - 1].share >= ideas[i].share);
  assert.ok(ideas.some((i) => i.buildId === 'house'));
});
test('inventory totals', () => {
  assert.equal(inventoryCount({ '2x4': 3, '1x1': 2, bogus: 9 }), 5);
  assert.equal(inventoryStuds({ '2x4': 3, '1x1': 2 }), 26);
});

// ---------------------------------------------------------------- svg + store
group('svg and storage');
test('layer plan draws one group per brick in that layer', () => {
  const p = planBuild('tower', {}, TUB);
  const svg = layerPlan(p, 2);
  const n = p.bricks.filter((b) => b.z === 2).length;
  assert.equal((svg.match(/class="pb"/g) || []).length, n);
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
});
test('iso thumbnail and icons are well-formed SVG', () => {
  const p = planBuild('pyramid', {}, TUB);
  const svg = isoThumb(p);
  assert.ok(/<polygon/.test(svg) && !/NaN/.test(svg));
  for (const b of BRICKS) assert.ok(!/NaN/.test(brickIcon(b.id)));
});
test('storage round-trips and rejects junk', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const st = load(storage);
  assert.deepEqual(st.inventory, emptyInventory());
  st.stock['2x4'] = { 21: 5, 'mix-grey': 2 };
  st.inventory['2x4'] = 7;
  st.inventory.wheels = 3;
  assert.ok(save(st, storage));
  const back = load(storage);
  assert.equal(back.inventory['2x4'], 7);
  assert.deepEqual(back.stock['2x4'], { 21: 5, 'mix-grey': 2 });
  assert.equal(back.inventory.wheels, 3);
  mem.set('brick-planner:v1', '{not json');
  assert.deepEqual(load(storage).inventory, emptyInventory());
  assert.deepEqual(cleanInventory({ '2x4': -4, '1x1': 'abc', '2x2': 3.9, '1x2': 1e9 }), { ...emptyInventory(), '2x2': 3, '1x2': 99999 });
});

// ---------------------------------------------------------------- yards, trees, colours, gallery
group('yards, trees, colours, gallery');
const YARD = { width: 14, depth: 10, wallHeight: 6, thick: 1, roof: 'gable', door: true, windows: true, floor: false, yard: 'auto', trees: 3, path: true };
test('house with a yard sits on the smallest baseplate that fits, with trees and a path', () => {
  assert.equal(houseLot({ ...YARD, trees: 0 }).size, 16, 'no trees: 16 × 16 is enough');
  const lot = houseLot(YARD);
  assert.equal(lot.size, 32, 'trees asked for: needs room in front');
  const s = BUILD_BY_ID.house.build(YARD);
  assert.equal(s.baseplate, 32);
  assert.ok(s.trees >= 1, 'at least one tree fits');
  const doorX = lot.ox + Math.floor(14 / 2) - 1;
  for (let y = 0; y < lot.oy; y++) assert.ok(s.has(doorX, y, 0), `path cell ${y}`);
  assert.equal(s.has(doorX, lot.oy, 0), false, 'door opening is clear');
  const r = tile(s, UNLIMITED);
  assert.ok(r.ok);
  assert.deepEqual(validate(s, r, UNLIMITED), []);
});
test('yard: a house too big for the chosen plate is planned without one', () => {
  assert.equal(houseLot({ ...YARD, width: 40, yard: '32' }), null);
  assert.equal(BUILD_BY_ID.house.build({ ...YARD, width: 40, yard: '32' }).baseplate, 0);
});
test('trees never overlap the house, the path or each other', () => {
  const p = { ...YARD, yard: '48', trees: 16 };
  const s = BUILD_BY_ID.house.build(p);
  const lot = houseLot(p);
  const leaves = s.layers.flatMap((l) => [...l.entries()].filter(([, r]) => r === 'leaves' || r === 'trunk').map(([k]) => k));
  for (const k of leaves) {
    const x = k % 4096, y = Math.floor(k / 4096);
    const inHouse = x >= lot.ox && x < lot.ox + p.width && y >= lot.oy && y < lot.oy + p.depth;
    assert.ok(!inHouse, `tree cell inside house at ${x},${y}`);
  }
  assert.ok(s.trees >= 6 && s.trees <= 16);
  const r = tile(s, UNLIMITED);
  assert.ok(r.ok);
  assert.deepEqual(validate(s, r, UNLIMITED), []);
});
test('small and large trees tile and every canopy course is anchored', () => {
  for (const size of ['small', 'large']) {
    const s = BUILD_BY_ID.tree.build({ treeSize: size });
    const r = tile(s, UNLIMITED);
    assert.ok(r.ok, size);
    assert.deepEqual(validate(s, r, UNLIMITED), [], size);
  }
});
test('garden plants trees on its plate and keeps the path clear', () => {
  const s = BUILD_BY_ID.garden.build({ plate: 32, trees: 5, treeSize: 'small', path: true });
  assert.equal(s.baseplate, 32);
  assert.equal(s.trees, 5);
  for (let y = 0; y < 32; y++) assert.equal(s.layers[0].get(key(15, y)), 'path');
});
test('a missing baseplate goes on the shopping list; an owned one is used', () => {
  const inv = { ...TUB };
  const without = planBuild('garden', { plate: 32, trees: 3, treeSize: 'small', path: false }, inv);
  assert.equal(without.baseplate.owned, false);
  assert.equal(without.buildable, false);
  const withPlate = planBuild('garden', { plate: 32, trees: 3, treeSize: 'small', path: false }, { ...inv, bp32: 1 });
  assert.equal(withPlate.buildable, true);
});
test('yard "auto" prefers a plate you own over a smaller one you lack', () => {
  const plan = planBuild('house', YARD, { ...TUB, bp32: 1 });
  assert.equal(plan.baseplate.size, 32);
  assert.equal(plan.baseplate.owned, true);
});
test('colour modes: multicolour by default, white, one colour, by size', () => {
  const b = { type: '2x4', role: 'roof' };
  assert.equal(colorFor(b, 'white'), WHITE);
  assert.equal(colorFor(b, 'solid', '#1e5aa8'), '#1e5aa8');
  assert.equal(colorFor(b, 'role'), COLOR_BY_ID[21].hex, 'roof is Bright Red');
  assert.equal(colorFor(b, 'type'), COLOR_BY_ID[5].hex, '2×4 is Brick Yellow');
  const st = load({ getItem: () => null, setItem() {} });
  assert.equal(st.colorMode, 'role');
  assert.equal(st.solidColor, DEFAULT_SOLID);
});
test('saves from before multicolour was the default move to it; a chosen mode is kept', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  mem.set('brick-planner:v1', JSON.stringify({ colorMode: 'white', solidColor: '#c91a09' }));
  const old = load(storage);
  assert.equal(old.colorMode, 'role');
  assert.equal(old.solidColor, COLOR_BY_ID[21].hex, 'old red snaps to LEGO Bright Red');
  save({ ...old, colorMode: 'white', colorChosen: true }, storage);
  assert.equal(load(storage).colorMode, 'white');
});

group('LEGO colour palette');
test('palette: unique LEGO numbers, valid hex, the classic colours present', () => {
  assert.ok(LEGO_COLORS.length >= 40, `${LEGO_COLORS.length} colours`);
  assert.equal(new Set(LEGO_COLORS.map((c) => c.id)).size, LEGO_COLORS.length);
  assert.equal(new Set(LEGO_COLORS.map((c) => c.hex)).size, LEGO_COLORS.length, 'every colour looks different');
  for (const c of LEGO_COLORS) assert.match(c.hex, /^#[0-9a-f]{6}$/, c.name);
  const names = { 1: 'White', 21: 'Bright Red', 23: 'Bright Blue', 24: 'Bright Yellow', 26: 'Black', 28: 'Dark Green',
    194: 'Medium Stone Grey', 199: 'Dark Stone Grey', 5: 'Brick Yellow', 192: 'Reddish Brown', 40: 'Transparent' };
  for (const [id, name] of Object.entries(names)) assert.equal(COLOR_BY_ID[id].name, name);
  assert.equal(COLOR_BY_ID[194].common, 'Light Bluish Gray');
  assert.ok(COLOR_BY_ID[40].trans && !COLOR_BY_ID[21].trans);
});
test('every part of every build and every brick size uses a real LEGO colour', () => {
  for (const [role, id] of Object.entries(ROLE_LEGO)) assert.ok(COLOR_BY_ID[id], `${role}: LEGO ${id}`);
  for (const [type, id] of Object.entries(TYPE_LEGO)) assert.equal(TYPE_COLORS[type], COLOR_BY_ID[id].hex, type);
  assert.equal(new Set(Object.values(TYPE_COLORS)).size, BRICKS.length, 'brick sizes stay distinct');
  assert.deepEqual(Object.keys(TYPE_COLORS).sort(), BRICKS.map((b) => b.id).sort(), 'every size has a colour');
  assert.equal(BASEPLATE_COLOR, COLOR_BY_ID[28].hex);
  assert.equal(WHITE, COLOR_BY_ID[1].hex);
  assert.ok(isTrans(ROLE_COLORS.glass) && isTrans(ROLE_COLORS.water) && !isTrans(ROLE_COLORS.wall));
});
test('one-colour choices are every solid LEGO colour, labelled with name and number', () => {
  assert.equal(SWATCHES.length, SOLID_COLORS.length);
  assert.ok(SWATCHES.some(([hex, label]) => hex === COLOR_BY_ID[21].hex && label === 'Bright Red (21)'));
  assert.equal(colorLabel(COLOR_BY_ID[5].hex), 'Brick Yellow (5) · Tan');
  assert.equal(nearestSolid('#0055bf'), COLOR_BY_ID[23].hex);
  assert.equal(nearestSolid('junk'), DEFAULT_SOLID);
});
test('see-through colours are drawn see-through in pictures and plans', () => {
  const p = planBuild('modern', {}, UNLIMITED);
  assert.ok(/fill-opacity/.test(isoThumb(p, { colorMode: 'role' })));
  assert.ok(!/fill-opacity/.test(isoThumb(p, { colorMode: 'white' })));
  const z = p.bricks.find((b) => b.role === 'glass').z;
  assert.ok(/fill-opacity/.test(layerPlan(p, z, { colorMode: 'role' })));
});
test('gallery: every design plans, buy mode never fails, ready ones need nothing', () => {
  for (const inv of [{}, { '2x4': 10, '2x2': 4, '1x1': 8 }, INVENTORY_PRESETS.tub]) {
    const g = buildGallery(inv);
    assert.equal(g.length, GALLERY.length);
    for (const item of g) {
      assert.ok(item.full.ok, `${item.label} failed to plan`);
      if (item.full.buildable) assert.equal(item.full.boughtCount, 0);
      if (item.fit) assert.equal(item.fit.boughtCount, 0);
    }
  }
});
test('gallery with the huge collection: everything is ready', () => {
  const g = buildGallery(HUGE);
  const notReady = g.filter((x) => !x.full.buildable).map((x) => x.label);
  assert.deepEqual(notReady, []);
});
test('gallery: at least 120 designs in nine groups, unique keys, each in one piece', () => {
  assert.ok(GALLERY.length >= 120, `${GALLERY.length} designs`);
  assert.equal(new Set(GALLERY.map((g) => g.key)).size, GALLERY.length);
  const groups = new Set(GALLERY.map((g) => BUILD_BY_ID[g.buildId].group));
  assert.deepEqual([...groups].sort(), ['animals', 'castles', 'fun', 'houses', 'nature', 'space', 'towers', 'town', 'vehicles']);
  assert.deepEqual([...groups].sort(), GROUPS.map(([g]) => g).sort(), 'every group has a heading');
  for (const b of BUILDS) assert.ok(GALLERY.some((g) => g.buildId === b.id), `${b.id} is in the gallery`);
  for (const item of GALLERY) {
    const p = planBuild(item.buildId, item.params, UNLIMITED);
    assert.ok(p.ok, item.label);
    if (!p.baseplate) assert.equal(p.pieces, 1, `${item.label} comes apart`);
  }
});

group('vehicles and wheels');
test('a car needs two wheel sets: short without them, buildable with them', () => {
  const none = planBuild('car', {}, TUB);
  assert.ok(none.ok);
  assert.equal(none.wheels.need, 2);
  assert.equal(none.wheels.short, 2);
  assert.equal(none.buildable, false, 'no wheels, not buildable');
  const withWheels = planBuild('car', {}, { ...TUB, [WHEEL_SET.id]: 2 });
  assert.equal(withWheels.wheels.short, 0);
  assert.equal(withWheels.buildable, true);
  assert.equal(fitLargest('car', {}, { ...TUB, [WHEEL_SET.id]: 1 }), null, 'one wheel set is not enough for any car');
});
test('long trucks and buses get a third axle; boats and rockets have none', () => {
  assert.equal(planBuild('truck', { cargo: 'box', length: 18 }, UNLIMITED).wheels.need, 3);
  assert.equal(planBuild('boat', {}, UNLIMITED).wheels, null);
  assert.equal(planBuild('rocket', {}, UNLIMITED).wheels, null);
});
test('axles sit under the chassis and never overlap', () => {
  for (const item of GALLERY.filter((g) => BUILD_BY_ID[g.buildId].wheeled)) {
    const b = BUILD_BY_ID[item.buildId];
    const s = b.build(sanitizeParams(b, item.params));
    assert.ok(s.wheels.length >= 2, item.label);
    const xs = s.wheels.map((w) => w.x).sort((a, c) => a - c);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 2 * WHEEL.radius, `${item.label}: tyres overlap`); // wheel centres are 1 stud in from x
    for (const w of s.wheels) for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < w.w; dy++) {
      assert.ok(s.has(w.x + dx, w.y + dy, 0), `${item.label}: axle at ${w.x},${w.y} not under the chassis`);
    }
  }
});
test('vehicle pictures draw the wheels', () => {
  const car = planBuild('car', {}, UNLIMITED);
  const tower = planBuild('tower', {}, UNLIMITED);
  const tyres = (svg) => (svg.match(/#202226/gi) || []).length; // the iso tyre colour
  assert.ok(tyres(isoThumb(car)) >= 4, 'four tyre faces at least');
  assert.equal(tyres(isoThumb(tower)), 0);
  assert.ok(!/NaN/.test(isoThumb(car)));
});
test('a missing wheel set goes on the shopping list count', () => {
  const p = planBuild('bus', { length: 20, decks: 1 }, HUGE);
  assert.ok(p.buildable);
  const q = planBuild('bus', { length: 20, decks: 1 }, { ...HUGE, [WHEEL_SET.id]: 1 });
  assert.equal(q.buildable, false);
  assert.equal(q.wheels.short, q.wheels.need - 1);
  assert.equal(q.boughtCount, 0, 'bricks are all there; only wheels are short');
});

// ---------------------------------------------------------------- colours by size
group('bricks by size and colour');
const COLL = parseInventory(MY_COLLECTION);
const brickCount = (stock) => Object.values(stockTotals(stock)).reduce((a, n) => a + n, 0);
test('colour keys: exact LEGO numbers, mixed families, colour not set; junk is not a key', () => {
  assert.ok(isColorKey('21') && isColorKey('mix-grey') && isColorKey(ANY));
  for (const k of ['999', 'mix-teal', '', 'red', '21.5']) assert.ok(!isColorKey(k), k);
  assert.equal(colorInfo('21').kind, 'exact');
  assert.equal(colorInfo('mix-grey').kind, 'mixed');
  assert.equal(colorInfo(ANY).hex, null);
  for (const g of MIXED_GROUPS) for (const id of [g.rep, ...g.members]) assert.ok(COLOR_BY_ID[id], `${g.key}: ${id}`);
});
test('stock is cleaned: sizes known, counts clamped, unknown colours kept as colour not set', () => {
  const s = cleanStock({ '2x4': { 21: 3.7, 999: 2, 'mix-blue': -1, any: 1 }, '9x9': { 21: 4 }, '1x1': 'junk' });
  assert.deepEqual(s['2x4'], { 21: 3, any: 3 });
  assert.deepEqual(s['1x1'], {});
  assert.equal(s['9x9'], undefined);
  assert.deepEqual(cleanStock({ '1x2': { 1: 1e9 } })['1x2'], { 1: 99999 });
  assert.deepEqual(stockFromSizes({ '2x4': 4, '1x1': 0 })['2x4'], { any: 4 });
});
test('saves from before colours were counted keep every brick, colour not set', () => {
  const mem = new Map([['brick-planner:v1', JSON.stringify({ inventory: { '2x4': 12, '1x1': 3, wheels: 2 } })]]);
  const st = load({ getItem: (k) => mem.get(k) ?? null, setItem: () => {} });
  assert.deepEqual(st.stock['2x4'], { any: 12 });
  assert.equal(st.inventory['2x4'], 12);
  assert.equal(st.inventory['1x1'], 3);
  assert.equal(st.inventory.wheels, 2);
});
test('size counts always follow the colour counts', () => {
  const mem = new Map([['brick-planner:v1', JSON.stringify({ inventory: { '2x4': 500 }, stock: { '2x4': { 21: 4, 1: 6 } } })]]);
  const st = load({ getItem: (k) => mem.get(k) ?? null, setItem: () => {} });
  assert.equal(st.inventory['2x4'], 10);
});
test('colour distance: red is nearer dark red than blue; glass prefers glass', () => {
  assert.ok(colorDistance(21, '154') < colorDistance(21, '23'));
  assert.ok(colorDistance(21, '21') === 0);
  assert.ok(colorDistance(40, '42') < colorDistance(40, '1'), 'clear: light blue glass before solid white');
  assert.ok(colorDistance(194, 'mix-grey') === 0, 'a mixed pile sits at its family colour');
});

// A strip of cells, each of one role, as a fake plan for colour matching.
const bricksOf = (spec) => spec.flatMap(([type, role, n]) => Array.from({ length: n }, (_, i) => ({ type, role, x: i, y: 0, z: 0, dx: 1, dy: 1, rot: 0 })));
test('matching: exact first, then a mixed pile of the family, then colour not set, then the closest stand-in', () => {
  // roof wants Bright Red (21); walls want Brick Yellow (5).
  const bricks = bricksOf([['2x4', 'roof', 5], ['2x4', 'wall', 4]]);
  const { bricks: out, report } = assignColors(bricks, { '2x4': { 21: 2, 'mix-red': 1, any: 1, 154: 1, 'mix-tan': 3, 23: 9 } });
  const roof = out.filter((b) => b.role === 'roof').map((b) => b.match);
  assert.deepEqual(roof, ['exact', 'exact', 'mixed', 'any', 'swap']);
  assert.equal(out.filter((b) => b.role === 'roof')[4].stock, '154', 'dark red, not blue, stands in for red');
  assert.deepEqual(out.filter((b) => b.role === 'wall').map((b) => b.match), ['mixed', 'mixed', 'mixed', 'swap']);
  assert.equal(report.swap, 2);
  assert.equal(report.buy, 0);
  assert.deepEqual(report.toBuy, []);
  assert.equal(out[2].color, COLOR_BY_ID[21].hex, 'a brick from the red pile is drawn in the red asked for');
});
test('matching: an exact match is never spent on a stand-in', () => {
  // The roof (red) could use the one dark red as a stand-in, but the dark-red
  // barn walls (154) need it exactly.
  const bricks = bricksOf([['1x2', 'roof', 1], ['1x2', 'barn', 1]]);
  const { bricks: out } = assignColors(bricks, { '1x2': { 154: 1, 23: 1 } });
  assert.equal(out[1].match, 'exact');
  assert.equal(out[0].stock, '23');
});
test('matching: stock is never overspent, and only the size shortage is bought, in the asked colour', () => {
  const rand = rng(77);
  const roles = Object.keys(ROLE_LEGO);
  for (let t = 0; t < 60; t++) {
    const spec = BRICKS.slice(0, 6).map((b) => [b.id, roles[Math.floor(rand() * roles.length)], Math.floor(rand() * 9)]);
    const keys = ['21', '1', '26', '194', 'mix-grey', 'mix-blue', ANY, '40'];
    const stock = Object.fromEntries(BRICKS.map((b) => [b.id, Object.fromEntries(keys.filter(() => rand() < 0.4).map((k) => [k, Math.floor(rand() * 5) + 1]))]));
    const bricks = bricksOf(spec);
    const { bricks: out, report } = assignColors(bricks, stock);
    for (const b of BRICKS) {
      const mine = out.filter((x) => x.type === b.id);
      for (const [k, n] of Object.entries(stock[b.id])) assert.ok(mine.filter((x) => x.stock === k).length <= n, `${b.id} ${k}`);
      const owned = Object.values(stock[b.id]).reduce((a, n) => a + n, 0);
      assert.equal(mine.filter((x) => x.match === 'buy').length, Math.max(0, mine.length - owned), `${b.id} shortage`);
    }
    for (const b of out) assert.match(b.color, /^#[0-9a-f]{6}$/);
    for (const x of report.toBuy) assert.ok(COLOR_BY_ID[x.want]);
    assert.equal(report.toBuy.reduce((a, x) => a + x.n, 0), report.buy);
    assert.equal(report.exact + report.mixed + report.any + report.swap + report.buy, out.length);
  }
});
test('plans: colour report adds up, buying matches the size shortage, Multicolour draws the picked colour', () => {
  for (const key of ['cottage', 'castle', 'firetruck', 'rainbow', 'garden']) {
    const item = GALLERY.find((g) => g.key === key);
    const p = planBuild(item.buildId, item.params, COLL.parts, COLL.stock);
    assert.ok(p.ok, key);
    const c = p.colors;
    assert.equal(c.exact + c.mixed + c.any + c.swap + c.buy, p.usedCount, key);
    assert.equal(c.toBuy.reduce((a, x) => a + x.n, 0), p.boughtCount, `${key}: bought by colour = bought by size`);
    for (const b of p.bricks) assert.equal(colorFor(b, 'role'), b.color);
    const shape = BUILD_BY_ID[item.buildId].build(p.params);
    assert.deepEqual(validate(shape, p, stockTotals(COLL.stock), { buy: true }), [], key);
  }
});
test('plans without colours: every brick is colour not set and drawn in its part colour', () => {
  const p = planBuild('house', {}, TUB);
  assert.equal(p.colors.any + p.colors.buy, p.usedCount);
  for (const b of p.bricks) if (b.match === 'any') assert.equal(b.color, ROLE_COLORS[b.role]);
});
test('gallery with the colour collection: same designs ready as with sizes alone', () => {
  const withColors = buildGallery(COLL.parts, { stock: COLL.stock });
  const sizesOnly = buildGallery({ ...COLL.parts, ...stockTotals(COLL.stock) });
  const ready = (g) => g.filter((x) => x.full.ok && x.full.buildable).map((x) => x.key);
  assert.deepEqual(ready(withColors), ready(sizesOnly));
  assert.ok(ready(withColors).length > 20);
});

// ---------------------------------------------------------------- inventory files
group('inventory files');
test('my collection: everything the 8 December file owns, gift boxes included: 2,498 bricks in 15 sizes, 10 wheel sets, a 48 × 48 baseplate', () => {
  const t = stockTotals(COLL.stock);
  assert.equal(brickCount(COLL.stock), 2498);
  assert.equal(COLL.report.sizes, 15);
  assert.deepEqual(t, { '1x1': 231, '1x2': 462, '1x3': 13, '1x4': 156, '1x6': 23, '1x8': 11, '1x10': 5, '1x12': 6, '1x16': 2, '2x2': 667, '2x3': 138, '2x4': 698, '2x6': 69, '2x8': 13, '2x10': 4 });
  // Everyday bricks by family as the file counts them, gift-box bricks exact.
  assert.equal(COLL.stock['2x4']['mix-grey'], 84);
  assert.equal(COLL.stock['2x4']['26'], 41 + 32, 'Black: 41 everyday + 32 from set 11045');
  assert.equal(COLL.stock['2x4']['119'], 36, 'Lime, from the gift boxes');
  assert.equal(COLL.stock['1x1']['113'], 6, 'Translucent dark pink');
  assert.equal(COLL.stock['1x1']['42'], 6, 'Translucent light blue');
  assert.equal(COLL.parts.wheels, 10);
  assert.equal(COLL.parts.bp48, 1);
  assert.equal(COLL.report.wheelsFrom, 'Wheels and axle assemblies');
  assert.deepEqual(COLL.report.unknownColors, []);
});
test('my collection is generated from the inventory file: same bricks by size and colour family as the file\'s owned total', () => {
  const file = JSON.parse(readFileSync(new URL('../batch/inventory-source.json', import.meta.url), 'utf8'));
  assert.deepEqual(poolsFromStock(COLL.stock).pools, poolsFromFile(file, { owned: true }).pools);
  assert.equal(poolsFromStock(COLL.stock).unknown, 0);
  // Without the gift boxes, the file's top level: the everyday bricks only.
  const everyday = Object.values(poolsFromFile(file).pools).reduce((a, n) => a + n, 0);
  assert.equal(everyday, 1522);
});
test('ownership files load too, and their square baseplates; other foundations are reported, not guessed', () => {
  const r = parseInventory({ format: 'brick-vault-owned-inventory-v1', bricks: { '2x4': { 'Dark Pink': 2, 'Translucent light blue': 1 } },
    foundations: { verifiedFoundations: [{ size: '48 × 48', kind: 'Thin baseplate', count: 1 }, { size: '12 × 24', kind: 'Full brick high', count: 2 }] } });
  assert.equal(r.stock['2x4']['221'], 2);
  assert.equal(r.stock['2x4']['42'], 1);
  assert.equal(r.parts.bp48, 1);
  assert.deepEqual(r.report.ignored, [['12 × 24 full brick high', 2]]);
  assert.match(describeImport(r), /1 baseplate\b/);
  assert.throws(() => parseInventory({ format: 'something-else', bricks: {} }), /Unknown inventory format/);
});
test('file colour names: families are mixed piles; exact names, numbers and everyday names are exact', () => {
  assert.equal(colorKeyFor('Grey'), 'mix-grey');
  assert.equal(colorKeyFor('gray (mixed)'), 'mix-grey');
  assert.equal(colorKeyFor('Green'), 'mix-green', 'a family, not LEGO Dark Green');
  assert.equal(colorKeyFor('Bright Red'), '21');
  assert.equal(colorKeyFor('Light Bluish Gray'), '194');
  assert.equal(colorKeyFor('Whatever (154)'), '154');
  assert.equal(colorKeyFor('Clear'), '40');
  assert.equal(colorKeyFor('Translucent yellow'), '44');
  assert.equal(colorKeyFor('White'), '1');
  assert.equal(colorKeyFor('Unsorted'), ANY);
  assert.equal(colorKeyFor('Glow in the dark'), null);
});
test('file sizes: either order, × or x; unknown sizes are left out and reported', () => {
  assert.equal(sizeKeyFor('4x2'), '2x4');
  assert.equal(sizeKeyFor('1 × 16'), '1x16');
  assert.equal(sizeKeyFor('1x5'), null);
  const r = parseInventory({ bricks: { '1x5': { Red: 3 }, '2x4': { 'Glow in the dark': 2, Red: 1 }, '2x2': 7 } });
  assert.deepEqual(r.report.skippedSizes, [['1x5', 3]]);
  assert.deepEqual(r.report.unknownColors, [['Glow in the dark', 2]]);
  assert.deepEqual(r.stock['2x4'], { any: 2, 'mix-red': 1 });
  assert.deepEqual(r.stock['2x2'], { any: 7 });
  assert.match(describeImport(r), /left out: 1x5 \(3\)/);
});
test('file: export then import gives back the same bricks, wheel sets and baseplates', () => {
  const inv = { ...emptyInventory(), ...COLL.parts, bp32: 2 };
  const back = parseInventory(exportInventory(COLL.stock, inv));
  assert.deepEqual(back.stock, COLL.stock);
  assert.equal(back.parts.wheels, 10);
  assert.equal(back.parts.bp32, 2);
});
test('file: junk is refused with a clear message', () => {
  assert.throws(() => parseInventory('{nope'), /not valid JSON/);
  assert.throws(() => parseInventory('{"a":1}'), /no "bricks" section/);
  assert.throws(() => parseInventory('{"format":"other","bricks":{}}'), /Unknown inventory format/);
});

group('more designs (v8)');
const MINE = { ...stockTotals(COLL.stock), ...COLL.parts };
test('lathe: a course wider than the one below is laid square; shrinking courses stay round', () => {
  const s = new Shape(10, 10);
  lathe(s, 5, 5, [6, 8, 8, 6], 0, 'x');
  const n = (z) => s.layers[z].size;
  assert.equal(n(0), 36, 'under a growing course: square 6 × 6');
  assert.equal(n(1), 64, 'growing course: square 8 × 8');
  assert.ok(n(2) < 64 && n(3) < 36, 'courses that do not grow are round');
  const r = tile(s, UNLIMITED, { connected: true });
  assert.ok(r.ok); assert.equal(components(s, r.bricks), 1);
  // The round version of the same profile cannot be laid: that is why.
  const round = new Shape(10, 10);
  [6, 8].forEach((d, z) => disc(round, 5, 5, d, z, 'x'));
  assert.equal(tile(round, UNLIMITED, { connected: true }).ok, false);
});
test('fitLargest finds a size low on a long ladder within the gallery\'s attempt limit', () => {
  // The full gallery office tower needs about 190 more 1 × 1 bricks than the
  // pile has; the skyscraper ladder has 22 sizes, and the gallery allows 6
  // attempts.
  const office = GALLERY.find((g) => g.key === 'office');
  assert.equal(planBuild(office.buildId, office.params, MINE, COLL.stock).buildable, false);
  assert.ok(BUILD_BY_ID[office.buildId].ladder(office.params).length >= 20, 'a long ladder');
  const f = fitLargest(office.buildId, office.params, MINE, { maxAttempts: 6, stock: COLL.stock });
  assert.ok(f && f.buildable && f.boughtCount === 0, 'a smaller tower fits');
  assert.ok(f.params.tierHeight < office.params.tierHeight);
});
test('every new design can be built from my collection in some size, in one piece', () => {
  const NEW_GROUPS = new Set(['town', 'space', 'animals']);
  const NEW_TYPES = new Set(['ship', 'submarine', 'igloo', 'mushroom', 'cactus', 'volcano', 'heart', 'chess', 'trophy', 'vase', 'tent']);
  const items = GALLERY.filter((g) => NEW_TYPES.has(g.buildId) || NEW_GROUPS.has(BUILD_BY_ID[g.buildId].group));
  assert.ok(items.length >= 45, `${items.length} new designs`);
  for (const item of items) {
    const full = planBuild(item.buildId, item.params, MINE, COLL.stock);
    const plan = full.buildable ? full : fitLargest(item.buildId, item.params, MINE, { maxAttempts: 6, stock: COLL.stock });
    assert.ok(plan && plan.buildable, `${item.label}: nothing fits`);
    assert.equal(plan.boughtCount, 0, item.label);
    assert.equal(plan.pieces, 1, `${item.label} comes apart`);
  }
});

group('ideas feed');
test('feed: every idea is buildable from my bricks with nothing to buy, in one piece, ranked by share', () => {
  const { ideas, exhausted } = ideaBatch(MINE, { stock: COLL.stock, seed: 7, batch: 0, timeBudgetMs: Infinity, drawBudgetMs: Infinity });
  assert.equal(exhausted, false);
  assert.equal(ideas.length, 12);
  for (const x of ideas) {
    assert.ok(x.buildable && x.boughtCount === 0, x.title);
    assert.equal(x.pieces, 1, `${x.title} comes apart`);
    const again = planBuild(x.buildId, x.params, MINE, COLL.stock);
    assert.ok(again.buildable, `${x.title} replans as buildable`);
    assert.ok(x.share > 0 && x.share <= 1);
  }
  for (let i = 1; i < ideas.length; i++) assert.ok(ideas[i - 1].share >= ideas[i].share, 'biggest share first');
  assert.ok(new Set(ideas.map((x) => x.buildId)).size >= 6, 'a batch mixes kinds of design');
});
test('feed: the same seed and batch give the same ideas; batches never repeat a model', () => {
  const opts = { stock: COLL.stock, seed: 99, timeBudgetMs: Infinity, drawBudgetMs: Infinity };
  const a = ideaBatch(MINE, { ...opts, batch: 0 }).ideas.map((x) => x.key);
  assert.deepEqual(ideaBatch(MINE, { ...opts, batch: 0 }).ideas.map((x) => x.key), a);
  const seen = [];
  for (let b = 0; b < 8; b++) seen.push(...ideaBatch(MINE, { ...opts, batch: b, seen: [...seen] }).ideas.map((x) => x.key));
  assert.equal(new Set(seen).size, seen.length, 'no repeats');
  assert.ok(seen.length >= 90, `${seen.length} ideas in 8 batches`);
});
test('feed: an idea that comes apart is never offered; the gallery still shows it with a note', () => {
  // With only 1 × 1 bricks, no two bricks side by side are joined: stairs
  // come apart into columns.
  const ones = { '1x1': 300 };
  const stairs = { steps: 6, width: 4 };
  const loose = planIfBuildable('stairs', stairs, ones);
  assert.ok(loose && loose.pieces > 1, 'the plan exists, in pieces');
  assert.equal(planIfBuildable('stairs', stairs, ones, undefined, { whole: true }), null);
  assert.equal(fitLargest('stairs', stairs, ones, { maxAttempts: 6, whole: true }), null);
  const { ideas } = ideaBatch(ones, { seed: 1, batch: 0, timeBudgetMs: Infinity, drawBudgetMs: Infinity });
  assert.ok(ideas.every((x) => x.pieces === 1), ideas.filter((x) => x.pieces > 1).map((x) => x.title).join(', '));
});
test('a deadline stops planning: past it, tiling gives up marked timedOut, and the feed\'s planners return nothing', () => {
  const shape = BUILD_BY_ID.tower.build(sanitizeParams(BUILD_BY_ID.tower, {}));
  const done = tile(shape, MINE, { connected: true });
  assert.ok(done.ok, 'fits with no deadline');
  const r = tile(shape, MINE, { connected: true, deadline: 0 });
  assert.equal(r.ok, false);
  assert.equal(r.timedOut, true);
  assert.equal(planIfBuildable('tower', {}, MINE, COLL.stock, { deadline: 0 }), null);
  assert.equal(fitLargest('tower', {}, MINE, { stock: COLL.stock, deadline: 0 }), null);
  assert.ok(planIfBuildable('tower', {}, MINE, COLL.stock, { deadline: Date.now() + 60000 }), 'a deadline far off changes nothing');
  // A feed batch whose draws all run out of time is empty but not exhausted:
  // they might have fitted.
  const r2 = ideaBatch(MINE, { stock: COLL.stock, seed: 5, batch: 0, tries: 6, timeBudgetMs: Infinity, drawBudgetMs: -1 });
  assert.deepEqual([r2.ideas.length, r2.exhausted], [0, false]);
});
test('feed: no bricks, no ideas; a tiny pile runs out without failing', () => {
  assert.deepEqual(ideaBatch({}, {}), { ideas: [], tried: 0, exhausted: true });
  const tiny = { '1x2': 3 };
  const seen = [];
  let r;
  for (let b = 0; b < 6; b++) {
    r = ideaBatch(tiny, { seed: 3, batch: b, seen: [...seen], timeBudgetMs: Infinity, drawBudgetMs: Infinity });
    for (const x of r.ideas) { assert.ok(x.buildable); assert.ok(x.usedCount <= 3); seen.push(x.key); }
    if (r.exhausted) break;
  }
  assert.equal(r.exhausted, true);
});
test('feed: a model is known by its shape, and titles come from the options', () => {
  assert.equal(shapeKey('animal', { species: 'dog', scale: 1 }), shapeKey('animal', { species: 'dog', scale: 1 }));
  assert.notEqual(shapeKey('animal', { species: 'dog', scale: 1 }), shapeKey('animal', { species: 'cat', scale: 1 }));
  assert.deepEqual(ideaTitle('animal', { species: 'giraffe', scale: 2 }), { title: 'Giraffe', details: ['Size: Big'] });
  assert.equal(ideaTitle('chess', { piece: 'queen', color: 'chess-b' }).title, 'Giant queen');
  assert.equal(ideaTitle('vase', { shape: 'amphora', color: 'body' }).title, 'Amphora vase');
  assert.deepEqual(ideaTitle('tent', { length: 10, width: 8 }).details, ['Width: 8 studs'], 'units are not repeated');
  assert.equal(ideaTitle('sign', { text: 'HI' }).title, 'Name sign: “HI”');
  const r = seededRandom(5), r2 = seededRandom(5);
  for (let i = 0; i < 5; i++) { const v = r(); assert.equal(v, r2()); assert.ok(v >= 0 && v < 1); }
  for (const b of BUILDS) { const p = randomParams(b, seededRandom(1)); assert.deepEqual(sanitizeParams(b, p), p, b.id); }
});
test('jobs: one dispatcher for the worker and the no-worker fallback', () => {
  const r = runPlannerJob('feed', { inventory: MINE, stock: COLL.stock, seed: 1, batch: 0, seen: [] });
  assert.ok(r.ideas.length > 0);
  assert.ok(runPlannerJob('plan', { buildId: 'tent', params: {}, inventory: UNLIMITED }).ok);
  assert.throws(() => runPlannerJob('nope', {}), /Unknown job/);
});

group('plan analysis (debug checks)');
const brick = (type, x, y, z, rot = false) => {
  const t = BRICK_BY_ID[type];
  const [dx, dy] = rot ? [t.w, t.l] : [t.l, t.w];
  return { type, x, y, z, dx, dy, rot, role: 'wall' };
};
test('analysis: support, weak and floating bricks', () => {
  // A 2×4 on the ground; a 2×2 across its corner (one stud: 1 row × 1 column); a 1×1 in the air.
  const plan = { bricks: [brick('2x4', 0, 0, 0), brick('2x2', 3, 1, 1), brick('1x1', 10, 10, 1)] };
  const a = analyzePlan(plan);
  assert.deepEqual([...a.below], [0, 1, 0]);
  assert.equal(a.above[0], 1);
  assert.deepEqual(a.weak, [1]);
  assert.deepEqual(a.floating, [2]);
  assert.equal(supportBand(a, 0, plan.bricks[0]), 'ground');
  assert.equal(supportBand(a, 1, plan.bricks[1]), 'weak');
  assert.equal(supportBand(a, 2, plan.bricks[2]), 'floating');
  // A 1×1 on one stud is fully held, not weak; a 2×4 on two studs is partly held.
  const b = analyzePlan({ bricks: [brick('2x4', 0, 0, 0), brick('1x1', 0, 0, 1), brick('2x4', 2, 1, 1)] });
  assert.deepEqual(b.weak, []);
  assert.equal(supportBand(b, 1, brick('1x1', 0, 0, 1)), 'strong');
  assert.equal(supportBand(b, 2, brick('2x4', 2, 1, 1)), 'partial');
  assert.equal(a.pieces, 2, 'the floating brick is its own piece');
  assert.deepEqual(a.perLayer, [1, 2]);
});
test('analysis: overlaps are found', () => {
  const a = analyzePlan({ bricks: [brick('2x4', 0, 0, 0), brick('1x1', 2, 1, 0)] });
  assert.equal(a.overlaps.length, 1);
  assert.deepEqual(a.overlaps[0], [0, 1, 2, 1, 0]);
});
test('analysis: stacked joints versus running bond', () => {
  // Two 1×2s side by side, twice, stacked straight: the joint at x = 2 stacks.
  const straight = analyzePlan({ bricks: [brick('1x2', 0, 0, 0), brick('1x2', 2, 0, 0), brick('1x2', 0, 0, 1), brick('1x2', 2, 0, 1)] });
  assert.equal(straight.joints, 2);
  assert.equal(straight.stackedJoints, 1);
  // Offset by one stud on top: no joint sits on a joint.
  const bond = analyzePlan({ bricks: [brick('1x2', 0, 0, 0), brick('1x2', 2, 0, 0), brick('1x1', 0, 0, 1), brick('1x2', 1, 0, 1), brick('1x1', 3, 0, 1)] });
  assert.equal(bond.stackedJoints, 0);
  assert.equal(bond.pieces, 1);
});
test('analysis: bricks on a baseplate are one piece', () => {
  const plan = { baseplate: { size: 16 }, bricks: [brick('1x1', 0, 0, 0), brick('1x1', 5, 5, 0)] };
  assert.equal(analyzePlan(plan).pieces, 1);
  assert.equal(analyzePlan({ bricks: plan.bricks }).pieces, 2);
});
test('analysis agrees with the planner on every gallery design: no overlaps, nothing floating, same piece count', () => {
  for (const item of buildGallery(HUGE)) {
    for (const p of [item.full, item.fit].filter(Boolean)) {
      const a = analyzePlan(p);
      assert.equal(a.overlaps.length, 0, `${item.label}: overlaps`);
      assert.deepEqual(a.floating, [], `${item.label}: floating bricks`);
      assert.equal(a.pieces, p.pieces, `${item.label}: pieces`);
      assert.equal(a.bricks, p.usedCount, `${item.label}: brick count`);
      assert.equal(a.layers, p.layers, `${item.label}: layers`);
    }
  }
});

group('accessibility');
test('theme colours keep WCAG AA contrast (4.5:1) for text, in light and dark', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const vars = (block) => {
    const out = {};
    for (const [, k, v] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[k] = v.trim();
    return out;
  };
  const light = vars(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)')));
  const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
  const dark = { ...light, ...vars(css.slice(darkStart, css.indexOf('\n}\n', darkStart))) };
  const resolve = (t, k) => { let v = t[k]; while (v && v.startsWith('var(')) v = t[v.slice(6, -1)]; return v; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lum = (h) => { const [r, g, b] = rgb(h).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  // color-mix(in srgb, a t%, b), as the badges use it
  const mix = (a, b, t) => `#${rgb(a).map((v, i) => Math.round((v * t + rgb(b)[i] * (1 - t)) * 255).toString(16).padStart(2, '0')).join('')}`;
  for (const [name, t] of [['light', light], ['dark', dark]]) {
    const c = (k) => resolve(t, k);
    const pairs = [
      ['text on bg', c('text'), c('bg')], ['dim on bg', c('dim'), c('bg')], ['dim on surface2', c('dim'), c('surface2')],
      ['white on accent', '#ffffff', c('accent')], ['white on accent-hi', '#ffffff', c('accent-hi')],
      ['white on blue', '#ffffff', c('blue')], ['white on blue-hi', '#ffffff', c('blue-hi')],
      ['ready badge', c('good-ink'), mix(c('good'), c('surface'), 0.14)], ['short badge', c('warn-ink'), mix(c('warn'), c('surface'), 0.13)],
      ['warn on surface', c('warn'), c('surface')], ['bad on surface', c('bad'), c('surface')], ['link on surface', c('link'), c('surface')],
    ];
    for (const [label, fg, bg] of pairs) {
      assert.match(fg, /^#[0-9a-f]{6}$/i, `${name} ${label}: ${fg}`);
      const r = ratio(fg, bg);
      assert.ok(r >= 4.5, `${name}: ${label} is ${r.toFixed(2)}:1`);
    }
  }
});

group('model pack (batch/brick-batch-100.json)');
const PACK = JSON.parse(readFileSync(new URL('../batch/brick-batch-100.json', import.meta.url), 'utf8'));
// The planning pile, worked out here independently of tools/pile.mjs: the
// inventory file, capped by the app's My collection, size and colour family.
const FILE_POOLS = poolsFromFile(JSON.parse(readFileSync(new URL('../batch/inventory-source.json', import.meta.url), 'utf8')), { owned: true }).pools;
const MY_FAMILY_POOLS = poolsFromStock(parseInventory(MY_COLLECTION).stock).pools;
const cellsOfBrick = (b) => { const out = []; for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) out.push(`${b.x + k},${b.y + j},${b.z}`); return out; };

test('pack: format, at least 100 models, 30 quick / 40 medium / 30 big, 10+ categories, unique stable ids', () => {
  assert.equal(PACK.format, PACK_FORMAT);
  const ms = PACK.models;
  assert.ok(ms.length >= 100, `${ms.length} models`);
  const by = (k) => ms.reduce((o, m) => ((o[m[k]] = (o[m[k]] || 0) + 1), o), {});
  const size = by('size');
  assert.ok(size.quick >= 30 && size.medium >= 40 && size.big >= 30, JSON.stringify(size));
  assert.ok(Object.keys(by('category')).length >= 10);
  assert.equal(new Set(ms.map((m) => m.id)).size, ms.length);
  for (const m of ms) assert.match(m.id, /^b100-[a-z0-9-]+$/);
  assert.ok(ms.some((m) => m.who === 'solo') && ms.some((m) => m.who === 'together'));
  assert.ok(ms.some((m) => m.modules.some((x) => x.kind === 'liftoff')) && ms.some((m) => m.modules.some((x) => x.kind === 'separate')));
  assert.equal(PACK.checks.digitalOnly, true);
});

test('pack: every model sits in its size class, its steps cover every brick once in order, and no two bricks overlap', () => {
  for (const m of PACK.models) {
    const s = PACK.sizes[m.size];
    assert.ok(m.coreBricks >= s.min && m.coreBricks <= s.max, `${m.id}: ${m.coreBricks} bricks for ${m.size}`);
    assert.equal(m.totalBricks, m.bricks.length, m.id);
    let at = 0;
    for (const [a, b] of m.steps) { assert.equal(a, at, `${m.id}: steps leave a gap`); assert.ok(b > a && b - a <= 8, `${m.id}: step of ${b - a}`); at = b; }
    assert.equal(at, m.bricks.length, `${m.id}: steps stop short`);
    const plan = planFromPack(m);
    const seen = new Set();
    for (const b of plan.bricks) {
      assert.ok(BRICK_BY_ID[b.type], `${m.id}: no ${b.type} brick`);
      assert.ok(b.x >= 0 && b.y >= 0 && b.z >= 0 && b.x + b.dx <= m.footprint[0] && b.y + b.dy <= m.footprint[1] && b.z < m.layers, `${m.id}: brick outside the footprint`);
      for (const c of cellsOfBrick(b)) { assert.ok(!seen.has(c), `${m.id}: overlap at ${c}`); seen.add(c); }
    }
  }
});

test('pack: bills of materials match the bricks and never ask for more than the file or My collection holds', () => {
  for (const m of PACK.models) {
    const count = {}, core = {};
    for (const [, , , dx, dy, fam, mod] of m.bricks) {
      const k = `${fam}|${typeOf(dx, dy)}`;
      count[k] = (count[k] || 0) + 1;
      if (m.modules[mod].kind !== 'addon') core[k] = (core[k] || 0) + 1;
    }
    assert.deepEqual(count, m.bom, `${m.id}: BOM`);
    assert.deepEqual(core, m.bomCore, `${m.id}: core BOM`);
    assert.deepEqual(shortfall(m.bom, FILE_POOLS), [], `${m.id}: more than the inventory file`);
    assert.deepEqual(shortfall(m.bom, MY_FAMILY_POOLS), [], `${m.id}: more than My collection`);
  }
});

test('pack: at every step every brick above the table sits on a brick placed before it (its own section, or the main build)', () => {
  for (const m of PACK.models) {
    const plan = planFromPack(m);
    const placed = new Map();
    for (const [a, b] of m.steps) {
      for (let i = a; i < b; i++) {
        const br = plan.bricks[i];
        if (br.lz === 0) continue;
        const main = m.modules[br.module].kind === 'main';
        const held = cellsOfBrick({ ...br, z: br.z - 1 }).some((c) => placed.has(c) && (main || placed.get(c) === br.module));
        assert.ok(held, `${m.id}: step brick ${i} (${br.type} at ${br.x},${br.y},${br.z}) floats`);
      }
      for (let i = a; i < b; i++) for (const c of cellsOfBrick(plan.bricks[i])) placed.set(c, plan.bricks[i].module);
    }
  }
});

test('pack: running bond: no model over 10% stacked joints, under 2% across the batch, and the figures match its QA stats', () => {
  // Worked out here from the frozen bricks alone: a joint between two bricks
  // of one colour and section, over two cells of one colour in that section,
  // is stacked when those two cells are two different bricks.
  let J = 0, S = 0;
  for (const m of PACK.models) {
    const at = new Map();
    m.bricks.forEach(([x, y, z, dx, dy], i) => { for (let j = 0; j < dy; j++) for (let k = 0; k < dx; k++) at.set(`${x + k},${y + j},${z}`, i); });
    let joints = 0, stacked = 0;
    for (const [c, i] of at) {
      const [x, y, z] = c.split(',').map(Number);
      if (z === 0) continue;
      const [, , , , , role, mod] = m.bricks[i];
      for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
        const o = at.get(`${nx},${ny},${z}`);
        if (o === undefined || o === i || m.bricks[o][5] !== role || m.bricks[o][6] !== mod) continue;
        const a = at.get(`${x},${y},${z - 1}`), b = at.get(`${nx},${ny},${z - 1}`);
        if (a === undefined || b === undefined) continue;
        const A = m.bricks[a], B = m.bricks[b];
        if (A[5] !== B[5] || A[6] !== mod || B[6] !== mod) continue;
        joints++;
        if (a !== b) stacked++;
      }
    }
    assert.equal(joints, m.qa.stats.joints, `${m.id}: joints`);
    assert.equal(stacked, m.qa.stats.stackedJoints, `${m.id}: stacked joints`);
    assert.ok(!joints || stacked / joints <= 0.1, `${m.id}: ${stacked} of ${joints} joints stacked`);
    assert.equal(m.qa.warnings.some((w) => w.startsWith('bond:')), joints > 0 && stacked / joints > 0.05, `${m.id}: bond warning`);
    J += joints; S += stacked;
  }
  assert.ok(S / J < 0.02, `${S} of ${J} joints stacked across the batch`);
  assert.equal(PACK.checks.bond.joints, J);
  assert.equal(PACK.checks.bond.stacked, S);
});
test('pack: a picture is drawn from every model, turned to its entrance', () => {
  for (const m of PACK.models) {
    const svg = isoThumb(turnPlan(planFromPack(m), m.facing), { colorMode: 'role', size: 120 });
    assert.ok((svg.match(/<polygon/g) || []).length > 20, `${m.id}: picture is nearly empty`);
  }
});

test('entrance side: first door that is not a back door, judged by what you can see out of it', () => {
  const door = (o) => ({ type: 'door', id: 'd', w: 2, h: 4, t: 2, z: 0, label: '', ...o });
  assert.equal(facingOf([], [10, 10]), 'front');
  assert.equal(facingOf([door({ x: 4, y: 0, axis: 'x' })], [10, 10]), 'front');
  assert.equal(facingOf([door({ x: 4, y: 8, axis: 'x' })], [10, 10]), 'back');
  assert.equal(facingOf([door({ x: 0, y: 4, axis: 'y' })], [10, 10]), 'left');
  assert.equal(facingOf([door({ x: 8, y: 4, axis: 'y', label: 'Back door' }), door({ x: 0, y: 4, axis: 'y', id: 'e' })], [10, 10]), 'left');
  // A door in the middle opening onto a clear front, with the room's far wall behind it.
  const wall = [{ x: 0, y: 9, z: 0, dx: 10, dy: 1, module: 0 }, { x: 0, y: 9, z: 1, dx: 10, dy: 1, module: 0 }];
  assert.equal(facingOf([door({ x: 4, y: 4, axis: 'x' })], [10, 10], wall), 'front');
  // A parked car (a separate model) in front of the door doesn't turn the view round.
  const car = { x: 4, y: 1, z: 0, dx: 2, dy: 2, module: 1 };
  assert.equal(facingOf([door({ x: 4, y: 4, axis: 'x' })], [10, 10], [...wall, car], [{ kind: 'main' }, { kind: 'separate' }]), 'front');
});

test('turning a plan to face a side is a rotation: cells kept, four quarter turns come back, never a mirror image', () => {
  const plan = planFromPack(PACK.models.find((m) => m.id === 'b100-car-ferry'));
  const key = (p) => p.bricks.map((b) => `${b.x},${b.y},${b.z},${b.dx},${b.dy}`).sort().join(' ');
  let p = plan;
  for (let i = 0; i < 4; i++) p = turnPlan(p, 'left');
  assert.equal(key(p), key(plan));
  assert.equal(key(turnPlan(turnPlan(plan, 'left'), 'right')), key(plan));
  assert.equal(key(turnPlan(turnPlan(plan, 'left'), 'left')), key(turnPlan(plan, 'back')));
  // Handedness: an L of three cells keeps its turn direction.
  const L = { footprintStuds: [2, 2], bricks: [{ x: 0, y: 0, z: 0, dx: 1, dy: 1 }, { x: 1, y: 0, z: 0, dx: 1, dy: 1 }, { x: 0, y: 1, z: 0, dx: 1, dy: 1 }] };
  const cross = (q) => { const [a, b, c] = q.bricks; return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); };
  for (const side of ['left', 'right', 'back']) assert.equal(cross(turnPlan(L, side)), cross(L), side);
  assert.equal(turnPlan(plan, 'front'), plan);
});

test('your pile by colour family: mixed piles and exact colours counted, colour not set and colours of no family left out', () => {
  // 191 sits in both the yellow and the orange mixed groups: it counts only
  // in its own family. Aqua (323) belongs to no family the packs use.
  const { pools, unknown } = poolsFromStock({ '2x4': { 'mix-grey': 5, 1: 2, 199: 3, 191: 4, 323: 3, any: 6 }, '1x1': { 40: 2, 44: 1, 26: 7 }, bogus: { 1: 9 } });
  assert.deepEqual(pools, { 'Grey|2x4': 8, 'White|2x4': 2, 'LightOrange|2x4': 4, 'Clear|1x1': 2, 'TYellow|1x1': 1, 'Black|1x1': 7 });
  assert.equal(unknown, 9);
  assert.deepEqual(shortfall({ 'Grey|2x4': 10, 'White|2x4': 1, 'Red|1x2': 2 }, pools), [{ fam: 'Red', type: '1x2', need: 2, have: 0 }, { fam: 'Grey', type: '2x4', need: 10, have: 8 }], 'biggest gap first, then by size');
});

test('step parts and lift-off view: parts per step add up; lift-off sections rise in order and riders go with them', () => {
  const m = PACK.models.find((x) => x.id === 'b100-apartments');
  const plan = planFromPack(m);
  let n = 0;
  for (const s of plan.steps) n += stepParts(plan, s).reduce((a, r) => a + r.n, 0);
  assert.equal(n, plan.bricks.length);
  const raise = liftOffsets(plan, 3);
  const lifts = plan.modules.map((x, i) => i).filter((i) => plan.modules[i].kind === 'liftoff');
  assert.ok(lifts.length >= 2);
  const raiseOf = (mi) => raise[plan.bricks.findIndex((b) => b.module === mi)];
  assert.ok(plan.bricks.every((b, i) => plan.modules[b.module].kind !== 'main' || raise[i] === 0));
  const byBase = lifts.map((mi) => [Math.min(...plan.bricks.filter((b) => b.module === mi).map((b) => b.z)), raiseOf(mi)]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < byBase.length; i++) assert.ok(byBase[i][1] > byBase[i - 1][1], 'higher sections rise further');
  // No two bricks meet when lifted apart.
  const seen = new Set();
  plan.bricks.forEach((b, i) => { for (const c of cellsOfBrick({ ...b, z: b.z + raise[i] })) { assert.ok(!seen.has(c)); seen.add(c); } });
});

test('instruction pages: only bricks up to the step, earlier steps grey, the new bricks outlined', () => {
  const plan = planFromPack(PACK.models.find((x) => x.id === 'b100-rowing-boat'));
  const [a, b] = [plan.steps[1].start, plan.steps[1].end];
  const page = isoThumb(plan, { colorMode: 'role', size: 300, range: { start: a, end: b } });
  assert.ok(page.includes(`stroke="${NEW_STROKE}"`));
  const firstOnly = isoThumb(plan, { colorMode: 'role', size: 300, range: { start: 0, end: plan.steps[0].end } });
  assert.ok(!firstOnly.includes(STEP_GREY) && (firstOnly.match(/<polygon/g) || []).length < (page.match(/<polygon/g) || []).length);
  // The finished picture is unchanged by the new option.
  assert.equal(isoThumb(plan, { colorMode: 'role', size: 300 }), isoThumb(plan, { colorMode: 'role', size: 300, range: null }));
});

group('offline app shell');
test('the service worker caches every module, the styles, the 3D library and the icons', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const root = new URL('../', import.meta.url);
  const files = [
    ...readdirSync(new URL('src/', root)).filter((f) => /\.(js|css)$/.test(f)).map((f) => `./src/${f}`),
    ...readdirSync(new URL('src/builds/', root)).map((f) => `./src/builds/${f}`),
    ...readdirSync(new URL('icons/', root)).filter((f) => /\.(svg|png)$/.test(f)).map((f) => `./icons/${f}`),
    './vendor/three.bundle.js', './index.html', './manifest.webmanifest',
  ];
  const missing = files.filter((f) => !sw.includes(`'${f}'`));
  assert.deepEqual(missing, []);
});

test('the service worker caches every module the app can load, and the model pack', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const root = new URL('../', import.meta.url);
  // Follow static and dynamic imports from the entry points.
  const seen = new Set();
  const visit = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = readFileSync(new URL(rel, root), 'utf8');
    for (const [, spec] of src.matchAll(/(?:from|import\()\s*'(\.{1,2}\/[^']+\.js)'/g)) {
      const next = new URL(spec, new URL(rel, root)).href.slice(root.href.length);
      visit(next);
    }
  };
  for (const entry of ['src/app.js', 'src/worker.js']) visit(entry);
  const missing = [...seen, 'batch/brick-batch-100.json'].filter((f) => !sw.includes(`'./${f}'`));
  assert.deepEqual(missing, []);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  for (const [name, err] of failures) console.error(`\n${name}\n${err.stack}`);
  process.exit(1);
}
