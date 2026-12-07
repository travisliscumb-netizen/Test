// Voxel geometry shared by every build generator: the Shape container and
// the primitives builds are made of (rings, discs, roofs, battlements).
//
// A Shape is a stack of layers, one brick tall each. A layer maps grid cells
// (one stud square) to a role such as 'wall' or 'roof'. The role decides the
// colour in the multicolour view, and the tiler never lets one brick cover
// two roles. Generators keep every overhang to one stud, which a brick can
// always bridge from the layer below.

import { key, KEY } from './tiler.js';

export class Shape {
  constructor(width, depth) {
    this.width = width;
    this.depth = depth;
    this.layers = [];
    this.baseplate = 0; // stud size of the baseplate under the build, 0 = none
    this.trees = 0;     // trees actually planted (may be fewer than asked)
    this.wheels = [];   // axles under a vehicle: { x, y, w } = 2 studs from x along the length, w studs wide from y
  }
  layer(z) {
    while (this.layers.length <= z) this.layers.push(new Map());
    return this.layers[z];
  }
  add(x, y, z, role) {
    if (x < 0 || y < 0 || z < 0 || x >= this.width || y >= this.depth) return;
    this.layer(z).set(key(x, y), role);
  }
  remove(x, y, z) {
    if (z >= 0 && z < this.layers.length) this.layers[z].delete(key(x, y));
  }
  has(x, y, z) {
    return z >= 0 && z < this.layers.length && this.layers[z].has(key(x, y));
  }
  get(x, y, z) {
    return z >= 0 && z < this.layers.length ? this.layers[z].get(key(x, y)) : undefined;
  }
  /** Change the role of a cell that is already filled. */
  paint(x, y, z, role) {
    if (this.has(x, y, z)) this.layers[z].set(key(x, y), role);
  }
  rect(x0, y0, w, d, z, role) {
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) this.add(x, y, z, role);
  }
  ring(x0, y0, w, d, t, z, role) {
    for (let y = y0; y < y0 + d; y++) for (let x = x0; x < x0 + w; x++) {
      if (x < x0 + t || x >= x0 + w - t || y < y0 + t || y >= y0 + d - t) this.add(x, y, z, role);
    }
  }
  addWheel(x, y, w) { this.wheels.push({ x, y, w }); }
  /** Drop trailing empty layers (a cut can leave the top layer empty). */
  trim() {
    while (this.layers.length && this.layers[this.layers.length - 1].size === 0) this.layers.pop();
    return this;
  }
  get height() { return this.layers.length; }
  cellCount() { let n = 0; for (const l of this.layers) n += l.size; return n; }
  /** Footprint bounding box of occupied cells across all layers. */
  bounds() {
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
    for (const l of this.layers) for (const k of l.keys()) {
      const x = k % KEY, y = Math.floor(k / KEY);
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
    return maxX < 0 ? { x: 0, y: 0, w: 0, d: 0 } : { x: minX, y: minY, w: maxX - minX + 1, d: maxY - minY + 1 };
  }
}

export const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Integer ladder lo..hi of params with `k` set to each value. */
export function ladderOf(p, k, lo, hi, step = 1) {
  const out = [];
  for (let v = lo; v <= hi; v += step) out.push({ ...p, [k]: v });
  return out;
}

/** Deterministic 0..1 hash of integer coordinates, for "random" detail that never changes. */
export function hash3(x, y, z, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 974634541) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A rectangle's perimeter cells in order, clockwise from the top-left. */
export function perimeter(x0, y0, w, d) {
  const out = [];
  for (let x = x0; x < x0 + w; x++) out.push([x, y0]);
  for (let y = y0 + 1; y < y0 + d; y++) out.push([x0 + w - 1, y]);
  for (let x = x0 + w - 2; x >= x0; x--) out.push([x, y0 + d - 1]);
  for (let y = y0 + d - 2; y > y0; y--) out.push([x0, y]);
  return out;
}

/** Crenellations along a rectangle's outer edge: 2 on, 2 off, corners always on. */
export function battlements(s, x0, y0, w, d, z, role) {
  const corners = new Set([key(x0, y0), key(x0 + w - 1, y0), key(x0, y0 + d - 1), key(x0 + w - 1, y0 + d - 1)]);
  perimeter(x0, y0, w, d).forEach(([x, y], i) => {
    if (corners.has(key(x, y)) || Math.floor(i / 2) % 2 === 0) s.add(x, y, z, role);
  });
}

/** Stepped hip roof: 2-wide rings stepping in one stud per layer, capped solid. Returns the layer above the roof. */
export function hipRoof(s, x0, y0, w, d, z0, role) {
  for (let k = 0; ; k++) {
    const iw = w - 2 * k, id = d - 2 * k;
    if (iw <= 0 || id <= 0) return z0 + k;
    if (Math.min(iw, id) <= 4) { s.rect(x0 + k, y0 + k, iw, id, z0 + k, role); return z0 + k + 1; }
    s.ring(x0 + k, y0 + k, iw, id, 2, z0 + k, role);
  }
}

/**
 * Stepped gable roof, ridge along the longer side; gable ends are wall-thick
 * and take `wallRole`. `steep` > 0 holds each of the first `steep` insets for
 * two layers, which gives a barn-style (gambrel) profile. Returns the layer
 * above the roof.
 */
export function gableRoof(s, x0, y0, w, d, t, z0, roofRole, wallRole, steep = 0) {
  const alongX = w >= d;
  const span = alongX ? d : w;
  const run = alongX ? w : d;
  const put = (along, across, z, role) => (alongX ? s.add(x0 + along, y0 + across, z, role) : s.add(x0 + across, y0 + along, z, role));
  const insets = [];
  for (let k = 0; span - 2 * k > 0; k++) { insets.push(k); if (k < steep) insets.push(k); }
  for (let i = 0; i < insets.length; i++) {
    const k = insets[i], z = z0 + i;
    const lo = k, hi = span - k;
    if (hi - lo <= 4) {
      for (let a = 0; a < run; a++) for (let c = lo; c < hi; c++) put(a, c, z, roofRole);
      return z + 1;
    }
    for (let a = 0; a < run; a++) for (const c of [lo, lo + 1, hi - 2, hi - 1]) put(a, c, z, roofRole);
    for (let c = lo; c < hi; c++) for (let a = 0; a < t; a++) { put(a, c, z, wallRole); put(run - 1 - a, c, z, wallRole); }
  }
  return z0 + insets.length;
}

/** Flat roof: one solid layer. Spans up to 16 studs, which a brick from each wall can reach. */
export function flatRoof(s, x0, y0, w, d, z, role, parapetRole = null) {
  s.rect(x0, y0, w, d, z, role);
  if (parapetRole) s.ring(x0, y0, w, d, 1, z + 1, parapetRole);
  return z + (parapetRole ? 2 : 1);
}

// ------------------------------------------------------------------ round shapes
// A disc of diameter D (in studs) holds the cells whose centres lie within
// D/2 of the disc's centre. (cx, cy) is the centre in grid units, so a disc
// of even diameter starting at x0 has cx = x0 + D/2.

export function inDisc(x, y, cx, cy, D) {
  const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = D / 2;
  return dx * dx + dy * dy <= r * r + 0.01;
}

export function disc(s, cx, cy, D, z, role) {
  const r = Math.ceil(D / 2) + 1;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (inDisc(x, y, cx, cy, D)) s.add(x, y, z, role);
  }
}

/**
 * Cells of a round wall of thickness t: in the D disc but not the D - 2t
 * disc. Where the wall steps diagonally (two cells touching only at a
 * corner), the outer of the two missing cells is added: bricks can't join
 * across a corner, so without it the wall would split into separate columns.
 */
function ringSet(cx, cy, D, t) {
  const set = new Map();
  const r = Math.ceil(D / 2) + 1;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (inDisc(x, y, cx, cy, D) && !inDisc(x, y, cx, cy, D - 2 * t)) set.set(`${x},${y}`, [x, y]);
  }
  const dist = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
  for (const [x, y] of [...set.values()]) {
    for (const dy of [1, -1]) {
      if (!set.has(`${x + 1},${y + dy}`) || set.has(`${x + 1},${y}`) || set.has(`${x},${y + dy}`)) continue;
      const [a, b] = [[x + 1, y], [x, y + dy]];
      const pick = dist(...a) >= dist(...b) ? a : b;
      set.set(`${pick[0]},${pick[1]}`, pick);
    }
  }
  return [...set.values()];
}

/** Round wall of thickness t. */
export function circleRing(s, cx, cy, D, t, z, role) {
  for (const [x, y] of ringSet(cx, cy, D, t)) s.add(x, y, z, role);
}

/** Cells of a 1-thick round wall, sorted by angle, for crenellations and windows. */
export function ringCells(cx, cy, D) {
  return ringSet(cx, cy, D, 1)
    .map(([x, y]) => [x, y, Math.atan2(y + 0.5 - cy, x + 0.5 - cx)])
    .sort((a, b) => a[2] - b[2]);
}

/** Round battlements: every other pair of outer cells around the ring. */
export function roundBattlements(s, cx, cy, D, z, role) {
  ringCells(cx, cy, D).forEach(([x, y], i) => { if (Math.floor(i / 2) % 2 === 0) s.add(x, y, z, role); });
}

/** Stepped cone: discs shrinking by 2 per layer. Returns the layer above the tip. */
export function cone(s, cx, cy, D, z0, role, hold = 1) {
  let z = z0;
  for (let d = D; d >= 1; d -= 2) for (let h = 0; h < hold; h++) disc(s, cx, cy, d, z++, role);
  return z;
}

/**
 * A round shape turned on a lathe: one diameter per layer from z0 up. Solid
 * discs, or rings `wall` studs thick when `wall` > 0 (a solid floor is laid
 * first so the ring has something to stand on). Diameters should change by
 * at most 2 per layer (one stud on each side) so every course is held.
 *
 * A round course that is wider than the one below cannot be laid: at each
 * diagonal step two overhanging studs and the corner between them all need
 * the same two held studs. A square that grows does work (its corner is one
 * 2 × 2 on the held diagonal stud), so a course that grows, and the course
 * under it, are laid square; and so is anything 4 studs or less across (a
 * 4-stud disc is a plus sign, which cannot sit on a 2 × 2).
 * Returns the layer above the top.
 */
export function lathe(s, cx, cy, diameters, z0, role, wall = 0) {
  const grows = (i) => i > 0 && diameters[i] > diameters[i - 1];
  diameters.forEach((d, i) => {
    if (d <= 0) return;
    const z = z0 + i;
    const square = d <= 4 || grows(i) || grows(i + 1);
    const ring = wall > 0 && i > 0 && d > 2 * wall + 1;
    if (square) {
      const x0 = Math.round(cx - d / 2), y0 = Math.round(cy - d / 2);
      if (ring) s.ring(x0, y0, d, d, wall, z, role); else s.rect(x0, y0, d, d, z, role);
    } else if (ring) circleRing(s, cx, cy, d, wall, z, role);
    else disc(s, cx, cy, d, z, role);
  });
  return z0 + diameters.length;
}

/** Scale a shape by a whole number: every cell becomes k × k × k cells. Wheels scale too. */
export function scaleShape(src, k) {
  if (k === 1) return src;
  const s = new Shape(src.width * k, src.depth * k);
  src.layers.forEach((layer, z) => {
    for (const [key, role] of layer) {
      const x = key % 4096, y = Math.floor(key / 4096);
      for (let dz = 0; dz < k; dz++) s.rect(x * k, y * k, k, k, z * k + dz, role);
    }
  });
  s.wheels = src.wheels.map((w) => ({ x: w.x * k, y: w.y * k, w: w.w * k }));
  return s;
}
