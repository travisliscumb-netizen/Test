#!/usr/bin/env node
// Write the model pack: every batch model as planned and checked, frozen into
// batch/brick-batch-100.json for the app's Models tab and for importing
// elsewhere. Run from the brick-planner folder:
//
//   node tools/make-pack.mjs
//
// It plans every model from the planning pile (tools/pile.mjs: the inventory
// file, capped by the app's My collection count), runs the same QA as
// tools/check-batch.mjs, and refuses to write anything if one model fails,
// so a pack only ever holds checked plans. The output is deterministic for a
// given catalogue and inventory file (apart from the "created" date).

import { readFileSync, writeFileSync } from 'node:fs';
import { FAMILIES, familyHex } from '../src/batch/families.js';
import { planningPile } from './pile.mjs';
import { planModel } from '../src/batch/plan.js';
import { checkPlan } from '../src/batch/qa.js';
import { BATCH, CATEGORIES, SIZES } from '../src/batch/catalogue.js';
import { PACK_FORMAT, facingOf } from '../src/batch/pack.js';

const OUT = 'batch/brick-batch-100.json';
const pile = planningPile();
const { pools } = pile;
const report = JSON.parse(readFileSync('batch/qa-report.json', 'utf8'));
const byId = new Map(report.models.map((r) => [r.id, r]));

const models = [];
const failures = [];
for (const m of BATCH) {
  const plan = planModel(m, pools);
  if (!plan.ok) { failures.push(`${m.id}: ${plan.reason}`); continue; }
  const qa = checkPlan(plan, pools);
  if (!qa.pass) { failures.push(`${m.id}: ${qa.errors[0]}`); continue; }
  const r = byId.get(m.id);
  if (!r || r.errors.length) { failures.push(`${m.id}: not passed in batch/qa-report.json; run node tools/check-batch.mjs first`); continue; }
  const [ox, oy] = plan.origin;
  const features = plan.features.map((f) => (f.type === 'fits' ? { ...f } : { ...f, x: f.x - ox, y: f.y - oy }));
  models.push({
    id: m.id,
    name: m.name,
    category: m.category,
    size: m.size,
    difficulty: m.difficulty,
    who: m.who,
    blurb: m.blurb,
    play: m.play,
    fixed: m.fixed,
    footprint: plan.footprintStuds,
    layers: plan.layers,
    heightMM: plan.heightMM,
    coreBricks: plan.coreCount,
    totalBricks: plan.usedCount,
    facing: facingOf(features, plan.footprintStuds, plan.bricks, plan.modules),
    modules: plan.modules.map((x) => ({
      id: x.id, name: x.name, kind: x.kind, at: x.at, note: x.note, bricks: x.bricks,
      ...(x.cargoFirst && x.cargoFirst.length ? { cargoFirst: x.cargoFirst } : {}),
      ...(x.removable ? { removable: x.removable, liftFirst: !!x.liftFirst } : {}),
    })),
    features,
    bricks: plan.bricks.map((b) => [b.x, b.y, b.z, b.dx, b.dy, b.role, b.module]),
    steps: plan.steps.map((s) => [s.start, s.end]),
    bom: plan.bom,
    bomCore: plan.bomCore,
    qa: { stats: qa.stats, warnings: qa.warnings, geometryKey: r.key, nearest: r.nearest },
  });
}
if (failures.length) {
  console.error(`Not written: ${failures.length} model(s) failed.\n  ${failures.join('\n  ')}`);
  process.exit(1);
}

const tally = (k) => models.reduce((o, x) => ((o[x[k]] = (o[x[k]] || 0) + 1), o), {});
const pack = {
  format: PACK_FORMAT,
  title: 'Brick Planner: 100-build batch',
  created: new Date().toISOString().slice(0, 10),
  inventory: pile.summary,
  baseline: report.baseline,
  checks: {
    tool: 'tools/check-batch.mjs',
    checkedAt: report.checkedAt,
    passed: models.length,
    digitalOnly: true,
    note: 'Every check is digital: inventory, overlaps, connections and support at every step, features, lift-off and removal sweeps, and duplicates. None of these models has been assembled with real bricks.',
  },
  families: Object.fromEntries(Object.entries(FAMILIES).map(([k, f]) => [k, { file: f.file, lego: f.lego, hex: familyHex(k) }])),
  categories: CATEGORIES,
  sizes: SIZES,
  summary: { models: models.length, bySize: tally('size'), byCategory: tally('category'), byWho: tally('who') },
  models,
};
writeFileSync(OUT, `${JSON.stringify(pack)}\n`);
console.log(`wrote ${OUT}: ${models.length} models, ${models.reduce((a, x) => a + x.bricks.length, 0)} bricks, ${(Buffer.byteLength(JSON.stringify(pack)) / 1024).toFixed(0)} KB`);
console.log(`by size ${JSON.stringify(pack.summary.bySize)}; facing ${JSON.stringify(tally('facing'))}`);
