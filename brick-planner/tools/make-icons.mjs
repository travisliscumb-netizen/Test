// Renders the PNG app icons from icons/favicon.svg with the preinstalled Chromium.
// Usage: node tools/make-icons.mjs
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = new URL('..', import.meta.url).pathname;
const svg = await readFile(`${ROOT}icons/favicon.svg`, 'utf8');

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(file, size, pad) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - 2 * pad));
  await page.setContent(`<html><body style="margin:0;background:#b40000;display:grid;place-items:center;width:${size}px;height:${size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  await page.screenshot({ path: `${ROOT}icons/${file}`, omitBackground: false });
  console.log(`icons/${file}`);
}
await render('icon-192.png', 192, 0);
await render('icon-512.png', 512, 0);
await render('maskable-512.png', 512, 0.12);
await browser.close();
