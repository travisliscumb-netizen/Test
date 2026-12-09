// The endless ideas feed: random variations of every design, each one
// checked against your bricks, so every idea it shows can be built from what
// you own with nothing to buy.
//
// One call makes one batch. The options of each design (sizes, styles,
// colours, extras) are drawn at random from a seeded generator, so a seed
// and a batch number always give the same batch. A draw that doesn't fit is
// shrunk to the largest size along the design's ladder that does. Ideas are
// told apart by the model they build (two option sets can build the same
// model), and the caller passes back what it has already shown. Each batch
// is ranked by how much of your pile it uses, biggest first.

import { BASEPLATE_BY_SIZE, WHEEL_SET } from './bricks.js';
import { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams } from './shapes.js';
import { fitLargest, planIfBuildable, pileCounts, inventoryCount, inventoryStuds } from './planner.js';

const SIGN_WORDS = ['HELLO', 'HOME', 'HI', 'WOW', 'FUN', 'YES', 'STAR', 'PLAY', 'BUILD', 'COOL', 'JOY', 'TOYS'];

/** A small fast seeded generator (mulberry32): the same seed, the same numbers. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mix = (a, b) => (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;

/**
 * Random options for a design. Its sizes are drawn together: one size level
 * for the whole idea, leaning large (u^0.6), with each size jittered around
 * it, so a big house is wide, deep and tall together rather than a 6-stud
 * slab 33 bricks high. "auto" options are left out: they quietly build
 * nothing when you lack the part (a yard with no baseplate), which would
 * make the title promise something the model doesn't have.
 */
export function randomParams(build, rand) {
  const level = rand() ** 0.6;
  const out = {};
  for (const d of build.params) {
    if (d.type === 'int') {
      const u = Math.min(1, Math.max(0, level + (rand() - 0.5) * 0.4));
      out[d.key] = d.min + Math.round((d.max - d.min) * u);
    } else if (d.type === 'select') {
      const opts = d.options.filter(([k]) => k !== 'auto');
      out[d.key] = opts[Math.floor(rand() * opts.length)][0];
    } else if (d.type === 'bool') out[d.key] = rand() < 0.5;
    else if (d.type === 'text') out[d.key] = SIGN_WORDS[Math.floor(rand() * SIGN_WORDS.length)];
  }
  return sanitizeParams(build, out);
}

/** A short fingerprint of the model itself: every cell and its part, layer by layer. */
export function shapeKey(buildId, params) {
  const shape = BUILD_BY_ID[buildId].build(params);
  let h = 0x811c9dc5;
  const feed = (n) => { h = Math.imul(h ^ n, 0x01000193) >>> 0; };
  shape.layers.forEach((layer, z) => {
    feed(z + 0x10000);
    for (const [k, role] of [...layer.entries()].sort((p, q) => p[0] - q[0])) {
      feed(k);
      for (let i = 0; i < role.length; i++) feed(role.charCodeAt(i));
    }
  });
  for (const w of shape.wheels) feed(w.x * 31 + w.y * 7 + w.w);
  if (shape.baseplate) feed(shape.baseplate);
  return `${buildId}:${h.toString(36)}:${shape.cellCount()}`;
}

// "Width (studs)" → "Width": the option already says "6 studs".
const shortLabel = (label) => label.replace(/\s*\([^)]*\)/g, '');

// The option that says what the thing is leads the title.
const LEADS = {
  species: (label) => label,
  piece: (label) => `Giant ${label.toLowerCase()}`,
  kind: (label) => label,
  pattern: (label, build) => `${label} ${build.name.toLowerCase()}`,
  shape: (label, build) => `${label} ${build.name.toLowerCase()}`,
};

/**
 * A title and a line of details from a design's options:
 * { title: 'Giraffe', details: ['Size: Big'] }. Options changed from the
 * design's defaults come first; sizes are left to the footprint line.
 */
export function ideaTitle(buildId, params) {
  const build = BUILD_BY_ID[buildId];
  const def = defaultParams(build);
  let title = build.name;
  const picked = [];
  for (const d of build.params) {
    const v = params[d.key];
    if (d.type === 'select') {
      const opt = d.options.find(([k]) => String(k) === String(v));
      if (!opt) continue;
      if (LEADS[d.key]) { title = LEADS[d.key](opt[1], build); continue; }
      picked.push({ text: `${shortLabel(d.label)}: ${opt[1]}`, changed: String(v) !== String(def[d.key]) });
    } else if (d.type === 'bool' && v) {
      picked.push({ text: d.label, changed: v !== def[d.key] });
    } else if (d.type === 'text') {
      title = `${build.name}: “${v}”`;
    }
  }
  const details = [...picked.filter((x) => x.changed), ...picked.filter((x) => !x.changed)].slice(0, 5).map((x) => x.text);
  return { title, details };
}

/** Quick checks that need no tiling: the shape fits your studs, and you own its baseplate and wheels. */
function couldFit(build, params, inv, studs) {
  const shape = build.build(params);
  if (shape.cellCount() === 0) return false;
  if (shape.baseplate && !(Number(inv[BASEPLATE_BY_SIZE[shape.baseplate].id]) > 0)) return false;
  if (shape.wheels.length > (Number(inv[WHEEL_SET.id]) || 0)) return false;
  return true;
}

/**
 * One batch of ideas.
 * @param inventory  counts per size (and wheels, baseplates), as the app keeps them
 * @param opts.stock      bricks by size and colour (see stock.js), optional
 * @param opts.seed       the feed's seed; Shuffle picks a new one
 * @param opts.batch      0, 1, 2… for the batches of one feed
 * @param opts.seen       shapeKeys already shown, so nothing repeats
 * @param opts.count      ideas wanted (default 12)
 * @param opts.tries      designs drawn at most (default 72)
 * @param opts.timeBudgetMs  stop drawing after this long, once one idea is found (default 2500)
 * @param opts.drawBudgetMs  give up on a draw whose planning takes longer than this (default 1500):
 *   a draw too big for the pile can otherwise take many seconds to fail.
 *   Pass Infinity (with timeBudgetMs) for results that don't depend on the machine's speed.
 * @returns {{ ideas: object[], tried: number, exhausted: boolean }}
 *   Each idea is a buildable plan plus { key, title, details, share }.
 *   exhausted: the whole batch found nothing new, and no draw ran out of time
 *   (a draw that did might have fitted, so it can't be called exhausted).
 */
export function ideaBatch(inventory, opts = {}) {
  const { stock, seed = 1, batch = 0, count = 12, tries = 72, timeBudgetMs = 2500, drawBudgetMs = 1500 } = opts;
  const seen = new Set(opts.seen || []);
  const inv = pileCounts(inventory, stock);
  const all = { ...inventory, ...inv };
  const total = inventoryCount(inv);
  const studs = inventoryStuds(inv);
  if (!total || !studs) return { ideas: [], tried: 0, exhausted: true };

  const rand = seededRandom(mix(seed, batch));
  // Every design, in a random order for this batch; drawn round-robin so a
  // batch mixes kinds. A design that fails twice is left out of this batch.
  const order = BUILDS.map((b) => b.id).map((id) => ({ id, r: rand() })).sort((p, q) => p.r - q.r).map((e) => e.id);
  const strikes = new Map();
  const ideas = [];
  const start = Date.now();
  let tried = 0, timedOut = false;
  for (let i = 0; tried < tries && ideas.length < count; i++) {
    const live = order.filter((id) => (strikes.get(id) || 0) < 2);
    if (!live.length) break;
    if (ideas.length && Date.now() - start > timeBudgetMs) break;
    const build = BUILD_BY_ID[live[i % live.length]];
    const params = randomParams(build, rand);
    tried++;
    let plan = null;
    // Ideas must hold together as one piece: one that comes apart is not offered.
    const deadline = Number.isFinite(drawBudgetMs) ? Date.now() + drawBudgetMs : undefined;
    if (couldFit(build, params, all, studs)) plan = planIfBuildable(build.id, params, all, stock, { whole: true, deadline });
    if (!plan) plan = fitLargest(build.id, params, all, { maxAttempts: 4, stock, whole: true, deadline });
    if (!plan && deadline !== undefined && Date.now() > deadline) timedOut = true;
    if (!plan) { strikes.set(build.id, (strikes.get(build.id) || 0) + 1); continue; }
    const key = shapeKey(build.id, plan.params);
    if (seen.has(key)) continue;
    seen.add(key);
    const { title, details } = ideaTitle(build.id, plan.params);
    ideas.push({ ...plan, key, title, details, group: build.group, share: plan.usedCount / total });
  }
  ideas.sort((p, q) => q.share - p.share || q.usedCount - p.usedCount);
  return { ideas, tried, exhausted: ideas.length === 0 && !timedOut };
}
