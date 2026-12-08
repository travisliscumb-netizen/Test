#!/usr/bin/env node
// Contact sheets of the model pack, one PNG per category, for checking the
// models by eye: batch/sheets/<category>.png. Every picture is drawn from the
// model's own bricks (the same isoThumb the app uses), turned to its entrance.
// Run from the brick-planner folder after tools/make-pack.mjs:
//
//   node tools/make-sheets.mjs
//
// Needs Playwright with Chromium (as the smoke test does).

import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isoThumb } from '../src/svg.js';
import { planFromPack, turnPlan } from '../src/batch/pack.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const pack = JSON.parse(readFileSync('batch/brick-batch-100.json', 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = { liftoff: 'lift-off', separate: 'separate', addon: 'add-on' };
const ORDER = { quick: 0, medium: 1, big: 2 };

mkdirSync('batch/sheets', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const tmp = join(tmpdir(), `sheet-${process.pid}.html`);
for (const [cat, label] of Object.entries(pack.categories)) {
  const ms = pack.models.filter((m) => m.category === cat).sort((a, b) => ORDER[a.size] - ORDER[b.size] || a.coreBricks - b.coreBricks);
  if (!ms.length) continue;
  const cells = ms.map((m) => {
    const svg = isoThumb(turnPlan(planFromPack(m), m.facing), { colorMode: 'role', size: 300 });
    const parts = [...new Set(m.modules.filter((x) => KIND[x.kind]).map((x) => KIND[x.kind]))];
    return `<figure>${svg}<figcaption><b>${esc(m.name)}</b><br>${m.size} · ${m.coreBricks} bricks · ${m.footprint.join('×')}×${m.layers} · ${m.who === 'together' ? 'together' : 'solo'}${parts.length ? ` · ${parts.join(', ')}` : ''}${m.facing !== 'front' ? ` · seen from ${m.facing}` : ''}<br><small>${esc(m.id)}</small></figcaption></figure>`;
  }).join('');
  const cols = Math.min(4, ms.length);
  writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:12px system-ui,sans-serif;background:#eef1f5;padding:8px}h1{font-size:18px;margin:4px 6px 10px}main{display:grid;grid-template-columns:repeat(${cols},300px);gap:8px}figure{margin:0;background:#fff;border-radius:8px;padding:6px}svg{width:288px;height:230px}figcaption{text-align:center;line-height:1.35}small{color:#667}</style><h1>${esc(label)} · ${ms.length} models · ${esc(pack.title)}</h1><main>${cells}</main>`);
  await page.setViewportSize({ width: cols * 308 + 16, height: 400 });
  await page.goto(`file://${tmp}`);
  await page.screenshot({ path: `batch/sheets/${cat}.png`, fullPage: true });
  console.log(`batch/sheets/${cat}.png: ${ms.length} models`);
}
rmSync(tmp, { force: true });
await browser.close();
