// End-to-end tests against the BUILT app serving the SYNTHETIC fixture route
// (no private key needed). Covers GPS lifecycle, the game layer, and the UI
// regressions fixed alongside it.
//
//   node --experimental-strip-types tools/make-fixture.mjs
//   npm run build
//   node tools/serve-fixture.mjs 5182 &
//   node tests/e2e/fixture.mjs
//
// Uses the globally installed Playwright. Screenshots go to $SHOTS (default ./.shots/fixture).

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
const ROOT = path.resolve(import.meta.dirname, '../..');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5182';
const KEY = fs.readFileSync(path.join(ROOT, '.fixture/route.key'), 'utf8').trim();
const ROUTE = JSON.parse(fs.readFileSync(path.join(ROOT, '.fixture/route.json'), 'utf8'));
const N = ROUTE.stops.length;
const SHOTS = process.env.SHOTS ?? path.join(ROOT, '.shots/fixture');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ONLY = process.env.ONLY;
async function test(name, fn) {
  if (ONLY && !name.includes(ONLY)) return;
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`FAIL  ${name}\n      ${String(e?.message ?? e).split("\n").slice(0, process.env.ONLY ? 16 : 1).join("\n      ")}`);
  }
}
function assert(c, msg) {
  if (!c) throw new Error(msg);
}

const HOME = { latitude: 44.40065, longitude: -79.67987, accuracy: 6 };
async function phone(device = 'iPhone 14', { clock = false, gps = true } = {}) {
  const ctx = await browser.newContext({ ...devices[device], ...(gps ? { geolocation: HOME, permissions: ['geolocation'] } : {}) });
  const page = await ctx.newPage();
  if (clock) await page.clock.install();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/WebGL|GL Driver|Failed to load resource|blocked by CORS policy|net::ERR_/.test(m.text())) errors.push(m.text());
  });
  // Count geolocation watches so restarts can be observed.
  await page.addInitScript(() => {
    const g = navigator.geolocation;
    const orig = g.watchPosition.bind(g);
    window.__watches = 0;
    g.watchPosition = (...args) => {
      window.__watches++;
      return orig(...args);
    };
  });
  return { ctx, page, errors };
}
const app = (page, fn, arg) => page.evaluate(fn, arg);
async function open(page) {
  await page.goto(`${BASE}/#k=${KEY}`);
  await page.waitForFunction(() => window.__astra?.screen === 'preflight' || window.__astra?.screen === 'drive', null, { timeout: 30_000 });
}
async function begin(page) {
  await open(page);
  if ((await app(page, () => window.__astra.screen)) === 'preflight') {
    await page.getByRole('button', { name: /BEGIN SHIFT|RESUME SHIFT/ }).click();
    await page.waitForFunction(() => window.__astra.screen === 'drive');
  }
}

// ------------------------------------------------------------------ GPS
await test('GPS starts by itself on the briefing when location is already allowed', async () => {
  const { ctx, page, errors } = await phone();
  await open(page);
  await page.waitForFunction(() => !!window.__astra.track, null, { timeout: 10_000 });
  const txt = await page.locator('.screen').innerText();
  assert(/locked ±6 m/.test(txt), txt.slice(0, 400));
  assert((await page.getByRole('button', { name: 'ENABLE GPS' }).count()) === 0, 'ENABLE GPS still offered');
  assert(errors.length === 0, errors.join('; '));
  await ctx.close();
});

await test('GPS comes back after the app is reloaded mid-shift (the reported bug)', async () => {
  const { ctx, page, errors } = await phone();
  await begin(page);
  await page.waitForFunction(() => !!window.__astra.liveTrack);
  await page.reload();
  await page.waitForFunction(() => window.__astra?.screen === 'drive', null, { timeout: 30_000 });
  await page.waitForFunction(() => !!window.__astra.liveTrack, null, { timeout: 10_000 });
  const pip = await page.locator('.pip').first().innerText();
  assert(/^GPS 6m$/.test(pip), `pip: ${pip}`);
  const dist = await page.locator('.nav-dist').innerText();
  assert(/\d+ m/.test(dist), `distance not shown: ${dist}`);
  assert(errors.length === 0, errors.join('; '));
  await ctx.close();
});

await test('GPS restarts when the app returns to the foreground', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  const before = await app(page, () => window.__watches);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(200);
  const after = await app(page, () => window.__watches);
  assert(after === before + 1, `watches ${before} -> ${after}`);
  await ctx.close();
});

await test('a silent GPS is restarted by the watchdog, then shown as stale — never as live', async () => {
  const { ctx, page } = await phone('iPhone 14', { clock: true });
  await begin(page);
  await page.waitForFunction(() => !!window.__astra.liveTrack);
  // From now on the phone delivers nothing (dead GPS chip, tunnel, …).
  await page.evaluate(() => {
    navigator.geolocation.watchPosition = () => (window.__watches++, 99);
    navigator.geolocation.clearWatch = () => {};
  });
  const w0 = await app(page, () => window.__watches);
  await page.clock.fastForward(25_000);
  const w1 = await app(page, () => window.__watches);
  assert(w1 > w0, 'watchdog did not restart the watch');
  await page.clock.fastForward(20_000);
  const st = await app(page, () => ({ status: window.__astra.gpsStatus(), live: !!window.__astra.liveTrack, usable: window.__astra.view.gpsUsable }));
  assert(st.status === 'stale' && !st.live && !st.usable, JSON.stringify(st));
  const pip = await page.locator('.pip').first().innerText();
  assert(/GPS \d+s old/.test(pip), `pip: ${pip}`);
  assert(await page.locator('.tractor.stale').count(), 'tractor not dimmed');
  assert((await page.locator('.nav-dist').innerText()) === 'no GPS', 'distance still shown from a stale fix');
  await page.screenshot({ path: `${SHOTS}/gps-stale.png` });
  await ctx.close();
});

await test('denied location is reported plainly, with no endless restarts', async () => {
  const { ctx, page } = await phone('iPhone 14', { gps: false });
  await begin(page);
  await page.waitForFunction(() => window.__astra.gpsStatus() === 'denied', null, { timeout: 10_000 });
  const w = await app(page, () => window.__watches);
  await page.waitForTimeout(2500);
  assert((await app(page, () => window.__watches)) === w, 'kept restarting a denied watch');
  assert((await page.locator('.pip').first().innerText()) === 'GPS OFF', 'pip');
  await ctx.close();
});

await test('looking around the map pauses following; RECENTER resumes it', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.waitForFunction(() => !!window.__astra.liveTrack);
  const box = await page.locator('#map').boundingBox();
  assert(box && box.height > 100, `map height ${box?.height}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await page.waitForSelector('.recenter.show', { timeout: 3000 });
  await page.locator('.recenter').click();
  await page.waitForFunction(() => !document.querySelector('.recenter.show'));
  await ctx.close();
});

// ----------------------------------------------------------------- game
await test('DONE pays XP, builds a combo, and UNDO takes it back', async () => {
  const { ctx, page, errors } = await phone();
  await begin(page);
  for (let i = 0; i < 6; i++) {
    await page.locator('button.done').click();
    await page.waitForTimeout(760); // past the double-bounce guard
  }
  const g = await app(page, () => ({ xp: window.__astra.game.xp, combo: window.__astra.game.combo, badges: [...window.__astra.game.unlocked.keys()] }));
  assert(g.combo === 6 && g.xp > 600, JSON.stringify(g));
  assert(g.badges.includes('first') && g.badges.includes('combo5'), JSON.stringify(g));
  assert(await page.locator('.combo.show').count(), 'combo meter hidden');
  assert(/×6/.test(await page.locator('.combo').evaluate((e) => e.textContent)), 'combo count');
  await page.screenshot({ path: `${SHOTS}/combo.png` });
  const xp6 = g.xp;
  await page.getByRole('button', { name: 'Undo last action' }).click();
  await page.waitForFunction((x) => window.__astra.game.xp < x, xp6);
  assert(errors.length === 0, errors.join('; '));
  await ctx.close();
});

await test('the live feed records work and shows on the ticker and the SCORE tab', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.locator('button.done').click();
  await page.waitForFunction(() => window.__astra.feed.some((f) => /cleared · \+100 XP/.test(f.text)));
  assert(/cleared/.test(await page.locator('.ticker').evaluate((e) => e.textContent)), 'ticker');
  await page.locator('button.mode').click();
  await page.locator('.tab[data-tab="night"]').click();
  const txt = await page.locator('.sheet-body').innerText();
  assert(/LEVEL/.test(txt) && /MEDALS · 1\/14/.test(txt) && /COMMS LOG/.test(txt) && /First Contact/.test(txt), txt.slice(0, 500));
  await page.screenshot({ path: `${SHOTS}/score.png` });
  await ctx.close();
});

await test('effects OFF draws nothing and the setting survives a reload', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.locator('button.mode').click();
  await page.locator('.tab[data-tab="system"]').click();
  await page.getByRole('button', { name: 'OFF', exact: true }).click();
  await page.waitForFunction(() => document.getElementById('app').dataset.fx === 'off');
  assert(await page.getByRole('button', { name: 'OFF', exact: true }).evaluate((b) => b.classList.contains('on')), 'segment not highlighted at once');
  await page.locator('button.mode').click();
  await page.locator('button.done').click();
  await page.waitForTimeout(300);
  const drawn = await page.evaluate(() => {
    const c = document.querySelector('canvas.fx');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
    return false;
  });
  assert(!drawn, 'fx canvas drew with effects off');
  await page.reload();
  await page.waitForFunction(() => window.__astra?.screen === 'drive');
  assert((await app(page, () => window.__astra.effects)) === 'off', 'not persisted');
  await ctx.close();
});

// ------------------------------------------------------------ UI fixes
await test('route search keeps focus while typing', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.locator('button.mode').click();
  await page.waitForSelector('.sheet .tab-route');
  await page.locator('.search').click();
  await page.keyboard.type('Gunn', { delay: 40 });
  const st = await page.evaluate(() => ({ focused: document.activeElement?.classList.contains('search'), value: document.querySelector('.search').value }));
  assert(st.focused && st.value === 'Gunn', JSON.stringify(st));
  const rows = await page.locator('.sheet-body .row').count();
  const expect = ROUTE.stops.filter((s) => `${s.seq} ${s.address} ${s.note} ${s.raw}`.toLowerCase().includes('gunn')).length;
  assert(rows === expect && rows > 0, `rows ${rows} expected ${expect}`);
  await ctx.close();
});

await test('settings toggles show their new state immediately', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.locator('button.mode').click();
  await page.locator('.tab[data-tab="system"]').click();
  const t = page.locator('.toggle').filter({ hasText: 'Voice' });
  assert(/ON/.test(await t.innerText()), 'starts ON');
  await t.click();
  await page.waitForTimeout(150);
  assert(/OFF/.test(await page.locator('.toggle').filter({ hasText: 'Voice' }).innerText()), 'did not flip to OFF');
  await ctx.close();
});

await test('UNDO bar and prompt buttons are not rebuilt by the 1-second tick', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  await page.locator('button.done').click();
  await page.waitForSelector('.undo-bar.show');
  await page.evaluate(() => (window.__undoBtn = document.querySelector('.undo-bar button')));
  await page.waitForTimeout(2200);
  assert(await page.evaluate(() => window.__undoBtn === document.querySelector('.undo-bar button') && document.contains(window.__undoBtn)), 'undo button replaced');
  await page.locator('.undo-bar button').click();
  await page.waitForFunction(() => window.__astra.state.doneCount === 0);
  // Leaving prompt
  await page.evaluate(() => {
    const a = window.__astra;
    a.prompt = { kind: 'leaving', seq: a.original[0], until: Date.now() + 30_000 };
    a.emit();
  });
  await page.evaluate(() => (window.__go = document.querySelector('.prompt .go')));
  await page.waitForTimeout(1500);
  assert(await page.evaluate(() => window.__go === document.querySelector('.prompt .go')), 'prompt button replaced');
  await page.locator('.prompt .go').click();
  await page.waitForFunction(() => window.__astra.state.doneCount === 1);
  await ctx.close();
});

await test('resume after reload keeps progress, XP and the trail', async () => {
  const { ctx, page } = await phone();
  await begin(page);
  for (let i = 0; i < 3; i++) {
    await page.locator('button.done').click();
    await page.waitForTimeout(760);
  }
  const xp = await app(page, () => window.__astra.game.xp);
  await page.reload();
  await page.waitForFunction(() => window.__astra?.screen === 'drive', null, { timeout: 30_000 });
  const s = await app(page, () => ({ done: window.__astra.state.doneCount, xp: window.__astra.game.xp }));
  assert(s.done === 3 && s.xp === xp, JSON.stringify(s));
  await ctx.close();
});

// --------------------------------------------------------------- layout
for (const device of ['iPhone SE', 'iPhone 14', 'iPhone 15 Pro Max', 'iPhone 14 landscape']) {
  await test(`layout on ${device}: map visible, controls inside the screen, no sideways scroll`, async () => {
    const { ctx, page, errors } = await phone(device);
    await begin(page);
    await page.waitForTimeout(600);
    const tag = device.replace(/\s+/g, '-');
    const check = async (where) => {
      const bad = await page.evaluate(() => {
        const out = [];
        const W = innerWidth;
        const H = innerHeight;
        // Fixed controls: fully on screen. Scrolling list content: never wider than the screen.
        for (const el of document.querySelectorAll('.rail > *, .hud button, .tabs .tab, .map-ctl .ctl, .gamebar > *, .sheet-body > *')) {
          const r = el.getBoundingClientRect();
          if (!r.width || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') continue;
          const scrolls = el.parentElement?.classList.contains('sheet-body');
          if (r.left < -1 || r.right > W + 1 || (!scrolls && (r.top < -1 || r.bottom > H + 1))) out.push(`${el.className || el.tagName} ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}`);
        }
        for (const el of document.querySelectorAll('.rail .pip, .rail .mode, .rail .clock')) {
          if (getComputedStyle(el).display !== 'none' && el.scrollWidth > el.clientWidth + 1) out.push(`truncated: ${el.textContent}`);
        }
        if (document.documentElement.scrollWidth > W + 1) out.push('page scrolls sideways');
        const body = document.querySelector('.sheet-body');
        if (body && getComputedStyle(document.querySelector('.sheet')).display !== 'none' && body.scrollWidth > body.clientWidth + 1) out.push(`sheet overflow ${body.scrollWidth}>${body.clientWidth}`);
        const m = document.querySelector('#map').getBoundingClientRect();
        if (m.height < 80) out.push(`map only ${m.height}px tall`);
        return out;
      });
      assert(!bad.length, `${where}: ${bad.slice(0, 4).join(' | ')}`);
    };
    await check('drive');
    await page.screenshot({ path: `${SHOTS}/${tag}-drive.png` });
    await page.locator('button.mode').click();
    for (const tab of ['route', 'intel', 'plan', 'night', 'system']) {
      await page.locator(`.tab[data-tab="${tab}"]`).click();
      await page.waitForTimeout(120);
      await check(tab);
      if (tab === 'night') await page.screenshot({ path: `${SHOTS}/${tag}-score.png` });
    }
    assert(errors.length === 0, errors.join('; '));
    await ctx.close();
  });
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
