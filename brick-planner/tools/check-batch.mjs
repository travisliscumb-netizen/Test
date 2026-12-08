#!/usr/bin/env node
// Rerunnable checks for the 100-build batch. Run from the brick-planner folder:
//
//   node tools/check-batch.mjs                 every model, writes batch/qa-report.json
//   node tools/check-batch.mjs b100-tugboat    just these ids (no report written)
//   node tools/check-batch.mjs --catalogue other-catalogue.json
//                                              also check ids and geometry against
//                                              another catalogue export before importing
//
// Exit code 0 only if every model passes and no duplicate is found.

import { readFileSync, writeFileSync } from 'node:fs';
import { poolTotal } from '../src/batch/families.js';
import { planningPile } from './pile.mjs';
import { planModel } from '../src/batch/plan.js';
import { checkPlan, BOND_LIMIT } from '../src/batch/qa.js';
import { BATCH, CATEGORIES, SIZES } from '../src/batch/catalogue.js';
import { canonicalKey, similarity, modelCells, shapeCells } from '../src/batch/dupes.js';
import { GALLERY } from '../src/planner.js';
import { BUILD_BY_ID, sanitizeParams } from '../src/shapes.js';

const args = process.argv.slice(2);
const catIdx = args.indexOf('--catalogue');
const extraCatalogue = catIdx >= 0 ? args.splice(catIdx, 2)[1] : null;
const only = new Set(args);
const pile = planningPile();
const { pools, ignored } = pile;
console.log(`inventory ${pile.summary.file}: ${pile.summary.fileBricks} bricks, sha256 ${pile.sha256.slice(0, 16)}…${ignored.length ? `, ${ignored.length} lines ignored` : ''}`);
console.log(`planning pile: ${poolTotal(pools)} bricks (capped by My collection on ${pile.capped.length} size/colour piles: ${pile.capped.map((c) => `${c.key} ${c.file}→${c.collection}`).join(', ')})`);

// Baseline: the app's current catalogue (every gallery design as shipped).
const baseline = GALLERY.map((g) => {
  const b = BUILD_BY_ID[g.buildId];
  const cells = shapeCells(b.build(sanitizeParams(b, g.params)));
  return { id: `gallery:${g.key}`, label: g.label, cells, key: canonicalKey(cells) };
});
if (extraCatalogue) {
  // { models: [{ id, cells: [[x,y,z]...] }] } — e.g. a later export of this checker.
  const ext = JSON.parse(readFileSync(extraCatalogue, 'utf8'));
  for (const m of ext.models || []) baseline.push({ id: `ext:${m.id}`, label: m.name || m.id, cells: m.cells, key: canonicalKey(m.cells), extId: m.id });
}
const baseKeys = new Map(baseline.map((b) => [b.key, b.id]));
const extIds = new Set(baseline.filter((b) => b.extId).map((b) => b.extId));

const models = BATCH.filter((m) => !only.size || only.has(m.id));
const ids = new Set();
const results = [];
const seen = new Map();
let failed = 0;
for (const m of models) {
  const t0 = Date.now();
  const r = { id: m.id, name: m.name, category: m.category, size: m.size, errors: [], warnings: [] };
  if (ids.has(m.id)) r.errors.push('duplicate id in this batch');
  if (extIds.has(m.id)) r.errors.push('id already used by the other catalogue');
  if (!/^b100-[a-z0-9-]+$/.test(m.id)) r.errors.push('id must match b100-[a-z0-9-]+');
  if (!CATEGORIES[m.category]) r.errors.push(`unknown category ${m.category}`);
  if (!SIZES[m.size]) r.errors.push(`unknown size ${m.size}`);
  ids.add(m.id);
  let built, plan;
  try { built = m.build(); plan = planModel(m, pools); } catch (e) { plan = { ok: false, reason: `design error: ${e.message}` }; }
  if (!plan.ok) r.errors.push(`plan: ${plan.reason}`);
  else {
    const qa = checkPlan(plan, pools);
    r.errors.push(...qa.errors);
    r.warnings.push(...qa.warnings);
    Object.assign(r, { bricks: plan.usedCount, core: plan.coreCount, steps: plan.steps.length, footprint: plan.footprintStuds, layers: plan.layers, modules: plan.modules.map((x) => `${x.kind}:${x.id}`), stats: qa.stats });
    const SZ = SIZES[m.size];
    if (plan.coreCount < SZ.min || plan.coreCount > SZ.max) r.errors.push(`size: ${plan.coreCount} bricks is outside ${m.size} (${SZ.min}-${SZ.max})`);
    const cells = modelCells(built);
    r.key = canonicalKey(cells);
    if (baseKeys.has(r.key)) r.errors.push(`duplicate of ${baseKeys.get(r.key)}`);
    if (seen.has(r.key)) r.errors.push(`duplicate of ${seen.get(r.key)}`);
    seen.set(r.key, m.id);
    let near = { id: null, s: 0 };
    for (const b of baseline) { const s = similarity(cells, b.cells); if (s > near.s) near = { id: b.id, s }; }
    for (const o of results) if (o.cells) { const s = similarity(cells, o.cells); if (s > near.s) near = { id: o.id, s }; }
    r.nearest = near.id ? { id: near.id, similarity: Math.round(near.s * 100) / 100 } : null;
    if (near.s >= 0.8) r.errors.push(`near-duplicate of ${near.id} (${Math.round(near.s * 100)}% of cells shared)`);
    r.cells = cells;
  }
  r.ms = Date.now() - t0;
  if (r.errors.length) failed++;
  results.push(r);
  console.log(`${r.errors.length ? 'FAIL' : 'ok  '} ${m.id.padEnd(30)} ${String(r.bricks ?? '-').padStart(4)} bricks ${String(r.steps ?? '-').padStart(3)} steps ${r.ms}ms${r.errors.length ? `\n       ${r.errors.slice(0, 4).join('\n       ')}` : ''}`);
}

const pass = results.filter((r) => !r.errors.length);
const tally = (k) => pass.reduce((o, r) => ((o[r[k]] = (o[r[k]] || 0) + 1), o), {});
console.log(`\n${pass.length} of ${results.length} pass. By size: ${JSON.stringify(tally('size'))}. Categories: ${Object.keys(tally('category')).length} ${JSON.stringify(tally('category'))}`);
// Running bond over the whole batch, and the models with the most stacked joints.
const bonded = results.filter((r) => r.stats);
const J = bonded.reduce((s, r) => s + r.stats.joints, 0), S = bonded.reduce((s, r) => s + r.stats.stackedJoints, 0);
const share = (r) => (r.stats.joints ? r.stats.stackedJoints / r.stats.joints : 0);
const bond = { joints: J, stacked: S, limit: BOND_LIMIT, over5: bonded.filter((r) => share(r) > 0.05).length, worst: [...bonded].sort((a, b) => share(b) - share(a)).slice(0, 10).map((r) => ({ id: r.id, stacked: r.stats.stackedJoints, joints: r.stats.joints })) };
console.log(`running bond: ${S} of ${J} joints stacked (${J ? (S / J * 100).toFixed(1) : 0}%); ${bond.over5} models over 5%, limit ${BOND_LIMIT * 100}% per model. Most: ${bond.worst.slice(0, 5).map((w) => `${w.id} ${(w.stacked / w.joints * 100).toFixed(1)}%`).join(', ')}`);
if (!only.size) {
  writeFileSync('batch/qa-report.json', `${JSON.stringify({
    inventory: pile.summary,
    baseline: { source: 'Brick Planner gallery (src/planner.js GALLERY)', designs: GALLERY.length },
    checkedAt: new Date().toISOString().slice(0, 10),
    summary: { checked: results.length, passed: pass.length, bySize: tally('size'), byCategory: tally('category'), bond },
    models: results.map(({ cells, ...r }) => r),
  }, null, 1)}\n`);
  writeFileSync('batch/geometry.json', `${JSON.stringify({ format: 'brick-planner-batch-geometry-v1', models: results.filter((r) => r.cells).map((r) => ({ id: r.id, name: r.name, cells: r.cells })) })}\n`);
  console.log('wrote batch/qa-report.json and batch/geometry.json');
}
process.exit(failed ? 1 : 0);
