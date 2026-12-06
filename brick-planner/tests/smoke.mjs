// End-to-end smoke test in headless Chromium, served with the production CSP.
// Run: node tests/smoke.mjs   (screenshots go to .shots/, which is gitignored)

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = new URL('..', import.meta.url).pathname;
const PORT = 8124 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}/`;
await mkdir(`${ROOT}.shots`, { recursive: true });

const server = spawn(process.execPath, [`${ROOT}tools/serve.mjs`, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('http://') && resolve());
  server.on('exit', (code) => reject(new Error(`server exited ${code}`)));
});

const problems = [];
let browser;
let step = 0;
const check = async (name, fn) => { step++; await fn(); console.log(`  ok   ${step}. ${name}`); };

/** Count distinct colours in an element screenshot: a blank canvas has ~1. */
async function distinctColors(page, selector) {
  const png = await page.locator(selector).screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 7) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  }, png.toString('base64'));
}

try {
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => { problems.push(`native dialog used: ${d.message()}`); d.dismiss(); });

  await check('loads with every brick, wheel set and baseplate listed', async () => {
    await page.goto(BASE);
    assert.equal(await page.locator('#inventory .inv-row').count(), 11);
    assert.equal(await page.locator('#wheels .inv-row').count(), 1);
    assert.equal(await page.locator('#plates .inv-row').count(), 3);
    assert.match(await page.locator('#pile-summary').innerText(), /No bricks/);
  });

  await check('example preset: 10 × 2×4, 4 × 2×2, 8 × 1×1 = 22 bricks', async () => {
    await page.click('[data-preset="example"]');
    assert.match(await page.locator('#pile-summary').innerText(), /22 bricks/);
    assert.equal(await page.inputValue('.inv-row[data-id="2x4"] input'), '10');
  });

  await check('stepper and typed input update the count and persist', async () => {
    await page.click('.inv-row[data-id="1x2"] button[data-step="1"]');
    await page.click('.inv-row[data-id="1x2"] button[data-step="1"]');
    await page.click('.inv-row[data-id="1x2"] button[data-step="-1"]');
    assert.equal(await page.inputValue('.inv-row[data-id="1x2"] input'), '1');
    await page.fill('.inv-row[data-id="1x2"] input', '0');
    await page.reload();
    assert.equal(await page.inputValue('.inv-row[data-id="2x4"] input'), '10');
    assert.equal(await page.inputValue('.inv-row[data-id="1x2"] input'), '0');
  });
  await page.screenshot({ path: `${ROOT}.shots/1-bricks.png` });

  await check('gallery shows every design with a picture and what it needs', async () => {
    await page.click('.tabs a[data-tab="gallery"]');
    await page.waitForSelector('.idea', { timeout: 30000 });
    assert.ok(await page.locator('.idea').count() >= 75);
    assert.equal(await page.locator('#gallery .group-title').count(), 6);
    assert.ok(await page.locator('.idea svg.iso polygon').count() > 0);
    assert.ok(await page.locator('.badge.ready').count() >= 1, 'something is ready for the example pile');
    assert.ok(await page.locator('.badge.short').count() >= 1);
    await page.click('[data-filter="ready"]');
    const ready = await page.locator('.idea').count();
    await page.click('[data-filter="all"]');
    assert.ok(ready >= 1 && ready < await page.locator('.idea').count());
  });

  await check('gallery search and group filter narrow the designs', async () => {
    const all = await page.locator('.idea').count();
    await page.fill('#gallery-search', 'castle');
    const titles = await page.locator('.idea h3').allInnerTexts();
    assert.ok(titles.length >= 4 && titles.length < all, `${titles.length} castles`);
    await page.fill('#gallery-search', 'zzzz');
    assert.equal(await page.locator('.idea').count(), 0);
    assert.match(await page.locator('#gallery').innerText(), /Nothing matches/);
    await page.fill('#gallery-search', '');
    await page.click('[data-filter="vehicles"]');
    const vehicles = await page.locator('.idea').count();
    assert.ok(vehicles >= 15 && vehicles < all, `${vehicles} vehicles`);
    await page.click('[data-filter="all"]');
    assert.equal(await page.locator('.idea').count(), all);
  });

  await check('colour bar: LEGO multicolour by default, white, one LEGO colour with named swatches', async () => {
    assert.equal(await page.getAttribute('#view-gallery [data-color="role"]', 'aria-pressed'), 'true');
    assert.ok(await page.locator('#gallery polygon[fill="#b40000"]').count() > 0, 'red roofs in LEGO Bright Red');
    await page.click('#view-gallery [data-color="solid"]');
    assert.ok(await page.locator('#view-gallery .swatch').count() >= 40, 'every solid LEGO colour offered');
    await page.click('#view-gallery [data-swatch="#1e5aa8"]');
    assert.match(await page.locator('#view-gallery .swatch-name').innerText(), /Bright Blue \(23\)/);
    assert.ok(await page.locator('#gallery polygon[fill="#1e5aa8"]').count() > 0, 'thumbnails repainted Bright Blue');
    await page.click('#view-gallery [data-color="white"]');
    assert.equal(await page.locator('#gallery polygon[fill="#1e5aa8"]').count(), 0);
    await page.reload();
    await page.waitForSelector('.idea', { timeout: 30000 });
    assert.equal(await page.getAttribute('#view-gallery [data-color="white"]', 'aria-pressed'), 'true', 'a chosen mode is remembered');
    await page.click('#view-gallery [data-color="role"]');
  });
  await page.screenshot({ path: `${ROOT}.shots/2-gallery.png`, fullPage: true });

  await check('opening a ready design shows a buildable plan with a rendered 3D model', async () => {
    await page.locator('.idea:has(.badge.ready) .actions [data-which="full"]').first().click();
    await page.waitForSelector('#result:not([hidden])');
    assert.match(await page.locator('#build-status').innerText(), /You have every brick/);
    await page.waitForSelector('#view3d canvas', { timeout: 10000 });
    await page.waitForTimeout(300);
    const colors = await distinctColors(page, '#view3d');
    assert.ok(colors > 20, `3D view looks blank (${colors} colours)`);
  });

  await check('stepping through layers updates the 3D view and the layer plan', async () => {
    await page.click('#step-next');
    assert.match(await page.locator('#step-title').innerText(), /Step 1 of/);
    const n1 = await page.locator('#layer-plan .pb').count();
    assert.ok(n1 > 0);
    await page.click('#step-next');
    assert.match(await page.locator('#step-title').innerText(), /Step 2 of/);
    assert.ok(await page.locator('#step-list li').count() > 0);
    await page.click('#view-build [data-color="role"]');
    assert.equal(await page.getAttribute('#view-build [data-color="role"]', 'aria-pressed'), 'true');
    await page.click('#step-all');
    assert.match(await page.locator('#step-title').innerText(), /Whole model/);
  });
  await page.screenshot({ path: `${ROOT}.shots/3-plan.png`, fullPage: true });

  await check('a castle from the small pile produces a shopping list', async () => {
    await page.click('[data-build="castle"]');
    await page.click('#btn-plan');
    await page.waitForFunction(() => /short/.test(document.querySelector('#build-status').textContent), null, { timeout: 20000 });
    assert.ok(await page.locator('#shopping li').count() > 0);
    assert.ok(await page.locator('#parts .short').count() > 0);
  });

  await check('100 × 2×4: biggest house that fits, with house area stats', async () => {
    await page.click('.tabs a[data-tab="bricks"]');
    await page.click('[data-preset="hundred"]');
    await page.click('#confirm-cancel');
    assert.match(await page.locator('#pile-summary').innerText(), /22 bricks/, 'cancel keeps the pile');
    await page.click('[data-preset="hundred"]');
    await page.click('#confirm-ok');
    await page.click('.tabs a[data-tab="build"]');
    await page.click('[data-build="house"]');
    await page.selectOption('#p-thick', '2');
    await page.selectOption('#p-roof', 'none');
    await page.click('#btn-fit');
    await page.waitForFunction(() => /Biggest that fits/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    const stats = await page.locator('#stats').innerText();
    assert.match(stats, /Interior floor/);
    assert.match(stats, /cm²/);
    assert.match(stats, /ft²/);
    const width = Number(await page.inputValue('#p-width'));
    assert.ok(width >= 8, `width ${width}`);
  });
  await page.screenshot({ path: `${ROOT}.shots/4-house.png`, fullPage: true });

  await check('house with a yard: baseplate, trees, lot and yard stats, plate on the shopping list', async () => {
    await page.click('[data-build="house"]');
    await page.fill('#p-width', '14');
    await page.fill('#p-depth', '10');
    await page.selectOption('#p-thick', '1');
    await page.selectOption('#p-roof', 'gable');
    await page.selectOption('#p-yard', 'auto');
    await page.fill('#p-trees', '3');
    await page.click('#btn-plan');
    await page.waitForFunction(() => /baseplate/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    const stats = await page.locator('#stats').innerText();
    assert.match(stats, /Lot \(baseplate\)/);
    assert.match(stats, /House footprint/);
    assert.match(stats, /Yard/);
    assert.match(await page.locator('#shopping').innerText(), /baseplate/);
    await page.click('#view-build [data-color="role"]');
    assert.match(await page.locator('#legend').innerText(), /Leaves\s*Bright Green/);
    assert.match(await page.locator('#color-parts').innerText(), /Bright Red \(21\)/, 'bricks by LEGO colour');
    assert.match(await page.locator('#step-list').innerText(), /Brick Yellow|Bright Red|Medium Stone Grey/);
    await page.waitForTimeout(300);
    assert.ok(await distinctColors(page, '#view3d') > 20);
  });
  await page.screenshot({ path: `${ROOT}.shots/5-yard.png`, fullPage: true });

  await check('big tub with wheel sets: a car is ready, with wheels in the parts list and the 3D view', async () => {
    await page.click('.tabs a[data-tab="bricks"]');
    await page.click('[data-preset="tub"]');
    await page.click('#confirm-ok');
    assert.match(await page.locator('#pile-summary').innerText(), /4 wheel sets/);
    await page.click('.tabs a[data-tab="build"]');
    await page.click('[data-build="car"]');
    await page.selectOption('#p-style', 'pickup');
    await page.click('#btn-plan');
    await page.waitForFunction(() => /every brick and 2 wheel sets/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    assert.match(await page.locator('#parts').innerText(), /Wheel set/);
    assert.match(await page.locator('#stats').innerText(), /Wheel sets/);
    await page.waitForTimeout(300);
    assert.ok(await distinctColors(page, '#view3d') > 20);
    await page.screenshot({ path: `${ROOT}.shots/6-car.png`, fullPage: true });
  });

  await check('too few wheel sets: the car goes short and the shopping list says so', async () => {
    await page.click('.tabs a[data-tab="bricks"]');
    await page.fill('.inv-row[data-id="wheels"] input', '1');
    await page.click('.tabs a[data-tab="build"]');
    await page.click('#btn-plan');
    await page.waitForFunction(() => /short 1 wheel set/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    assert.match(await page.locator('#shopping').innerText(), /wheel set/);
  });

  await check('name sign: typed text is cleaned and built', async () => {
    await page.click('[data-build="sign"]');
    await page.fill('#p-text', 'hi mom!');
    await page.click('#btn-plan');
    await page.waitForFunction(() => document.querySelector('#p-text') && document.querySelector('#p-text').value === 'HI MOM!', null, { timeout: 30000 });
    await page.waitForSelector('#result:not([hidden])');
    assert.match(await page.locator('#stats').innerText(), /Bricks/);
  });

  await check('reference lists every brick with dimensions and sources', async () => {
    await page.click('.tabs a[data-tab="reference"]');
    const text = await page.locator('#reference').innerText();
    assert.match(text, /31\.8 × 15\.8/);
    assert.match(text, /3001/);
    assert.ok(await page.locator('#reference .sources a').count() >= 5);
    assert.ok(await page.locator('#reference .pal').count() >= 50, 'LEGO colour chart');
    assert.match(text, /Medium Stone Grey/);
    assert.match(text, /Light Bluish Gray/);
  });

  await check('phone layout: tabs pinned, no horizontal overflow', async () => {
    const phone = await browser.newContext({ ...require('playwright').devices['iPhone 13'] });
    const p = await phone.newPage();
    p.on('pageerror', (e) => problems.push(`phone pageerror: ${e.message}`));
    await p.goto(`${BASE}#bricks`);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `overflows by ${overflow}px`);
    await p.screenshot({ path: `${ROOT}.shots/7-phone.png` });
    await phone.close();
  });

  await check('dark theme: own palette and 3D stage colour, gallery renders', async () => {
    const dark = await browser.newContext({ viewport: { width: 1200, height: 900 }, colorScheme: 'dark' });
    const p = await dark.newPage();
    p.on('pageerror', (e) => problems.push(`dark pageerror: ${e.message}`));
    await p.goto(`${BASE}#gallery`);
    await p.waitForSelector('.idea', { timeout: 30000 });
    const [bg, stage] = await p.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      return [cs.getPropertyValue('--bg').trim(), cs.getPropertyValue('--stage').trim()];
    });
    assert.equal(bg, '#10131b');
    assert.equal(stage, '#1a2030');
    await p.screenshot({ path: `${ROOT}.shots/8-dark.png` });
    await dark.close();
  });

  assert.deepEqual(problems, [], 'console errors, page errors or CSP violations');
  console.log(`\nsmoke: ${step} checks passed, no console errors`);
} catch (err) {
  console.error(`\nFAIL at step ${step + 1}: ${err.message}`);
  if (problems.length) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill();
}
