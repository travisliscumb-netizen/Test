// Models tab: the designed builds of the model pack (batch/brick-batch-100.json).
//
// The list shows every model with a picture drawn from its own bricks and
// whether your pile on this device has every brick for it, in the right size
// and colour. A model opens on the finished build (3D, turn and zoom, from
// its entrance side); Build starts at step 1. Each step shows the earlier
// steps in grey and the step's new bricks in colour with an outline, with
// that step's parts beside the picture, in 3D or as flat instruction pages
// drawn from the same steps.
//
// The pack is shown as it is: plans are never re-made here, so what you see
// is exactly what passed tools/check-batch.mjs.

import { BRICK_BY_ID, mmToIn } from './bricks.js';
import { brickIcon, isoThumb } from './svg.js';
import { PACK_FORMAT, planFromPack, turnPlan, poolsFromStock, shortfall, stepParts, liftOffsets } from './batch/pack.js';
import { familyHex, familyLabel } from './batch/families.js';

const PACK_URL = new URL('../batch/brick-batch-100.json', import.meta.url);

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n, d = 0) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

const KIND = { main: 'Main build', liftoff: 'Lift-off section', separate: 'Separate model', addon: 'Optional add-on' };
const KIND_HOW = {
  main: '',
  liftoff: 'Build it on the table, then set it on top. It lifts off again.',
  separate: 'Build it on its own; it stands where the picture shows.',
  addon: 'Optional: build it if you like; the model is complete without it.',
};
const DIFFICULTY = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const WHO = { solo: 'On my own', together: 'Build together' };
const WAY_OUT = { up: 'lifts straight up', '-y': 'slides out the front', '+y': 'slides out the back', '-x': 'slides out to the left', '+x': 'slides out to the right' };
const SIZE_ORDER = { quick: 0, medium: 1, big: 2 };

let deps = { getStock: () => ({}), stageColor: () => '#e7ecf2' };
let pack = null;
let loading = null;
let loadError = '';
const plans = new Map();
const filter = { cat: 'all', size: 'all', who: 'all', q: '' };
let current = null; // { m, plan, step: null | index, mode: '3d' | 'pages', lifted: false, raise: null }
let view = null;
let viewFailed = '';
let viewLoading = null;
let thumbObserver = null;
let pileMemo = { sig: null, value: null };

// ---------------------------------------------------------------- data

function loadPack() {
  if (pack) return Promise.resolve(pack);
  if (!loading) {
    loading = fetch(PACK_URL).then((r) => {
      if (!r.ok) throw new Error(`the model pack could not be loaded (${r.status})`);
      return r.json();
    }).then((data) => {
      if (!data || data.format !== PACK_FORMAT || !Array.isArray(data.models)) throw new Error('the model pack is not in a format this app reads');
      pack = data;
      return pack;
    }).catch((err) => { loading = null; loadError = err.message; throw err; });
  }
  return loading;
}

const modelById = (id) => (pack ? pack.models.find((m) => m.id === id) : null);

function planOf(m) {
  if (!plans.has(m.id)) plans.set(m.id, planFromPack(m));
  return plans.get(m.id);
}

/** Your pile on this device by colour family, worked out again only when it changes. */
function pileNow() {
  const stock = deps.getStock() || {};
  const sig = JSON.stringify(stock);
  if (pileMemo.sig !== sig) {
    const { pools, unknown } = poolsFromStock(stock);
    const counted = Object.values(pools).reduce((a, n) => a + n, 0);
    pileMemo = { sig, value: { pools, unknown, counted } };
  }
  return pileMemo.value;
}

/**
 * Can this model be built from the pile on this device?
 * kind 'now': every brick of the model (add-ons apart) is there in its size and colour;
 * 'short': some are missing; 'file': the pile has no colours to check, so all
 * that can be said is that the plan fits the inventory file it was made from.
 */
function statusOf(m) {
  const pile = pileNow();
  if (!pile.counted) return { kind: 'file', label: 'Fits your inventory file' };
  const short = shortfall(m.bomCore, pile.pools);
  const addonShort = shortfall(m.bom, pile.pools).filter((s) => !short.some((t) => t.fam === s.fam && t.type === s.type));
  if (!short.length) return { kind: 'now', label: 'Build now', addonShort };
  const n = short.reduce((a, s) => a + s.need - s.have, 0);
  return { kind: 'short', label: `Short ${plural(n, 'brick')}`, short, addonShort };
}

const partLabel = (type, fam) => `${BRICK_BY_ID[type].w}×${BRICK_BY_ID[type].l} ${familyLabel(fam)}`;
const shortWords = (list) => list.map((s) => `${s.need - s.have} × ${partLabel(s.type, s.fam)}`).join(', ');

function hasLiftOff(m) { return m.modules.some((x) => x.kind === 'liftoff'); }

// ---------------------------------------------------------------- list

function matches(m) {
  if (filter.cat !== 'all' && m.category !== filter.cat) return false;
  if (filter.size !== 'all' && m.size !== filter.size) return false;
  if (filter.who !== 'all' && m.who !== filter.who) return false;
  if (filter.q) {
    const text = `${m.name} ${m.blurb} ${pack.categories[m.category]} ${m.play.join(' ')}`.toLowerCase();
    if (!filter.q.split(/\s+/).every((w) => text.includes(w))) return false;
  }
  return true;
}

function chips(host, key, options) {
  host.innerHTML = options.map(([k, label]) =>
    `<button type="button" class="chip" data-${key}="${esc(k)}" aria-pressed="${filter[key] === k}">${esc(label)}</button>`).join('');
}

function card(m) {
  const st = statusOf(m);
  const [w, d] = m.footprint;
  const tags = [pack.sizes[m.size].label.replace(' build', ''), DIFFICULTY[m.difficulty], m.who === 'together' ? WHO.together : '', hasLiftOff(m) ? 'Lift-off' : '']
    .filter(Boolean).map((t) => `<span class="pill">${esc(t)}</span>`).join('');
  return `<article class="idea model-card">
      <button type="button" class="pic" data-model="${esc(m.id)}" aria-label="Open ${esc(m.name)}"><span class="thumb" data-thumb="${esc(m.id)}"></span></button>
      <h3>${esc(m.name)}</h3>
      <div class="model-tags"><span class="badge ${st.kind === 'now' ? 'ready' : st.kind === 'short' ? 'short' : 'file'}">${esc(st.label)}</span>${tags}</div>
      <div class="meta">${plural(m.coreBricks, 'brick')} · ${w} × ${d} studs · ${m.layers} tall</div>
    </article>`;
}

function thumbFor(m, size = 260) {
  return isoThumb(turnPlan(planOf(m), m.facing), { colorMode: 'role', size });
}

/** Pictures are drawn as cards scroll into view: 100 pictures at once would hold up the page. */
function observeThumbs() {
  if (thumbObserver) thumbObserver.disconnect();
  const draw = (el) => { const m = modelById(el.dataset.thumb); if (m && !el.firstChild) el.innerHTML = thumbFor(m); };
  if (typeof IntersectionObserver === 'undefined') { document.querySelectorAll('#models-grid [data-thumb]').forEach(draw); return; }
  thumbObserver = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { draw(e.target); thumbObserver.unobserve(e.target); }
  }, { rootMargin: '400px 0px' });
  // The first screen is drawn at once (the view opens scrolled to the top),
  // so it never waits on the observer's first report; the rest as they near.
  // A list rendered while its tab is hidden has no layout: all of it waits.
  const first = innerHeight + 400;
  document.querySelectorAll('#models-grid [data-thumb]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.top + scrollY < first) draw(el);
    else thumbObserver.observe(el);
  });
}

function renderList() {
  const counts = {};
  for (const m of pack.models) counts[m.category] = (counts[m.category] || 0) + 1;
  chips($('#models-cats'), 'cat', [['all', `Everything (${pack.models.length})`], ...Object.entries(pack.categories).filter(([k]) => counts[k]).map(([k, l]) => [k, `${l} (${counts[k]})`])]);
  chips($('#models-size'), 'size', [['all', 'Any size'], ...Object.entries(pack.sizes).map(([k, s]) => [k, s.label])]);
  chips($('#models-who'), 'who', [['all', 'Anyone'], ...Object.entries(WHO)]);

  const shown = pack.models.filter(matches);
  const pile = pileNow();
  const now = pack.models.filter((m) => statusOf(m).kind === 'now').length;
  const status = $('#models-status');
  if (!pile.counted) {
    status.className = 'status';
    status.innerHTML = `${plural(pack.models.length, 'build')}, each planned brick for brick from your inventory file (${esc(pack.inventory.asOf || 'undated')}). The bricks on this device have no colours set, so they can’t be checked here: load your collection on <a href="#bricks">My bricks</a>.`;
  } else {
    status.className = `status${now ? ' good' : ' warn'}`;
    status.textContent = `${plural(now, 'build')} of ${pack.models.length} can be built now from the bricks on this device, in the right sizes and colours.`;
  }

  const grid = $('#models-grid');
  if (!shown.length) {
    grid.innerHTML = `<p class="hint">Nothing matches${filter.q ? ` “${esc(filter.q)}”` : ''}. Try another word or pick “Everything”.</p>`;
    return;
  }
  grid.innerHTML = Object.entries(pack.categories).map(([k, label]) => {
    const items = shown.filter((m) => m.category === k)
      .sort((a, b) => SIZE_ORDER[a.size] - SIZE_ORDER[b.size] || a.coreBricks - b.coreBricks || a.name.localeCompare(b.name));
    if (!items.length) return '';
    return `<section aria-label="${esc(label)}"><h3 class="group-title">${esc(label)} <span class="count">${items.length}</span></h3>
      <div class="ideas">${items.map(card).join('')}</div></section>`;
  }).join('');
  observeThumbs();
}

// ---------------------------------------------------------------- one model

function stat(k, v, s = '') {
  return `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
}

/** Parts beside a picture, as in a printed booklet: "3×", the brick, then its size and colour. */
function partsList(rows) {
  return `<ul class="step-list">${rows.map((r) => `<li><span class="qty">${fmt(r.n)}×</span>${brickIcon(r.type, 9, familyHex(r.fam))} <span><b>${BRICK_BY_ID[r.type].w} × ${BRICK_BY_ID[r.type].l}</b><small>${esc(familyLabel(r.fam))}</small></span></li>`).join('')}</ul>`;
}

const bomList = (bom) => Object.entries(bom).map(([k, n]) => { const [fam, type] = k.split('|'); return { fam, type, n }; })
  .sort((a, b) => BRICK_BY_ID[b.type].w * BRICK_BY_ID[b.type].l - BRICK_BY_ID[a.type].w * BRICK_BY_ID[a.type].l || a.type.localeCompare(b.type) || a.fam.localeCompare(b.fam));

function renderDetail() {
  const { m, plan } = current;
  const st = statusOf(m);
  const [w, d] = m.footprint;
  const cm = (mm) => fmt(mm / 10, 1);
  $('#md-title').textContent = m.name;
  $('#md-sub').textContent = [pack.categories[m.category], pack.sizes[m.size].label, DIFFICULTY[m.difficulty], WHO[m.who]].join(' · ');

  const fileLine = `Planned brick for brick from your inventory file (${esc(pack.inventory.asOf || 'undated')}), never more of any size and colour than it lists.`;
  const s = $('#md-status');
  if (st.kind === 'now') {
    s.className = 'status good';
    s.innerHTML = `Build now: every brick is in your pile on this device, in the right size and colour. ${fileLine}${st.addonShort.length ? ` The optional add-ons also need ${esc(shortWords(st.addonShort))}.` : ''}`;
  } else if (st.kind === 'short') {
    s.className = 'status warn';
    s.innerHTML = `Your pile on this device is short of ${esc(shortWords(st.short))}. ${fileLine} Check the count on <a href="#bricks">My bricks</a>.`;
  } else {
    s.className = 'status';
    s.innerHTML = `${fileLine} Your bricks on this device have no colours set, so they can’t be checked here: load your collection on <a href="#bricks">My bricks</a>.`;
  }

  const kinds = {};
  for (const x of m.modules) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
  const addons = m.totalBricks - m.coreBricks;
  $('#md-stats').innerHTML = [
    stat('Pieces', fmt(m.coreBricks), addons ? `+ ${plural(addons, 'brick')} for the add-ons` : 'all bricks'),
    stat('Footprint', `${w} × ${d} studs`, `${cm(w * 8)} × ${cm(d * 8)} cm · ${fmt(mmToIn(w * 8), 1)} × ${fmt(mmToIn(d * 8), 1)} in`),
    stat('Height', plural(m.layers, 'brick'), `${cm(m.heightMM)} cm · ${fmt(mmToIn(m.heightMM), 1)} in`),
    stat('Steps', fmt(m.steps.length), Object.entries(kinds).map(([k, n]) => `${n} ${KIND[k].toLowerCase()}${n > 1 ? 's' : ''}`).join(' · ')),
  ].join('');

  // About: play, fixed parts, sections and openings.
  const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
  const sections = m.modules.map((x) => {
    const bits = [KIND_HOW[x.kind]];
    if (x.cargoFirst) bits.push(`Take ${x.cargoFirst.join(' and ')} off first.`);
    if (x.removable && x.kind !== 'liftoff') bits.push(`It ${x.removable.map((r) => WAY_OUT[r]).filter(Boolean).slice(0, 2).join(' or ')}${x.liftFirst ? ' once the lift-off sections are off' : ''}.`);
    if (x.note) bits.push(x.note);
    return `<li><b>${esc(x.name)}</b> <span class="pill">${esc(KIND[x.kind])}</span> ${plural(x.bricks, 'brick')}. ${esc(bits.filter(Boolean).join(' '))}</li>`;
  }).join('');
  const openings = m.features.filter((f) => (f.type === 'door' || f.type === 'room' || f.type === 'walk') && f.label)
    .map((f) => f.type === 'door' ? `${f.label}: an opening ${f.w} studs wide and ${f.h} bricks high` : f.type === 'room' ? `${f.label}: a space ${f.w} × ${f.d} studs, ${f.h} bricks high` : `${f.label}: ${f.w} × ${f.d} studs, clear to walk through`);
  $('#md-about').innerHTML = `<p>${esc(m.blurb)}</p>
    ${m.play.length ? `<h4>Play</h4><ul>${li(m.play)}</ul>` : ''}
    ${m.fixed.length ? `<h4>Fixed display parts</h4><p class="note">These don’t move: they are built solid for display.</p><ul>${li(m.fixed)}</ul>` : ''}
    <h4>Sections</h4><ul>${sections}</ul>
    ${openings.length ? `<h4>Openings and spaces</h4><ul>${li(openings)}</ul>` : ''}`;

  // Parts: by size and colour, with what your pile has.
  const pile = pileNow();
  const row = (r, have) => `<tr><td><span class="part-name">${brickIcon(r.type, 6, familyHex(r.fam))}${BRICK_BY_ID[r.type].w} × ${BRICK_BY_ID[r.type].l}</span></td><td>${esc(familyLabel(r.fam))}</td><td>${fmt(r.n)}</td>`
    + (pile.counted ? `<td class="${have >= r.n ? 'ok' : 'short'}">${have >= r.n ? '✓' : `${fmt(have)}`}</td>` : '') + '</tr>';
  const core = bomList(m.bomCore);
  const addon = bomList(Object.fromEntries(Object.entries(m.bom).map(([k, n]) => [k, n - (m.bomCore[k] || 0)]).filter(([, n]) => n > 0)));
  const head = `<thead><tr><th>Brick</th><th>Colour</th><th>Count</th>${pile.counted ? '<th>Your pile</th>' : ''}</tr></thead>`;
  $('#md-bom').innerHTML = `${head}<tbody>${core.map((r) => row(r, pile.pools[`${r.fam}|${r.type}`] || 0)).join('')}</tbody>`
    + (addon.length ? `<tbody class="addon"><tr><th colspan="${pile.counted ? 4 : 3}">Optional add-ons</th></tr>${addon.map((r) => row(r, (pile.pools[`${r.fam}|${r.type}`] || 0) - (m.bomCore[`${r.fam}|${r.type}`] || 0))).join('')}</tbody>` : '');

  // How it was checked: digital checks only.
  const near = m.qa.nearest;
  $('#md-checks').innerHTML = `<ul>
      <li>Every brick comes from the inventory file’s count for its size and colour, add-ons included, and no two bricks overlap.</li>
      <li>At every step, every brick sits on bricks placed in an earlier step, with no long overhangs on a weak grip.</li>
      ${hasLiftOff(m) ? '<li>Lift-off sections rest on four or more studs across the model and lift straight off without catching.</li>' : ''}
      ${m.modules.some((x) => x.kind === 'separate' || x.kind === 'addon') ? '<li>Separate models and add-ons stand firmly where they go and come out without snagging.</li>' : ''}
      ${m.features.length ? `<li>Its ${plural(m.features.length, 'promised feature')} (openings, spaces, fits) were checked against the bricks.</li>` : ''}
      <li>Not the same shape as any other design, turned or mirrored${near ? ` (closest: ${esc(near.id.replace(/^gallery:/, '').replace(/^b100-/, ''))}, ${Math.round(near.similarity * 100)}% of cells shared)` : ''}.</li>
    </ul>
    <p class="note">${esc(pack.checks.note)} Inventory file sha256 ${esc(pack.inventory.sha256.slice(0, 12))}…</p>`;

  $('#md-lift').hidden = !hasLiftOff(m);
  renderStep();
}

function stepCaption(i) {
  const s = current.plan.steps[i], mod = current.plan.modules[s.module];
  return { title: `Step ${i + 1} of ${current.plan.steps.length}`, note: `${KIND[mod.kind]}: ${mod.name}, layer ${s.lz + 1}. ${KIND_HOW[mod.kind]}`.trim() };
}

/** The plan as drawn: lift-off sections apart when asked. */
function drawnPlan() {
  const { plan, raise } = current;
  if (!raise) return plan;
  return { ...plan, layers: Math.max(...plan.bricks.map((b, i) => b.z + 1 + raise[i])), bricks: plan.bricks.map((b, i) => (raise[i] ? { ...b, z: b.z + raise[i] } : b)) };
}

function renderStep() {
  const { plan, step, mode } = current;
  const building = step !== null;
  const range = building ? { start: plan.steps[step].start, end: plan.steps[step].end } : null;
  const cap = building ? stepCaption(step) : null;
  $('#md-step-title').textContent = building ? cap.title : 'Finished model';
  $('#md-step-note').textContent = building ? cap.note : `Drag to turn, pinch or scroll to zoom. Press Build to start at step 1.${hasLiftOff(current.m) ? ' Lift off shows the sections apart.' : ''}`;
  $('#md-build').hidden = building;
  $('#md-nav').hidden = !building;
  $('#md-prev').disabled = !building || step === 0;
  $('#md-next').disabled = !building || step === plan.steps.length - 1;
  $('#md-count').textContent = building ? `${step + 1} / ${plan.steps.length}` : '';
  $('#md-lift').setAttribute('aria-pressed', String(!!current.lifted));

  $('#md-step-parts').innerHTML = building
    ? `<h4>This step</h4>${partsList(stepParts(plan, plan.steps[step]))}`
    : `<h4>All parts</h4>${partsList(bomList(current.m.bom))}`;

  for (const b of document.querySelectorAll('#md-mode [data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  $('#md-view3d').hidden = mode !== '3d';
  $('#md-page').hidden = mode !== 'pages';
  if (mode === 'pages') {
    $('#md-page').innerHTML = isoThumb(turnPlan(drawnPlan(), current.m.facing), { colorMode: 'role', size: 640, range });
  } else {
    ensureView().then(() => { if (view && current) { view.setRaise(current.raise); view.setRange(range); } });
  }
}

function ensureView() {
  if (view || viewFailed) return Promise.resolve();
  if (viewLoading) return viewLoading;
  const host = $('#md-view3d');
  viewLoading = import('./view3d.js').then(({ BrickView, webglAvailable }) => {
    if (!webglAvailable()) throw new Error('WebGL is not available');
    view = new BrickView(host, { background: deps.stageColor() });
    if (current) view.setPlan(current.plan, { colorMode: 'role', facing: current.m.facing });
  }).catch((err) => {
    viewFailed = err.message;
    host.innerHTML = `<p class="nogl">3D view unavailable (${esc(err.message)}). The instruction pages show every step: pick Pages.</p>`;
    if (current && current.mode === '3d') { current.mode = 'pages'; renderStep(); }
  }).finally(() => { viewLoading = null; });
  return viewLoading;
}

function openModel(id) {
  const m = modelById(id);
  if (!m) { location.hash = '#models'; return; }
  const sameModel = current && current.m.id === id;
  if (!sameModel) {
    current = { m, plan: planOf(m), step: null, mode: viewFailed ? 'pages' : '3d', lifted: false, raise: null };
    if (view) view.setPlan(current.plan, { colorMode: 'role', facing: m.facing });
  }
  $('#models-list').hidden = true;
  $('#model-detail').hidden = false;
  renderDetail();
  if (view) view.resize();
}

function goStep(i) {
  if (!current) return;
  const n = current.plan.steps.length;
  current.step = i === null ? null : Math.max(0, Math.min(n - 1, i));
  renderStep();
}

// ---------------------------------------------------------------- wiring

export function initModelBook(options) {
  deps = { ...deps, ...options };
  const onChip = (key) => (e) => {
    const b = e.target.closest(`[data-${key}]`);
    if (!b) return;
    filter[key] = b.dataset[key];
    renderList();
  };
  $('#models-cats').addEventListener('click', onChip('cat'));
  $('#models-size').addEventListener('click', onChip('size'));
  $('#models-who').addEventListener('click', onChip('who'));
  $('#models-search').addEventListener('input', (e) => { filter.q = e.target.value.trim().toLowerCase(); renderList(); });
  $('#models-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-model]');
    if (b) location.hash = `#models/${encodeURIComponent(b.dataset.model)}`;
  });
  $('#md-build').addEventListener('click', () => goStep(0));
  $('#md-prev').addEventListener('click', () => goStep(current.step - 1));
  $('#md-next').addEventListener('click', () => goStep(current.step + 1));
  $('#md-finish').addEventListener('click', () => goStep(null));
  $('#md-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b || !current) return;
    current.mode = b.dataset.mode === '3d' && viewFailed ? 'pages' : b.dataset.mode;
    renderStep();
    if (current.mode === '3d' && view) view.resize();
  });
  $('#md-lift').addEventListener('click', () => {
    if (!current) return;
    current.lifted = !current.lifted;
    current.raise = current.lifted ? liftOffsets(current.plan) : null;
    renderStep();
  });
  // Left and right arrows step through a build (not while turning the 3D model or typing).
  document.addEventListener('keydown', (e) => {
    if (!current || current.step === null || $('#model-detail').hidden || $('#view-models').hidden) return;
    if (e.target.closest('input, select, textarea, canvas') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { goStep(current.step + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { goStep(current.step - 1); e.preventDefault(); }
  });
}

/** Show the list (sub = '') or one model (sub = its id), loading the pack the first time. */
export function showModels(sub = '') {
  const status = $('#models-status');
  if (!pack) {
    status.className = 'status';
    status.textContent = loadError ? `Sorry: ${loadError}.` : 'Loading the models…';
  }
  loadPack().then(() => {
    if (sub) openModel(decodeURIComponent(sub));
    else {
      $('#model-detail').hidden = true;
      $('#models-list').hidden = false;
      renderList();
    }
  }).catch((err) => {
    status.className = 'status bad';
    status.textContent = `Sorry: ${err.message}. Check your connection and open this tab again.`;
  });
}

/** The page colours changed (light or dark): redraw the 3D stage to match. */
export function modelsThemeChanged() { if (view) view.setBackground(deps.stageColor()); }
