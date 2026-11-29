// Every screen and overlay. Built once; render() updates only what changed.
//
// Layout: the map is the whole screen. The HUD floats over it — a target card
// and heading tape at the top, the controls at the bottom, a radar scope and
// camera control at the edges — and reports its own size so the camera keeps
// the tractor and the road ahead in the clear part of the map.
//
// Interactive controls are created once and updated in place: a gloved tap
// that lands while a node is being replaced is lost, so nothing that can be
// tapped is rebuilt on the 1-second tick.

import { App, type FxEvent, type FeedItem } from './app.ts';
import { createMap, type MapApi, type CamPadding } from './map.ts';
import { Fx } from './fx.ts';
import { Scope, type Blip } from './scope.ts';
import { h, setText, clock, duration, ago, metres } from './dom.ts';
import { nextStop } from '../data/events.ts';
import type { SegmentIntel } from '../intel/model.ts';
import { describeRate } from '../intel/weather.ts';
import { bearing, dist, type LngLat } from '../core/geo.ts';
import { ACHIEVEMENTS, achievement, paceBuckets, COMBO_WINDOW_MS, rankFor, RANKS } from '../game/game.ts';
import { VERSION } from '../version.ts';

const ICON = {
  logo: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M16 2 L29 28 L16 22 L3 28 Z" fill="none" stroke="#3dff7a" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 9 L22 22 L16 19 L10 22 Z" fill="#ffb000"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3 L19 20 L12 16 L5 20 Z" fill="currentColor"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3 L22 20 H2 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10 v4.5 M12 17.2 v.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="square" stroke-linejoin="miter"/></svg>`,
  city: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 15 h12 l3-4 h3 v6 H3 Z M6 15 v-4 h6 v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
  target: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  cam: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v12H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
};

const FEED_TAG: Record<FeedItem['kind'], string> = { gps: 'GPS', city: 'CITY', radar: 'RDR', game: 'XP', work: 'OPS', system: 'SYS' };
const CAM_LABEL = { chase: 'CHASE', top: 'TOP', tac: 'TAC' } as const;
const CAM_NEXT = { chase: 'top', top: 'tac', tac: 'chase' } as const;
const SCOPE_RANGE_M = 300;
const TAPE_PX = 4; // pixels per degree on the heading tape

type Tab = 'map' | 'route' | 'intel' | 'plan' | 'night' | 'system';

/** Rank insignia as a small SVG: chevrons, bars, leaf, eagle or stars. */
export function insignia(level: number, size = 26): string {
  const r = rankFor(level);
  const c = '#ffb000';
  let body = '';
  if (r.kind === 'chev') {
    if (r.n === 0) body = `<circle cx="16" cy="16" r="5" fill="none" stroke="${c}" stroke-width="2.4"/>`;
    for (let i = 0; i < r.n; i++) {
      const y = 9 + i * (r.n > 4 ? 3.2 : 4.4) - (r.n - 1) * (r.n > 4 ? 1.2 : 1.6);
      body += `<path d="M6 ${y + 6} L16 ${y} L26 ${y + 6}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="miter"/>`;
    }
  } else if (r.kind === 'bar') {
    const fill = r.abbr === '2LT' ? '#c08a1a' : '#e8ecea';
    for (let i = 0; i < r.n; i++) body += `<rect x="${r.n === 1 ? 12 : 7 + i * 11}" y="6" width="7" height="20" rx="1" fill="${fill}"/>`;
  } else if (r.kind === 'leaf') {
    const fill = r.abbr === 'MAJ' ? '#c08a1a' : '#e8ecea';
    body = `<path d="M16 4 C24 10 24 20 16 28 C8 20 8 10 16 4 Z M16 8 V26" fill="${fill}" stroke="#0a0f0d" stroke-width="1"/>`;
  } else if (r.kind === 'eagle') {
    body = `<path d="M4 12 L12 14 L16 8 L20 14 L28 12 L22 18 L24 26 L16 21 L8 26 L10 18 Z" fill="#e8ecea"/>`;
  } else {
    const pts = (cx: number, cy: number, rr: number) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? rr * 0.42 : rr; return `${(cx + Math.cos(a) * q).toFixed(1)},${(cy + Math.sin(a) * q).toFixed(1)}`; }).join(' ');
    const rr = r.n > 2 ? 4.2 : 6;
    for (let i = 0; i < r.n; i++) {
      const cx = r.n === 1 ? 16 : 16 + (i - (r.n - 1) / 2) * (rr * 2.1);
      body += `<polygon points="${pts(cx, 16, rr)}" fill="#e8ecea"/>`;
    }
  }
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

export class View {
  private root: HTMLElement;
  private mapApi: MapApi | null = null;
  private fx!: Fx;
  private scope!: Scope;
  private els: Record<string, HTMLElement> = {};
  private mapKey = '';
  private spineKey = '';
  private svcKey = '';
  private vehKey = '';
  private trailKey = '';
  private followAt = 0;
  private lastCam = '';
  /** Drive mode follows the tractor unless the operator is looking around. */
  private followPausedUntil = 0;
  private sheetTab: Tab = 'route';
  private routeFilter = '';
  private openStop: number | null = null;
  private radarRetry = 0;
  private radarFailedAt = 0;
  private lastScreen = '';
  private lastSeq: number | null = null;
  private lastFeedId = 0;
  private topH = 0;
  private botH = 0;
  private lastRankIdx = -1;

  private app: App;

  constructor(app: App, mount: HTMLElement) {
    this.app = app;
    this.root = mount;
    this.build();
    app.on(() => this.render());
    app.onFx((e) => this.playFx(e));
    this.render();
  }

  // ---------------------------------------------------------------- build
  private build(): void {
    const a = this.app;
    const mapEl = h('div', { id: 'map', class: 'map' });
    const snow = h('canvas', { class: 'snow', 'aria-hidden': 'true' });
    const mapWrap = h('div', { class: 'map-wrap' }, mapEl, snow, h('div', { class: 'vignette', 'aria-hidden': 'true' }));

    const rail = h(
      'header',
      { class: 'rail' },
      (this.els.rank = h('div', { class: 'rank', title: 'Rank' }, (this.els.rankIcon = h('span', { class: 'rank-ic' })), (this.els.rankAbbr = h('b', { class: 'mono' })))),
      (this.els.gps = h('div', { class: 'pip', title: 'GPS' })),
      (this.els.cityPip = h('div', { class: 'pip', title: 'City feed' })),
      (this.els.wx = h('div', { class: 'pip wx', title: 'Weather' })),
      h('div', { class: 'spacer' }),
      (this.els.clock = h('div', { class: 'clock mono' })),
      (this.els.modeBtn = h('button', { class: 'mode', onclick: () => this.toggleMenu() })),
      h('div', { class: 'xpline', 'aria-hidden': 'true' }, (this.els.xpFill = h('i', {}))),
    );

    // ---- HUD top: target card and heading tape
    this.els.next = h('section', { class: 'next' },
      h('div', { class: 'next-head' },
        h('div', { class: 'seq-wrap' }, h('small', {}, 'WPT'), (this.els.seq = h('div', { class: 'seq mono' }))),
        h('div', { class: 'next-main' }, (this.els.phase = h('div', { class: 'phase' })), (this.els.addr = h('div', { class: 'addr' }))),
        h('div', { class: 'nav' }, (this.els.navArrow = h('div', { class: 'nav-arrow', html: ICON.arrow })), (this.els.navDist = h('div', { class: 'nav-dist mono' }))),
      ),
      (this.els.note = h('div', { class: 'note' })),
      (this.els.cityLine = h('div', { class: 'city-line' })),
      (this.els.then = h('div', { class: 'then' })),
    );
    const ticks: HTMLElement[] = [];
    for (let d = -180; d <= 540; d += 5) {
      const n = ((d % 360) + 360) % 360;
      const major = n % 30 === 0;
      ticks.push(h('i', { class: major ? 'mj' : '', style: `left:${(d + 180) * TAPE_PX}px` }, major ? (n === 0 ? 'N' : n === 90 ? 'E' : n === 180 ? 'S' : n === 270 ? 'W' : String(n / 10).padStart(2, '0')) : ''));
    }
    this.els.tapeStrip = h('div', { class: 'tape-strip' }, ...ticks);
    this.els.tapeCaret = h('div', { class: 'tape-caret' });
    this.els.tapeHdg = h('div', { class: 'tape-hdg mono' });
    this.els.tape = h('div', { class: 'tape', 'aria-hidden': 'true' }, this.els.tapeStrip, this.els.tapeCaret, this.els.tapeHdg);
    this.els.hudTop = h('div', { class: 'hud-top' }, this.els.next, this.els.tape);

    // ---- HUD sides: streak meter, radar scope, camera, recenter, ticker
    this.els.combo = h('div', { class: 'combo', 'aria-label': 'Streak' },
      h('div', { class: 'combo-ring', html: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" class="track"/><circle cx="20" cy="20" r="17" class="run" pathLength="100"/></svg>' }),
      (this.els.comboN = h('b', { class: 'mono' })),
      (this.els.comboX = h('small', {})),
    );
    const scopeCanvas = h('canvas', { class: 'scope-cv' });
    this.els.scopeBtn = h('button', { class: 'scope', 'aria-label': 'Radar scope — tap for the tactical view', onclick: () => this.setCam('tac') }, scopeCanvas, h('small', { class: 'mono' }, `${SCOPE_RANGE_M} M`));
    this.els.camBtn = h('button', { class: 'cam', 'aria-label': 'Change camera view', onclick: () => this.setCam(CAM_NEXT[a.cam]) }, h('span', { html: ICON.cam }), (this.els.camLabel = h('b', {})));
    this.els.recenter = h('button', { class: 'recenter', 'aria-label': 'Follow the tractor again', onclick: () => this.resumeFollow() }, h('span', { html: ICON.target }), h('b', {}, 'RECENTER'));
    this.els.ticker = h('div', { class: 'ticker', role: 'status', 'aria-live': 'polite' });

    // ---- HUD bottom: progress, DONE, actions
    this.els.progress = h('div', { class: 'progress' },
      (this.els.count = h('div', { class: 'count mono' })),
      h('div', { class: 'bar' },
        (this.els.barFill = h('div', { class: 'fill' })),
        h('div', { class: 'cp', style: 'left:25%' }), h('div', { class: 'cp', style: 'left:50%' }), h('div', { class: 'cp', style: 'left:75%' }),
      ),
      (this.els.eta = h('div', { class: 'eta' })),
    );
    this.els.doneBtn = h('button', { class: 'done', 'aria-label': 'Mark this driveway done', onclick: () => void a.done() }, h('span', { class: 'done-icon', html: ICON.check }), h('span', { class: 'done-label' }, 'DONE'), h('i', { class: 'shine' }));
    this.els.street = h('button', { class: 'chip street', onclick: () => this.cycleStreet() });
    this.els.actions = h('div', { class: 'actions' },
      this.els.street,
      h('button', { class: 'chip', onclick: () => { const s = nextStop(a.state); if (s !== null) void a.defer(s); } }, 'LATER'),
      h('button', { class: 'chip bad', onclick: () => this.blockMenu() }, 'BLOCKED'),
      h('button', { class: 'chip', onclick: () => void a.undo(), 'aria-label': 'Undo last action' }, 'UNDO'),
    );
    this.els.hudBot = h('div', { class: 'hud-bot' }, this.els.progress, this.els.doneBtn, this.els.actions);
    const hud = h('div', { class: 'hud' }, this.els.hudTop, this.els.combo, this.els.scopeBtn, h('div', { class: 'cam-ctl' }, this.els.camBtn, this.els.recenter), this.els.ticker, this.els.hudBot);

    // ---- Menu (pause screen) with a free-look MAP tab
    this.els.tabs = h('nav', { class: 'tabs' },
      ...(['map', 'route', 'intel', 'plan', 'night', 'system'] as const).map((t) =>
        h('button', { class: 'tab', 'data-tab': t, onclick: () => this.setTab(t) }, t === 'night' ? 'RECORD' : t.toUpperCase()),
      ),
    );
    this.els.sheetBody = h('div', { class: 'sheet-body' });
    // The route search box lives outside the rebuilt list so typing keeps focus.
    this.els.search = h('input', { class: 'search', type: 'search', placeholder: 'Find an address or stop #', enterkeyhint: 'search', oninput: (e: Event) => { this.routeFilter = (e.target as HTMLInputElement).value; this.render(true); } });
    const sheet = h('section', { class: 'sheet' }, this.els.tabs, this.els.sheetBody);

    this.els.mapCtl = h('div', { class: 'map-ctl' },
      (this.els.ctlImagery = h('button', { class: 'ctl', 'aria-pressed': 'false', onclick: () => { a.imagery = !a.imagery; void a.savePrefs(); } }, 'IMAGERY')),
      (this.els.ctlRadar = h('button', { class: 'ctl', 'aria-pressed': 'false', onclick: () => { a.radarLayer = !a.radarLayer; if (a.radarLayer) void a.pollRadar(); a.emit(); } }, 'RADAR')),
      h('button', { class: 'ctl', onclick: () => this.fitRoute() }, 'ROUTE'),
      h('button', { class: 'ctl', onclick: () => {
        const t = a.liveTrack ?? a.track;
        if (t) this.mapApi?.follow(t.position, t.heading, false);
        else a.flash(a.gpsPermission === 'denied' ? 'Location is off for this app — allow it in Settings › Privacy & Security › Location Services' : 'No GPS position yet — keep the phone where it can see the sky', 'warn', 4500);
      } }, 'ME'),
    );
    this.els.mapNote = h('div', { class: 'map-note', role: 'status' });
    this.els.toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });

    // Undo bar and prompt: built once, updated in place.
    this.els.undoText = h('span', {});
    this.els.undoTimer = h('i', {});
    this.els.undo = h('div', { class: 'undo-bar' }, this.els.undoText, h('button', { onclick: () => void a.undo() }, 'UNDO'), this.els.undoTimer);
    this.els.promptText = h('div', { class: 'prompt-t' });
    this.els.promptGo = h('button', { class: 'go', onclick: () => this.promptGo() });
    this.els.promptNo = h('button', { onclick: () => { a.prompt = null; a.emit(); } });
    this.els.prompt = h('div', { class: 'prompt' }, this.els.promptText, h('div', { class: 'prompt-a' }, this.els.promptGo, this.els.promptNo));

    this.els.saveErr = h('div', { class: 'save-error', role: 'alert' });
    this.els.banners = h('div', { class: 'banners', 'aria-live': 'polite' });
    this.els.modal = h('div', { class: 'modal' });
    this.els.screen = h('div', { class: 'screen' });
    const fxCanvas = h('canvas', { class: 'fx', 'aria-hidden': 'true' });

    this.root.append(mapWrap, hud, rail, this.els.mapCtl, this.els.mapNote, sheet, this.els.prompt, this.els.undo, this.els.toast, this.els.banners, this.els.saveErr, this.els.modal, this.els.screen, fxCanvas);
    this.els.map = mapEl;
    this.els.mapWrap = mapWrap;
    this.els.hud = hud;
    this.els.sheet = sheet;
    this.fx = new Fx(fxCanvas, snow);
    this.fx.setMode(a.effects);
    this.scope = new Scope(scopeCanvas);

    // The HUD reports its size: the camera and overlays keep clear of it.
    const measure = () => {
      const H = innerHeight;
      const landscape = innerWidth > innerHeight && innerHeight < 560;
      const t = this.els.hudTop.getBoundingClientRect();
      const b = this.els.hudBot.getBoundingClientRect();
      this.topH = landscape ? 56 : Math.max(0, t.bottom);
      this.botH = landscape ? 12 : b.height ? Math.max(0, H - b.top) : 0;
      this.root.style.setProperty('--top-h', `${Math.round(this.topH)}px`);
      this.root.style.setProperty('--bot-h', `${Math.round(this.botH)}px`);
    };
    new ResizeObserver(measure).observe(this.els.hudTop);
    new ResizeObserver(measure).observe(this.els.hudBot);
    window.addEventListener('resize', measure);
  }

  private ensureMap(): void {
    if (this.mapApi || !this.app.route) return;
    this.mapApi = createMap(this.els.map, this.app.roads, this.app.route.stops, (source) => {
      if (source !== 'radar') return;
      // ECCC sometimes fails a request outright: note it, retry once a minute.
      const now = Date.now();
      if (now - this.radarFailedAt > 60_000) {
        this.radarFailedAt = now;
        setTimeout(() => {
          this.radarRetry++;
          this.render();
        }, 30_000);
      }
    });
    const m = this.mapApi.map;
    m.on('click', 'stop-dot', (e) => {
      const seq = e.features?.[0]?.properties?.seq;
      if (typeof seq === 'number') this.showStop(seq);
    });
    m.on('mouseenter', 'stop-dot', () => (m.getCanvas().style.cursor = 'pointer'));
    // Looking around in drive mode pauses following (only for real gestures,
    // not for the app's own camera moves) until RECENTER or 20 s of calm.
    const pause = (e: { originalEvent?: Event }) => {
      if (!e.originalEvent || this.app.screen !== 'drive') return;
      this.followPausedUntil = Date.now() + 20_000;
      this.render();
    };
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) m.on(ev, pause);
    // A finger on the map always wins, even mid camera move (in CHASE the
    // camera eases most of the time, and a drag that starts during an ease
    // may never produce a dragstart): stop the camera and hold it.
    m.getCanvasContainer().addEventListener('pointerdown', () => {
      if (this.app.screen !== 'drive') return;
      m.stop();
      this.followPausedUntil = Date.now() + 20_000;
      this.render();
    }, { passive: true });
    // The heading tape and the target arrow follow the map's own rotation.
    m.on('rotate', () => this.renderTape());
    window.addEventListener('resize', () => this.mapApi?.resize());
    void this.mapApi.ready.then(() => this.mapApi?.resize());
  }

  private setCam(cam: 'chase' | 'top' | 'tac'): void {
    const a = this.app;
    a.cam = cam;
    this.followPausedUntil = 0;
    this.followAt = 0;
    void a.savePrefs();
    this.fb(`CAMERA: ${CAM_LABEL[cam]}`);
  }

  /** Small HUD callout for view changes (not a toast: no ARIA spam, no stacking). */
  private fb(text: string): void {
    this.els.hud.dataset.callout = text;
    this.els.hud.classList.remove('callout');
    void this.els.hud.offsetWidth;
    this.els.hud.classList.add('callout');
  }

  private resumeFollow(): void {
    this.followPausedUntil = 0;
    this.followAt = 0;
    if (!this.app.liveTrack && this.app.cam !== 'tac') this.app.flash('Waiting for GPS — the map will follow as soon as there is a fix', 'warn');
    this.render();
  }

  private setTab(t: Tab): void {
    this.sheetTab = t;
    this.els.sheetBody.scrollTop = 0;
    if (t === 'map') setTimeout(() => this.fitRoute(), 30);
    this.render(true);
  }

  // --------------------------------------------------------------- render
  render(forceSheet = false): void {
    const a = this.app;
    const root = this.root;
    root.dataset.screen = a.screen;
    root.dataset.vision = a.nightVision ? 'red' : 'normal';
    root.dataset.fx = a.effects;
    root.dataset.tab = this.sheetTab;
    root.style.setProperty('--dim', String(a.dim));
    this.fx.setMode(a.effects);
    this.renderScreen();
    if (a.screen !== 'drive' && a.screen !== 'park') return;
    this.ensureMap();
    if (a.screen !== this.lastScreen) {
      if (a.screen === 'park' && this.sheetTab === 'map') setTimeout(() => this.fitRoute(), 50);
      if (a.screen === 'drive') {
        this.followPausedUntil = 0;
        this.followAt = 0;
      }
      setTimeout(() => this.mapApi?.resize(), 30);
      this.lastScreen = a.screen;
    }
    const now = Date.now();
    this.renderRail(now);
    this.renderMap(now);
    this.renderGame(now);
    if (a.screen === 'drive') {
      this.renderHud(now);
      this.renderTape();
      this.renderScope(now);
    }
    if (a.screen === 'park') this.renderSheet(forceSheet);
    this.renderOverlays(now);
    if (this.openStop !== null) this.renderStopModal(this.openStop);
  }

  private renderRail(now: number): void {
    const a = this.app;
    const gs = a.gpsStatus(now);
    const gpsClass = { off: 'idle', denied: 'bad', searching: 'idle', stale: 'warn', weak: 'warn', ok: 'ok' }[gs];
    this.els.gps.className = `pip ${gpsClass}`;
    const t = a.track;
    const gpsText =
      gs === 'denied' ? 'GPS OFF' : gs === 'off' ? 'GPS —' : gs === 'searching' ? 'GPS …' : gs === 'stale' ? `GPS ${shortAge(a.lastFixAt, now)} old` : `GPS ${Math.round(t!.accuracy)}m`;
    setText(this.els.gps, gpsText);
    const f = a.cityFreshness(now);
    // A failing feed is never shown green, however fresh the last snapshot.
    this.els.cityPip.className = `pip ${a.city.error ? (f === 'live' || f === 'recent' ? 'warn' : 'bad') : f === 'live' ? 'ok' : f === 'recent' ? 'warn' : 'bad'}`;
    const vehNow = a.city.vehicles.filter((v) => now - v.t < 20 * 60_000);
    const units = new Set(vehNow.map((v) => v.vehicle)).size;
    setText(this.els.cityPip, `CITY ${f === 'none' ? '—' : shortAge(a.city.checkedAt!, now)}${a.city.error ? '!' : ''}${units ? ` ▲${units}` : ''}`);
    const rate = a.radar ? (a.radar.cmPerHour > 0 ? `${a.radar.cmPerHour.toFixed(1)}cm/h` : 'dry') : '—';
    const temp = a.station?.airTempC != null ? `${Math.round(a.station.airTempC)}°` : '';
    setText(this.els.wx, `${temp} ${rate}`.trim());
    this.els.wx.className = `pip wx ${a.radar && a.radar.cmPerHour >= 2 ? 'heavy' : a.radar && a.radar.cmPerHour > 0 ? 'snow' : ''}`;
    setText(this.els.clock, clock(now));
    // Says what tapping it does: open the menu, or close it and go back to work.
    setText(this.els.modeBtn, a.screen === 'drive' ? 'MENU' : 'RESUME');
    this.els.modeBtn.setAttribute('aria-label', a.screen === 'drive' ? 'Open the menu' : 'Close the menu and go back to the work screen');
  }

  /** Camera padding: keep the tractor low in the clear part of the map, road ahead visible. */
  private pad(mode: 'chase' | 'top' | 'tac'): CamPadding {
    const H = this.els.map.clientHeight || innerHeight;
    const W = this.els.map.clientWidth || innerWidth;
    const landscape = innerWidth > innerHeight && innerHeight < 560;
    if (landscape) {
      // HUD is a column on the right: centre the tractor in the left part.
      const right = Math.min(480, W * 0.48);
      return mode === 'tac' ? { top: 70, bottom: 30, left: 40, right: right + 30 } : { top: H * (mode === 'chase' ? 0.42 : 0.25), bottom: 10, left: 0, right };
    }
    const vis = Math.max(120, H - this.topH - this.botH);
    if (mode === 'tac') return { top: this.topH + 30, bottom: this.botH + 30, left: 40, right: 40 };
    return { top: this.topH + vis * (mode === 'chase' ? 0.42 : 0.22), bottom: this.botH, left: 0, right: 0 };
  }

  private renderMap(now: number): void {
    const a = this.app;
    const m = this.mapApi;
    if (!m) return;
    const next = nextStop(a.state);
    const statusMap = new Map([...a.state.stops].map(([k, v]) => [k, v.status]));
    const key = `${a.state.events}|${next}|${a.screen}`;
    if (key !== this.mapKey) {
      this.mapKey = key;
      m.setStops(a.route.stops, statusMap, next, a.state.order);
      m.setBeacon(next !== null ? a.stop(next).target : null, next !== null ? String(next) : '');
    }
    const live = a.liveTrack;
    const pos = live?.position ?? null;
    const sk = `${next}|${a.state.events}|${pos ? Math.round(pos[0] * 4000) + ',' + Math.round(pos[1] * 4000) : ''}`;
    if (sk !== this.spineKey) {
      this.spineKey = sk;
      m.setSpine(a.spine(6));
    }
    // Show the last known position dimmed when the fix is stale, never as live.
    const shown = live ?? a.track;
    m.setTractor(shown?.position ?? null, shown?.heading ?? null, shown?.accuracy ?? null, !live);
    const tk = `${a.trail.length}|${a.trail[a.trail.length - 1]?.join(',')}`;
    if (tk !== this.trailKey) {
      this.trailKey = tk;
      m.setTrail(a.trail.length > 1 ? a.trail : []);
    }
    const svk = `${a.city.checkedAt}|${Math.floor(now / 60_000)}`;
    if (svk !== this.svcKey && a.city.serviced) {
      this.svcKey = svk;
      m.setServiceAges(a.city.serviced, a.operation(now)?.start ?? null, now);
    }
    const vk = `${a.city.vehiclesAt}|${a.city.vehicles.length}|${Math.floor(now / 60_000)}`;
    if (vk !== this.vehKey) {
      this.vehKey = vk;
      m.setVehicles([...this.vehicleTrails(now)].map(([vehicle, ps]) => ({ vehicle, coords: ps.map((p) => [p.lng, p.lat] as [number, number]), last: ps[ps.length - 1].t })), now);
    }
    m.setImagery(a.imagery);
    m.setRadar(a.radarLayer, (a.radar?.scanAt ?? 0) + this.radarRetry);
    this.fx.setSnow(a.radar?.cmPerHour ?? 0);
    this.els.ctlImagery.classList.toggle('on', a.imagery);
    this.els.ctlImagery.setAttribute('aria-pressed', String(a.imagery));
    setText(this.els.ctlImagery, a.imagery ? 'IMAGERY ON' : 'IMAGERY');
    this.els.ctlRadar.classList.toggle('on', a.radarLayer);
    this.els.ctlRadar.setAttribute('aria-pressed', String(a.radarLayer));
    setText(this.els.ctlRadar, a.radarLayer ? 'RADAR ON' : 'RADAR');
    const notes: string[] = [];
    if (a.radarLayer) {
      if (this.radarFailedAt && now - this.radarFailedAt < 60_000) notes.push('Radar: some images did not load from Environment Canada — retrying');
      else if (a.radar) notes.push(`Snow radar · scan ${clock(a.radar.scanAt)} · ${a.radar.cmPerHour > 0 ? `${a.radar.cmPerHour.toFixed(1)} cm/h where you are` : 'no snow falling where you are'} · coloured patches = snow`);
      else notes.push(a.radarError ? 'Snow radar unavailable right now' : 'Snow radar loading…');
    }
    if (a.imagery) notes.push('Aerial photos: City of Barrie, 2023');
    const noteKey = notes.join('|');
    this.els.mapNote.hidden = !notes.length || a.screen !== 'park' || this.sheetTab !== 'map';
    if (this.els.mapNote.dataset.key !== noteKey) {
      this.els.mapNote.dataset.key = noteKey;
      this.els.mapNote.innerHTML = '';
      for (const n of notes) this.els.mapNote.append(h('div', {}, n));
    }

    // Drive camera.
    setText(this.els.camLabel, CAM_LABEL[a.cam]);
    const paused = now < this.followPausedUntil;
    this.els.recenter.classList.toggle('show', a.screen === 'drive' && paused);
    if (a.screen !== 'drive' || paused) return;
    const camKey = `${a.cam}|${this.topH}|${this.botH}`;
    const camChanged = camKey !== this.lastCam;
    this.lastCam = camKey;
    if (a.cam === 'tac') {
      if (camChanged || now - this.followAt > 5000) {
        this.followAt = now;
        const pts: LngLat[] = a.remaining().slice(0, 6).map((q) => a.stop(q).target);
        if (pos) pts.push(pos);
        m.frame(pts, this.pad('tac'));
      }
    } else if (pos && (camChanged || now - this.followAt > 1500)) {
      this.followAt = now;
      m.chase(pos, live?.heading ?? null, a.cam, this.pad(a.cam));
    }
  }

  private vehicleTrails(now: number): Map<string, { t: number; lng: number; lat: number }[]> {
    const by = new Map<string, { t: number; lng: number; lat: number }[]>();
    for (const p of this.app.city.vehicles) if (now - p.t < 90 * 60_000) (by.get(p.vehicle) ?? by.set(p.vehicle, []).get(p.vehicle)!).push(p);
    for (const ps of by.values()) ps.sort((x, y) => x.t - y.t);
    return by;
  }

  /** Screen-up direction in degrees: the map's own bearing. */
  private screenBearing(): number {
    return this.mapApi?.map.getBearing() ?? 0;
  }

  private renderTape(): void {
    const a = this.app;
    if (a.screen !== 'drive') return;
    const hdg = ((this.screenBearing() % 360) + 360) % 360;
    const W = this.els.tape.clientWidth;
    this.els.tapeStrip.style.transform = `translateX(${(W / 2 - (hdg + 180) * TAPE_PX).toFixed(1)}px)`;
    setText(this.els.tapeHdg, String(Math.round(hdg) % 360).padStart(3, '0'));
    const seq = nextStop(a.state);
    const live = a.liveTrack;
    if (seq === null || !live) {
      this.els.tapeCaret.hidden = true;
      return;
    }
    this.els.tapeCaret.hidden = false;
    let rel = bearing(live.position, a.stop(seq).target) - hdg;
    rel = ((rel + 540) % 360) - 180;
    const half = W / 2 / TAPE_PX - 3;
    const clamped = Math.max(-half, Math.min(half, rel));
    this.els.tapeCaret.style.left = `${(W / 2 + clamped * TAPE_PX).toFixed(1)}px`;
    this.els.tapeCaret.classList.toggle('edge', Math.abs(rel) > half);
    this.els.tapeCaret.dataset.side = rel < 0 ? 'l' : 'r';
    // The target arrow in the card points the same way on screen.
    this.els.navArrow.style.transform = `rotate(${rel.toFixed(1)}deg)`;
  }

  private renderScope(now: number): void {
    const a = this.app;
    const live = a.liveTrack;
    const blips: Blip[] = [];
    const next = nextStop(a.state);
    if (live) {
      const lim = SCOPE_RANGE_M * 2.5;
      for (const s of a.route.stops) {
        if (s.seq !== next && dist(live.position, s.target) > lim) continue;
        const st = a.state.stops.get(s.seq)!.status;
        blips.push({ pos: s.target, kind: s.seq === next ? 'next' : st === 'done' ? 'done' : st === 'pending' ? 'pending' : 'return' });
      }
      for (const ps of this.vehicleTrails(now).values()) {
        const p = ps[ps.length - 1];
        if (now - p.t < 20 * 60_000) blips.push({ pos: [p.lng, p.lat], kind: 'city' });
      }
    }
    this.scope.set({ center: live?.position ?? null, heading: this.screenBearing(), blips, rangeM: SCOPE_RANGE_M }, a.effects === 'full');
  }

  private renderGame(now: number): void {
    const a = this.app;
    const g = a.game;
    if (!g) return;
    const r = rankFor(g.level);
    if (r.index !== this.lastRankIdx) {
      this.lastRankIdx = r.index;
      this.els.rankIcon.innerHTML = insignia(g.level, 24);
      this.els.rank.title = r.name;
    }
    setText(this.els.rankAbbr, r.abbr);
    this.els.xpFill.style.width = `${Math.min(100, (g.into / Math.max(1, g.span)) * 100)}%`;
    const live = g.combo >= 2 && g.comboEndsAt !== null && now < g.comboEndsAt;
    this.els.combo.classList.toggle('show', live);
    this.els.combo.classList.toggle('hot', live && g.combo >= 5);
    this.els.combo.classList.toggle('blaze', live && g.combo >= 10);
    if (live) {
      setText(this.els.comboN, `×${g.combo}`);
      setText(this.els.comboX, g.mult > 1 ? `${g.mult}× XP` : 'STREAK');
      const left = Math.max(0, (g.comboEndsAt! - now) / COMBO_WINDOW_MS);
      (this.els.combo.querySelector('.run') as SVGCircleElement | null)?.setAttribute('stroke-dasharray', `${(left * 100).toFixed(1)} 100`);
    }
    // Ticker: the newest feed line, slid in when it changes.
    const top = a.feed[0];
    if (top && top.id !== this.lastFeedId) {
      this.lastFeedId = top.id;
      this.els.ticker.innerHTML = '';
      this.els.ticker.append(h('span', { class: `tk ${top.tone}` }, h('i', { class: 'mono' }, FEED_TAG[top.kind]), top.text));
      this.els.ticker.classList.remove('pop');
      void this.els.ticker.offsetWidth;
      this.els.ticker.classList.add('pop');
    }
    this.els.ticker.hidden = !top || now - top.t > 30_000;
  }

  private renderHud(now: number): void {
    const a = this.app;
    const total = a.original.length;
    const done = a.state.doneCount;
    setText(this.els.count, `${done}/${total}`);
    this.els.barFill.style.width = `${(done / total) * 100}%`;
    const fc = a.forecast(now);
    const etaHtml = fc
      ? `<span class="lbl">FIN</span> <b class="mono">${clock(fc.finishMs)}</b> <span class="range mono">${clock(fc.earlyMs)}–${clock(fc.lateMs)}</span>`
      : `<span class="lbl">ROUTE COMPLETE</span>`;
    if (this.els.eta.dataset.html !== etaHtml) {
      this.els.eta.dataset.html = etaHtml;
      this.els.eta.innerHTML = etaHtml;
    }
    const seq = nextStop(a.state);
    this.els.hud.classList.toggle('complete', seq === null);
    if (seq === null) {
      setText(this.els.seq, '✓');
      setText(this.els.addr, 'All driveways done');
      setText(this.els.phase, 'MISSION COMPLETE');
      this.els.note.hidden = true;
      this.els.cityLine.hidden = true;
      setText(this.els.then, '');
      (this.els.doneBtn as HTMLButtonElement).disabled = true;
      setText(this.els.navDist, '');
      return;
    }
    (this.els.doneBtn as HTMLButtonElement).disabled = false;
    if (this.lastSeq !== seq) {
      if (this.lastSeq !== null) {
        this.els.next.classList.remove('swap');
        void this.els.next.offsetWidth;
        this.els.next.classList.add('swap');
      }
      this.lastSeq = seq;
    }
    const s = a.stop(seq);
    const st = a.state.stops.get(seq)!;
    setText(this.els.seq, String(seq));
    setText(this.els.addr, s.address);
    const revisit = st.status === 'deferred' || st.status === 'blocked';
    const phaseText = revisit ? `RE-ENGAGE · ${st.status === 'blocked' ? 'WAS BLOCKED' : 'DEFERRED'}` : a.state.focus === seq ? 'OUT OF ORDER · YOUR CHOICE' : a.view.phase === 'at' ? 'ON TARGET · AT DRIVEWAY' : a.view.phase === 'approach' ? 'INBOUND' : a.view.phase === 'leaving' ? 'LEAVING — NOT DONE' : 'NEXT TARGET';
    setText(this.els.phase, phaseText);
    this.els.next.dataset.phase = a.view.phase;
    // Distance, only from a current, usable fix (the arrow is set by renderTape).
    const live = a.liveTrack;
    if (live && a.view.gpsUsable) {
      setText(this.els.navDist, metres(dist(live.position, s.target)));
      this.els.navArrow.style.opacity = '1';
    } else {
      const gs = a.gpsStatus(now);
      setText(this.els.navDist, gs === 'weak' && a.track ? `±${Math.round(a.track.accuracy)}m` : gs === 'stale' ? 'no GPS' : gs === 'denied' ? 'GPS off' : '');
      this.els.navArrow.style.opacity = '.25';
    }
    // Note: verbatim, always.
    const confirmed = a.state.drivewayConfirm.get(seq);
    const dw = s.driveways[0];
    const dwLine = dw && (dw.street !== s.street || confirmed) ? `Driveway on ${confirmed ?? titleCase(dw.street)}${dw.streetConfidence === 'ambiguous' && !confirmed ? ' (unconfirmed)' : ''}` : '';
    const driverNotes = a.state.driverNotes.get(seq) ?? [];
    const fi = s.issues.filter(isFieldIssue);
    const hasNote = !!(s.note || dwLine || driverNotes.length || fi.length);
    this.els.note.hidden = !hasNote;
    const noteKey = `${seq}|${s.note}|${dwLine}|${driverNotes.join('|')}|${fi.join('|')}`;
    if (hasNote && this.els.note.dataset.key !== noteKey) {
      this.els.note.dataset.key = noteKey;
      this.els.note.innerHTML = '';
      if (s.note) this.els.note.append(h('div', { class: 'note-text' }, h('span', { class: 'note-ico', html: ICON.warn }), s.note));
      if (dwLine) this.els.note.append(h('div', { class: 'note-sub' }, dwLine));
      for (const n of driverNotes) this.els.note.append(h('div', { class: 'note-sub mine' }, `Your note: ${n}`));
      if (fi.length) this.els.note.append(h('div', { class: 'note-sub data' }, `Map data: ${fi.join('; ')}`));
    }
    // City line for this street.
    const intel = s.approachRoadId !== null ? a.routeIntel(now).get(s.approachRoadId) : undefined;
    this.els.cityLine.hidden = !intel;
    if (intel) {
      const f = a.cityFreshness(now);
      const age = f === 'stale' && a.city.checkedAt ? ` · City data ${ago(a.city.checkedAt, now).replace(' ago', '')} old` : a.city.error ? ' · City feed not answering' : '';
      const html = `${ICON.city}<span>${escapeHtml(intelLine(intel, now) + age)}</span>`;
      if (this.els.cityLine.dataset.html !== html) {
        this.els.cityLine.dataset.html = html;
        this.els.cityLine.innerHTML = html;
      }
    }
    const up = a.upcoming(2).map((q) => `#${q} ${a.stop(q).address}`);
    setText(this.els.then, up.length ? `then ${up.join('  ·  ')}` : 'last driveway');
    // Street chip
    const chip = a.streetChip;
    this.els.street.className = `chip street ${chip ?? 'unknown'}`;
    setText(this.els.street, chip === 'plowed' ? 'STREET PLOWED' : chip === 'unplowed' ? 'STREET NOT PLOWED' : chip === 'unsure' ? 'STREET: NOT SURE' : 'STREET PLOWED?');
  }

  private promptGo(): void {
    const a = this.app;
    const p = a.prompt;
    a.prompt = null;
    if (!p) return a.emit();
    if (p.kind === 'leaving') void a.done();
    else void a.focus(p.seq);
  }

  private renderOverlays(now: number): void {
    const a = this.app;
    const t = a.toast;
    this.els.toast.className = `toast ${t ? 'show ' + t.tone : ''}`;
    if (t) setText(this.els.toast, t.text);
    const u = a.lastUndo;
    this.els.undo.classList.toggle('show', !!u && a.screen === 'drive');
    this.root.classList.toggle('undoing', !!u && a.screen === 'drive');
    if (u) {
      setText(this.els.undoText, `✓ ${u.label}`);
      this.els.undoTimer.style.transform = `scaleX(${Math.max(0, (u.until - now) / 7000)})`;
    }
    const p = a.prompt;
    this.els.prompt.classList.toggle('show', !!p);
    if (p) {
      const s = a.stop(p.seq);
      setText(this.els.promptText, p.kind === 'leaving' ? `Leaving #${s.seq} ${s.address}` : `#${s.seq} ${s.address} is on your return list`);
      setText(this.els.promptGo, p.kind === 'leaving' ? 'DONE' : 'RETRY NOW');
      setText(this.els.promptNo, p.kind === 'leaving' ? 'NOT YET' : 'LATER');
    }
    this.els.saveErr.hidden = !a.saveError && a.store?.durable !== false;
    setText(this.els.saveErr, a.saveError ?? (a.store && !a.store.durable ? 'STORAGE UNAVAILABLE — progress is NOT being saved. Leave private browsing.' : ''));
  }

  // ------------------------------------------------------------------ fx
  private playFx(e: FxEvent): void {
    const a = this.app;
    if (e.kind === 'done') {
      const r = this.els.doneBtn.getBoundingClientRect();
      const visible = a.screen === 'drive' && r.width > 0;
      const x = visible ? r.left + r.width / 2 : innerWidth / 2;
      const y = visible ? r.top + r.height / 2 : innerHeight * 0.6;
      const power = 0.8 + Math.min(1.2, e.combo * 0.08);
      this.fx.ring(x, y);
      this.fx.burst(x, y, { count: 30 + Math.min(60, e.combo * 4), power });
      this.fx.float(x, y - 44, `+${e.xp} XP`, e.mult > 1 ? '#ffb000' : '#3dff7a', 32);
      if (e.bonuses.length) this.fx.float(x, y - 8, e.bonuses.join('  '), '#ffd27a', 16);
      this.banner('TARGET CLEARED', `WPT ${e.seq}${e.combo > 1 ? ` · STREAK ×${e.combo}` : ''}`, 'hit');
      this.root.classList.remove('jolt');
      void this.root.offsetWidth;
      if (a.effects === 'full') this.root.classList.add('jolt');
      const bar = this.els.barFill.getBoundingClientRect();
      if (visible && bar.width > 0) this.fx.burst(bar.right, bar.top + bar.height / 2, { count: 10, colors: ['#3dff7a', '#eafff0'], power: 0.35 });
    } else if (e.kind === 'combo') {
      this.banner(`STREAK ×${e.combo}`, e.combo >= 10 ? 'UNSTOPPABLE' : 'ON A ROLL', 'combo');
    } else if (e.kind === 'level') {
      const r = rankFor(e.level);
      const promoted = rankFor(e.level - 1).index < r.index;
      if (promoted) this.fx.burst(innerWidth / 2, innerHeight * 0.4, { count: 80, power: 1.3, colors: ['#ffb000', '#ffd27a', '#eafff0'] });
      this.banner(promoted ? r.name.toUpperCase() : `LEVEL ${e.level}`, promoted ? 'PROMOTED' : 'LEVEL UP', 'level');
    } else if (e.kind === 'achievement') {
      const ach = achievement(e.id);
      this.banner(ach.title.toUpperCase(), `MEDAL · ${ach.detail}`, 'ach');
    } else if (e.kind === 'complete') {
      for (let i = 0; i < 4; i++) setTimeout(() => this.fx.burst(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.25 + Math.random() * 0.3), { count: 70, power: 1.5 }), i * 260);
      this.banner('MISSION ACCOMPLISHED', 'EVERY DRIVEWAY DONE', 'level');
    }
  }

  /**
   * Banners play one at a time over the map (never over the stop card), each
   * for about 1.6 s; at most three wait, so a burst of unlocks cannot keep
   * the screen busy for long.
   */
  private bannerQueue: { title: string; sub: string; kind: 'combo' | 'level' | 'ach' | 'hit' }[] = [];
  private bannerBusy = false;
  private banner(title: string, sub: string, kind: 'combo' | 'level' | 'ach' | 'hit'): void {
    if (this.app.effects === 'off') return;
    this.bannerQueue.push({ title, sub, kind });
    // A plain "target cleared" never waits behind, or delays, a bigger callout.
    if (kind === 'hit' && (this.bannerBusy || this.bannerQueue.length)) {
      this.bannerQueue.pop();
      return;
    }
    if (this.bannerQueue.length > 3) this.bannerQueue.splice(0, this.bannerQueue.length - 3);
    if (!this.bannerBusy) this.nextBanner();
  }
  private nextBanner(): void {
    const b = this.bannerQueue.shift();
    if (!b) {
      this.bannerBusy = false;
      return;
    }
    this.bannerBusy = true;
    const el = h('div', { class: `banner b-${b.kind}` }, h('small', {}, b.sub), h('b', {}, b.title));
    this.els.banners.replaceChildren(el);
    const ms = b.kind === 'hit' ? 900 : 1600;
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => {
      el.remove();
      this.nextBanner();
    }, ms + 350);
  }

  // ---------------------------------------------------------------- sheet
  private sheetSig = '';
  private renderSheet(force: boolean): void {
    const a = this.app;
    for (const b of this.els.tabs.querySelectorAll('button')) b.classList.toggle('on', (b as HTMLElement).dataset.tab === this.sheetTab);
    const live = this.sheetTab === 'night' ? `${Math.floor(Date.now() / 5000)}|${a.feed[0]?.id}` : String(Math.floor(Date.now() / 15000));
    const sig = `${this.sheetTab}|${a.state.events}|${a.city.checkedAt}|${a.plan?.computedAt}|${a.planBusy}|${live}|${this.routeFilter}`;
    if (!force && sig === this.sheetSig) return;
    this.sheetSig = sig;
    const body = this.els.sheetBody;
    const scroll = body.scrollTop;
    const keepFocus = document.activeElement === this.els.search;
    body.innerHTML = '';
    if (this.sheetTab === 'map') return;
    if (this.sheetTab === 'route') body.append(this.routeTab());
    if (this.sheetTab === 'intel') body.append(this.intelTab());
    if (this.sheetTab === 'plan') body.append(this.planTab());
    if (this.sheetTab === 'night') body.append(this.nightTab());
    if (this.sheetTab === 'system') body.append(this.systemTab());
    body.scrollTop = scroll;
    if (keepFocus) (this.els.search as HTMLInputElement).focus({ preventScroll: true });
  }

  private routeTab(): HTMLElement {
    const a = this.app;
    const wrap = h('div', { class: 'tab-route' });
    // Same input node every time: typing never loses focus.
    const search = this.els.search as HTMLInputElement;
    if (search.value !== this.routeFilter) search.value = this.routeFilter;
    wrap.append(search);
    const rv = a.revisit();
    const wr = a.windrows();
    const skipped = a.skipped();
    if (skipped.length) wrap.append(h('div', { class: 'callout warn' }, `Not done and behind you: ${skipped.map((s) => `#${s}`).join(', ')}`));
    if (rv.length) {
      wrap.append(h('h3', {}, `RETURN LIST · ${rv.length}`));
      for (const s of rv) wrap.append(this.stopRow(s));
    }
    if (wr.length) {
      wrap.append(h('h3', {}, `WINDROW WATCH · ${wr.length}`), h('p', { class: 'fine' }, 'Cleared before the City serviced the street. A plow may have left a ridge across the end. “Serviced” can also be salt — check before returning.'));
      for (const w of wr) wrap.append(this.stopRow(w.stop, `${w.level === 'likely' ? 'LIKELY' : 'POSSIBLE'} · City ${clock(w.servicedAt)} after your ${clock(w.doneAt)}`));
    }
    wrap.append(h('h3', {}, a.state.planLabel ? `ORDER · ${a.state.planLabel.toUpperCase()}` : "ORDER · TED'S ROUTE (ORIGINAL)"));
    const f = this.routeFilter.trim().toLowerCase();
    let shown = 0;
    for (const seq of a.state.order) {
      const s = a.stop(seq);
      if (f && !`${seq} ${s.address} ${s.note} ${s.raw}`.toLowerCase().includes(f)) continue;
      wrap.append(this.stopRow(seq));
      shown++;
    }
    if (f && !shown) wrap.append(h('p', { class: 'fine' }, `No stop matches “${this.routeFilter}”.`));
    return wrap;
  }

  private stopRow(seq: number, sub?: string): HTMLElement {
    const a = this.app;
    const s = a.stop(seq);
    const st = a.state.stops.get(seq)!;
    const isNext = nextStop(a.state) === seq;
    return h('button', { class: `row ${st.status} ${isNext ? 'next' : ''}`, onclick: () => this.showStop(seq) },
      h('span', { class: 'row-seq mono' }, String(seq)),
      h('span', { class: 'row-main' }, h('span', { class: 'row-addr' }, s.address), sub ? h('span', { class: 'row-sub' }, sub) : s.note ? h('span', { class: 'row-note' }, s.note) : null),
      h('span', { class: 'row-st' }, isNext ? 'NEXT' : st.status === 'done' ? clock(st.at) : st.status === 'pending' ? '' : st.status.toUpperCase()),
    );
  }

  private intelTab(): HTMLElement {
    const a = this.app;
    const now = Date.now();
    const op = a.operation(now);
    const wrap = h('div', { class: 'tab-intel' });
    const units = new Set(a.city.vehicles.filter((v) => now - v.t < 20 * 60_000).map((v) => v.vehicle)).size;
    wrap.append(
      h('div', { class: 'kpis' },
        kpi('CITY CREWS', op ? `active since ${clock(op.start)}` : 'none in last 3 h', op ? 'city' : ''),
        kpi('UNITS REPORTING', units ? `${units} in last 20 min` : 'none', units ? 'city' : ''),
        kpi('CITY FEED', a.city.checkedAt ? `checked ${ago(a.city.checkedAt, now)}` : 'not yet', a.cityFreshness(now) === 'live' ? 'ok' : 'warn'),
        kpi('RADAR AT YOU', a.radar ? `${describeRate(a.radar.cmPerHour)}${a.radar.cmPerHour > 0 ? ` · ${a.radar.cmPerHour.toFixed(1)} cm/h` : ''}` : a.radarError ? 'unavailable' : '…', a.radar && a.radar.cmPerHour > 0 ? 'snow' : ''),
      ),
    );
    if (a.city.error) wrap.append(h('div', { class: 'callout bad' }, `City feed: ${a.city.error}. Showing the last good snapshot${a.city.checkedAt ? ` from ${clock(a.city.checkedAt)}` : ''}.`));
    if (a.radar) wrap.append(h('p', { class: 'fine' }, `Radar scan ${clock(a.radar.scanAt)} (ECCC, 1 km, snow-rate product).${a.station?.airTempC != null ? ` ${a.station.station}: ${a.station.airTempC.toFixed(1)}°C at ${clock(a.station.observedAt)}.` : ''}`));
    wrap.append(h('div', { class: 'callout' }, h('b', {}, 'What “serviced” means. '), 'The City’s timestamp records the last time a street was plowed OR salted/sanded/brined — the feed does not say which. ASTRA shows it as “serviced” until you confirm the street with the STREET button at a stop.'));
    const intel = a.routeIntel(now);
    const rows = [...intel.values()]
      .map((i) => ({ i, name: a.segById.get(i.seg)?.name ?? `#${i.seg}`, cls: a.segById.get(i.seg)?.plowClass ?? '', stops: a.route.stops.filter((s) => s.approachRoadId === i.seg).length }))
      .sort((x, y) => x.name.localeCompare(y.name));
    const tbl = h('div', { class: 'streets' });
    for (const r of rows) {
      tbl.append(h('div', { class: `street-row ${r.i.state}` },
        h('div', { class: 'st-name' }, titleCase(r.name), h('small', {}, `${r.cls === 'R' ? 'residential' : r.cls === 'S' ? 'secondary' : r.cls === 'P' ? 'priority' : ''} · ${r.stops} stop${r.stops === 1 ? '' : 's'}`)),
        h('div', { class: 'st-state' }, stateLabel(r.i), h('small', {}, r.i.lastServiced ? `last ${clock(r.i.lastServiced)} · ${ago(r.i.lastServiced, now)}` : 'no record')),
      ));
    }
    wrap.append(h('h3', {}, `YOUR STREETS · ${rows.length} SEGMENTS`), tbl);
    const ops = a.city.history.length;
    wrap.append(h('h3', {}, 'LEARNING'), h('p', { class: 'fine' }, `${ops} City service records collected on this phone. Predictions of when a street will be serviced need 3+ recorded storms with residential plowing; until then ASTRA shows the City’s published policy as a low-confidence prior.`));
    return wrap;
  }

  private planTab(): HTMLElement {
    const a = this.app;
    const wrap = h('div', { class: 'tab-plan' });
    wrap.append(h('p', {}, "Ted's order is the default and is never changed without you. This compares it with a re-ordering of whole streets that weighs driving and the chance the City plows a street after you've cleared it."));
    wrap.append(h('button', { class: 'wide', disabled: a.planBusy, onclick: () => void a.computePlan() }, a.planBusy ? 'ANALYZING…' : 'ANALYZE REMAINING ROUTE'));
    const p = a.plan;
    if (p) {
      const dMin = p.base.totalMin - p.plan.totalMin;
      const dTravel = p.base.travelMetres - p.plan.travelMetres;
      const dRisk = p.base.penaltyMin - p.plan.penaltyMin;
      wrap.append(h('div', { class: 'compare' },
        h('div', { class: 'col' }, h('h4', {}, 'CURRENT ORDER'), h('div', { class: 'big mono' }, clock(p.base.finishMs)), h('div', {}, `${(p.base.travelMetres / 1000).toFixed(1)} km driving`), p.basis === 'historical' ? h('div', {}, `${p.base.penaltyMin.toFixed(0)} min expected rework`) : null),
        h('div', { class: 'col' }, h('h4', {}, 'STREET-BLOCK PLAN'), h('div', { class: 'big mono' }, clock(p.plan.finishMs)), h('div', {}, `${(p.plan.travelMetres / 1000).toFixed(1)} km driving`), p.basis === 'historical' ? h('div', {}, `${p.plan.penaltyMin.toFixed(0)} min expected rework`) : null),
      ));
      const basis =
        p.basis === 'none'
          ? 'No snow event confirmed (no City operation, or no snow on radar since it began), so there is no plow timing to plan around — only driving was compared.'
          : p.basis === 'prior'
            ? 'Plow timing comes only from City policy (no storms recorded yet): the plan defers unserviced residential streets, but no rework estimate is shown — it would be a guess. LOW confidence.'
            : 'Plow timing from storms recorded on this phone. Rework estimates are model figures, not measurements.';
      wrap.append(h('p', { class: 'fine' }, basis));
      if (p.moved === 0 || dMin < 2) {
        wrap.append(h('div', { class: 'callout ok' }, `Keep the current order. The best alternative saves ${Math.max(0, dMin).toFixed(1)} min (${Math.max(0, dTravel).toFixed(0)} m) — not worth changing.`));
      } else {
        wrap.append(h('div', { class: 'callout' }, p.basis === 'historical' ? `Saves about ${dMin.toFixed(0)} min (${(dTravel / 1000).toFixed(2)} km driving, ${dRisk.toFixed(0)} min less expected rework). ${p.moved} stops change position.` : `Defers streets the City has not serviced yet. ${p.moved} stops change position; driving ${dTravel >= 0 ? 'saves' : 'adds'} ${Math.abs(dTravel / 1000).toFixed(2)} km.`));
        const firstDiff = p.plan.order.slice(0, 12).map((s) => `#${s}`).join(' ');
        wrap.append(h('p', { class: 'fine mono' }, `Plan starts: ${firstDiff}…`));
        wrap.append(h('button', { class: 'wide go', onclick: () => void a.applyPlan(a.planOrder(p.plan.order), p.label) }, 'APPLY THIS PLAN'));
      }
    }
    if (a.state.planLabel) wrap.append(h('button', { class: 'wide', onclick: () => void a.applyPlan(null, 'original') }, "RETURN TO TED'S ORDER"));
    return wrap;
  }

  /** The scoreboard: progress ring, level, stats, pace, achievements, live feed. */
  private nightTab(): HTMLElement {
    const a = this.app;
    const now = Date.now();
    const st = a.state;
    const g = a.game;
    const total = a.original.length;
    const elapsed = st.startedAt ? ((st.endedAt ?? now) - st.startedAt) / 60_000 : 0;
    const perHour = elapsed > 5 ? st.doneCount / (elapsed / 60) : 0;
    const fc = a.forecast(now);
    const counts = { deferred: 0, blocked: 0 };
    for (const v of st.stops.values()) if (v.status === 'deferred' || v.status === 'blocked') counts[v.status]++;
    const pct = total ? st.doneCount / total : 0;
    const wr = a.windrows().length;

    const hero = h('div', { class: 'score-hero' },
      ring(pct, `${Math.round(pct * 100)}%`, `${st.doneCount}/${total}`),
      h('div', { class: 'score-main' },
        h('div', { class: 'score-lv' }, h('span', { class: 'ins', html: insignia(g.level, 40) }), h('div', {}, h('small', {}, `LEVEL ${g.level}`), h('b', {}, rankFor(g.level).name.toUpperCase()))),
        h('div', { class: 'score-xp mono' }, `${g.xp.toLocaleString('en-CA')} XP`),
        h('div', { class: 'xp small' }, h('div', { class: 'xp-fill', style: `width:${Math.min(100, (g.into / Math.max(1, g.span)) * 100)}%` })),
        h('div', { class: 'fine' }, `${(g.span - g.into).toLocaleString('en-CA')} XP to level ${g.level + 1}${rankFor(g.level).index < RANKS.length - 1 ? ` · next rank ${RANKS[rankFor(g.level).index + 1].name}` : ''}`),
        h('div', { class: 'fine' }, `Best streak ×${g.bestCombo} · ${g.unlocked.size}/${ACHIEVEMENTS.length} medals`),
      ),
    );

    const buckets = paceBuckets(st, now);
    const maxB = Math.max(1, ...buckets);
    const pace = h('div', { class: 'pace' },
      ...buckets.slice(-16).map((n, i, arr) => h('div', { class: `pb ${i === arr.length - 1 ? 'now' : ''}`, style: `--h:${(n / maxB) * 100}%`, title: `${n} driveways` }, h('i', {}), h('small', {}, String(n)))),
    );

    const badges = h('div', { class: 'badges' },
      ...ACHIEVEMENTS.map((b) => {
        const at = g.unlocked.get(b.id);
        return h('div', { class: `badge ${at ? 'on' : ''}`, title: b.detail }, h('span', { class: 'bi' }, at ? b.icon : '?'), h('b', {}, b.title), h('small', {}, at ? clock(at) : b.detail));
      }),
    );

    const feed = h('div', { class: 'feed' },
      ...(a.feed.length ? a.feed.slice(0, 40).map((f) => h('div', { class: `fd ${f.tone}` }, h('span', { class: 'fd-t mono' }, clock(f.t)), h('i', { class: 'mono' }, FEED_TAG[f.kind]), h('span', {}, f.text))) : [h('p', { class: 'fine' }, 'Comms log: City trucks, radar, GPS and your streaks show up here.')]),
    );

    return h('div', { class: 'tab-night' },
      hero,
      h('div', { class: 'kpis' },
        kpi('STARTED', st.startedAt ? clock(st.startedAt) : '—'),
        kpi('ELAPSED', duration(elapsed)),
        kpi('PACE', perHour ? `${perHour.toFixed(1)} / h` : '—', perHour ? 'ok' : ''),
        kpi('FINISH', fc ? `${clock(fc.finishMs)} (${clock(fc.earlyMs)}–${clock(fc.lateMs)})` : 'done'),
        kpi('TRACTOR KM', (a.odometer / 1000).toFixed(2)),
        kpi('STREAK', g.combo >= 2 ? `×${g.combo} live` : `best ×${g.bestCombo}`, g.combo >= 2 ? 'game' : ''),
        kpi('RETURN LIST', `${counts.deferred} later · ${counts.blocked} blocked`, counts.deferred + counts.blocked ? 'warn' : ''),
        kpi('WINDROW WATCH', String(wr), wr ? 'warn' : ''),
      ),
      h('h3', {}, 'DRIVEWAYS PER 30 MIN'),
      buckets.length ? pace : h('p', { class: 'fine' }, 'Starts when the shift starts.'),
      h('h3', {}, `MEDALS · ${g.unlocked.size}/${ACHIEVEMENTS.length}`),
      badges,
      h('h3', {}, 'COMMS LOG'),
      feed,
      h('button', { class: 'wide bad', onclick: () => { if (confirm('End this shift? Progress is kept in the history.')) void a.endShift(); } }, 'END SHIFT'),
    );
  }

  private systemTab(): HTMLElement {
    const a = this.app;
    const r = a.route;
    const verified = r.stops.filter((s) => s.verified).length;
    const withDw = r.stops.filter((s) => s.driveways.length).length;
    // Every setting re-renders the tab at once so its state is never stale.
    const set = (fn: () => void) => () => {
      fn();
      void a.savePrefs().then(() => this.render(true));
    };
    const toggle = (label: string, on: boolean, fn: () => void) => h('button', { class: `toggle ${on ? 'on' : ''}`, 'aria-pressed': String(on), onclick: set(fn) }, h('span', {}, label), h('b', {}, on ? 'ON' : 'OFF'));
    const dim = h('input', { type: 'range', min: '0.35', max: '1', step: '0.05', value: String(a.dim), 'aria-label': 'Screen dimmer', oninput: (e: Event) => { a.dim = Number((e.target as HTMLInputElement).value); void a.savePrefs(); } });
    const file = h('input', { type: 'file', accept: 'application/json', style: 'display:none', onchange: async (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) a.flash(await a.importBackup(f), 'ok', 6000); } }) as HTMLInputElement;
    const fxOpt = (m: 'full' | 'calm' | 'off', label: string) => h('button', { class: `seg ${a.effects === m ? 'on' : ''}`, 'aria-pressed': String(a.effects === m), onclick: set(() => (a.effects = m)) }, label);
    const gs = a.gpsStatus();
    return h('div', { class: 'tab-system' },
      h('h3', {}, 'COCKPIT'),
      h('div', { class: 'seg-row' }, h('span', {}, 'Effects'), h('div', { class: 'segs' }, fxOpt('full', 'FULL'), fxOpt('calm', 'CALM'), fxOpt('off', 'OFF'))),
      h('p', { class: 'fine' }, 'FULL: sparks, radar sweep, snowfall, callouts. CALM: small bursts only, saves battery. OFF: no animation.'),
      h('div', { class: 'seg-row' }, h('span', {}, 'Camera'), h('div', { class: 'segs' }, ...(['chase', 'top', 'tac'] as const).map((c) => h('button', { class: `seg ${a.cam === c ? 'on' : ''}`, 'aria-pressed': String(a.cam === c), onclick: set(() => (a.cam = c)) }, CAM_LABEL[c])))),
      h('p', { class: 'fine' }, 'CHASE: 3-D behind the tractor. TOP: flat, more around you. TAC: frames you and the next targets, north up. The camera button on the map cycles them.'),
      toggle('Voice', a.fb.voiceOn, () => (a.fb.voiceOn = !a.fb.voiceOn)),
      toggle('Sounds', a.fb.soundOn, () => (a.fb.soundOn = !a.fb.soundOn)),
      h('button', { class: 'wide', onclick: () => { a.fb.unlock(); a.fb.tone('coin'); a.fb.say('Voice check. You will hear the next driveway like this.', 3); } }, 'TEST VOICE & SOUND'),
      toggle('Night vision (red)', a.nightVision, () => (a.nightVision = !a.nightVision)),
      toggle('City imagery', a.imagery, () => (a.imagery = !a.imagery)),
      h('label', { class: 'dimmer' }, h('span', {}, 'Dimmer'), dim),
      h('h3', {}, 'GPS'),
      h('div', { class: 'kpis' },
        kpi('STATUS', { off: 'not started', denied: 'permission denied', searching: 'searching…', stale: `no fix for ${shortAge(a.lastFixAt, Date.now())}`, weak: 'weak signal', ok: 'locked' }[gs], gs === 'ok' ? 'ok' : gs === 'denied' ? 'bad' : 'warn'),
        kpi('ACCURACY', a.track ? `±${Math.round(a.track.accuracy)} m` : '—'),
      ),
      a.gpsError ? h('div', { class: `callout ${gs === 'denied' ? 'bad' : 'warn'}` }, a.gpsError) : null,
      h('button', { class: 'wide', onclick: () => { a.gpsPermission = a.gpsPermission === 'denied' ? 'unknown' : a.gpsPermission; a.restartGps(); a.flash('GPS restarted', 'ok'); this.render(true); } }, 'RESTART GPS'),
      h('h3', {}, 'ROUTE INTEGRITY'),
      h('div', { class: 'kpis' },
        kpi('SOURCE', `${r.source.subject} · ${r.source.from.split('@')[0]}`),
        kpi('STOPS', `${r.stops.length} of ${r.source.rows} rows`, r.stops.length === r.source.rows ? 'ok' : 'bad'),
        kpi('ADDRESS MATCH', `${r.stops.filter((s) => s.addressId).length}/${r.stops.length} City points`, 'ok'),
        kpi('DRIVEWAYS MAPPED', `${withDw}/${r.stops.length}`),
        kpi('CLEAN STOPS', `${verified}/${r.stops.length}`, verified === r.stops.length ? 'ok' : 'warn'),
        kpi('FILE CHECK', `sha256 ${a.routeSha.slice(0, 12)}… ✓`, 'ok'),
      ),
      h('h3', {}, 'DEVICE'),
      h('div', { class: 'kpis' },
        kpi('STORAGE', a.store.durable ? (a.persisted ? 'saved · protected' : 'saved · not protected') : 'NOT SAVING', a.store.durable ? (a.persisted ? 'ok' : 'warn') : 'bad'),
        kpi('SCREEN AWAKE', a.wakeLock ? 'held' : 'not held', a.wakeLock ? 'ok' : 'warn'),
        kpi('AUDIO', a.fb.isUnlocked ? a.fb.audioState : 'tap anywhere to arm', a.fb.audioState === 'running' ? 'ok' : 'warn'),
        kpi('VERSION', VERSION),
      ),
      h('button', { class: 'wide', onclick: async () => { const b = await a.exportBackup(); const u = URL.createObjectURL(b); const l = h('a', { href: u, download: `astra-backup-${new Date().toISOString().slice(0, 16).replace(':', '')}.json` }); l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); } }, 'EXPORT BACKUP'),
      h('button', { class: 'wide', onclick: () => file.click() }, 'RESTORE BACKUP / IMPORT CITY HISTORY…'),
      file,
      h('button', { class: 'wide bad', onclick: () => { if (confirm('Remove the route key from this phone? You will need the unlock link again.')) void a.forgetKey(); } }, 'FORGET ROUTE KEY'),
      h('p', { class: 'fine' }, `Data: ${Object.keys(r.datasets).join(', ')} — © City of Barrie (no warranty of accuracy or currency). Radar and observations © ECCC. Built ${r.builtAt.slice(0, 10)}.`),
    );
  }

  // ----------------------------------------------------------- stop modal
  private toggleMenu(): void {
    const a = this.app;
    a.fb.unlock();
    a.go(a.screen === 'drive' ? 'park' : 'drive');
  }

  private fitRoute(): void {
    this.mapApi?.overview(this.app.route.stops.map((s) => s.target), 20);
  }

  showStop(seq: number): void {
    this.openStop = seq;
    this.renderStopModal(seq);
  }

  private stopModalSig = '';
  private renderStopModal(seq: number): void {
    const a = this.app;
    const sig = `${seq}|${a.state.events}|${a.city.checkedAt}`;
    if (sig === this.stopModalSig && this.els.modal.classList.contains('show')) return;
    this.stopModalSig = sig;
    const s = a.stop(seq);
    const st = a.state.stops.get(seq)!;
    const close = () => {
      this.openStop = null;
      this.els.modal.className = 'modal';
      this.els.modal.innerHTML = '';
    };
    const intel = s.approachRoadId !== null ? a.routeIntel().get(s.approachRoadId) : undefined;
    const dw = s.driveways[0];
    const confirmed = a.state.drivewayConfirm.get(seq);
    const ln = a.learned.get(seq);
    const card = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', { class: 'seq mono' }, String(seq)), h('div', {}, h('div', { class: 'addr' }, s.address), h('div', { class: 'fine' }, `${st.status.toUpperCase()}${st.at ? ' · ' + clock(st.at) : ''}`)), h('button', { class: 'x', onclick: close, 'aria-label': 'Close' }, '×')),
      h('div', { class: 'raw' }, h('small', {}, "TED'S LINE (VERBATIM)"), h('div', { class: 'mono' }, s.raw)),
      s.note ? h('div', { class: 'note' }, h('div', { class: 'note-text' }, h('span', { class: 'note-ico', html: ICON.warn }), s.note)) : null,
      ...(a.state.driverNotes.get(seq) ?? []).map((n) => h('div', { class: 'note-sub mine' }, `Your note: ${n}`)),
      h('div', { class: 'facts' },
        fact('Driveway', dw ? `${confirmed ? titleCase(confirmed) + ' (you confirmed)' : titleCase(dw.street)}${dw.streetConfidence === 'ambiguous' && !confirmed ? ' — unconfirmed corner lot' : dw.streetConfidence === 'ortho-verified' ? ' — checked on 2023 imagery' : ''}` : 'not in City 2016 driveway map'),
        fact('City street', intel ? stateLabel(intel) : '—'),
        fact('Usual time here', ln && ln.n ? `${ln.median.toFixed(1)} min typical (${ln.n} visit${ln.n === 1 ? '' : 's'})` : `${(a.serviceMin(seq) / 1.046).toFixed(1)} min (estimate, no visits yet)`),
        s.issues.filter(isFieldIssue).length ? fact('Map data', s.issues.filter(isFieldIssue).join('; ')) : null,
      ),
      dw && dw.streetConfidence === 'ambiguous' && !confirmed
        ? h('div', { class: 'confirm' }, h('small', {}, 'WHICH STREET IS THE DRIVEWAY ON?'), ...[dw.street, ...dw.alternatives.map((x) => x.street)].map((name) => h('button', { onclick: () => void a.confirmDriveway(seq, name) }, titleCase(name))))
        : null,
      h('div', { class: 'card-actions' },
        st.status !== 'done' ? h('button', { class: 'go', onclick: () => { void a.focus(seq); close(); a.go('drive'); } }, 'WORK THIS NOW') : h('button', { onclick: () => void a.reopen(seq) }, 'REOPEN'),
        st.status === 'pending' ? h('button', { onclick: () => { void a.defer(seq); close(); } }, 'LATER') : null,
        st.status !== 'done' ? h('button', { class: 'bad', onclick: () => { void a.blocked(seq, 'vehicle'); close(); } }, 'BLOCKED') : null,
        h('button', { onclick: () => { const t = prompt(`Your note for #${seq} ${s.address} (Ted's note stays as is):`); if (t) void a.addNote(seq, t); } }, '+ NOTE'),
      ),
    );
    this.els.modal.innerHTML = '';
    this.els.modal.append(h('div', { class: 'scrim', onclick: close }), card);
    this.els.modal.className = 'modal show';
  }

  private cycleStreet(): void {
    const a = this.app;
    const order = [null, 'plowed', 'unplowed', 'unsure'] as const;
    const i = order.indexOf(a.streetChip as (typeof order)[number]);
    void a.setStreet(order[(i + 1) % order.length]);
  }

  private blockMenu(): void {
    const a = this.app;
    const seq = nextStop(a.state);
    if (seq === null) return;
    const close = () => {
      this.els.modal.className = 'modal';
      this.els.modal.innerHTML = '';
    };
    const pick = (r: 'vehicle' | 'obstacle' | 'other') => {
      close();
      void a.blocked(seq, r);
    };
    this.els.modal.innerHTML = '';
    this.els.modal.append(
      h('div', { class: 'scrim', onclick: close }),
      h('div', { class: 'card menu' },
        h('div', { class: 'fine' }, `#${seq} ${a.stop(seq).address} — why can't you clear it?`),
        h('button', { class: 'bad', onclick: () => pick('vehicle') }, 'CAR IN DRIVEWAY'),
        h('button', { class: 'bad', onclick: () => pick('obstacle') }, 'OBSTACLE / UNSAFE'),
        h('button', { onclick: () => pick('other') }, 'OTHER'),
        h('button', { onclick: close }, 'CANCEL'),
      ),
    );
    this.els.modal.className = 'modal show';
  }

  // -------------------------------------------------------------- screens
  private screenSig = '';
  private renderScreen(): void {
    const a = this.app;
    const sig = `${a.screen}|${a.unlockError}|${a.fatal}|${this.showLinkEntry}|${a.screen === 'preflight' ? Math.floor(Date.now() / 2000) + '|' + a.city.checkedAt + '|' + a.gpsStatus() + a.gpsPermission + '|' + a.fb.isUnlocked : ''}|${a.screen === 'debrief' ? a.state.events : ''}`;
    if (sig === this.screenSig) return;
    this.screenSig = sig;
    const el = this.els.screen;
    el.innerHTML = '';
    el.className = 'screen';
    if (a.screen === 'boot') {
      el.className = 'screen show boot';
      el.append(h('div', { class: 'boot-mark', html: ICON.logo }), h('div', { class: 'boot-t' }, 'ASTRA'), h('div', { class: 'fine' }, 'loading the route…'));
    } else if (a.screen === 'unlock') {
      el.className = 'screen show unlock';
      el.append(this.unlockScreen());
    } else if (a.screen === 'preflight') {
      el.className = 'screen show preflight';
      el.append(this.preflight());
    } else if (a.screen === 'debrief') {
      el.className = 'screen show debrief';
      el.append(this.debrief());
    } else if (a.screen === 'fatal') {
      el.className = 'screen show unlock';
      el.append(h('h1', {}, 'ASTRA could not start'), h('div', { class: 'callout bad' }, a.fatal ?? 'Unknown error'), h('button', { class: 'wide', onclick: () => location.reload() }, 'RELOAD'));
    }
  }

  private showLinkEntry = false;

  /** PIN pad (glove-sized), with the unlock link as a fallback. */
  private unlockScreen(): HTMLElement {
    const a = this.app;
    let pin = '';
    const dots = h('div', { class: 'pin-dots', 'aria-label': 'PIN entered' }, ...[0, 1, 2, 3].map(() => h('i', {})));
    const status = h('div', { class: 'pin-status', role: 'status', 'aria-live': 'polite' }, a.unlockError ?? '');
    if (a.unlockError) status.classList.add('bad');
    const paint = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
    const press = async (k: string) => {
      if (a.unlocking) return;
      a.fb.unlock();
      a.fb.haptic();
      if (k === 'del') pin = pin.slice(0, -1);
      else if (pin.length < 4) pin += k;
      paint();
      if (pin.length === 4) {
        status.textContent = 'Checking…';
        status.classList.remove('bad');
        dots.classList.add('busy');
        const ok = await a.unlockWithPin(pin);
        dots.classList.remove('busy');
        if (!ok) {
          pin = '';
          paint();
          status.textContent = a.unlockError ?? 'Wrong PIN';
          status.classList.add('bad');
          dots.classList.remove('shake');
          void dots.offsetWidth;
          dots.classList.add('shake');
        }
      }
    };
    const key = (k: string, label = k) => h('button', { class: `pin-key ${k === 'del' ? 'del' : ''}`, 'aria-label': k === 'del' ? 'Delete' : k, onclick: () => void press(k) }, label);
    const pad = h('div', { class: 'pin-pad' }, ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => key(k)), h('span', {}), key('0'), key('del', '⌫'));
    const wrap = h('div', { class: 'unlock-wrap' },
      h('div', { class: 'boot-mark small', html: ICON.logo }),
      h('h1', {}, 'ASTRA'),
      h('p', { class: 'fine' }, 'AUTHENTICATE · enter the route PIN'),
      dots,
      status,
      pad,
    );
    if (this.showLinkEntry) {
      const input = h('input', { class: 'key', placeholder: 'Paste the unlock link or key', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement;
      wrap.append(input, h('button', { class: 'wide', onclick: () => {
        const v = input.value.trim();
        const m = v.match(/[#&]k=([A-Za-z0-9_-]{43})/) ?? v.match(/^([A-Za-z0-9_-]{43})$/);
        void a.openRoute(m ? m[1] : v, true);
      } }, 'OPEN WITH LINK'));
    } else {
      wrap.append(h('button', { class: 'wide ghost', onclick: () => { this.showLinkEntry = true; this.render(); } }, 'USE UNLOCK LINK INSTEAD'));
    }
    // Hardware keyboard / testing: digits and backspace.
    wrap.tabIndex = -1;
    wrap.addEventListener('keydown', (e) => {
      if (/^\d$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') void press('del');
    });
    return wrap;
  }

  private preflight(): HTMLElement {
    const a = this.app;
    const now = Date.now();
    const r = a.route;
    const gs = a.gpsStatus(now);
    const checks: [string, string, 'ok' | 'warn' | 'bad' | 'wait'][] = [
      ['Route', `${r.stops.length}/${r.source.rows} stops · integrity verified`, r.stops.length === r.source.rows ? 'ok' : 'bad'],
      ['Customer notes', `${r.stops.filter((s) => s.note).length} notes, verbatim`, 'ok'],
      ['Map data', `${r.stops.filter((s) => s.driveways.length).length} driveways mapped · ${r.stops.filter((s) => !s.verified).length} flagged`, 'ok'],
      ['Storage', a.store.durable ? (a.persisted ? 'saving · protected from eviction' : 'saving') : 'NOT SAVING (private mode?)', a.store.durable ? 'ok' : 'bad'],
      ['GPS', gs === 'ok' ? `locked ±${Math.round(a.track!.accuracy)} m` : gs === 'weak' ? `weak ±${Math.round(a.track!.accuracy)} m` : gs === 'denied' ? 'permission denied — Settings › Privacy › Location' : gs === 'searching' || gs === 'stale' ? 'searching for satellites…' : 'tap ENABLE GPS', gs === 'ok' ? 'ok' : gs === 'denied' ? 'bad' : gs === 'weak' ? 'warn' : 'wait'],
      ['City feed', a.city.checkedAt ? `${a.city.serviced?.size ?? 0} streets with service times · ${ago(a.city.checkedAt, now)}` : a.city.error ?? 'connecting…', a.city.checkedAt ? (a.cityFreshness(now) === 'live' ? 'ok' : 'warn') : a.city.error ? 'warn' : 'wait'],
      ['Radar', a.radar ? `${describeRate(a.radar.cmPerHour)} · scan ${clock(a.radar.scanAt)}` : a.radarError ? 'unavailable' : 'connecting…', a.radar ? 'ok' : a.radarError ? 'warn' : 'wait'],
      ['Voice & sound', a.fb.isUnlocked ? 'ready' : 'arms on first tap', a.fb.isUnlocked ? 'ok' : 'wait'],
    ];
    const resuming = a.shiftActive;
    const op = a.operation(now);
    const ready = checks.filter((c) => c[2] === 'ok').length;
    return h('div', { class: 'pf' },
      h('div', { class: 'pf-head' }, h('div', { class: 'boot-mark small', html: ICON.logo }), h('div', {}, h('div', { class: 'pf-t' }, 'PRE-FLIGHT CHECK'), h('div', { class: 'fine' }, `${r.title} · ${clock(now)} · ${ready}/${checks.length} SYSTEMS GO`))),
      h('ul', { class: 'checks' }, ...checks.map(([k, v, s], i) => h('li', { class: s, style: `--i:${i}` }, h('i', {}), h('b', {}, k), h('span', {}, v)))),
      h('div', { class: op ? 'callout city' : 'callout' }, crewsSentence(op, a.snowEvidence(now))),
      gs === 'off' || gs === 'denied' ? h('button', { class: 'wide', onclick: () => { a.fb.unlock(); a.gpsPermission = a.gpsPermission === 'denied' ? 'unknown' : a.gpsPermission; a.restartGps(); } }, gs === 'denied' ? 'TRY GPS AGAIN' : 'ENABLE GPS') : null,
      h('button', { class: 'wide go big', onclick: () => void (resuming ? a.resumeShift() : a.beginShift()) }, resuming ? `RESUME SHIFT · ${a.state.doneCount}/${a.original.length}` : 'BEGIN SHIFT'),
      h('button', { class: 'wide ghost', onclick: () => { a.fb.unlock(); a.go('park'); } }, 'LOOK AT THE ROUTE FIRST'),
    );
  }

  private debrief(): HTMLElement {
    const a = this.app;
    const st = a.state;
    const g = a.game;
    const elapsed = st.startedAt && st.endedAt ? (st.endedAt - st.startedAt) / 60_000 : 0;
    const total = a.original.length;
    return h('div', { class: 'pf debrief-wrap' },
      h('div', { class: 'pf-head' }, h('div', { class: 'boot-mark small', html: ICON.logo }), h('div', {}, h('div', { class: 'pf-t' }, 'MISSION DEBRIEF'), h('div', { class: 'fine' }, `${clock(st.startedAt)} → ${clock(st.endedAt)}`))),
      h('div', { class: 'score-hero' },
        ring(total ? st.doneCount / total : 0, `${st.doneCount}`, `of ${total}`),
        h('div', { class: 'score-main' },
          h('div', { class: 'score-lv' }, h('span', { class: 'ins', html: insignia(g.level, 40) }), h('div', {}, h('small', {}, `LEVEL ${g.level}`), h('b', {}, rankFor(g.level).name.toUpperCase()))),
          h('div', { class: 'score-xp mono' }, `${g.xp.toLocaleString('en-CA')} XP`),
          h('div', { class: 'fine' }, `Best streak ×${g.bestCombo}`),
        ),
      ),
      h('div', { class: 'kpis' },
        kpi('DRIVEWAYS', `${st.doneCount} / ${total}`, 'ok'),
        kpi('TIME', duration(elapsed)),
        kpi('PACE', elapsed ? `${(st.doneCount / (elapsed / 60)).toFixed(1)} / h` : '—'),
        kpi('TRACTOR KM', (a.odometer / 1000).toFixed(2)),
        kpi('RETURN LIST LEFT', String(a.revisit().length), a.revisit().length ? 'warn' : 'ok'),
        kpi('WINDROW WATCH', String(a.windrows().length), a.windrows().length ? 'warn' : 'ok'),
      ),
      h('h3', { class: 'pf-h3' }, `MEDALS EARNED · ${g.unlocked.size}`),
      h('div', { class: 'badges' }, ...[...g.unlocked.keys()].map((id) => {
        const b = achievement(id);
        return h('div', { class: 'badge on' }, h('span', { class: 'bi' }, b.icon), h('b', {}, b.title), h('small', {}, b.detail));
      })),
      h('p', { class: 'fine' }, 'Tonight’s timings now feed the finish-time model for the next storm.'),
      h('button', { class: 'wide go big', onclick: () => void a.newShiftFromDebrief() }, 'DONE'),
    );
  }
}

// ----------------------------------------------------------------- helpers
function shortAge(t: number, now: number): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m` : `${Math.round(m / 60)}h`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** SVG progress ring with a gradient stroke. */
function ring(frac: number, big: string, small: string): HTMLElement {
  const f = Math.max(0, Math.min(1, frac));
  return h('div', {
    class: 'ring',
    html: `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22e4ff"/><stop offset=".55" stop-color="#ff3dc8"/><stop offset="1" stop-color="#ffe14d"/></linearGradient></defs><circle cx="60" cy="60" r="50" class="rt"/><circle cx="60" cy="60" r="50" class="rf" pathLength="100" stroke-dasharray="${(f * 100).toFixed(2)} 100"/></svg><div class="rl"><b>${escapeHtml(big)}</b><small>${escapeHtml(small)}</small></div>`,
  });
}

function crewsSentence(op: { start: number } | null, snow: 'snow' | 'no-snow' | 'unknown'): string {
  if (!op) return 'No City plow or salt trucks have serviced any street in the last 3 hours.';
  const base = `City crews active since ${clock(op.start)} (plow or salt — the feed does not say which).`;
  if (snow === 'no-snow') return `${base} No snow on radar since then: most likely salting or brine.`;
  if (snow === 'snow') return `${base} Radar has shown snow: plowing is possible.`;
  return base;
}

function kpi(label: string, value: string, tone = ''): HTMLElement {
  return h('div', { class: `kpi ${tone}` }, h('small', {}, label), h('b', {}, value));
}
function fact(label: string, value: string): HTMLElement {
  return h('div', { class: 'fact' }, h('small', {}, label.toUpperCase()), h('span', {}, value));
}
export function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}
function isFieldIssue(i: string): boolean {
  return !i.startsWith('street suffix');
}
function stateLabel(i: SegmentIntel): string {
  switch (i.state) {
    case 'plowed-confirmed':
      return 'PLOWED (you saw it)';
    case 'serviced-unconfirmed':
      return `SERVICED ${clock(i.servicedThisOp)} · plow or salt?`;
    case 'not-serviced':
      return i.observed?.state === 'unplowed' ? 'NOT PLOWED (you saw it)' : 'not serviced since City crews started';
    default:
      return 'no operation';
  }
}
function intelLine(i: SegmentIntel, now: number): string {
  const base = stateLabel(i);
  if (i.state === 'not-serviced' && i.expected) return `${base} · City usually ${clock(i.expected.p50)} (${clock(i.expected.p10)}–${clock(i.expected.p90)}, ${i.expected.samples} storms)`;
  if (i.state === 'unknown' && i.lastServiced) return `no City operation · last serviced ${ago(i.lastServiced, now)}`;
  return base;
}

