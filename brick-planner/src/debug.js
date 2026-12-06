// Debug panel for the build planner: render passes, overlays, scene and
// camera controls, live renderer stats, a brick inspector (click a brick in
// the 3D view), structural checks on the plan, and tools (screenshot,
// benchmark, copy the plan). Loaded only when debug mode is on.

import { PASSES, passLegend } from './view3d.js';
import { analyzePlan, supportBand, SUPPORT_LABELS } from './analysis.js';
import { BRICK_BY_ID } from './bricks.js';
import { ROLE_LABELS, colorFor, colorLabel } from './colors.js';
import { colorInfo } from './stock.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 0) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

const TOGGLES = [
  ['outlines', 'Outlines'], ['studs', 'Studs'], ['shadows', 'Shadows'], ['reflections', 'Reflections'],
  ['extras', 'Baseplate and wheels'], ['bounds', 'Bounds'], ['axes', 'Axes'], ['grid', 'Stud grid'], ['toneMapping', 'Tone mapping'],
];
const CAMERAS = [['home', '3/4 view'], ['front', 'Front'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top']];
const ISSUE_LIMIT = 40;

/**
 * @param {HTMLElement} host where the panel goes
 * @param {{ onStep: (z: number|null) => void, getColors: () => {colorMode: string, solid: string} }} hooks
 */
export function createDebug(host, hooks) {
  let view = null, viewError = '', plan = null, analysis = null, meta = {}, picked = null, step = null;
  let statsQueued = false, down = null;

  host.hidden = false;
  host.innerHTML = `
    <div class="debug-head">
      <h3 id="debug-title">Debug</h3>
      <span class="debug-tag">Developer tools</span>
      <p class="note">Turn this off on the Reference tab, or add <code>?debug=0</code> to the address.</p>
    </div>
    <div class="debug-grid">
      <section class="debug-card wide" aria-labelledby="dbg-pass">
        <h4 id="dbg-pass">Render pass</h4>
        <div class="debug-chips" role="group" aria-labelledby="dbg-pass">${PASSES.map(([id, label]) =>
          `<button type="button" class="chip" data-pass="${id}" aria-pressed="${id === 'shaded'}">${esc(label)}</button>`).join('')}</div>
        <p class="note" id="dbg-pass-about"></p>
        <div class="legend" id="dbg-pass-legend"></div>
      </section>
      <section class="debug-card" aria-labelledby="dbg-over">
        <h4 id="dbg-over">Overlays</h4>
        <div class="debug-chips" role="group" aria-labelledby="dbg-over">${TOGGLES.map(([k, label]) =>
          `<button type="button" class="chip" data-opt="${k}" aria-pressed="false">${esc(label)}</button>`).join('')}</div>
      </section>
      <section class="debug-card" aria-labelledby="dbg-scene">
        <h4 id="dbg-scene">Scene</h4>
        <label class="debug-range">Exploded layers <output id="dbg-explode-v">0</output>
          <input type="range" id="dbg-explode" min="0" max="3" step="0.1" value="0"></label>
        <label class="debug-range">Exposure <output id="dbg-exposure-v">1.0</output>
          <input type="range" id="dbg-exposure" min="0.2" max="2.5" step="0.05" value="1"></label>
        <label class="debug-range">Pixel ratio
          <select id="dbg-dpr">${[0.5, 1, 1.5, 2, 3].map((r) => `<option value="${r}">${r}×</option>`).join('')}</select></label>
      </section>
      <section class="debug-card" aria-labelledby="dbg-cam">
        <h4 id="dbg-cam">Camera</h4>
        <div class="debug-chips" role="group" aria-labelledby="dbg-cam">${CAMERAS.map(([k, label]) =>
          `<button type="button" class="chip" data-cam="${k}">${esc(label)}</button>`).join('')}
          <button type="button" class="chip" data-spin aria-pressed="false">Auto-rotate</button></div>
      </section>
      <section class="debug-card" aria-labelledby="dbg-stats">
        <h4 id="dbg-stats">Renderer</h4>
        <dl class="debug-dl" id="dbg-stats-list"></dl>
        <dl class="debug-dl" id="dbg-gl"></dl>
      </section>
      <section class="debug-card" aria-labelledby="dbg-insp">
        <h4 id="dbg-insp">Inspector</h4>
        <div id="dbg-inspector"><p class="note">Click a brick in the 3D view, or an issue below, to see its details.</p></div>
      </section>
      <section class="debug-card wide" aria-labelledby="dbg-checks">
        <h4 id="dbg-checks">Plan checks</h4>
        <div id="dbg-checks-body"></div>
      </section>
      <section class="debug-card wide" aria-labelledby="dbg-tools">
        <h4 id="dbg-tools">Tools</h4>
        <div class="debug-chips">
          <button type="button" class="btn small" data-tool="shot">Screenshot</button>
          <button type="button" class="btn small" data-tool="bench">Benchmark (60 frames)</button>
          <button type="button" class="btn small" data-tool="copy">Copy plan as JSON</button>
        </div>
        <p class="note" id="dbg-tool-out" aria-live="polite"></p>
        <div id="dbg-shot"></div>
      </section>
    </div>`;

  const $ = (sel) => host.querySelector(sel);

  // ---------------------------------------------------------------- 3D controls

  function syncControls() {
    const live = !!view;
    host.querySelectorAll('[data-pass],[data-opt],[data-cam],[data-spin],[data-tool="shot"],[data-tool="bench"],#dbg-explode,#dbg-exposure,#dbg-dpr')
      .forEach((el) => { el.disabled = !live; });
    if (!live) {
      $('#dbg-pass-about').textContent = viewError ? `3D view unavailable: ${viewError}. Plan checks still work.` : 'Waiting for the 3D view…';
      return;
    }
    host.querySelectorAll('[data-pass]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pass === view.pass)));
    host.querySelectorAll('[data-opt]').forEach((b) => b.setAttribute('aria-pressed', String(!!view.opts[b.dataset.opt])));
    $('[data-spin]').setAttribute('aria-pressed', String(!!view.controls.autoRotate));
    const about = PASSES.find(([id]) => id === view.pass);
    $('#dbg-pass-about').textContent = about ? about[2] : '';
    $('#dbg-pass-legend').innerHTML = passLegend(view.pass).map(([hex, label]) =>
      `<span><i class="chip-c" style="--c:${hex}"></i>${esc(label)}</span>`).join('');
    $('#dbg-explode').value = String(view.opts.explode);
    $('#dbg-explode-v').textContent = num(view.opts.explode, 1);
    $('#dbg-exposure').value = String(view.opts.exposure);
    $('#dbg-exposure-v').textContent = num(view.opts.exposure, 2);
    const dpr = $('#dbg-dpr');
    if (![...dpr.options].some((o) => Number(o.value) === view.pixelRatio)) dpr.add(new Option(`${view.pixelRatio}×`, String(view.pixelRatio)));
    dpr.value = String(view.pixelRatio);
    renderGl();
  }

  host.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.pass && view) { view.setPass(t.dataset.pass); syncControls(); }
    else if (t.dataset.opt && view) { view.setOption(t.dataset.opt, !view.opts[t.dataset.opt]); syncControls(); }
    else if (t.dataset.cam && view) view.cameraPreset(t.dataset.cam);
    else if (t.hasAttribute('data-spin') && view) { view.setAutoRotate(!view.controls.autoRotate); syncControls(); }
    else if (t.dataset.tool) runTool(t.dataset.tool);
    else if (t.dataset.brick) select(Number(t.dataset.brick), true);
    else if (t.dataset.layer) hooks.onStep(Number(t.dataset.layer));
  });
  host.addEventListener('input', (e) => {
    if (!view) return;
    if (e.target.id === 'dbg-explode') { view.setOption('explode', Number(e.target.value)); $('#dbg-explode-v').textContent = num(e.target.value, 1); }
    if (e.target.id === 'dbg-exposure') { view.setOption('exposure', Number(e.target.value)); $('#dbg-exposure-v').textContent = num(e.target.value, 2); }
  });
  host.addEventListener('change', (e) => {
    if (view && e.target.id === 'dbg-dpr') view.setPixelRatio(Number(e.target.value));
  });

  // ---------------------------------------------------------------- stats

  function renderStats() {
    statsQueued = false;
    if (!view || !view.lastStats) return;
    const s = view.lastStats, inst = s.instances;
    const rows = [
      ['Last frame (CPU)', `${num(s.cpuMs, 2)} ms`],
      ['Draw calls', num(s.calls)],
      ['Triangles', num(s.triangles)],
      ['Line segments', num(s.lines)],
      ['Bricks shown', `${num(s.bricksShown)} of ${num(plan ? plan.bricks.length : 0)}`],
      ['Instances', `${num(inst.body || 0)} bodies · ${num(inst.stud || 0)} studs · ${num((inst.glass || 0) + (inst.glassStud || 0))} clear`],
      ['GPU memory', `${num(s.geometries)} geometries · ${num(s.textures)} textures · ${num(s.programs)} shaders`],
      ['Canvas', `${num(s.canvas[0])} × ${num(s.canvas[1])} px at ${s.pixelRatio}×`],
    ];
    $('#dbg-stats-list').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }

  function renderGl() {
    if (!view) return;
    let gl;
    try { gl = view.glInfo(); } catch { return; }
    $('#dbg-gl').innerHTML = [
      ['Context', esc(gl.version)], ['GPU', esc(gl.renderer)], ['Max texture', `${num(gl.maxTexture)} px`],
      ['Shadow map', `${num(gl.shadowMap)} px`], ['Antialiasing', gl.antialias ? 'on' : 'off'],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }

  function queueStats() {
    if (statsQueued) return;
    statsQueued = true;
    requestAnimationFrame(renderStats);
  }

  // ---------------------------------------------------------------- picking and the inspector

  const onDown = (e) => { down = [e.clientX, e.clientY]; };
  const onUp = (e) => {
    // A click, not the end of a drag that turned the model.
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) { down = null; return; }
    down = null;
    const i = view.pick(e.clientX, e.clientY);
    select(i, false);
  };

  function select(i, fromList) {
    picked = i;
    if (view) view.highlight(i);
    if (i !== null && fromList && step !== null && plan.bricks[i].z > step) hooks.onStep(plan.bricks[i].z);
    renderInspector();
  }

  function renderInspector() {
    const el = $('#dbg-inspector');
    if (picked === null || !plan || !plan.bricks[picked]) {
      el.innerHTML = '<p class="note">Click a brick in the 3D view, or an issue below, to see its details.</p>';
      return;
    }
    const b = plan.bricks[picked], t = BRICK_BY_ID[b.type], a = analysis;
    const { colorMode, solid } = hooks.getColors();
    const hex = colorFor(b, colorMode, solid);
    const rows = [
      ['Brick', `#${picked} · ${t.w} × ${t.l} (part ${t.part})`],
      ['Position', `x ${b.x}–${b.x + b.dx - 1}, y ${b.y}–${b.y + b.dy - 1}, layer ${b.z + 1}`],
      ['Turned', b.dx === t.l ? 'no (long side left to right)' : 'yes (long side front to back)'],
      ['Part of', esc(ROLE_LABELS[b.role] || b.role)],
      ['Colour', `<i class="chip-c" style="--c:${hex}"></i>${esc(colorLabel(hex))}`],
      ['From your bricks', b.match ? esc({ exact: 'exact colour', mixed: `mixed pile: ${colorInfo(b.stock).label}`, any: 'colour not set', swap: `stand-in: ${colorInfo(b.stock).label}`, buy: 'to buy' }[b.match]) : '—'],
      ['Held by', b.z === 0 ? (plan.baseplate ? 'the baseplate' : 'the ground') : `${a.below[picked]} stud${a.below[picked] === 1 ? '' : 's'} below (${esc(SUPPORT_LABELS[supportBand(a, picked, b)])})`],
      ['Holding', `${a.above[picked]} stud${a.above[picked] === 1 ? '' : 's'} above`],
      ['Joints', `${a.brickJoints[picked]}, ${a.brickStacked[picked]} stacked on a joint below`],
      ['Piece', `${a.pieceOf[picked] + 1} of ${a.pieces}`],
    ];
    el.innerHTML = `<dl class="debug-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <div class="debug-chips"><button type="button" class="chip" data-layer="${b.z}">Show layer ${b.z + 1}</button>
      <button type="button" class="chip" data-brick-clear>Clear</button></div>`;
    el.querySelector('[data-brick-clear]').addEventListener('click', () => select(null, false));
  }

  // ---------------------------------------------------------------- plan checks

  function issueList(title, ids, tone) {
    if (!ids.length) return '';
    const shown = ids.slice(0, ISSUE_LIMIT);
    return `<details class="debug-issues ${tone}"><summary>${title} (${num(ids.length)})</summary><div class="debug-chips">${shown.map((i) => {
      const b = plan.bricks[i], t = BRICK_BY_ID[b.type];
      return `<button type="button" class="chip" data-brick="${i}">#${i} · ${t.w}×${t.l} · layer ${b.z + 1}</button>`;
    }).join('')}${ids.length > ISSUE_LIMIT ? `<span class="note">and ${num(ids.length - ISSUE_LIMIT)} more</span>` : ''}</div></details>`;
  }

  function renderChecks() {
    const el = $('#dbg-checks-body');
    if (!plan) { el.innerHTML = '<p class="note">Plan a build to check it.</p>'; return; }
    const a = analysis;
    const ok = (good, text) => `<li class="${good ? 'ok' : 'short'}">${good ? '✓' : '✗'} ${text}</li>`;
    const expectedPieces = plan.pieces || 1;
    const max = Math.max(1, ...a.perLayer);
    const bars = a.perLayer.map((n, z) => {
      const h = Math.max(2, Math.round((n / max) * 60));
      return `<button type="button" class="debug-bar${step === z ? ' on' : ''}" data-layer="${z}" style="--h:${h}px" aria-label="Layer ${z + 1}: ${n} bricks" title="Layer ${z + 1}: ${n} bricks"></button>`;
    }).join('');
    el.innerHTML = `
      <ul class="debug-checks">
        ${ok(a.overlaps.length === 0, `${num(a.overlaps.length)} overlapping studs`)}
        ${ok(a.floating.length === 0, `${num(a.floating.length)} floating bricks (nothing underneath)`)}
        ${ok(a.pieces === expectedPieces, `${num(a.pieces)} separate piece${a.pieces === 1 ? '' : 's'}${plan.baseplate ? ' (on one baseplate)' : ''}, planner says ${num(expectedPieces)}`)}
        <li class="note">${num(a.weak.length)} brick${a.weak.length === 1 ? '' : 's'} of 2+ studs held by a single stud</li>
        <li class="note">${num(a.stackedJoints)} of ${num(a.joints)} joints stacked on a joint below (${num(a.stackedShare * 100, 1)}%)</li>
        <li class="note">${num(a.bricks)} bricks in ${num(a.layers)} layers · ${meta.ms !== undefined ? `planned in ${num(meta.ms)} ms` : 'planned during the gallery check'} · checked in ${num(meta.analysisMs || 0, 1)} ms</li>
      </ul>
      <div class="debug-hist" role="group" aria-label="Bricks per layer: pick a layer to show it">${bars}</div>
      <p class="note">Bricks per layer, bottom to top. Pick a bar to show that layer.</p>
      ${issueList('Floating bricks', a.floating, 'bad')}
      ${issueList('Bigger bricks on one stud', a.weak, 'warn')}
      ${issueList('Overlaps', [...new Set(a.overlaps.map((o) => o[1]))], 'bad')}`;
  }

  // ---------------------------------------------------------------- tools

  async function runTool(tool) {
    const out = $('#dbg-tool-out');
    if (tool === 'shot' && view) {
      const url = view.screenshot();
      const name = `brick-plan-${plan ? plan.buildId : 'view'}.png`;
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      $('#dbg-shot').innerHTML = `<img class="debug-shot" src="${url}" alt="Screenshot of the 3D view">`;
      out.textContent = `Saved ${name}. If your browser blocked the download, right-click or long-press the picture to save it.`;
    } else if (tool === 'bench' && view) {
      out.textContent = 'Running…';
      await new Promise((r) => setTimeout(r, 30));
      const r = view.benchmark(60);
      out.textContent = `${num(r.frames)} frames: ${num(r.msPerFrame, 2)} ms per frame (about ${num(r.fps)} fps), GPU work included.`;
    } else if (tool === 'copy' && plan) {
      const json = JSON.stringify({ buildId: plan.buildId, params: plan.params, layers: plan.layers, footprint: plan.footprintStuds, used: plan.used, bought: plan.bought, bricks: plan.bricks }, null, 1);
      try {
        await navigator.clipboard.writeText(json);
        out.textContent = `Copied ${num(json.length)} characters.`;
      } catch {
        // Clipboard access is often blocked in embedded pages: show the text to copy by hand.
        $('#dbg-shot').innerHTML = `<textarea class="debug-json" readonly aria-label="Plan as JSON">${esc(json)}</textarea>`;
        $('#dbg-shot textarea').select();
        out.textContent = 'The clipboard is blocked here, so the plan is in the box below, selected: copy it from there.';
      }
    }
  }

  // ---------------------------------------------------------------- public

  const api = {
    setView(v, error = '') {
      if (view) {
        view.renderer.domElement.removeEventListener('pointerdown', onDown);
        view.renderer.domElement.removeEventListener('pointerup', onUp);
        view.onRender = null;
      }
      view = v; viewError = error;
      if (view) {
        view.onRender = queueStats;
        view.renderer.domElement.addEventListener('pointerdown', onDown);
        view.renderer.domElement.addEventListener('pointerup', onUp);
        queueStats();
      }
      syncControls();
    },
    setPlan(p, m = {}) {
      plan = p; meta = m; picked = null;
      const t0 = performance.now();
      analysis = analyzePlan(p);
      meta.analysisMs = performance.now() - t0;
      if (view) view.highlight(null);
      renderChecks();
      renderInspector();
      syncControls();
    },
    setStep(s) { step = s; if (plan) renderChecks(); },
    refresh() { renderInspector(); },
    destroy() {
      if (view) view.resetDebug();
      api.setView(null);
      host.innerHTML = '';
      host.hidden = true;
    },
  };
  syncControls();
  renderChecks();
  return api;
}
