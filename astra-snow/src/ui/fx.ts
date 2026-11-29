// Visual effects: particle bursts, floating XP text, and ambient snowfall
// whose density follows the real radar snow rate.
//
// Rules: effects never take input (pointer-events: none), never cover a
// control for longer than about a second, and cost nothing when idle — the
// animation loop runs only while something is moving and the page is visible.
// 'calm' keeps small bursts and drops the snowfall; 'off' draws nothing.

export type FxMode = 'full' | 'calm' | 'off';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  shape: 'spark' | 'dot' | 'square';
  spin: number;
  angle: number;
}
interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
}
interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
}

/** Spark colours: HUD green, amber, white-hot. */
export const SPARKS = ['#3dff7a', '#3dff7a', '#ffb000', '#ffd27a', '#eafff0'];

interface Ring {
  x: number;
  y: number;
  life: number;
  max: number;
  color: string;
}

export class Fx {
  mode: FxMode = 'full';
  private ctx: CanvasRenderingContext2D;
  private parts: Particle[] = [];
  private floats: Floater[] = [];
  private rings: Ring[] = [];
  private flakes: Flake[] = [];
  private snowRate = 0;
  private snowCtx: CanvasRenderingContext2D | null = null;
  private raf: number | null = null;
  private last = 0;
  private dpr = 1;
  private canvas: HTMLCanvasElement;
  private snowCanvas: HTMLCanvasElement | null;

  constructor(canvas: HTMLCanvasElement, snowCanvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
    this.snowCanvas = snowCanvas;
    this.ctx = canvas.getContext('2d')!;
    this.snowCtx = snowCanvas?.getContext('2d') ?? null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? this.kick() : this.halt()));
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [this.canvas, this.snowCanvas]) {
      if (!c) continue;
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.round(r.width * this.dpr));
      c.height = Math.max(1, Math.round(r.height * this.dpr));
    }
    this.flakes = [];
    this.kick();
  }

  setMode(m: FxMode): void {
    if (m === this.mode) return;
    this.mode = m;
    if (m !== 'full') this.clearSnow();
    if (m === 'off') {
      this.parts = [];
      this.floats = [];
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.kick();
  }

  /** Radar snow rate in cm/h (0 = none). A light dusting always falls in 'full'. */
  setSnow(cmPerHour: number): void {
    this.snowRate = Math.max(0, cmPerHour);
    this.kick();
  }

  private get reduced(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  burst(x: number, y: number, opts: { count?: number; colors?: string[]; power?: number } = {}): void {
    if (this.mode === 'off' || this.reduced) return;
    const n = Math.round((opts.count ?? 46) * (this.mode === 'calm' ? 0.35 : 1));
    const colors = opts.colors ?? SPARKS;
    const power = (opts.power ?? 1) * (this.mode === 'calm' ? 0.7 : 1);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (220 + Math.random() * 520) * power;
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 260 * power,
        life: 0,
        max: 0.7 + Math.random() * 0.6,
        size: 3 + Math.random() * 5,
        color: colors[(Math.random() * colors.length) | 0],
        shape: Math.random() < 0.7 ? 'spark' : Math.random() < 0.5 ? 'square' : 'dot',
        spin: (Math.random() - 0.5) * 14,
        angle: Math.random() * Math.PI,
      });
    }
    this.kick();
  }

  /** Expanding target-hit ring. */
  ring(x: number, y: number, color = '#3dff7a'): void {
    if (this.mode === 'off' || this.reduced) return;
    this.rings.push({ x, y, life: 0, max: 0.55, color });
    this.kick();
  }

  float(x: number, y: number, text: string, color = '#3dff7a', size = 30): void {
    if (this.mode === 'off') return;
    this.floats.push({ x, y, text, color, size, life: 0, max: this.reduced ? 0.9 : 1.15 });
    this.kick();
  }

  private clearSnow(): void {
    this.flakes = [];
    if (this.snowCtx && this.snowCanvas) this.snowCtx.clearRect(0, 0, this.snowCanvas.width, this.snowCanvas.height);
  }

  private get snowing(): boolean {
    return this.mode === 'full' && !this.reduced && !!this.snowCtx;
  }

  private kick(): void {
    if (this.raf !== null || document.visibilityState === 'hidden') return;
    if (!this.parts.length && !this.floats.length && !this.rings.length && !this.snowing) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private halt(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  private frame(t: number): void {
    this.raf = null;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.drawBursts(dt);
    if (this.snowing) this.drawSnow(dt, t);
    if (this.parts.length || this.floats.length || this.rings.length || this.snowing) this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  private drawBursts(dt: number): void {
    const c = this.ctx;
    const d = this.dpr;
    if (!this.parts.length && !this.floats.length && !this.rings.length) return;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.rings = this.rings.filter((r) => (r.life += dt) < r.max);
    for (const r of this.rings) {
      const k = r.life / r.max;
      c.globalAlpha = 1 - k;
      c.strokeStyle = r.color;
      c.lineWidth = (4 - 3 * k) * d;
      c.beginPath();
      c.arc(r.x * d, r.y * d, (24 + k * 120) * d, 0, Math.PI * 2);
      c.stroke();
      // corner brackets, like a lock-on box closing
      const q = (70 - k * 40) * d;
      c.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        c.moveTo(r.x * d + sx * q, r.y * d + sy * (q - 14 * d));
        c.lineTo(r.x * d + sx * q, r.y * d + sy * q);
        c.lineTo(r.x * d + sx * (q - 14 * d), r.y * d + sy * q);
      }
      c.stroke();
    }
    this.parts = this.parts.filter((p) => (p.life += dt) < p.max);
    for (const p of this.parts) {
      p.vy += 980 * dt;
      p.vx *= 1 - 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      const k = 1 - p.life / p.max;
      c.globalAlpha = Math.min(1, k * 1.6);
      c.fillStyle = p.color;
      c.save();
      c.translate(p.x * d, p.y * d);
      c.rotate(p.angle);
      const s = p.size * d;
      if (p.shape === 'square') c.fillRect(-s / 2, -s / 4, s, s / 2);
      else if (p.shape === 'spark') {
        // a streak along the direction of travel
        c.rotate(Math.atan2(p.vy, p.vx) - p.angle);
        c.fillRect(-s * 2.2, -d * 0.9, s * 2.2, d * 1.8);
      } else {
        c.beginPath();
        c.arc(0, 0, s / 2, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    this.floats = this.floats.filter((f) => (f.life += dt) < f.max);
    for (const f of this.floats) {
      const k = f.life / f.max;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : 1.15 - Math.min(0.15, (k - 0.15) * 0.4);
      c.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      c.font = `800 ${Math.round(f.size * pop * d)}px ui-monospace, 'SF Mono', Menlo, monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const y = (f.y - k * 90) * d;
      c.lineWidth = 6 * d;
      c.strokeStyle = 'rgba(2, 8, 5, 0.92)';
      c.strokeText(f.text, f.x * d, y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x * d, y);
    }
    c.globalAlpha = 1;
    if (!this.parts.length && !this.floats.length && !this.rings.length) c.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private drawSnow(dt: number, t: number): void {
    const c = this.snowCtx!;
    const cv = this.snowCanvas!;
    const w = cv.width;
    const h = cv.height;
    // A light dusting always; real snow on radar thickens it, up to a blizzard.
    const want = Math.round(Math.min(260, 28 + this.snowRate * 70) * ((w * h) / (this.dpr * this.dpr) / 350_000));
    while (this.flakes.length < want) this.flakes.push(this.flake(w, h, this.flakes.length < want * 0.6));
    if (this.flakes.length > want) this.flakes.length = want;
    const wind = 18 + this.snowRate * 14;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    for (const f of this.flakes) {
      f.y += f.vy * dt * this.dpr;
      f.x += (wind + Math.sin(t / 900 + f.phase) * f.drift) * dt * this.dpr;
      if (f.y > h + 6) Object.assign(f, this.flake(w, h, false));
      if (f.x > w + 6) f.x = -6;
      c.globalAlpha = 0.35 + f.r / 6;
      c.beginPath();
      c.arc(f.x, f.y, f.r * this.dpr, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  private flake(w: number, h: number, anywhere: boolean): Flake {
    const r = 0.6 + Math.random() * 2.2;
    return { x: Math.random() * w, y: anywhere ? Math.random() * h : -6, r, vy: 22 + r * 18 + this.snowRate * 8, drift: 10 + Math.random() * 25, phase: Math.random() * 6.28 };
  }
}
