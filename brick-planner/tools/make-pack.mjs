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
    note: 'Every check is digital: inventory, overlaps, connections and support at every step, running bond, features, lift-off and removal sweeps, and duplicates. None of these models has been assembled with real bricks.',
    bond: {
      rule: 'A joint between two bricks of one colour and section, over two cells of one colour in that section, is stacked when those two cells are two different bricks. Over 5% of a model\'s joints is a warning, over 10% fails.',
      joints: models.reduce((a, m) => a + m.qa.stats.joints, 0),
      stacked: models.reduce((a, m) => a + m.qa.stats.stackedJoints, 0),
      warned: models.filter((m) => m.qa.warnings.some((w) => w.startsWith('bond:'))).map((m) => m.id),
    },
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

// The catalogue list, by category and size, from the same data.
const KIND = { liftoff: 'lift-off', separate: 'separate', addon: 'add-on' };
const SIZE_KEYS = Object.keys(SIZES);
const cats = Object.keys(CATEGORIES).filter((c) => models.some((m) => m.category === c));
const md = [
  `# ${pack.title}: catalogue`,
  '',
  `Generated by \`node tools/make-pack.mjs\` from \`${OUT}\` (${models.length} models). Do not edit by hand.`,
  '',
  '## By type and size',
  '',
  `| Category | ${SIZE_KEYS.map((s) => SIZES[s].label).join(' | ')} | Total |`,
  `|---|${SIZE_KEYS.map(() => '---:').join('|')}|---:|`,
  ...cats.map((c) => `| ${CATEGORIES[c]} | ${SIZE_KEYS.map((s) => models.filter((m) => m.category === c && m.size === s).length).join(' | ')} | ${models.filter((m) => m.category === c).length} |`),
  `| **All** | ${SIZE_KEYS.map((s) => `**${models.filter((m) => m.size === s).length}**`).join(' | ')} | **${models.length}** |`,
  '',
  `Size classes count the bricks of the model itself (add-ons apart): ${SIZE_KEYS.map((s) => `${SIZES[s].label.toLowerCase()} ${SIZES[s].min}–${SIZES[s].max}`).join(', ')}.`,
  `Built on your own: ${models.filter((m) => m.who === 'solo').length}; built together: ${models.filter((m) => m.who === 'together').length}.`,
  `With lift-off sections: ${models.filter((m) => m.modules.some((x) => x.kind === 'liftoff')).length}; with separate models: ${models.filter((m) => m.modules.some((x) => x.kind === 'separate')).length}; with optional add-ons: ${models.filter((m) => m.modules.some((x) => x.kind === 'addon')).length}.`,
  '',
];
for (const c of cats) {
  md.push(`## ${CATEGORIES[c]}`, '', '| Model | Size | Bricks | Studs (W × D) × bricks high | Who | Difficulty | Sections | Id |', '|---|---|---:|---|---|---|---|---|');
  const order = { quick: 0, medium: 1, big: 2 };
  for (const m of models.filter((x) => x.category === c).sort((a, b) => order[a.size] - order[b.size] || a.coreBricks - b.coreBricks)) {
    const secs = m.modules.filter((x) => KIND[x.kind]).map((x) => `${x.name} (${KIND[x.kind]})`).join(', ') || '—';
    const extra = m.totalBricks > m.coreBricks ? ` + ${m.totalBricks - m.coreBricks}` : '';
    md.push(`| ${m.name} | ${m.size} | ${m.coreBricks}${extra} | ${m.footprint[0]} × ${m.footprint[1]} × ${m.layers} | ${m.who === 'together' ? 'together' : 'on my own'} | ${m.difficulty} | ${secs} | \`${m.id}\` |`);
  }
  md.push('');
}
writeFileSync('batch/CATALOGUE.md', md.join('\n'));
console.log('wrote batch/CATALOGUE.md');
