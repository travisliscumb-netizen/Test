// UI controller: inventory, gallery, build planner and reference screens.

import { BRICKS, BRICK_BY_ID, BASEPLATES, WHEEL_SET, INVENTORY_PRESETS, TYPE_COLORS, REFERENCE, SYSTEM, brickDimensions, spanMM, mmToIn } from './bricks.js';
import { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams } from './shapes.js';
import { SIGN_MAX } from './builds/fun.js';
import { inventoryCount, inventoryStuds, GROUPS } from './planner.js';
import { runPlannerJob } from './jobs.js';
import { brickIcon, layerPlan, isoThumb } from './svg.js';
import { ROLE_COLORS, ROLE_LABELS, SWATCHES, COLOR_MODE_LABELS, BASEPLATE_COLOR, colorFor, colorLabel, legoColor, isTrans } from './colors.js';
import { SOLID_COLORS, TRANS_COLORS, COLOR_BY_ID } from './palette.js';
import { load, save, emptyInventory, cleanInventory, withTotals, COLOR_MODES } from './store.js';
import { ANY, COLOR_CHOICES, MIXED_GROUPS, colorInfo, colorTotals, sizeTotal, stockFromSizes } from './stock.js';
import { initModelBook, showModels, modelsThemeChanged } from './modelbook.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

const state = load();
let currentPlan = null;
let view3d = null;
let view3dFailed = false;
let view3dError = '';
let planMeta = {};          // how the current plan was made, for the debug panel
let debugUi = null;         // the debug panel, when debug mode is on
let debugLoading = null;
let step = null;            // null = whole model, else layer index
let galleryFor = null;      // inventory signature the gallery was computed for
let gallery = [];
let galleryFilter = 'all';
let galleryQuery = '';

// ------------------------------------------------------------------ jobs
// Planning runs in a module worker. If the browser cannot start one, jobs run
// inline instead (slower UI, same results). Only the newest job of each kind
// is delivered; older results are dropped.

const pending = new Map();
const latest = {};
let seq = 0;
let worker = null;
try {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => { worker = null; for (const job of pending.values()) runInline(job); pending.clear(); };
  worker.onmessage = (e) => {
    const { id, ok, result, error, progress } = e.data;
    const job = pending.get(id);
    if (!job) return;
    if (progress) { if (job.onProgress) job.onProgress(...progress); return; }
    pending.delete(id);
    if (latest[job.kind] !== id) { job.resolve({ stale: true }); return; }
    if (ok) job.resolve({ result }); else job.reject(new Error(error));
  };
} catch { worker = null; }

function runInline(job) {
  setTimeout(() => {
    try {
      const result = runPlannerJob(job.kind, job.args, job.onProgress);
      job.resolve(latest[job.kind] === job.id ? { result } : { stale: true });
    } catch (err) { job.reject(err); }
  }, 0);
}

function runJob(kind, args, onProgress) {
  const id = ++seq;
  latest[kind] = id;
  return new Promise((resolve, reject) => {
    const job = { id, kind, args, onProgress, resolve, reject };
    if (worker) { pending.set(id, job); worker.postMessage({ id, kind, args }); }
    else runInline(job);
  });
}

// ------------------------------------------------------------------ confirm
// window.confirm is blocked in sandboxed frames (the claude.ai viewer), so
// confirmation is an in-page dialog. Resolves true only on the OK button.

function askConfirm(message, okLabel = 'OK') {
  const dlg = $('#confirm');
  const opener = document.activeElement;
  $('#confirm-msg').textContent = message;
  $('#confirm-ok').textContent = okLabel;
  dlg.hidden = false;
  $('#confirm-ok').focus();
  return new Promise((resolve) => {
    const onClick = (e) => {
      if (e.target.id === 'confirm-ok') finish(true);
      else if (e.target.id === 'confirm-cancel' || e.target === dlg) finish(false);
    };
    // Escape cancels; Tab stays on the dialog's two buttons while it is open.
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(false); return; }
      if (e.key !== 'Tab') return;
      const buttons = $$('button', dlg), i = buttons.indexOf(document.activeElement);
      e.preventDefault();
      buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    };
    function finish(answer) {
      dlg.hidden = true;
      dlg.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey, true);
      if (opener && opener.isConnected) opener.focus();
      resolve(answer);
    }
    dlg.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey, true);
  });
}

// ------------------------------------------------------------------ colours

/** A little colour chip; transparent colours get a checkerboard behind them. */
const chip = (hex, cls = 'chip-c') => `<i class="${cls}${isTrans(hex) ? ' trans' : ''}" style="--c:${hex}"></i>`;

function colorOpts() { return { colorMode: state.colorMode, solid: state.solidColor }; }

function renderColorBars() {
  const html = `<div class="seg" role="group" aria-label="Colours">${COLOR_MODES.map((m) =>
    `<button type="button" data-color="${m}" aria-pressed="${m === state.colorMode}">${COLOR_MODE_LABELS[m]}</button>`).join('')}</div>`
    + (state.colorMode === 'solid'
      ? `<div class="swatch-pick"><div class="swatches" role="group" aria-label="Pick a LEGO colour">${SWATCHES.map(([hex, name]) =>
        `<button type="button" class="swatch" data-swatch="${hex}" style="--c:${hex}" aria-label="${esc(name)}" title="${esc(name)}" aria-pressed="${hex === state.solidColor}"></button>`).join('')}</div>`
        + `<div class="swatch-name">${chip(state.solidColor)} ${esc(colorLabel(state.solidColor))}</div></div>`
      : '');
  $$('[data-colorbar]').forEach((el) => { el.innerHTML = html; });
}

function applyColors() {
  persist();
  renderColorBars();
  if (view3d) view3d.setColorMode(state.colorMode, state.solidColor);
  renderLegend();
  renderLayer();
  // 79 pictures: only redraw them when the gallery is on screen (route() redraws it on the way in).
  if (!$('#view-gallery').hidden) renderGallery();
  if (!$('#view-ideas').hidden) renderFeed();
  if (debugUi) debugUi.refresh();
}

function bindColorBars() {
  document.addEventListener('click', (e) => {
    const mode = e.target.closest('[data-colorbar] [data-color]');
    if (mode) { state.colorMode = mode.dataset.color; state.colorChosen = true; applyColors(); return; }
    const sw = e.target.closest('[data-colorbar] [data-swatch]');
    if (sw) { state.solidColor = sw.dataset.swatch; state.colorChosen = true; applyColors(); }
  });
}

// ------------------------------------------------------------------ inventory

function persist() { save(state); }

function renderPile() {
  const n = inventoryCount(state.inventory), s = inventoryStuds(state.inventory);
  const plates = BASEPLATES.reduce((a, b) => a + (state.inventory[b.id] || 0), 0);
  const wheels = state.inventory[WHEEL_SET.id] || 0;
  const bits = [];
  if (n) bits.push(`<b>${fmt(n)}</b> bricks · <b>${fmt(s)}</b> studs`);
  if (plates) bits.push(`<b>${fmt(plates)}</b> baseplate${plates > 1 ? 's' : ''}`);
  if (wheels) bits.push(`<b>${fmt(wheels)}</b> wheel set${wheels > 1 ? 's' : ''}`);
  $('#pile-summary').innerHTML = bits.length ? bits.join(' · ') : 'No bricks entered yet';
}

function stepperRow(id, iconHtml, title, detail, n) {
  return `<li class="inv-row${n ? ' has' : ''}" data-id="${id}">
      <div class="inv-icon">${iconHtml}</div>
      <div>
        <div class="inv-name">${title}</div>
        <div class="inv-dims">${detail}</div>
      </div>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="One fewer ${esc(title)}">−</button>
        <input type="number" inputmode="numeric" min="0" max="99999" step="1" value="${n}" aria-label="Number of ${esc(title)}">
        <button type="button" data-step="1" aria-label="One more ${esc(title)}">+</button>
      </div>
    </li>`;
}

/** A baseplate seen from above at an angle: green, with a grid of studs. */
function plateIcon(size) {
  const px = 18 + size * 0.75, n = 6, cell = 100 / n;
  let studs = '';
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    studs += `<circle cx="${(i + 0.5) * cell}" cy="${(j + 0.5) * cell}" r="${cell * 0.3}" fill="#22a24a" stroke="#005a1d" stroke-width="1"/>`;
  }
  return `<svg width="${px}" height="${px * 0.62}" viewBox="-8 -4 116 72" aria-hidden="true"><g transform="matrix(1 0 -0.35 0.55 18 4)">`
    + `<rect x="0" y="100" width="100" height="10" fill="#005a1d"/><rect width="100" height="100" rx="3" fill="${BASEPLATE_COLOR}"/>${studs}</g></svg>`;
}

/** Side view of a wheel set: two tyres on an axle under a holder plate. */
function wheelIcon(px = 52) {
  return `<svg width="${px}" height="${px * 0.6}" viewBox="0 0 50 30" aria-hidden="true">`
    + `<rect x="9" y="4" width="32" height="7" rx="1.5" fill="#646464"/><rect x="5" y="15" width="40" height="3" fill="#969696"/>`
    + `<g fill="#1b1d21"><circle cx="9" cy="17" r="11"/><circle cx="41" cy="17" r="11"/></g>`
    + `<g fill="#c8cdd3"><circle cx="9" cy="17" r="5"/><circle cx="41" cy="17" r="5"/></g></svg>`;
}

const hasAnything = () => Object.values(state.inventory).some((n) => n > 0);

// Sizes whose colour list is open; colours added to a size but still at 0.
const openSizes = new Set();
const addedKeys = {};

/** A size's colour keys in display order: colour not set first, then most bricks first. */
function sizeKeys(id) {
  const row = state.stock[id] || {};
  const keys = new Set([ANY, ...Object.keys(row).filter((k) => row[k] > 0), ...(addedKeys[id] || [])]);
  return [...keys].sort((a, b) => (a === ANY ? -1 : b === ANY ? 1 : (row[b] || 0) - (row[a] || 0) || COLOR_CHOICES.indexOf(a) - COLOR_CHOICES.indexOf(b)));
}

const keyChip = (k) => { const c = colorInfo(k); return c.hex ? chip(c.hex) : '<i class="chip-c unset"></i>'; };

/** Up to eight colour chips with counts, for the closed size row. */
function sizeSummary(id) {
  const row = state.stock[id] || {};
  const keys = Object.keys(row).filter((k) => row[k] > 0).sort((a, b) => row[b] - row[a]);
  if (!keys.length) return '<span class="note">None yet</span>';
  const shown = keys.slice(0, 8).map((k) => `<span class="mini" title="${esc(colorInfo(k).label)}">${keyChip(k)}${fmt(row[k])}</span>`).join('');
  return shown + (keys.length > 8 ? `<span class="note">+${keys.length - 8} more</span>` : '');
}

function colorLine(id, k) {
  const c = colorInfo(k), n = (state.stock[id] || {})[k] || 0, what = `${c.label}, ${id.replace('x', ' × ')}`;
  return `<li class="color-line${n ? ' has' : ''}" data-key="${esc(k)}">
      <span class="color-name">${keyChip(k)}${esc(c.label)}</span>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="One fewer ${esc(what)}">−</button>
        <input type="number" inputmode="numeric" min="0" max="99999" step="1" value="${n}" aria-label="Number of ${esc(what)}">
        <button type="button" data-step="1" aria-label="One more ${esc(what)}">+</button>
      </div>
    </li>`;
}

function colorOptions(id) {
  const have = new Set(sizeKeys(id));
  const opt = (k) => (have.has(k) ? '' : `<option value="${esc(k)}">${esc(colorInfo(k).label)}</option>`);
  return `<option value="">Add a colour…</option>`
    + `<optgroup label="Mixed shades (not sorted yet)">${MIXED_GROUPS.map((g) => opt(g.key)).join('')}</optgroup>`
    + `<optgroup label="Solid LEGO colours">${COLOR_CHOICES.filter((k) => !colorInfo(k).trans && colorInfo(k).kind === 'exact').map(opt).join('')}</optgroup>`
    + `<optgroup label="Transparent LEGO colours">${COLOR_CHOICES.filter((k) => colorInfo(k).trans).map(opt).join('')}</optgroup>`;
}

function sizeRow(b) {
  const d = brickDimensions(b), total = state.inventory[b.id] || 0, open = openSizes.has(b.id), name = `${b.w} × ${b.l} brick`;
  return `<li class="inv-row size-row${total ? ' has' : ''}" data-size="${b.id}">
      <div class="inv-icon">${brickIcon(b.id, b.l > 8 ? 8 : b.l > 4 ? 12 : 14)}</div>
      <div>
        <div class="inv-name">${name}</div>
        <div class="inv-dims">Part ${b.part} · ${fmt(d.length, 1)} × ${fmt(d.width, 1)} × ${fmt(d.height, 1)} mm · ${plural(b.studs, 'stud')}</div>
        <div class="size-colors">${sizeSummary(b.id)}</div>
      </div>
      <div class="size-total">
        <b class="size-count" aria-label="${fmt(total)} ${esc(name)}s in all">${fmt(total)}</b>
        <button type="button" class="btn small" data-toggle aria-expanded="${open}" aria-controls="colors-${b.id}">Colours</button>
      </div>
      <div class="color-panel" id="colors-${b.id}"${open ? '' : ' hidden'}>
        <ul class="color-list">${sizeKeys(b.id).map((k) => colorLine(b.id, k)).join('')}</ul>
        <label class="visually-hidden" for="add-${b.id}">Add a colour of ${name}</label>
        <select id="add-${b.id}" class="add-color">${colorOptions(b.id)}</select>
      </div>
    </li>`;
}

function renderSize(id) {
  const old = $(`.size-row[data-size="${id}"]`);
  if (old) old.outerHTML = sizeRow(BRICK_BY_ID[id]);
}

function renderInventory() {
  $('#inventory').innerHTML = BRICKS.map(sizeRow).join('');
  renderColorTable();
  $('#plates').innerHTML = BASEPLATES.map((p) =>
    stepperRow(p.id, plateIcon(p.size), `${p.size} × ${p.size} baseplate`,
      `Part ${p.part} · ${fmt(spanMM(p.size) / 10, 1)} × ${fmt(spanMM(p.size) / 10, 1)} cm · ${fmt(p.size * p.size)} studs`, state.inventory[p.id])).join('');
  $('#wheels').innerHTML = stepperRow(WHEEL_SET.id, wheelIcon(), 'Wheel set',
    'An axle with a wheel on each end, clipped under the chassis', state.inventory[WHEEL_SET.id]);
}

function setCount(id, value) {
  const n = Math.max(0, Math.min(99999, Math.floor(Number(value) || 0)));
  state.inventory[id] = n;
  const row = $(`.inv-row[data-id="${id}"]`);
  if (row) {
    row.classList.toggle('has', n > 0);
    const input = $('input', row);
    if (document.activeElement !== input || Number(input.value) !== n) input.value = n;
  }
  persist();
  renderPile();
}

/** Set how many bricks of one size and colour you have; the size total follows. */
function setColorCount(id, k, value) {
  const n = Math.max(0, Math.min(99999, Math.floor(Number(value) || 0)));
  const row = state.stock[id] || (state.stock[id] = {});
  if (n) row[k] = n; else delete row[k];
  state.inventory[id] = sizeTotal(row);
  const el = $(`.size-row[data-size="${id}"]`);
  if (el) {
    const total = state.inventory[id];
    el.classList.toggle('has', total > 0);
    const count = $('.size-count', el);
    count.textContent = fmt(total);
    count.setAttribute('aria-label', `${fmt(total)} ${BRICK_BY_ID[id].w} × ${BRICK_BY_ID[id].l} bricks in all`);
    $('.size-colors', el).innerHTML = sizeSummary(id);
    const line = $(`.color-line[data-key="${CSS.escape(k)}"]`, el);
    if (line) {
      line.classList.toggle('has', n > 0);
      const input = $('input', line);
      if (document.activeElement !== input || Number(input.value) !== n) input.value = n;
    }
  }
  persist();
  renderPile();
  renderColorTable();
}

/** Your bricks as a table: one row per colour, one column per size. */
function renderColorTable() {
  const el = $('#color-table');
  if (!el) return;
  const sizes = BRICKS.filter((b) => state.inventory[b.id] > 0);
  const totals = colorTotals(state.stock);
  if (!totals.length) { el.innerHTML = '<tbody><tr><td class="note">No bricks entered yet.</td></tr></tbody>'; return; }
  el.innerHTML = `<thead><tr><th>Colour</th>${sizes.map((b) => `<th>${b.w}×${b.l}</th>`).join('')}<th>Total</th></tr></thead><tbody>`
    + totals.map(([k, n]) => `<tr><td>${keyChip(k)}${esc(colorInfo(k).label)}</td>${sizes.map((b) => {
      const v = (state.stock[b.id] || {})[k];
      return `<td>${v ? fmt(v) : '<span class="note">·</span>'}</td>`;
    }).join('')}<td><b>${fmt(n)}</b></td></tr>`).join('')
    + `<tr class="total-row"><td><b>All colours</b></td>${sizes.map((b) => `<td><b>${fmt(state.inventory[b.id])}</b></td>`).join('')}<td><b>${fmt(inventoryCount(state.inventory))}</b></td></tr></tbody>`;
}

/** Replace everything you entered with a loaded collection. */
function applyCollection(stock, parts) {
  state.stock = stock;
  state.inventory = withTotals(cleanInventory({ ...emptyInventory(), ...parts }), stock);
  for (const k of Object.keys(addedKeys)) delete addedKeys[k];
  persist();
  renderInventory();
  renderPile();
}

function importStatus(kind, html) {
  const el = $('#import-status');
  el.className = `status ${kind}`;
  el.innerHTML = html;
}

async function loadInventoryFile(source) {
  try {
    const { parseInventory, describeImport } = await import('./importer.js');
    const parsed = parseInventory(source);
    if (hasAnything() && !(await askConfirm(`Replace the bricks you entered with these ${fmt(parsed.report.bricks)} bricks?`, 'Replace'))) return;
    applyCollection(parsed.stock, parsed.parts);
    importStatus('good', esc(describeImport(parsed)));
  } catch (err) {
    importStatus('bad', esc(err.message));
  }
}

async function exportInventoryFile() {
  const { exportInventory } = await import('./importer.js');
  const text = exportInventory(state.stock, state.inventory);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `brick-inventory-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  importStatus('good', `Saved ${fmt(inventoryCount(state.inventory))} bricks to ${esc(a.download)}. Import it here or on another device to load them.`);
}

function bindInventory() {
  const inv = $('#inventory');
  const sizeOf = (el) => el.closest('.size-row').dataset.size;
  const keyOf = (el) => el.closest('.color-line').dataset.key;
  inv.addEventListener('click', (e) => {
    const toggle = e.target.closest('button[data-toggle]');
    if (toggle) {
      const id = sizeOf(toggle), open = !openSizes.has(id);
      if (open) openSizes.add(id); else openSizes.delete(id);
      toggle.setAttribute('aria-expanded', String(open));
      $(`#colors-${id}`).hidden = !open;
      return;
    }
    const btn = e.target.closest('.color-line button[data-step]');
    if (!btn) return;
    const id = sizeOf(btn), k = keyOf(btn);
    setColorCount(id, k, ((state.stock[id] || {})[k] || 0) + Number(btn.dataset.step));
  });
  inv.addEventListener('input', (e) => {
    if (e.target.matches('.color-line input')) setColorCount(sizeOf(e.target), keyOf(e.target), e.target.value);
  });
  inv.addEventListener('change', (e) => {
    if (e.target.matches('.color-line input')) {
      e.target.value = (state.stock[sizeOf(e.target)] || {})[keyOf(e.target)] || 0;
    } else if (e.target.matches('select.add-color') && e.target.value) {
      const id = sizeOf(e.target), k = e.target.value;
      (addedKeys[id] || (addedKeys[id] = [])).push(k);
      renderSize(id);
      const input = $(`.size-row[data-size="${id}"] .color-line[data-key="${CSS.escape(k)}"] input`);
      if (input) { input.focus(); input.select(); }
    }
  });

  $('#btn-my-collection').addEventListener('click', async () => {
    const { MY_COLLECTION } = await import('./collection.js');
    loadInventoryFile(MY_COLLECTION);
  });
  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { importStatus('bad', 'That file is too big to be an inventory file (over 2 MB).'); return; }
    loadInventoryFile(await file.text());
  });
  $('#btn-export').addEventListener('click', exportInventoryFile);

  for (const list of [$('#wheels'), $('#plates')]) {
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-step]');
      if (!btn) return;
      const id = btn.closest('.inv-row').dataset.id;
      setCount(id, state.inventory[id] + Number(btn.dataset.step));
    });
    list.addEventListener('input', (e) => {
      if (e.target.matches('input')) setCount(e.target.closest('.inv-row').dataset.id, e.target.value);
    });
    list.addEventListener('change', (e) => {
      if (e.target.matches('input')) e.target.value = state.inventory[e.target.closest('.inv-row').dataset.id];
    });
  }

  const PRESETS = INVENTORY_PRESETS;
  $$('[data-preset]').forEach((btn) => btn.addEventListener('click', async () => {
    if (hasAnything() && !(await askConfirm('Replace the bricks you entered?', 'Replace'))) return;
    const preset = PRESETS[btn.dataset.preset];
    applyCollection(stockFromSizes(preset), preset);
    $('#import-status').className = 'status';
    $('#import-status').textContent = '';
  }));
}

// ------------------------------------------------------------------ gallery

const invSignature = () => JSON.stringify([state.inventory, state.stock]);
/** What a planning job works from: a copy of your counts by size and by colour. */
const pileArgs = () => ({ inventory: { ...state.inventory }, stock: JSON.parse(JSON.stringify(state.stock)) });

async function refreshGallery() {
  const sig = invSignature();
  if (sig === galleryFor) { renderGallery(); return; }
  galleryFor = sig;
  const status = $('#gallery-status');
  status.className = 'status';
  status.innerHTML = 'Checking every design against your bricks…<div class="progress"><span style="width:0%"></span></div>';
  try {
    const out = await runJob('gallery', pileArgs(), (done, total) => {
      const bar = $('.progress > span', status);
      if (bar) bar.style.width = `${Math.round((done / total) * 100)}%`;
    });
    if (out.stale) return;
    gallery = out.result;
    renderGallery();
  } catch (err) {
    galleryFor = null;
    status.className = 'status bad';
    status.textContent = `Could not check the designs: ${err.message}`;
  }
}

const isReady = (g) => g.full.ok && (g.full.buildable || g.fit);

/** What a full-size plan still needs, in words: bricks, a baseplate, wheel sets. */
function missingParts(p) {
  const out = [];
  if (p.boughtCount) out.push(plural(p.boughtCount, 'brick'));
  if (p.baseplate && !p.baseplate.owned) out.push(`a ${p.baseplate.size} × ${p.baseplate.size} baseplate`);
  if (p.wheels && p.wheels.short) out.push(plural(p.wheels.short, 'wheel set'));
  return out;
}

const joinWords = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** Lower-case words a search can match: the label, the build's name and its group. */
const searchText = (g) => `${g.label} ${g.name} ${(GROUPS.find(([k]) => k === g.group) || ['', ''])[1]}`.toLowerCase();

function matchesQuery(g) {
  const words = galleryQuery.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchText(g);
  return words.every((w) => text.includes(w));
}

function ideaCard(g, i) {
  const p = g.full;
  const [w, d] = p.footprintStuds;
  const missing = missingParts(p);
  const badge = p.buildable
    ? '<span class="badge ready">Ready to build</span>'
    : `<span class="badge short">Needs ${esc(joinWords(missing))}</span>`;
  const fitLine = !p.buildable && g.fit
    ? `<div class="meta">A version that fits your pile now (${g.fit.footprintStuds[0]} × ${g.fit.footprintStuds[1]} studs, ${plural(g.fit.usedCount, 'brick')}).</div>` : '';
  const extras = [];
  if (p.trees) extras.push(plural(p.trees, 'tree'));
  if (p.wheels) extras.push(plural(p.wheels.need, 'wheel set'));
  return `<article class="idea">
      <button type="button" class="pic" data-open="${i}" data-which="full" aria-label="Open ${esc(g.label)}">${isoThumb(p, { ...colorOpts(), size: 260 })}</button>
      <h3>${esc(g.label)}</h3>
      <div>${badge}</div>
      <div class="meta">${w} × ${d} studs · ${p.layers} tall · ${plural(p.usedCount, 'brick')}${extras.length ? ` · ${extras.join(' · ')}` : ''}</div>
      ${fitLine}
      <div class="actions">
        <button type="button" class="btn${p.buildable || !g.fit ? ' primary' : ''}" data-open="${i}" data-which="full">${p.buildable ? 'Open build plan' : 'Plan full size'}</button>
        ${!p.buildable && g.fit ? `<button type="button" class="btn primary" data-open="${i}" data-which="fit">Build the one that fits</button>` : ''}
      </div>
    </article>`;
}

function renderGallery() {
  if (!gallery.length) return;
  const filters = [['all', 'Everything'], ['ready', 'I can build now'], ...GROUPS];
  $('#gallery-filters').innerHTML = filters.map(([k, l]) =>
    `<button type="button" class="chip" data-filter="${k}" aria-pressed="${k === galleryFilter}">${esc(l)}</button>`).join('');
  const shown = gallery.filter((g) => g.full.ok && matchesQuery(g)
    && (galleryFilter === 'all' || (galleryFilter === 'ready' ? isReady(g) : g.group === galleryFilter)));
  const readyCount = gallery.filter((g) => g.full.ok && g.full.buildable).length;
  const fitCount = gallery.filter((g) => g.full.ok && !g.full.buildable && g.fit).length;
  const status = $('#gallery-status');
  status.className = `status${readyCount ? ' good' : ''}`;
  status.textContent = !hasAnything()
    ? `${plural(gallery.length, 'design')} to choose from. You haven’t entered any bricks yet, so each one shows what you’d need. Add yours on the My bricks tab.`
    : `${plural(readyCount, 'design')} ready to build as shown, and ${fmt(fitCount)} more in another size, from your ${plural(inventoryCount(state.inventory), 'brick')}.`;

  if (!shown.length) {
    $('#gallery').innerHTML = galleryQuery
      ? `<p class="hint">Nothing matches “${esc(galleryQuery)}”${galleryFilter === 'all' ? '' : ' in this group'}. Try another word, or pick “Everything”.</p>`
      : '<p class="hint">Nothing in this group fits your bricks yet. Pick “Everything” to see what each design needs.</p>';
    return;
  }
  // Sections by group, in catalogue order.
  const index = new Map(gallery.map((g, i) => [g, i]));
  $('#gallery').innerHTML = GROUPS.map(([k, label]) => {
    const items = shown.filter((g) => g.group === k);
    if (!items.length) return '';
    return `<section aria-label="${esc(label)}"><h3 class="group-title">${esc(label)} <span class="count">${items.length}</span></h3>
      <div class="ideas">${items.map((g) => ideaCard(g, index.get(g))).join('')}</div></section>`;
  }).join('');
}

function bindGallery() {
  $('#gallery-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    galleryFilter = chip.dataset.filter;
    renderGallery();
  });
  $('#gallery-search').addEventListener('input', (e) => { galleryQuery = e.target.value.trim(); renderGallery(); });
  $('#gallery').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open]');
    if (!btn) return;
    const g = gallery[Number(btn.dataset.open)];
    const plan = btn.dataset.which === 'fit' ? g.fit : g.full;
    state.lastBuild = plan.buildId;
    state.params[plan.buildId] = plan.params;
    persist();
    location.hash = '#build';
    renderBuildForm();
    planMeta = { source: 'gallery' };
    showPlan(plan, `${g.label}: `);
  });
}

// ------------------------------------------------------------------ ideas feed
// Batches of random, buildable variations from the worker (see ideas.js).
// The feed starts again when your bricks change or you shuffle.

const feed = { for: null, seed: 1, batch: 0, seen: [], ideas: [], loading: false, exhausted: false, error: '' };

const newSeed = () => (crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Date.now()) >>> 0;

function resetFeed() {
  Object.assign(feed, { for: invSignature(), seed: newSeed(), batch: 0, seen: [], ideas: [], loading: false, exhausted: false, error: '' });
  $('#feed').innerHTML = '';
}

function refreshFeed() {
  if (feed.for !== invSignature()) resetFeed();
  renderFeed();
  if (!feed.ideas.length) loadFeed();
}

function feedCard(idea, i) {
  const [w, d] = idea.footprintStuds;
  const pct = Math.max(1, Math.round(idea.share * 100));
  const extras = [];
  if (idea.trees) extras.push(plural(idea.trees, 'tree'));
  if (idea.wheels) extras.push(plural(idea.wheels.need, 'wheel set'));
  return `<article class="idea">
      <button type="button" class="pic" data-feed="${i}" aria-label="Open ${esc(idea.title)}">${isoThumb(idea, { ...colorOpts(), size: 260 })}</button>
      <h3>${esc(idea.title)}</h3>
      <div><span class="badge ready">Ready to build</span> <span class="badge share">Uses ${pct}% of your bricks</span></div>
      ${idea.details.length ? `<div class="details">${esc(idea.details.join(' · '))}</div>` : ''}
      <div class="meta">${w} × ${d} studs · ${idea.layers} tall · ${plural(idea.usedCount, 'brick')}${extras.length ? ` · ${extras.join(' · ')}` : ''}</div>
      <div class="actions"><button type="button" class="btn primary" data-feed="${i}">Open build plan</button></div>
    </article>`;
}

function feedStatus() {
  const status = $('#feed-status');
  if (feed.error) { status.className = 'status bad'; status.textContent = `Could not find ideas: ${feed.error}`; return; }
  if (!hasAnything()) {
    status.className = 'status';
    status.textContent = 'Add your bricks on the My bricks tab, and ideas built from them will appear here.';
    return;
  }
  if (feed.loading && !feed.ideas.length) {
    status.className = 'status';
    status.textContent = 'Finding things you can build…';
    return;
  }
  status.className = `status${feed.ideas.length ? ' good' : ''}`;
  status.textContent = feed.ideas.length
    ? `${plural(feed.ideas.length, 'idea')} so far, every one buildable from your ${plural(inventoryCount(state.inventory), 'brick')}.${feed.exhausted ? ' That’s every new idea I can find in this mix: shuffle for another.' : ''}`
    : feed.exhausted ? 'Nothing fits your bricks yet. Add more on the My bricks tab.' : '';
}

/** Draw every card again (on the way in, and when the colour mode changes). */
function renderFeed() {
  $('#feed').innerHTML = feed.ideas.map(feedCard).join('');
  feedFooter();
  feedStatus();
}

function feedFooter() {
  const more = $('#feed-more');
  $('.feed-more').hidden = !hasAnything() || feed.exhausted || !!feed.error;
  more.disabled = feed.loading;
  more.textContent = feed.loading ? 'Finding more ideas…' : 'More ideas';
}

async function loadFeed() {
  if (feed.loading || feed.exhausted || !hasAnything()) { feedFooter(); feedStatus(); return; }
  feed.loading = true;
  feed.error = '';
  feedFooter(); feedStatus();
  const sig = feed.for, seed = feed.seed;
  try {
    const out = await runJob('feed', { ...pileArgs(), seed, batch: feed.batch, seen: feed.seen });
    if (out.stale || feed.for !== sig || feed.seed !== seed) return; // reset or shuffled meanwhile
    const { ideas, exhausted } = out.result;
    const start = feed.ideas.length;
    feed.ideas.push(...ideas);
    feed.seen.push(...ideas.map((x) => x.key));
    feed.batch++;
    feed.exhausted = exhausted;
    $('#feed').insertAdjacentHTML('beforeend', ideas.map((x, k) => feedCard(x, start + k)).join(''));
  } catch (err) {
    feed.error = err.message;
  } finally {
    if (feed.for === sig && feed.seed === seed) feed.loading = false;
  }
  feedFooter(); feedStatus();
  // Still near the bottom (a tall screen, or a short batch): keep going.
  if (!$('#view-ideas').hidden && nearFeedEnd()) loadFeed();
}

const nearFeedEnd = () => $('#feed-sentinel').getBoundingClientRect().top < window.innerHeight + 600;

function bindFeed() {
  $('#feed-more').addEventListener('click', loadFeed);
  $('#feed-shuffle').addEventListener('click', () => { resetFeed(); renderFeed(); loadFeed(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !$('#view-ideas').hidden) loadFeed();
    }, { rootMargin: '600px 0px' }).observe($('#feed-sentinel'));
  }
  $('#feed').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-feed]');
    if (!btn) return;
    const plan = feed.ideas[Number(btn.dataset.feed)];
    state.lastBuild = plan.buildId;
    state.params[plan.buildId] = plan.params;
    persist();
    location.hash = '#build';
    renderBuildForm();
    planMeta = { source: 'ideas' };
    showPlan(plan, `${plan.title}: `);
  });
}

// ------------------------------------------------------------------ build form

const currentBuild = () => BUILD_BY_ID[state.lastBuild] || BUILDS[0];
const currentParams = () => sanitizeParams(currentBuild(), state.params[currentBuild().id] || defaultParams(currentBuild()));

function renderBuildForm() {
  const build = currentBuild();
  $('#build-picker').innerHTML = GROUPS.map(([k, label]) => {
    const items = BUILDS.filter((b) => b.group === k);
    return `<div class="picker-group" role="group" aria-labelledby="pg-${k}"><h3 id="pg-${k}">${esc(label)}</h3><div class="picker-row">${items.map((b) =>
      `<button type="button" class="chip" data-build="${b.id}" aria-pressed="${b.id === build.id}">${esc(b.name)}</button>`).join('')}</div></div>`;
  }).join('');
  const p = currentParams();
  $('#params').innerHTML = `<p class="blurb">${esc(build.blurb)}</p>` + build.params.map((def) => {
    const id = `p-${def.key}`;
    if (def.type === 'text') {
      return `<div class="field"><label for="${id}">${esc(def.label)} <span class="note">(up to ${def.maxLength || SIGN_MAX})</span></label><input type="text" id="${id}" name="${def.key}" maxlength="${def.maxLength || SIGN_MAX}" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(p[def.key])}"></div>`;
    }
    if (def.type === 'bool') {
      return `<div class="field check"><label for="${id}">${esc(def.label)}</label><input type="checkbox" id="${id}" name="${def.key}"${p[def.key] ? ' checked' : ''}></div>`;
    }
    if (def.type === 'select') {
      return `<div class="field"><label for="${id}">${esc(def.label)}</label><select id="${id}" name="${def.key}">${def.options.map(([v, l]) =>
        `<option value="${esc(v)}"${String(v) === String(p[def.key]) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    }
    return `<div class="field"><label for="${id}">${esc(def.label)} <span class="note">(${def.min}–${def.max})</span></label><input type="number" inputmode="numeric" id="${id}" name="${def.key}" min="${def.min}" max="${def.max}" step="1" value="${p[def.key]}"></div>`;
  }).join('');
}

function readParams() {
  const build = currentBuild();
  const raw = {};
  for (const def of build.params) {
    const el = $(`#p-${def.key}`);
    raw[def.key] = def.type === 'bool' ? el.checked : el.value;
  }
  const p = sanitizeParams(build, raw);
  state.params[build.id] = p;
  persist();
  return p;
}

function setBusy(busy) {
  $('#btn-plan').disabled = busy;
  $('#btn-fit').disabled = busy;
}

function setStatus(kind, html) {
  const el = $('#build-status');
  el.className = `status${kind ? ` ${kind}` : ''}`;
  el.innerHTML = html;
}

async function doPlan() {
  const build = currentBuild();
  const params = readParams();
  renderBuildForm();
  setBusy(true);
  setStatus('', 'Planning…');
  try {
    const t0 = performance.now();
    const out = await runJob('plan', { buildId: build.id, params, ...pileArgs() });
    if (out.stale) return;
    planMeta = { source: 'plan', ms: performance.now() - t0 };
    showPlan(out.result);
  } catch (err) {
    setStatus('bad', `Planning failed: ${esc(err.message)}`);
  } finally { setBusy(false); }
}

async function doFit() {
  const build = currentBuild();
  const params = readParams();
  if (inventoryCount(state.inventory) === 0) {
    setStatus('warn', 'Enter your bricks on the <a href="#bricks">My bricks</a> tab first.');
    return;
  }
  setBusy(true);
  setStatus('', `Searching for the biggest ${esc(build.name.toLowerCase())} your bricks can make…`);
  try {
    const t0 = performance.now();
    const out = await runJob('fit', { buildId: build.id, params, ...pileArgs() });
    if (out.stale) return;
    planMeta = { source: 'fit', ms: performance.now() - t0 };
    if (!out.result) {
      setStatus('warn', `Your bricks can't make a ${esc(build.name.toLowerCase())} with these settings, even at the smallest size. Press “Plan it” to see what to add${build.id === 'house' ? ', or try 1-stud walls, no roof, or no yard' : ''}${build.wheeled ? '. Vehicles also need enough wheel sets' : ''}.`);
      return;
    }
    state.params[build.id] = out.result.params;
    persist();
    renderBuildForm();
    showPlan(out.result, 'Biggest that fits: ');
  } catch (err) {
    setStatus('bad', `Search failed: ${esc(err.message)}`);
  } finally { setBusy(false); }
}

function bindBuild() {
  $('#build-picker').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-build]');
    if (!chip) return;
    state.lastBuild = chip.dataset.build;
    persist();
    renderBuildForm();
  });
  $('#params').addEventListener('submit', (e) => { e.preventDefault(); doPlan(); });
  $('#params').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); doPlan(); } });
  $('#btn-plan').addEventListener('click', doPlan);
  $('#btn-fit').addEventListener('click', doFit);

  $('#step-prev').addEventListener('click', () => setStep(step === null ? currentPlan.layers - 1 : Math.max(0, step - 1)));
  $('#step-next').addEventListener('click', () => setStep(step === null ? 0 : (step + 1 >= currentPlan.layers ? null : step + 1)));
  $('#step-all').addEventListener('click', () => setStep(null));
  $('#step-range').addEventListener('input', (e) => setStep(Number(e.target.value)));
}

// ------------------------------------------------------------------ plan output

function stat(k, v, s = '') {
  return `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
}

const areaLine = (a) => `${fmt(a.cm2, 0)} cm² · ${fmt(a.in2, 1)} in² · ${fmt(a.ft2, 3)} ft²`;

function showPlan(plan, prefix = '') {
  if (!plan.ok) {
    $('#result').hidden = true;
    setStatus('bad', esc(plan.reason));
    return;
  }
  currentPlan = plan;
  const build = BUILD_BY_ID[plan.buildId];
  const plate = plan.baseplate;
  const needPlate = plate && !plate.owned;
  const wheels = plan.wheels;
  const pieceNote = plan.pieces > 1 && !plate
    ? ` It comes apart into ${plan.pieces} pieces with these bricks; stand them together where the plan shows.` : '';
  if (plan.buildable) {
    const also = [plate ? 'the baseplate' : '', wheels ? `${plural(wheels.need, 'wheel set')}` : ''].filter(Boolean);
    setStatus('good', `${esc(prefix)}You have every brick${also.length ? ` and ${also.join(' and ')}` : ''} for this ${esc(build.name.toLowerCase())} (${plural(plan.usedCount, 'brick')}).${pieceNote}`);
  } else {
    setStatus('warn', `${esc(prefix)}You're short ${esc(joinWords(missingParts(plan)))}. The plan uses your bricks first; the shopping list shows the rest.${pieceNote}`);
  }

  const [w, d] = plan.footprintStuds;
  const fp = plan.footprint, ia = plan.interior;
  const [iw, id] = plan.interiorStuds;
  const [bw, bd] = plan.buildingStuds;
  const cards = [stat('Bricks', fmt(plan.usedCount), plan.boughtCount ? `${fmt(plan.boughtCount)} to buy` : 'all from your pile')];
  if (plate) {
    cards.push(stat('Lot (baseplate)', `${plate.size} × ${plate.size} studs`, `${fmt(fp.widthMM / 10, 1)} × ${fmt(fp.depthMM / 10, 1)} cm · ${areaLine(plan.lot)}`));
    if (plan.buildId === 'house') {
      cards.push(stat('House footprint', `${bw} × ${bd} studs`, areaLine(plan.buildingArea)));
      cards.push(stat('Yard', `${fmt(plan.yardStuds)} stud squares`, `${fmt(Math.round((plan.yardStuds / (plate.size * plate.size)) * 100))}% of the lot${plan.trees ? ` · ${plural(plan.trees, 'tree')}` : ''}`));
    } else if (plan.trees) {
      cards.push(stat('Trees', fmt(plan.trees), plan.params.trees > plan.trees ? `${plan.params.trees} asked; that's all that fit` : ''));
    }
  } else {
    cards.push(stat('Footprint', `${w} × ${d} studs`, `${fmt(fp.widthMM / 10, 1)} × ${fmt(fp.depthMM / 10, 1)} cm · ${fmt(mmToIn(fp.widthMM), 2)} × ${fmt(mmToIn(fp.depthMM), 2)} in`));
    cards.push(stat('Footprint area', `${fmt(fp.cm2, 0)} cm²`, `${fmt(fp.in2, 1)} in² · ${fmt(fp.ft2, 3)} ft² · ${fmt(fp.studs)} stud squares`));
  }
  if (iw > 0 && id > 0) cards.push(stat('Interior floor', `${iw} × ${id} studs`, areaLine(ia)));
  if (plan.buildId === 'house' && plan.params.yard !== 'none' && !plate) {
    cards.push(stat('Yard', 'Too big for a baseplate', 'This house is too big for the chosen baseplate, so it was planned without a yard.'));
  }
  if (wheels) cards.push(stat('Wheel sets', fmt(wheels.need), wheels.short ? `you have ${fmt(wheels.have)}` : 'all from your pile'));
  cards.push(stat('Height', `${plural(plan.layers, 'brick')}`, `${fmt(plan.heightMM / 10, 1)} cm · ${fmt(mmToIn(plan.heightMM), 2)} in (with top studs)`));
  $('#stats').innerHTML = cards.join('');

  const types = BRICKS.filter((b) => plan.used[b.id]);
  const rows = types.map((b) => {
    const need = plan.used[b.id], have = state.inventory[b.id] || 0, short = Math.max(0, need - have);
    return `<tr><td><span class="part-name">${brickIcon(b.id, 6)}${b.w} × ${b.l} <span class="note">(${b.part})</span></span></td><td>${fmt(need)}</td><td>${fmt(have)}</td><td class="${short ? 'short' : 'ok'}">${short ? fmt(short) : '✓'}</td></tr>`;
  });
  if (plate) {
    const have = state.inventory[plate.id] || 0;
    rows.push(`<tr><td><span class="sw" style="background:${BASEPLATE_COLOR}"></span>${plate.size} × ${plate.size} baseplate <span class="note">(${plate.part})</span></td><td>1</td><td>${fmt(have)}</td><td class="${have ? 'ok' : 'short'}">${have ? '✓' : '1'}</td></tr>`);
  }
  if (wheels) {
    rows.push(`<tr><td><span class="sw" style="background:#1b1d21"></span>Wheel set <span class="note">(${WHEEL_SET.part} + 2 wheels)</span></td><td>${fmt(wheels.need)}</td><td>${fmt(wheels.have)}</td><td class="${wheels.short ? 'short' : 'ok'}">${wheels.short ? fmt(wheels.short) : '✓'}</td></tr>`);
  }
  $('#parts').innerHTML = `<thead><tr><th>Part</th><th>Needed</th><th>You have</th><th>Short</th></tr></thead><tbody>${rows.join('')}</tbody>`;

  // Bricks to buy, each in the colour the design asks for.
  const items = plan.colors.toBuy.map((x) => {
    const b = BRICK_BY_ID[x.type], c = COLOR_BY_ID[x.want];
    return `<li>${brickIcon(b.id, 7, c.hex)} <span><b>${fmt(x.n)} × ${b.w}×${b.l}</b> in ${esc(c.common || c.name)} <span class="note">part ${b.part}, colour ${c.id}</span></span></li>`;
  });
  if (needPlate) items.push(`<li>${plateIcon(16)} 1 × ${plate.size}×${plate.size} baseplate <span class="note">part ${plate.part}</span></li>`);
  if (wheels && wheels.short) items.push(`<li>${wheelIcon(34)} ${fmt(wheels.short)} × wheel set <span class="note">part ${WHEEL_SET.part} + 2 wheels each</span></li>`);
  $('#shopping').innerHTML = items.length
    ? `<ul class="step-list">${items.join('')}</ul>`
    : '<p class="ok">Nothing to buy. You have every part you need.</p>';

  renderColorCheck(plan);
  $('#result').hidden = false;
  $('#step-range').max = String(plan.layers - 1);
  ensureView();
  if (view3d) view3d.setPlan(plan, colorOpts());
  if (debugUi) debugUi.setPlan(plan, planMeta);
  setStep(null);
  renderLegend();
}

const MATCH_WORDS = {
  exact: 'in the colour the design asks for',
  mixed: 'from a mixed-shade pile of that colour',
  any: 'from bricks with no colour set (shown in the colour the design asks for)',
  swap: 'in a stand-in colour: the closest you have',
  buy: 'to buy',
};

/** How the plan's colours were matched to your bricks, and every stand-in colour. */
function renderColorCheck(plan) {
  const c = plan.colors;
  const lines = Object.keys(MATCH_WORDS).filter((k) => c[k])
    .map((k) => `<li><span class="match match-${k}">${fmt(c[k])}</span> ${MATCH_WORDS[k]}</li>`).join('');
  let html = `<ul class="match-list">${lines}</ul>`;
  if (c.swaps.length) {
    html += `<h4>Stand-in colours</h4><ul class="step-list swap-list">${c.swaps.map((x) => {
      const b = BRICK_BY_ID[x.type], want = COLOR_BY_ID[x.want], got = colorInfo(x.got);
      return `<li>${brickIcon(b.id, 7, got.hex)} <span><b>${fmt(x.n)} × ${b.w}×${b.l}</b> ${esc(got.short)} <small>for ${esc(want.common || want.name)}</small></span></li>`;
    }).join('')}</ul>`;
  } else if (!c.buy) {
    html += `<p class="ok">Every brick comes ${c.any === plan.usedCount ? 'from your pile. Set the colours of your bricks on My bricks to check colours too.' : 'in the colour the design asks for, or from a pile of that colour.'}</p>`;
  }
  $('#color-check').innerHTML = html;
}

function ensureView() {
  if (view3d || view3dFailed) return;
  const host = $('#view3d');
  // Imported lazily so the rest of the app works even if WebGL or the module fails.
  import('./view3d.js').then(({ BrickView, webglAvailable }) => {
    if (!webglAvailable()) throw new Error('WebGL is not available');
    view3d = new BrickView(host, { background: stageColor() });
    if (currentPlan) { view3d.setPlan(currentPlan, colorOpts()); view3d.setStep(step); }
    if (debugUi) debugUi.setView(view3d);
  }).catch((err) => {
    view3dFailed = true;
    view3dError = err.message;
    if (debugUi) debugUi.setView(null, view3dError);
    host.innerHTML = `<p class="nogl">3D view unavailable (${esc(err.message)}). The layer plans below still show every step.</p>`;
  });
}

/** The 3D stage colour from the current theme (CSS custom property --stage). */
function stageColor() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--stage').trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : '#e7ecf2';
}

function setStep(s) {
  if (!currentPlan) return;
  step = s;
  const n = currentPlan.layers;
  $('#step-range').value = String(s === null ? n - 1 : s);
  $('#step-title').textContent = s === null ? 'Whole model' : `Step ${s + 1} of ${n}: layer ${s + 1}`;
  if (view3d) view3d.setStep(s);
  if (debugUi) debugUi.setStep(s);
  renderLayer();
}

function renderLayer() {
  if (!currentPlan) return;
  const z = step === null ? 0 : step;
  $('#layer-title').textContent = `Layer plan: layer ${z + 1} of ${currentPlan.layers}`;
  $('#layer-plan').innerHTML = layerPlan(currentPlan, z, { ...colorOpts(), unit: currentPlan.footprintStuds[0] > 40 ? 14 : 22 });
  const counts = {};
  // This layer's bricks by size and shown colour: "3 × 2×4 in Bright Red (21)".
  for (const b of currentPlan.bricks) {
    if (b.z !== z) continue;
    const hex = colorFor(b, state.colorMode, state.solidColor), k = `${b.type}|${hex}`;
    counts[k] = (counts[k] || 0) + 1;
  }
  const order = (k) => BRICKS.findIndex((b) => b.id === k.split('|')[0]);
  $('#step-list').innerHTML = Object.keys(counts).sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((k) => {
    const [type, hex] = k.split('|'), t = BRICK_BY_ID[type], c = legoColor(hex);
    return `<li>${brickIcon(type, 9, hex)} <span><b>${counts[k]} × ${t.w}×${t.l}</b>${c ? `<small>${esc(c.name)}</small>` : ''}</span></li>`;
  }).join('');
}

/**
 * Bricks by colour: how many of each size in each LEGO colour, for the
 * colours shown. By-size mode has no real colours, so it lists Multicolour.
 */
function renderColorParts() {
  const el = $('#color-parts');
  if (!el || !currentPlan) return;
  const mode = state.colorMode === 'type' ? 'role' : state.colorMode;
  // Multicolour is a pick list: rows are the piles the bricks come from
  // (a mixed pile, colour not set) or the colour to buy. Other modes list
  // the colour each brick is shown in.
  const rowOf = (b) => {
    const hex = colorFor(b, mode, state.solidColor);
    if (mode !== 'role' || !b.match) return [hex, chip(hex) + esc(colorLabel(hex))];
    if (b.match === 'buy') return [`buy|${hex}`, `${chip(hex)}${esc(colorLabel(hex))} <span class="note">to buy</span>`];
    if (b.match === 'any') return [`any|${hex}`, `${chip(hex)}Colour not set <span class="note">(shown as ${esc(colorLabel(hex))})</span>`];
    const c = colorInfo(b.stock);
    return [b.stock, (c.hex ? chip(c.hex) : '') + esc(c.label)];
  };
  const rows = new Map();
  for (const b of currentPlan.bricks) {
    const [k, label] = rowOf(b);
    if (!rows.has(k)) rows.set(k, { label, n: {} });
    const r = rows.get(k).n;
    r[b.type] = (r[b.type] || 0) + 1;
  }
  const sizes = BRICKS.filter((b) => currentPlan.used[b.id]);
  const total = (r) => Object.values(r).reduce((a, n) => a + n, 0);
  const sorted = [...rows.values()].sort((a, b) => total(b.n) - total(a.n));
  $('#color-parts-title').textContent = `Bricks by colour${state.colorMode === 'type' ? ' (Multicolour)' : ''}`;
  el.innerHTML = `<thead><tr><th>${mode === 'role' ? 'From' : 'LEGO colour'}</th>${sizes.map((b) => `<th>${b.w}×${b.l}</th>`).join('')}<th>Total</th></tr></thead><tbody>`
    + sorted.map(({ label, n: r }) => `<tr><td>${label}</td>${sizes.map((b) => `<td>${r[b.id] ? fmt(r[b.id]) : '<span class="note">·</span>'}</td>`).join('')}<td><b>${fmt(total(r))}</b></td></tr>`).join('')
    + '</tbody>';
}

function renderLegend() {
  if (!currentPlan) return;
  const el = $('#legend');
  const name = (hex) => { const c = legoColor(hex); return c ? ` <small>${esc(c.name)}</small>` : ''; };
  if (state.colorMode === 'type') {
    el.innerHTML = BRICKS.filter((b) => currentPlan.used[b.id]).map((b) =>
      `<span>${chip(TYPE_COLORS[b.id])}${b.w}×${b.l}</span>`).join('');
  } else if (state.colorMode === 'role') {
    const roles = [...new Set(currentPlan.bricks.map((b) => b.role))];
    el.innerHTML = roles.map((r) => `<span>${chip(ROLE_COLORS[r])}${esc(ROLE_LABELS[r] || r)}${name(ROLE_COLORS[r])}</span>`).join('');
    const swapped = currentPlan.colors.swap;
    if (swapped) el.innerHTML += `<span class="legend-note">${plural(swapped, 'brick')} shown in the stand-in colour you have (see Colours)</span>`;
  } else {
    const c = colorFor({}, state.colorMode, state.solidColor);
    el.innerHTML = `<span>${chip(c)}Every brick in ${esc(colorLabel(c))}. Pick another colour, or choose Multicolour for each part in its usual LEGO colour.</span>`;
  }
  if (currentPlan.baseplate) el.innerHTML += `<span>${chip(BASEPLATE_COLOR)}Baseplate${name(BASEPLATE_COLOR)}</span>`;
  if (currentPlan.wheels) el.innerHTML += `<span>${chip('#1b1d21')}Wheel sets</span>`;
  renderColorParts();
}

// ------------------------------------------------------------------ reference

function renderReference() {
  const rows = BRICKS.map((b) => {
    const d = brickDimensions(b);
    return `<tr><td>${brickIcon(b.id, 8)}</td><td>${b.w} × ${b.l}</td><td>${b.part}</td><td class="n">${b.studs}</td>
      <td class="n">${fmt(d.length, 1)} × ${fmt(d.width, 1)}</td><td class="n">${fmt(d.height, 1)} / ${fmt(d.heightWithStuds, 1)}</td>
      <td class="n">${fmt(d.footprintMM2, 1)}</td><td class="n">${fmt(mmToIn(d.length), 3)} × ${fmt(mmToIn(d.width), 3)}</td>
      <td class="n">${d.lengthLDU} × ${d.widthLDU} × ${d.heightLDU}</td></tr>`;
  }).join('');
  const plateRows = BASEPLATES.map((p) => `<tr><td>${p.size} × ${p.size}</td><td>${p.part}</td><td class="n">${fmt(p.size * p.size)}</td>
    <td class="n">${fmt(spanMM(p.size) / 10, 2)} × ${fmt(spanMM(p.size) / 10, 2)} cm</td><td class="n">${fmt(mmToIn(spanMM(p.size)), 2)} in</td></tr>`).join('');
  $('#reference').innerHTML = `
    <div class="panel">
      <h3>The grid</h3>
      <p class="note">Every size comes from one rule: <b>length = studs × ${SYSTEM.studPitch} mm − ${2 * SYSTEM.clearance} mm</b>. The 0.2 mm is ${SYSTEM.clearance} mm of clearance on each face, so neighbouring bricks don't bind. Heights stack exactly: <b>${SYSTEM.brickHeight} mm</b> per brick, plus <b>${SYSTEM.studHeight} mm</b> for the studs on the top layer.</p>
      <div class="table-scroll"><table class="ref-table"><tbody>${REFERENCE.facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="panel">
      <h3>Every brick in this app</h3>
      <div class="table-scroll"><table class="ref-table">
        <thead><tr><th></th><th>Brick</th><th>Part</th><th>Studs</th><th>L × W (mm)</th><th>H / with studs (mm)</th><th>Footprint (mm²)</th><th>L × W (in)</th><th>LDU</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="note">The 2 × 4 (part 3001) is the original stud-and-tube brick. The 2 × 2 is part 3003 and the 1 × 1 is part 3005. Weights are left out: the catalogue figures found during research covered only an older mould of the 2 × 4, so none could be checked for current parts.</p>
    </div>
    <div class="panel">
      <h3>LEGO colours</h3>
      <p class="note">The ${SOLID_COLORS.length} solid and ${TRANS_COLORS.length} transparent colours in production now, with LEGO's own colour number and name, and the common name used by BrickLink and most sellers. Every colour in this app is one of these.</p>
      <div class="palette">${[...SOLID_COLORS, ...TRANS_COLORS].map((c) => `<div class="pal">${chip(c.hex, 'pal-c')}<div><b>${esc(c.name)}</b><span>${c.id}${c.common !== c.name ? ` · ${esc(c.common)}` : ''}</span></div></div>`).join('')}</div>
      <p class="note">Colour numbers and names: LEGO, via the LDraw colour table. Common names and what's in production: Rebrickable. On-screen colours are close, not exact: real plastic depends on the light.</p>
    </div>
    <div class="panel">
      <h3>Baseplates</h3>
      <div class="table-scroll"><table class="ref-table">
        <thead><tr><th>Size</th><th>Part</th><th>Studs</th><th>Side</th><th>Side (in)</th></tr></thead>
        <tbody>${plateRows}</tbody>
      </table></div>
      <p class="note">Side lengths follow the same grid rule as bricks. Baseplates come in several colours; the app draws them green.</p>
    </div>
    <div class="panel">
      <h3>Sources</h3>
      <ul class="sources">${REFERENCE.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></li>`).join('')}</ul>
      <p class="note">Nominal values are the design grid; measured values differ by hundredths of a millimetre. Where sources disagree, the range is shown.</p>
    </div>`;
}

// ------------------------------------------------------------------ debug mode
// Off by default. Turned on by the switch on the Reference tab or ?debug=1 in
// the address (?debug=0 turns it off), and remembered on this device. The
// panel's code is only loaded while it is on.

function debugFromUrl() {
  const v = new URLSearchParams(location.search).get('debug');
  if (v === null) return null;
  return !['0', 'false', 'off', 'no'].includes(v.toLowerCase());
}

function setDebug(on) {
  state.debug = on;
  persist();
  $('#debug-switch').checked = on;
  syncDebug();
}

function syncDebug() {
  if (!state.debug) {
    if (debugUi) { debugUi.destroy(); debugUi = null; }
    return;
  }
  if (debugUi || debugLoading) return;
  debugLoading = import('./debug.js').then(({ createDebug }) => {
    debugLoading = null;
    if (!state.debug) return;
    debugUi = createDebug($('#debug-panel'), {
      onStep: (z) => setStep(z),
      getColors: () => ({ colorMode: state.colorMode, solid: state.solidColor }),
    });
    debugUi.setView(view3d, view3dFailed ? view3dError : '');
    if (currentPlan) { debugUi.setPlan(currentPlan, planMeta); debugUi.setStep(step); }
  }).catch((err) => {
    debugLoading = null;
    const host = $('#debug-panel');
    host.hidden = false;
    host.textContent = `The debug tools could not load: ${err.message}`;
  });
}

function bindDebug() {
  const fromUrl = debugFromUrl();
  if (fromUrl !== null) { state.debug = fromUrl; persist(); }
  $('#debug-switch').checked = !!state.debug;
  $('#debug-switch').addEventListener('change', (e) => setDebug(e.target.checked));
  syncDebug();
}

// ------------------------------------------------------------------ routing

const VIEWS = ['bricks', 'ideas', 'gallery', 'models', 'build', 'reference'];

function route() {
  // "#models/b100-tugboat" opens one model; other views have no sub-page.
  const [first, sub = ''] = location.hash.slice(1).split('/');
  let name = first;
  if (!VIEWS.includes(name)) name = 'bricks';
  for (const v of VIEWS) $(`#view-${v}`).hidden = v !== name;
  $$('.tabs a').forEach((a) => (a.dataset.tab === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (name === 'gallery') refreshGallery();
  if (name === 'ideas') refreshFeed();
  if (name === 'models') showModels(sub);
  if (name === 'build' && view3d) view3d.resize();
  window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ boot

renderInventory();
renderPile();
bindInventory();
bindGallery();
bindFeed();
renderBuildForm();
bindBuild();
renderColorBars();
bindColorBars();
renderReference();
bindDebug();
initModelBook({ getStock: () => state.stock, stageColor });
window.addEventListener('hashchange', route);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (view3d) view3d.setBackground(stageColor()); modelsThemeChanged(); });
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
