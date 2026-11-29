// Radar scope: a heading-up plan view of what is around the tractor —
// targets ahead, the next one highlighted, City trucks as friendly contacts.
//
// Drawn on a small canvas. The sweep animates only in effects 'full' and only
// while visible; otherwise the scope is redrawn on the app's 1-second tick.

import { toXY, type LngLat } from '../core/geo.ts';

export interface Blip {
  pos: LngLat;
  kind: 'next' | 'pending' | 'done' | 'return' | 'city';
}

export interface ScopeFrame {
  /** null without a current fix: the scope shows NO FIX */
  center: LngLat | null;
  heading: number | null;
  blips: Blip[];
  rangeM: number;
}

const GREEN = '#3dff7a';
const AMBER = '#ffb000';
const CYAN = '#3fd0ff';

export class Scope {
  private ctx: CanvasRenderingContext2D;
  private frame: ScopeFrame = { center: null, heading: null, blips: [], rangeM: 300 };
  private raf: number | null = null;
  private animate = false;
  private sweep = 0;
  private last = 0;
  private dpr = 1;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    document.addEventListener('visibilitychange', () => this.loop());
  }

  set(frame: ScopeFrame, animate: boolean): void {
    this.frame = frame;
    const want = animate && !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if (want !== this.animate) {
      this.animate = want;
      this.loop();
    }
    if (!this.animate) this.draw();
  }

  private loop(): void {
    const run = this.animate && document.visibilityState === 'visible' && this.canvas.isConnected && this.canvas.getClientRects().length > 0;
    if (!run) {
      if (this.raf !== null) cancelAnimationFrame(this.raf);
      this.raf = null;
      return;
    }
    if (this.raf !== null) return;
    const step = (t: number) => {
      this.raf = null;
      if (!this.animate || document.visibilityState !== 'visible') return;
      // ~30 fps is plenty for a sweep and halves the cost.
      if (t - this.last >= 32) {
        this.sweep = (this.sweep + ((t - this.last) / 1000) * 150) % 360;
        this.last = t;
        this.draw();
      }
      this.raf = requestAnimationFrame(step);
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(step);
  }

  private draw(): void {
    const c = this.canvas;
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(r.width * this.dpr);
    if (c.width !== W || c.height !== W) c.width = c.height = W;
    const g = this.ctx;
    const R = W / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    g.translate(R, R);
    // Face
    g.fillStyle = 'rgba(4, 12, 8, 0.82)';
    g.beginPath();
    g.arc(0, 0, R - 1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(61, 255, 122, 0.45)';
    g.lineWidth = 1.5 * this.dpr;
    g.stroke();
    g.strokeStyle = 'rgba(61, 255, 122, 0.18)';
    g.lineWidth = 1 * this.dpr;
    for (const f of [1 / 3, 2 / 3]) {
      g.beginPath();
      g.arc(0, 0, (R - 2) * f, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-R, 0);
    g.lineTo(R, 0);
    g.moveTo(0, -R);
    g.lineTo(0, R);
    g.stroke();

    const { center, heading, blips, rangeM } = this.frame;
    if (!center) {
      g.fillStyle = AMBER;
      g.font = `700 ${11 * this.dpr}px ui-monospace, Menlo, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('NO FIX', 0, 0);
      return;
    }
    // Sweep
    if (this.animate) {
      const a = ((this.sweep - 90) * Math.PI) / 180;
      const grad = g.createConicGradient ? g.createConicGradient(a - 0.9, 0, 0) : null;
      if (grad) {
        grad.addColorStop(0, 'rgba(61,255,122,0)');
        grad.addColorStop(0.14, 'rgba(61,255,122,0.28)');
        grad.addColorStop(0.145, 'rgba(61,255,122,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, R - 2, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(61,255,122,0.7)';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2));
      g.stroke();
    }
    // Blips, heading-up
    const [cx, cy] = toXY(center);
    const rot = ((heading ?? 0) * Math.PI) / 180;
    const k = (R - 6) / rangeM;
    const order = { done: 0, pending: 1, return: 2, city: 3, next: 4 } as const;
    for (const b of [...blips].sort((x, y) => order[x.kind] - order[y.kind])) {
      const [bx, by] = toXY(b.pos);
      const dx = bx - cx;
      const dy = by - cy;
      // rotate so the heading points up
      const x = (dx * Math.cos(rot) - dy * Math.sin(rot)) * k;
      const y = -(dx * Math.sin(rot) + dy * Math.cos(rot)) * k;
      let px = x;
      let py = y;
      const d = Math.hypot(x, y);
      const edge = d > R - 6;
      if (edge) {
        if (b.kind !== 'next' && b.kind !== 'city') continue;
        px = (x / d) * (R - 6);
        py = (y / d) * (R - 6);
      }
      const s = this.dpr;
      if (b.kind === 'city') {
        g.fillStyle = CYAN;
        g.beginPath();
        g.moveTo(px, py - 5 * s);
        g.lineTo(px + 4.5 * s, py + 4 * s);
        g.lineTo(px - 4.5 * s, py + 4 * s);
        g.closePath();
        g.fill();
      } else if (b.kind === 'next') {
        g.strokeStyle = GREEN;
        g.lineWidth = 2 * s;
        const q = 6 * s;
        g.strokeRect(px - q, py - q, q * 2, q * 2);
        g.fillStyle = GREEN;
        g.beginPath();
        g.arc(px, py, 2.2 * s, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = b.kind === 'done' ? 'rgba(120,150,135,0.55)' : b.kind === 'return' ? AMBER : GREEN;
        g.beginPath();
        g.arc(px, py, (b.kind === 'done' ? 1.8 : 2.6) * s, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Own ship
    g.fillStyle = '#eafff0';
    g.beginPath();
    g.moveTo(0, -6 * this.dpr);
    g.lineTo(4 * this.dpr, 5 * this.dpr);
    g.lineTo(0, 3 * this.dpr);
    g.lineTo(-4 * this.dpr, 5 * this.dpr);
    g.closePath();
    g.fill();
  }
}
