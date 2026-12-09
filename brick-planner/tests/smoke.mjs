// End-to-end smoke test in headless Chromium, served with the production CSP.
// Run: node tests/smoke.mjs   (screenshots go to .shots/, which is gitignored)

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { GROUPS } from '../src/planner.js';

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
// `step` is the number of the check running (or the last one started).
let current = '';
const check = async (name, fn) => { step++; current = name; await fn(); console.log(`  ok   ${step}. ${name}`); };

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

  const line = (size, key) => `.size-row[data-size="${size}"] .color-line[data-key="${key}"]`;
  const total = (size) => page.locator(`.size-row[data-size="${size}"] .size-count`).innerText();

  await check('loads with all 15 brick sizes, wheel sets and baseplates listed', async () => {
    await page.goto(BASE);
    assert.equal(await page.locator('#inventory .size-row').count(), 15);
    for (const id of ['1x10', '1x12', '1x16', '2x10']) assert.equal(await page.locator(`.size-row[data-size="${id}"]`).count(), 1, id);
    assert.equal(await page.locator('#wheels .inv-row').count(), 1);
    assert.equal(await page.locator('#plates .inv-row').count(), 3);
    assert.match(await page.locator('#pile-summary').innerText(), /No bricks/);
  });

  await check('example preset: 10 × 2×4, 4 × 2×2, 8 × 1×1 = 22 bricks, colour not set', async () => {
    await page.click('[data-preset="example"]');
    assert.match(await page.locator('#pile-summary').innerText(), /22 bricks/);
    assert.equal(await total('2x4'), '10');
    await page.click('.size-row[data-size="2x4"] button[data-toggle]');
    assert.equal(await page.getAttribute('.size-row[data-size="2x4"] button[data-toggle]', 'aria-expanded'), 'true');
    assert.equal(await page.inputValue(`${line('2x4', 'any')} input`), '10');
  });

  await check('colours: add a colour, step and type counts; the size total follows and persists', async () => {
    await page.selectOption('#add-2x4', '21');
    assert.equal(await page.evaluate(() => document.activeElement.closest('.color-line')?.dataset.key), '21', 'focus moves to the new colour');
    await page.click(`${line('2x4', '21')} button[data-step="1"]`);
    await page.click(`${line('2x4', '21')} button[data-step="1"]`);
    await page.click(`${line('2x4', '21')} button[data-step="-1"]`);
    assert.equal(await total('2x4'), '11');
    await page.fill(`${line('2x4', '21')} input`, '6');
    await page.selectOption('#add-2x4', 'mix-grey');
    await page.fill(`${line('2x4', 'mix-grey')} input`, '4');
    await page.fill(`${line('2x4', 'any')} input`, '0');
    assert.equal(await total('2x4'), '10');
    assert.match(await page.locator('#pile-summary').innerText(), /22 bricks/);
    await page.click('.color-overview summary');
    const table = await page.locator('#color-table').innerText();
    assert.match(table, /Bright Red \(21\)/);
    assert.match(table, /Grey \(mixed shades\)/);
    await page.reload();
    assert.equal(await total('2x4'), '10');
    await page.click('.size-row[data-size="2x4"] button[data-toggle]');
    assert.equal(await page.inputValue(`${line('2x4', '21')} input`), '6');
    assert.equal(await page.inputValue(`${line('2x4', 'mix-grey')} input`), '4');
  });

  await check('load my collection: 2,498 bricks in 15 sizes with colours, 10 wheel sets, a baseplate', async () => {
    await page.click('#btn-my-collection');
    await page.click('#confirm-ok');
    await page.waitForFunction(() => /Loaded 2,498 bricks in 15 sizes/.test(document.querySelector('#import-status').textContent));
    assert.match(await page.locator('#pile-summary').innerText(), /2,498 bricks/);
    assert.equal(await total('2x4'), '698');
    assert.equal(await total('1x16'), '2');
    assert.equal(await page.inputValue('.inv-row[data-id="wheels"] input'), '10');
    assert.match(await page.locator('#import-status').innerText(), /Wheels and axle assemblies/);
  });

  await check('export then import a file gives back the same bricks', async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]);
    const path = await download.path();
    const { readFile } = await import('node:fs/promises');
    const text = await readFile(path, 'utf8');
    assert.match(text, /"Black \(26\)": 73/);
    await page.click('[data-preset="clear"]');
    await page.click('#confirm-ok');
    assert.match(await page.locator('#pile-summary').innerText(), /No bricks/);
    await page.setInputFiles('#import-file', { name: 'inv.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.waitForFunction(() => /Loaded 2,498 bricks/.test(document.querySelector('#import-status').textContent));
    assert.equal(await total('2x4'), '698');
    await page.setInputFiles('#import-file', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
    await page.waitForFunction(() => /not valid JSON/.test(document.querySelector('#import-status').textContent));
    assert.equal(await total('2x4'), '698', 'a bad file changes nothing');
  });

  await check('a plan from the collection: colours matched to your bricks, stand-ins listed, Multicolour shows them', async () => {
    await page.goto(`${BASE}#build`);
    await page.click('#build-picker [data-build="house"]');
    await page.click('#btn-plan');
    await page.waitForFunction(() => /every brick|short/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    const check = await page.locator('#color-check').innerText();
    assert.match(check, /in a stand-in colour|in the colour the design asks for|mixed-shade pile/);
    assert.match(await page.locator('#color-parts').innerText(), /\(mixed shades\)/);
  });

  await check('ideas feed: buildable ideas from the collection, more on scroll and on the button, shuffle, open', async () => {
    // Each wait says what it was waiting for and how the feed stood, if it times out.
    const feedState = () => page.evaluate(() => ({
      ideas: document.querySelectorAll('#feed .idea').length,
      status: document.querySelector('#feed-status')?.textContent.trim(),
      moreDisabled: document.querySelector('#feed-more')?.disabled,
    }));
    const waitFeed = async (what, fn, arg) => {
      try { await page.waitForFunction(fn, arg, { timeout: 30000 }); } catch (e) { throw new Error(`${what}: ${e.message.split('\n')[0]}; feed ${JSON.stringify(await feedState())}`); }
    };
    // A batch holds up to 12 ideas, fewer when its time budget runs out (a
    // slow machine), so wait for a batch to finish, not for a count.
    const batchDone = () => document.querySelectorAll('#feed .idea').length >= 1 && !document.querySelector('#feed-more').disabled;
    await page.click('.tabs a[data-tab="ideas"]');
    await waitFeed('the first batch', batchDone);
    const first = await page.locator('#feed .idea').count();
    assert.equal(await page.locator('#feed .idea .badge.ready').count(), first, 'every idea is ready to build');
    assert.equal(await page.locator('#feed .badge.short').count(), 0);
    assert.ok(await page.locator('#feed svg.iso polygon').count() > 0, 'pictures drawn');
    const titles = await page.locator('#feed .idea h3').allInnerTexts();
    assert.ok(titles.every((x) => x.trim().length > 0));
    await page.screenshot({ path: `${ROOT}.shots/0-ideas.png`, fullPage: false });
    // Scrolling to the end loads another batch.
    await page.locator('#feed-sentinel').scrollIntoViewIfNeeded();
    await waitFeed('a batch on scrolling to the end', (n) => document.querySelectorAll('#feed .idea').length > n, first);
    // So does the button.
    await waitFeed('More ideas enabled', () => !document.querySelector('#feed-more').disabled);
    const before = await page.locator('#feed .idea').count();
    await page.click('#feed-more');
    await waitFeed('a batch from More ideas', (n) => document.querySelectorAll('#feed .idea').length > n, before);
    assert.match(await page.locator('#feed-status').innerText(), /ideas so far, every one buildable/);
    // Shuffle starts a fresh feed.
    await page.evaluate(() => window.scrollTo(0, 0));
    // Tag the old cards: the fresh feed is there when none is left and a
    // new batch has finished.
    await page.evaluate(() => document.querySelectorAll('#feed .idea').forEach((el) => { el.dataset.old = '1'; }));
    await page.click('#feed-shuffle');
    await waitFeed('a fresh feed after Shuffle', () => !document.querySelector('#feed .idea[data-old]')
      && document.querySelectorAll('#feed .idea').length >= 1 && !document.querySelector('#feed-more').disabled);
    assert.match(await page.locator('#feed-status').innerText(), /ideas? so far, every one buildable/);
    // Opening an idea shows its plan, ready to build.
    const title = (await page.locator('#feed .idea h3').first().innerText()).trim();
    await page.locator('#feed .idea .actions [data-feed]').first().click();
    await page.waitForSelector('#result:not([hidden])');
    assert.ok(!(await page.locator('#view-build').isHidden()));
    assert.match(await page.locator('#build-status').innerText(), /You have every brick/);
    assert.ok((await page.locator('#result').innerText()).includes(title) || (await page.locator('#build-status').innerText()).includes(title), `plan names "${title}"`);
  });

  await check('model book: every designed build listed with a picture, all buildable from the collection, filters narrow it', async () => {
    await page.click('.tabs a[data-tab="models"]');
    await page.waitForSelector('#models-grid .model-card', { timeout: 30000 });
    const n = await page.locator('#models-grid .model-card').count();
    assert.ok(n >= 100, `${n} models`);
    assert.match(await page.locator('#models-status').innerText(), new RegExp(`${n} builds of ${n} can be built now`));
    assert.equal(await page.locator('#models-grid .badge.short').count(), 0);
    // Pictures are drawn as cards scroll into view: the first ones are there.
    await page.waitForFunction(() => document.querySelectorAll('#models-grid .thumb svg.iso polygon').length > 0);
    await page.click('#models-size [data-size="quick"]');
    const quick = await page.locator('#models-grid .model-card').count();
    assert.ok(quick >= 30 && quick < n, `${quick} quick builds`);
    await page.click('#models-size [data-size="all"]');
    await page.fill('#models-search', 'lighthouse');
    assert.equal(await page.locator('#models-grid .model-card').count(), 1);
    await page.fill('#models-search', '');
    await page.screenshot({ path: `${ROOT}.shots/9-models.png` });
  });

  await check('a model opens on the finished build in 3D; Build steps through with new bricks outlined and parts listed; pages draw the same steps', async () => {
    await page.goto(`${BASE}#models/b100-apartments`);
    await page.waitForSelector('#model-detail:not([hidden])');
    assert.equal(await page.locator('#md-title').innerText(), 'Apartment block with lift-off floors');
    assert.match(await page.locator('#md-step-title').innerText(), /Finished model/);
    assert.match(await page.locator('#md-status').innerText(), /Build now/);
    assert.match(await page.locator('#md-sub').innerText(), /Houses · Big build/);
    await page.waitForSelector('#md-view3d canvas', { timeout: 10000 });
    await page.waitForTimeout(300);
    assert.ok(await distinctColors(page, '#md-view3d') > 20, 'finished model drawn');
    assert.ok(await page.locator('#md-nav').isHidden(), 'no step controls before Build');
    await page.click('#md-build');
    assert.match(await page.locator('#md-step-title').innerText(), /^Step 1 of \d+$/);
    assert.ok(await page.locator('#md-step-parts li').count() > 0, 'step parts listed');
    assert.ok(await page.locator('#md-prev').isDisabled());
    await page.click('#md-next');
    assert.match(await page.locator('#md-step-title').innerText(), /^Step 2 of/);
    await page.click('#md-mode [data-mode="pages"]');
    assert.ok(await page.locator('#md-view3d').isHidden());
    assert.ok(await page.locator('#md-page svg.iso path[stroke="#14161a"]').count() > 0, 'new bricks outlined on the page');
    await page.screenshot({ path: `${ROOT}.shots/10-model-steps.png` });
    await page.click('#md-mode [data-mode="3d"]');
    await page.click('#md-finish');
    await page.click('#md-lift');
    assert.equal(await page.getAttribute('#md-lift', 'aria-pressed'), 'true');
    assert.match(await page.locator('#md-about').innerText(), /Lift-off section/);
    assert.match(await page.locator('#md-checks').innerText(), /None of these models has been assembled with real bricks/);
    await page.click('#model-detail a[href="#models"]');
    await page.waitForSelector('#models-list:not([hidden])');
  });

  await check('back to the example pile', async () => {
    await page.goto(BASE);
    await page.click('[data-preset="example"]');
    await page.click('#confirm-ok');
    assert.equal(await page.locator('#feed .idea').count(), 0, 'a fresh page has no feed cards');
  });
  await page.screenshot({ path: `${ROOT}.shots/1-bricks.png` });

  await check('gallery shows every design with a picture and what it needs', async () => {
    await page.click('.tabs a[data-tab="gallery"]');
    await page.waitForSelector('.idea', { timeout: 30000 });
    assert.ok(await page.locator('.idea').count() >= 75);
    assert.equal(await page.locator('#gallery .group-title').count(), GROUPS.length);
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

  await check('debug mode is off by default: no panel, no debug code loaded', async () => {
    await page.click('.tabs a[data-tab="build"]');
    assert.equal(await page.locator('#debug-panel').isHidden(), true);
    const loaded = await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('/src/debug.js')));
    assert.equal(loaded, false, 'debug.js must not load unless debug mode is on');
  });

  await check('debug panel (?debug=1): every render pass draws something different, overlays, explode, picking, checks, tools', async () => {
    const dbg = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const p = await dbg.newPage();
    p.on('pageerror', (e) => problems.push(`debug pageerror: ${e.message}`));
    p.on('console', (m) => {
      if (m.type() === 'error' || (m.type() === 'warning' && m.text().startsWith('THREE.'))) problems.push(`debug console: ${m.text()}`);
    });
    await p.goto(`${BASE}?debug=1#bricks`);
    await p.click('[data-preset="huge"]');
    await p.click('.tabs a[data-tab="build"]');
    await p.click('[data-build="car"]');
    await p.click('#btn-plan');
    await p.waitForFunction(() => /every brick/.test(document.querySelector('#build-status').textContent), null, { timeout: 30000 });
    await p.waitForSelector('#debug-panel [data-pass="normals"]:not([disabled])', { timeout: 15000 });
    await p.waitForFunction(() => /Draw calls/.test(document.querySelector('#dbg-stats-list').textContent));

    const checks = await p.locator('#dbg-checks-body').innerText();
    assert.match(checks, /✓ 0 overlapping studs/);
    assert.match(checks, /✓ 0 floating bricks/);
    assert.match(checks, /✓ 1 separate piece/);
    assert.ok(await p.locator('.debug-bar').count() >= 3, 'a bar per layer');

    const shot = async () => (await p.locator('#view3d').screenshot()).toString('base64');
    const settle = () => p.waitForTimeout(120);
    const shaded = await shot();
    const passes = await p.$$eval('[data-pass]', (els) => els.map((e) => e.dataset.pass));
    assert.equal(passes.length, 12);
    for (const id of passes.filter((x) => x !== 'shaded')) {
      await p.click(`[data-pass="${id}"]`);
      await settle();
      assert.equal(await p.getAttribute(`[data-pass="${id}"]`, 'aria-pressed'), 'true');
      const img = await shot();
      assert.notEqual(img, shaded, `${id} pass looks the same as shaded`);
      assert.ok(await distinctColors(p, '#view3d') > 3, `${id} pass is blank`);
      if (['normals', 'depth', 'wireframe', 'xray', 'support', 'bricks'].includes(id)) {
        await p.locator('#view3d').screenshot({ path: `${ROOT}.shots/pass-${id}.png` });
      }
    }
    await p.click('[data-pass="seams"]');
    assert.match(await p.locator('#dbg-pass-legend').innerText(), /stacked/i, 'seams legend');
    await p.click('[data-pass="support"]');
    assert.match(await p.locator('#dbg-pass-legend').innerText(), /Nothing below/);
    await p.click('[data-pass="shaded"]');
    await settle();

    for (const opt of ['grid', 'axes', 'bounds']) {
      const before = await shot();
      await p.click(`[data-opt="${opt}"]`);
      await settle();
      assert.notEqual(await shot(), before, `${opt} overlay changes the picture`);
      await p.click(`[data-opt="${opt}"]`);
    }
    const flat = await shot();
    await p.$eval('#dbg-explode', (el) => { el.value = '1.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await settle();
    assert.notEqual(await shot(), flat, 'exploded view moves the layers apart');
    await p.locator('#view3d').screenshot({ path: `${ROOT}.shots/pass-exploded.png` });
    await p.$eval('#dbg-explode', (el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });

    await p.click('[data-cam="top"]');
    await settle();
    await p.locator('#view3d canvas').scrollIntoViewIfNeeded();
    const box = await p.locator('#view3d canvas').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForFunction(() => /Position/.test(document.querySelector('#dbg-inspector').textContent), null, { timeout: 5000 });
    assert.match(await p.locator('#dbg-inspector').innerText(), /Held by/);
    await p.click('[data-cam="home"]');

    // No GPU memory leak: planning the same build again keeps the same number of geometries.
    const geos = async () => (await p.locator('#dbg-stats-list').innerText()).match(/([\d,]+) geometries/)[1];
    // (The baseline is taken after a fresh plan: a picked brick's outline is one extra geometry while it shows.)
    const replan = async () => {
      await p.click('#btn-plan');
      await p.waitForFunction(() => !document.querySelector('#btn-plan').disabled);
      await settle();
    };
    await replan();
    const g1 = await geos();
    for (let i = 0; i < 3; i++) await replan();
    assert.equal(await geos(), g1, 'geometries grow with every re-plan');

    await p.click('[data-tool="bench"]');
    await p.waitForFunction(() => /ms per frame/.test(document.querySelector('#dbg-tool-out').textContent), null, { timeout: 30000 });
    await p.click('[data-tool="copy"]');
    await p.waitForFunction(() => /Copied|clipboard is blocked/.test(document.querySelector('#dbg-tool-out').textContent));
    await p.screenshot({ path: `${ROOT}.shots/9-debug.png`, fullPage: true });

    // The Reference switch turns it off, and it stays off without ?debug in the address.
    await p.goto(`${BASE}#reference`);
    assert.equal(await p.isChecked('#debug-switch'), true);
    await p.click('#debug-switch');
    await p.reload();
    assert.equal(await p.isChecked('#debug-switch'), false);
    await p.click('.tabs a[data-tab="build"]');
    assert.equal(await p.locator('#debug-panel').isHidden(), true);
    await dbg.close();
  });

  await check('confirm dialog: focus moves in, Tab stays inside, Escape cancels and focus returns', async () => {
    await page.click('.tabs a[data-tab="bricks"]');
    await page.focus('[data-preset="example"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#confirm:not([hidden])');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'confirm-ok');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'confirm-cancel');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'confirm-ok', 'Tab wraps inside the dialog');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#confirm').isHidden(), true);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.preset), 'example', 'focus returns to the button');
  });

  await check('every button, input and select has an accessible name, and images have alt text', async () => {
    const bad = await page.evaluate(() => {
      const named = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent.trim()
        || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label') || el.title);
      const out = [];
      for (const view of ['bricks', 'gallery', 'build', 'reference']) {
        document.querySelectorAll(`#view-${view} button, #view-${view} input, #view-${view} select`).forEach((el) => {
          if (!named(el)) out.push(`${view}: <${el.tagName.toLowerCase()} ${el.id || el.className}>`);
        });
      }
      document.querySelectorAll('img:not([alt])').forEach((el) => out.push(`img without alt: ${el.src.slice(0, 40)}`));
      return out;
    });
    assert.deepEqual(bad, []);
  });

  await check('3D view can be focused from the keyboard', async () => {
    await page.click('.tabs a[data-tab="build"]');
    assert.equal(await page.getAttribute('#view3d canvas', 'tabindex'), '0');
    assert.match(await page.getAttribute('#view3d canvas', 'aria-label'), /arrow keys/);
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
  console.error(`\nFAIL at step ${step} (${current}): ${err.message}`);
  if (problems.length) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill();
}
