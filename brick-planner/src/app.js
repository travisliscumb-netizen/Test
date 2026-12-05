// UI controller: inventory, ideas, build planner and reference screens.

import { BRICKS, BRICK_BY_ID, TYPE_COLORS, REFERENCE, SYSTEM, brickDimensions, mmToIn } from './bricks.js';
import { BUILDS, BUILD_BY_ID, defaultParams, sanitizeParams } from './shapes.js';
import { inventoryCount, inventoryStuds, planBuild, fitLargest, buildIdeas } from './planner.js';
import { brickIcon, layerPlan, isoThumb } from './svg.js';
import { ROLE_COLORS, ROLE_LABELS } from './colors.js';
import { load, save, emptyInventory, cleanInventory } from './store.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = load();
let currentPlan = null;
let view3d = null;
let view3dFailed = false;
let step = null;           // null = whole model, else layer index
let ideasFor = null;       // inventory signature the ideas were computed for
let ideasCache = [];

// ------------------------------------------------------------------ jobs
// Planning runs in a module worker. If the browser cannot start one, jobs run
// inline instead (slower UI, same results). Only the newest job of each kind
// is delivered; older results are dropped.

let worker = null;
try {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => { worker = null; for (const job of pending.values()) runInline(job); pending.clear(); };
  worker.onmessage = (e) => {
    const { id, ok, result, error, progress } = e.data;
    const job = pending.get(id);
    if (!job) return;
    if (progress) { job.onProgress && job.onProgress(...progress); return; }
    pending.delete(id);
    if (latest[job.kind] !== id) return job.resolve({ stale: true });
    ok ? job.resolve({ result }) : job.reject(new Error(error));
  };
} catch { worker = null; }

const pending = new Map();
const latest = {};
let seq = 0;

function runInline(job) {
  setTimeout(() => {
    try {
      const a = job.args;
      const result = job.kind === 'plan' ? planBuild(a.buildId, a.params, a.inventory)
        : job.kind === 'fit' ? fitLargest(a.buildId, a.params, a.inventory)
          : buildIdeas(a.inventory, { onProgress: job.onProgress });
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

// ------------------------------------------------------------------ inventory

function persist() { save(state); }

function renderPile() {
  const n = inventoryCount(state.inventory), s = inventoryStuds(state.inventory);
  $('#pile-summary').innerHTML = n ? `<b>${fmt(n)}</b> bricks · <b>${fmt(s)}</b> studs` : 'No bricks entered yet';
}

function renderInventory() {
  const list = $('#inventory');
  list.innerHTML = BRICKS.map((b) => {
    const d = brickDimensions(b);
    const n = state.inventory[b.id];
    return `<li class="inv-row${n ? ' has' : ''}" data-id="${b.id}">
      <div class="inv-icon">${brickIcon(b.id, b.l > 4 ? 12 : 14)}</div>
      <div>
        <div class="inv-name">${b.w} × ${b.l} brick</div>
        <div class="inv-dims">Part ${b.part} · ${fmt(d.length, 1)} × ${fmt(d.width, 1)} × ${fmt(d.height, 1)} mm · ${b.studs} stud${b.studs > 1 ? 's' : ''}</div>
      </div>
      <div class="stepper">
        <button type="button" data-step="-1" aria-label="One fewer ${b.w} by ${b.l}">−</button>
        <input type="number" inputmode="numeric" min="0" max="99999" step="1" value="${n}" aria-label="Number of ${b.w} by ${b.l} bricks">
        <button type="button" data-step="1" aria-label="One more ${b.w} by ${b.l}">+</button>
      </div>
    </li>`;
  }).join('');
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

function bindInventory() {
  const list = $('#inventory');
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

  const PRESETS = {
    clear: {},
    example: { '2x4': 10, '2x2': 4, '1x1': 8 },
    hundred: { '2x4': 100 },
    tub: { '1x1': 40, '1x2': 80, '1x3': 30, '1x4': 60, '1x6': 30, '1x8': 20, '2x2': 80, '2x3': 40, '2x4': 200, '2x6': 30, '2x8': 20 },
  };
  $$('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
    if (inventoryCount(state.inventory) > 0 && !confirm('Replace the bricks you entered?')) return;
    state.inventory = cleanInventory({ ...emptyInventory(), ...PRESETS[btn.dataset.preset] });
    persist();
    renderInventory();
    renderPile();
  }));
}

// ------------------------------------------------------------------ ideas

const invSignature = () => JSON.stringify(state.inventory);

async function refreshIdeas() {
  const status = $('#ideas-status'), grid = $('#ideas');
  if (inventoryCount(state.inventory) === 0) {
    status.className = 'status';
    status.innerHTML = 'Add some bricks on the <a href="#bricks">My bricks</a> tab first.';
    grid.innerHTML = '';
    ideasFor = null;
    return;
  }
  const sig = invSignature();
  if (sig === ideasFor) return;
  ideasFor = sig;
  grid.innerHTML = '';
  status.className = 'status';
  status.innerHTML = 'Finding builds that fit your bricks…<div class="progress"><span style="width:0%"></span></div>';
  try {
    const out = await runJob('ideas', { inventory: { ...state.inventory } }, (done, total) => {
      const bar = $('.progress > span', status);
      if (bar) bar.style.width = `${Math.round((done / total) * 100)}%`;
    });
    if (out.stale) return;
    ideasCache = out.result;
    renderIdeas();
  } catch (err) {
    ideasFor = null;
    status.className = 'status bad';
    status.textContent = `Could not compute ideas: ${err.message}`;
  }
}

function renderIdeas() {
  const status = $('#ideas-status'), grid = $('#ideas');
  const total = inventoryCount(state.inventory);
  if (!ideasCache.length) {
    status.className = 'status warn';
    status.innerHTML = 'None of the builds fit this pile yet. Most need 1-wide bricks (1×2, 1×4…) for thin walls, or more bricks overall. Try the <a href="#build">Build</a> tab: it shows exactly what to add.';
    grid.innerHTML = '';
    return;
  }
  status.className = 'status good';
  status.textContent = `${ideasCache.length} build${ideasCache.length > 1 ? 's' : ''} fit your ${fmt(total)} bricks.`;
  grid.innerHTML = ideasCache.map((idea, i) => {
    const pct = Math.round(idea.share * 100);
    const [w, d] = idea.footprintStuds;
    return `<article class="idea">
      ${isoThumb(idea, { colorMode: 'role', size: 240 })}
      <h3>${esc(idea.label)}</h3>
      <div class="meta">${esc(idea.name)} · ${w} × ${d} studs · ${idea.layers} layers tall</div>
      <div class="meta">${fmt(idea.footprint.widthMM / 10, 1)} × ${fmt(idea.footprint.depthMM / 10, 1)} cm footprint · ${fmt(idea.heightMM / 10, 1)} cm high</div>
      <div class="meter" aria-hidden="true"><span style="width:${pct}%"></span></div>
      <div class="meta">Uses ${fmt(idea.usedCount)} of your ${fmt(total)} bricks (${pct}%)</div>
      <button type="button" class="btn primary" data-open="${i}">Open build plan</button>
    </article>`;
  }).join('');
}

function bindIdeas() {
  $('#ideas').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open]');
    if (!btn) return;
    const idea = ideasCache[Number(btn.dataset.open)];
    state.lastBuild = idea.buildId;
    state.params[idea.buildId] = idea.params;
    persist();
    location.hash = '#build';
    renderBuildForm();
    showPlan({ ok: true, buildable: idea.boughtCount === 0, ...idea });
  });
}

// ------------------------------------------------------------------ build form

const currentBuild = () => BUILD_BY_ID[state.lastBuild] || BUILDS[0];
const currentParams = () => sanitizeParams(currentBuild(), state.params[currentBuild().id] || defaultParams(currentBuild()));

function renderBuildForm() {
  const build = currentBuild();
  $('#build-picker').innerHTML = BUILDS.map((b) =>
    `<button type="button" class="chip" role="tab" data-build="${b.id}" aria-selected="${b.id === build.id}">${esc(b.name)}</button>`).join('');
  const p = currentParams();
  $('#params').innerHTML = `<p class="hint" style="grid-column:1/-1;margin:0 0 4px">${esc(build.blurb)}</p>` + build.params.map((def) => {
    const id = `p-${def.key}`;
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

async function doPlan() {
  const build = currentBuild();
  const params = readParams();
  renderBuildForm();
  setBusy(true);
  $('#build-status').className = 'status';
  $('#build-status').textContent = 'Planning…';
  try {
    const out = await runJob('plan', { buildId: build.id, params, inventory: { ...state.inventory } });
    if (out.stale) return;
    showPlan(out.result);
  } catch (err) {
    $('#build-status').className = 'status bad';
    $('#build-status').textContent = `Planning failed: ${err.message}`;
  } finally { setBusy(false); }
}

async function doFit() {
  const build = currentBuild();
  const params = readParams();
  if (inventoryCount(state.inventory) === 0) {
    $('#build-status').className = 'status warn';
    $('#build-status').innerHTML = 'Enter your bricks on the <a href="#bricks">My bricks</a> tab first.';
    return;
  }
  setBusy(true);
  $('#build-status').className = 'status';
  $('#build-status').textContent = `Searching for the biggest ${build.name.toLowerCase()} your bricks can make…`;
  try {
    const out = await runJob('fit', { buildId: build.id, params, inventory: { ...state.inventory } });
    if (out.stale) return;
    if (!out.result) {
      $('#build-status').className = 'status warn';
      $('#build-status').textContent = `Your bricks can't make a ${build.name.toLowerCase()} with these settings, even at the smallest size. Use "Plan it" to see what to add, or try a thicker wall (2-wide bricks) or no roof.`;
      return;
    }
    state.params[build.id] = out.result.params;
    persist();
    renderBuildForm();
    showPlan(out.result, 'Biggest that fits: ');
  } catch (err) {
    $('#build-status').className = 'status bad';
    $('#build-status').textContent = `Search failed: ${err.message}`;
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
  $$('.seg [data-color]').forEach((b) => b.addEventListener('click', () => {
    state.colorMode = b.dataset.color;
    persist();
    syncColorButtons();
    if (view3d) view3d.setColorMode(state.colorMode);
    renderLegend();
    renderLayer();
  }));
}

function syncColorButtons() {
  $$('.seg [data-color]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === state.colorMode)));
}

// ------------------------------------------------------------------ plan output

function stat(k, v, s = '') {
  return `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
}

function showPlan(plan, prefix = '') {
  const status = $('#build-status');
  if (!plan.ok) {
    $('#result').hidden = true;
    status.className = 'status bad';
    status.textContent = plan.reason;
    return;
  }
  currentPlan = plan;
  const build = BUILD_BY_ID[plan.buildId];
  if (plan.buildable) {
    status.className = 'status good';
    status.textContent = `${prefix}You have every brick for this ${build.name.toLowerCase()} (${fmt(plan.usedCount)} bricks).`;
  } else {
    status.className = 'status warn';
    status.textContent = `${prefix}You're short ${fmt(plan.boughtCount)} brick${plan.boughtCount > 1 ? 's' : ''}. The plan uses your bricks first; the shopping list shows the rest.`;
  }

  const [w, d] = plan.footprintStuds;
  const fp = plan.footprint, ia = plan.interior;
  const [iw, id] = plan.interiorStuds;
  $('#stats').innerHTML = [
    stat('Bricks', fmt(plan.usedCount), plan.boughtCount ? `${fmt(plan.boughtCount)} to buy` : 'all from your pile'),
    stat('Footprint', `${w} × ${d} studs`, `${fmt(fp.widthMM / 10, 1)} × ${fmt(fp.depthMM / 10, 1)} cm · ${fmt(mmToIn(fp.widthMM), 2)} × ${fmt(mmToIn(fp.depthMM), 2)} in`),
    stat('Footprint area', `${fmt(fp.cm2, 0)} cm²`, `${fmt(fp.in2, 1)} in² · ${fmt(fp.ft2, 3)} ft² · ${fmt(fp.studs)} stud squares`),
    iw > 0 && id > 0 ? stat('Interior floor', `${iw} × ${id} studs`, `${fmt(ia.cm2, 0)} cm² · ${fmt(ia.in2, 1)} in² · ${fmt(ia.ft2, 3)} ft²`) : '',
    stat('Height', `${plan.layers} bricks`, `${fmt(plan.heightMM / 10, 1)} cm · ${fmt(mmToIn(plan.heightMM), 2)} in (with top studs)`),
  ].join('');

  const types = BRICKS.filter((b) => plan.used[b.id]);
  $('#parts').innerHTML = `<thead><tr><th>Brick</th><th>Needed</th><th>You have</th><th>Short</th></tr></thead><tbody>${types.map((b) => {
    const need = plan.used[b.id], have = state.inventory[b.id] || 0, short = Math.max(0, need - have);
    return `<tr><td><span class="sw" style="background:${TYPE_COLORS[b.id]}"></span>${b.w} × ${b.l} <span class="note">(${b.part})</span></td><td>${fmt(need)}</td><td>${fmt(have)}</td><td class="${short ? 'short' : 'ok'}">${short ? fmt(short) : '✓'}</td></tr>`;
  }).join('')}</tbody>`;

  const buy = BRICKS.filter((b) => plan.bought[b.id]);
  $('#shopping').innerHTML = buy.length
    ? `<ul class="step-list">${buy.map((b) => `<li>${brickIcon(b.id, 10)} ${fmt(plan.bought[b.id])} × ${b.w}×${b.l} <span class="note">part ${b.part}</span></li>`).join('')}</ul>`
    : '<p class="ok">Nothing to buy. You have every brick you need.</p>';

  $('#result').hidden = false;
  $('#step-range').max = String(plan.layers - 1);
  ensureView();
  if (view3d) { view3d.setPlan(plan, { colorMode: state.colorMode }); }
  setStep(null);
  renderLegend();
}

function ensureView() {
  if (view3d || view3dFailed) return;
  const host = $('#view3d');
  // Imported lazily so the rest of the app works even if WebGL or the module fails.
  import('./view3d.js').then(({ BrickView, webglAvailable }) => {
    if (!webglAvailable()) throw new Error('WebGL is not available');
    view3d = new BrickView(host);
    if (currentPlan) { view3d.setPlan(currentPlan, { colorMode: state.colorMode }); view3d.setStep(step); }
  }).catch((err) => {
    view3dFailed = true;
    host.innerHTML = `<p class="nogl">3D view unavailable (${esc(err.message)}). The layer plans below still show every step.</p>`;
  });
}

function setStep(s) {
  if (!currentPlan) return;
  step = s;
  const n = currentPlan.layers;
  $('#step-range').value = String(s === null ? n - 1 : s);
  $('#step-title').textContent = s === null ? 'Whole model' : `Step ${s + 1} of ${n}: layer ${s + 1}`;
  if (view3d) view3d.setStep(s);
  renderLayer();
}

function renderLayer() {
  if (!currentPlan) return;
  const z = step === null ? 0 : step;
  $('#layer-title').textContent = `Layer plan: layer ${z + 1} of ${currentPlan.layers}`;
  $('#layer-plan').innerHTML = layerPlan(currentPlan, z, { colorMode: state.colorMode, unit: currentPlan.footprintStuds[0] > 40 ? 14 : 22 });
  const counts = {};
  for (const b of currentPlan.bricks) if (b.z === z) counts[b.type] = (counts[b.type] || 0) + 1;
  $('#step-list').innerHTML = BRICKS.filter((b) => counts[b.id]).map((b) =>
    `<li>${brickIcon(b.id, 10)} ${counts[b.id]} × ${b.w}×${b.l}</li>`).join('');
}

function renderLegend() {
  if (!currentPlan) return;
  if (state.colorMode === 'type') {
    $('#legend').innerHTML = BRICKS.filter((b) => currentPlan.used[b.id]).map((b) =>
      `<span><i style="background:${TYPE_COLORS[b.id]}"></i>${b.w}×${b.l}</span>`).join('');
  } else {
    const roles = [...new Set(currentPlan.bricks.map((b) => b.role))];
    $('#legend').innerHTML = roles.map((r) => `<span><i style="background:${ROLE_COLORS[r]}"></i>${esc(ROLE_LABELS[r] || r)}</span>`).join('');
  }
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
      <h3>Sources</h3>
      <ul class="sources">${REFERENCE.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a></li>`).join('')}</ul>
      <p class="note">Nominal values are the design grid; measured values differ by hundredths of a millimetre. Where sources disagree, the range is shown.</p>
    </div>`;
}

// ------------------------------------------------------------------ routing

const VIEWS = ['bricks', 'ideas', 'build', 'reference'];

function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'bricks';
  for (const v of VIEWS) $(`#view-${v}`).hidden = v !== name;
  $$('.tabs a').forEach((a) => (a.dataset.tab === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (name === 'ideas') refreshIdeas();
  if (name === 'build' && view3d) view3d.resize();
  window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ boot

renderInventory();
renderPile();
bindInventory();
bindIdeas();
renderBuildForm();
bindBuild();
syncColorButtons();
renderReference();
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
