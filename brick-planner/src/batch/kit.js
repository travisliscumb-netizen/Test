// The design kit for batch models. A model's build() makes modules on a
// context; each module is a Shape whose roles are colour families (see
// families.js). Helpers here draw in a module's local studs: x across, y
// front to back (y = 0 is the front the camera starts on), z in bricks.
//
// Openings (doors, windows, gates) are carved from ordinary bricks: no
// frames, no arches. The brick over an opening is pinned: the tiler must lay
// one brick there that rests on both sides, and QA checks that it does.

import { Shape } from '../geometry.js';
import { BRICK_BY_ID } from '../bricks.js';

const exists = (a, b) => !!BRICK_BY_ID[`${Math.min(a, b)}x${Math.max(a, b)}`];

// A Shape only holds cells at x, y >= 0, so a module's shape is drawn
// OFF studs in from its own origin: designs may use negative local
// coordinates (an awning or keyboard sticking out in front), and the plan
// takes OFF back off when it places the module.
export const OFF = 16;

export class Mod {
  constructor(ctx, id, name, kind, at, W, D) {
    Object.assign(this, { ctx, id, name, kind, at });
    this.off = OFF;
    this.shape = new Shape(W + 2 * OFF, D + 2 * OFF);
    this.pins = [];
    this.note = '';
  }
  #in(x, y) {
    if (x < -OFF || y < -OFF || x >= this.shape.width - OFF || y >= this.shape.depth - OFF) throw new Error(`${this.ctx.id}/${this.id}: cell (${x},${y}) is outside the module's drawing area`);
  }
  cell(x, y, z, f) { this.#in(x, y); this.shape.add(x + OFF, y + OFF, z, f); return this; }
  box(x, y, z, w, d, h, f) {
    this.#in(x, y); this.#in(x + w - 1, y + d - 1);
    for (let k = 0; k < h; k++) this.shape.rect(x + OFF, y + OFF, w, d, z + k, f);
    return this;
  }
  /** Hollow walls t studs thick, h bricks tall. */
  walls(x, y, z, w, d, h, t, f) {
    this.#in(x, y); this.#in(x + w - 1, y + d - 1);
    for (let k = 0; k < h; k++) this.shape.ring(x + OFF, y + OFF, w, d, t, z + k, f);
    return this;
  }
  clear(x, y, z, w, d, h) {
    for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.shape.remove(x + i + OFF, y + j + OFF, z + k);
    return this;
  }
  /** Recolour cells that are filled. */
  paint(x, y, z, w, d, h, f) {
    for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.shape.paint(x + i + OFF, y + j + OFF, z + k, f);
    return this;
  }
  has(x, y, z) { return this.shape.has(x + OFF, y + OFF, z); }

  /**
   * An opening in a wall, w studs wide and h bricks high from layer z, through
   * a wall t studs thick. axis 'x': the wall runs along x (front or back
   * wall); 'y': along y (side wall). The bricks over it are pinned as one
   * span per wall row, from one stud before the opening to one after
   * (lintel colour `lf`, default the wall's). top: 'open' for a gap open to
   * the sky (nothing over it).
   */
  opening(type, id, x, y, z, w, h, axis, t, { lf = null, top = 'lintel', label = '' } = {}) {
    if (axis === 'x') this.clear(x, y, z, w, t, h); else this.clear(x, y, z, t, w, h);
    if (top !== 'open') {
      const zl = z + h, L = w + 2;
      const cells = axis === 'x' ? [x - 1, y, L, t] : [x, y - 1, t, L];
      const [cx, cy, cw, cd] = cells;
      for (let j = 0; j < cd; j++) for (let i = 0; i < cw; i++) {
        if (!this.has(cx + i, cy + j, zl)) throw new Error(`${this.ctx.id}/${id}: no wall over the opening at (${cx + i},${cy + j},${zl})`);
        if (lf) this.paint(cx + i, cy + j, zl, 1, 1, 1, lf);
      }
      const add = (p0) => {
        const p = { ...p0, x: p0.x + OFF, y: p0.y + OFF };
        for (const q of this.pins) {
          if (q.z === p.z && p.x < q.x + q.dx && q.x < p.x + p.dx && p.y < q.y + q.dy && q.y < p.y + p.dy) {
            throw new Error(`${this.ctx.id}/${id}: its span crosses another opening's span at layer ${zl}`);
          }
        }
        this.pins.push(p);
      };
      if (exists(t, L)) add({ x: cx, y: cy, z: zl, dx: cw, dy: cd });
      else if (exists(1, L)) {
        for (let r = 0; r < t; r++) add(axis === 'x' ? { x: cx, y: cy + r, z: zl, dx: L, dy: 1 } : { x: cx + r, y: cy, z: zl, dx: 1, dy: L });
      } else throw new Error(`${this.ctx.id}/${id}: no brick ${t}×${L} or 1×${L} for the span`);
    }
    const [ox, oy, oz] = this.at;
    this.ctx.features.push({ type, id, module: this.id, x: x + ox, y: y + oy, z: z + oz, w, h, axis, t, top, label });
    return this;
  }
  door(id, x, y, z, w, h, axis, t, o = {}) { return this.opening('door', id, x, y, z, w, h, axis, t, o); }
  window(id, x, y, z, w, h, axis, t, o = {}) { return this.opening('window', id, x, y, z, w, h, axis, t, o); }

  /** A room the QA keeps clear (furniture space), entered through door `door`. */
  room(id, x, y, z, w, d, h, door, label = '') {
    const [ox, oy, oz] = this.at;
    this.ctx.features.push({ type: 'room', id, x: x + ox, y: y + oy, z: z + oz, w, d, h, door, label });
    return this;
  }
  /** A walkway: a floor at z-1 with h bricks of headroom. */
  walk(id, x, y, z, w, d, h, label = '') {
    const [ox, oy, oz] = this.at;
    this.ctx.features.push({ type: 'walk', id, x: x + ox, y: y + oy, z: z + oz, w, d, h, label });
    return this;
  }

  /** Stepped gable roof over x..x+w, y..y+d from layer z, ridge along `ridge` ('x' or 'y'). Gable ends in `ef`. Returns top layer + 1. */
  gable(x, y, z, w, d, f, ridge = 'x', ef = null) {
    const across = ridge === 'x' ? d : w;
    for (let k = 0; 2 * k < across; k++) {
      const n = across - 2 * k;
      if (ridge === 'x') {
        this.box(x, y + k, z + k, w, Math.min(2, n), 1, f).box(x, y + d - k - Math.min(2, n), z + k, w, Math.min(2, n), 1, f);
        if (ef) { this.box(x, y + k, z + k, 1, n, 1, ef); this.box(x + w - 1, y + k, z + k, 1, n, 1, ef); }
      } else {
        this.box(x + k, y, z + k, Math.min(2, n), d, 1, f).box(x + w - k - Math.min(2, n), y, z + k, Math.min(2, n), d, 1, f);
        if (ef) { this.box(x + k, y, z + k, n, 1, 1, ef); this.box(x + k, y + d - 1, z + k, n, 1, 1, ef); }
      }
      if (n <= 2) return z + k + 1;
    }
    return z + Math.ceil(across / 2);
  }
  /** Stepped hip roof (2-stud rings stepping in), capped solid. Returns top layer + 1. */
  hip(x, y, z, w, d, f) {
    for (let k = 0; ; k++) {
      const iw = w - 2 * k, id = d - 2 * k;
      if (iw <= 0 || id <= 0) return z + k;
      if (Math.min(iw, id) <= 4) { this.box(x + k, y + k, z + k, iw, id, 1, f); return z + k + 1; }
      this.walls(x + k, y + k, z + k, iw, id, 1, 2, f);
    }
  }
  /** Crenellations on the outer edge of a w×d block at layer z: 2 on, 2 off, corners on. */
  crenel(x, y, z, w, d, f) {
    const per = [];
    for (let i = x; i < x + w; i++) per.push([i, y]);
    for (let j = y + 1; j < y + d; j++) per.push([x + w - 1, j]);
    for (let i = x + w - 2; i >= x; i--) per.push([i, y + d - 1]);
    for (let j = y + d - 2; j > y; j--) per.push([x, j]);
    per.forEach(([i, j], n) => {
      const corner = (i === x || i === x + w - 1) && (j === y || j === y + d - 1);
      if (corner || Math.floor(n / 2) % 2 === 0) this.cell(i, j, z, f);
    });
    return this;
  }
}

class Ctx {
  constructor(id) { this.id = id; this.modules = []; this.features = []; }
  module(id, name, kind, at = [0, 0, 0], W = 64, D = 64) {
    const m = new Mod(this, id, name, kind, at, W, D);
    this.modules.push(m);
    return m;
  }
  /** A model must fit through a door to go in and out (`out`: direction out of the building). */
  fits(id, module, door, out) { this.features.push({ type: 'fits', id, module, door, out }); return this; }
}

/**
 * A batch model. meta: { id, name, category, size: quick|medium|big,
 * difficulty: easy|medium|hard, who: solo|together, blurb, play[], fixed[] }.
 * draw(ctx) adds the modules.
 */
export function model(meta, draw) {
  return Object.freeze({
    ...meta,
    build() {
      const ctx = new Ctx(meta.id);
      draw(ctx);
      return {
        modules: ctx.modules.map((m) => ({ id: m.id, name: m.name, kind: m.kind, at: m.at, off: m.off, shape: m.shape.trim(), pins: m.pins, note: m.note })),
        features: ctx.features,
      };
    },
  });
}

// ---------------------------------------------------------------- shared parts

/**
 * Brick-built wheels for a fixed display vehicle: a 2×2 block of `f` (black)
 * under each corner, 1 brick high, so the body stands on four "tyres". They
 * do not turn. Returns the layer the chassis starts on.
 */
export function fixedWheels(m, x, y, len, wid, f = 'Black', axles = null, rail = null) {
  const xs = axles || [x + 1, x + len - 3];
  for (const ax of xs) { m.box(ax, y, 0, 2, 2, 1, f); m.box(ax, y + wid - 2, 0, 2, 2, 1, f); }
  // A frame rail down the middle between the wheels, so the chassis above
  // is held all along and not just over the wheels.
  if (rail && wid > 4) m.box(x, y + 2, 0, len, wid - 4, 1, rail);
  return 1;
}

/**
 * A boat hull along x: `len` long, `wid` wide (even), `h` bricks deep, with
 * a flat stern at low x. The bow (high x) narrows one stud a side per stud
 * over its last `bowLen` studs, and the hull is hollow above the solid
 * bottom course (1-stud-thick sides) when `hollow`.
 */
export function hull(m, x, y, z, len, wid, h, f, { hollow = true, bowLen = null, deck = null } = {}) {
  const bl = bowLen ?? Math.max(1, wid / 2 - 1);
  for (let k = 0; k < h; k++) {
    // Flat stern (transom); the bow is pointed the same way on every course,
    // so every side brick sits squarely on the one below.
    for (let i = 0; i < len; i++) {
      const fromBow = len - 1 - i;
      // The last two studs share the narrowest width, so the tip is 2 long
      // and a 2×2 can lock it to the hull.
      const narrow = Math.min((wid - 2) / 2, Math.max(0, bl - Math.max(fromBow, 1) + 1));
      const y0 = y + narrow, w = wid - 2 * narrow;
      if (w <= 0) continue;
      const solid = !hollow || k === 0 || i === 0 || fromBow <= bl + 1;
      for (let j = 0; j < w; j++) if (solid || j === 0 || j === w - 1) m.cell(x + i, y0 + j, z + k, f);
    }
  }
  if (deck) {
    for (let i = 0; i < len; i++) for (let j = 0; j < wid; j++) if (m.has(x + i, y + j, z + h - 1)) m.cell(x + i, y + j, z + h, deck);
  }
  return z + h;
}

/**
 * A four-legged body: 2×2 legs (legH bricks tall, optional feet) at each x
 * in legXs on both sides, a belly frame over them (two 2-stud rails along
 * the body, so nothing hangs in the middle), then bodyH full courses of the
 * body, len × wid. Leg gaps of 4 or less and ends 2 or less past the legs
 * keep every rail brick on a firm grip. Returns the layer above the body.
 */
export function beast(m, { x = 0, y = 0, len, wid = 6, legXs, legH = 3, f, legF = f, bodyH = 2, belly = f }) {
  const xs = [...legXs].sort((a, b) => a - b);
  if (xs[0] - x > 2 || x + len - (xs[xs.length - 1] + 2) > 2) throw new Error(`${m.ctx.id}: body ends more than 2 studs past the legs`);
  for (let i = 1; i < xs.length; i++) if (xs[i] - (xs[i - 1] + 2) > 4) throw new Error(`${m.ctx.id}: legs more than 4 studs apart`);
  if (wid > 6) throw new Error(`${m.ctx.id}: a body wider than 6 needs inset legs`);
  for (const lx of xs) { m.box(lx, y, 0, 2, 2, legH, legF); m.box(lx, y + wid - 2, 0, 2, 2, legH, legF); }
  m.box(x, y, legH, len, 2, 1, belly).box(x, y + wid - 2, legH, len, 2, 1, belly);
  m.box(x, y, legH + 1, len, wid, bodyH, f);
  return legH + 1 + bodyH;
}
