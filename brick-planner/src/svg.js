// SVG drawings as strings: brick icons, per-layer instruction plans, and
// isometric thumbnails for build ideas. Pure functions, no DOM.

import { BRICK_BY_ID, TYPE_COLORS } from './bricks.js';
import { colorFor, BASEPLATE_COLOR } from './colors.js';
import { KEY } from './tiler.js';

const f = (n) => Math.round(n * 1000) / 1000;

/** Darken a #rrggbb colour by a factor (0..1). */
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Top view of one brick type with studs, sized by stud count. */
export function brickIcon(id, unit = 14) {
  const b = BRICK_BY_ID[id];
  const w = b.l * unit, h = b.w * unit, color = TYPE_COLORS[id];
  let studs = '';
  for (let j = 0; j < b.w; j++) for (let i = 0; i < b.l; i++) {
    studs += `<circle cx="${f((i + 0.5) * unit)}" cy="${f((j + 0.5) * unit)}" r="${f(unit * 0.3)}" fill="${color}" stroke="${shade(color, 0.7)}" stroke-width="1"/>`;
  }
  return `<svg class="brick-icon" viewBox="-1 -1 ${w + 2} ${h + 2}" width="${w + 2}" height="${h + 2}" aria-hidden="true">`
    + `<rect x="0" y="0" width="${w}" height="${h}" rx="2" fill="${color}" stroke="${shade(color, 0.6)}" stroke-width="1.5"/>${studs}</svg>`;
}

/**
 * Instruction plan for one layer: the previous layer as a grey ghost, this
 * layer's bricks in colour with studs and a size label.
 */
export function layerPlan(plan, z, { colorMode = 'white', solid, unit = 24 } = {}) {
  const [W, D] = plan.footprintStuds;
  const pad = 0.5;
  const vb = `${-pad} ${-pad} ${W + 2 * pad} ${D + 2 * pad}`;
  let out = `<svg class="layer-plan" viewBox="${vb}" width="${(W + 2 * pad) * unit}" height="${(D + 2 * pad) * unit}" role="img" aria-label="Layer ${z + 1} plan, ${W} by ${D} studs">`;
  if (plan.baseplate) out += `<rect x="0" y="0" width="${W}" height="${D}" fill="${BASEPLATE_COLOR}" opacity="0.35"/>`;
  // Grid
  out += `<g stroke="#2d333b" stroke-width="0.02">`;
  for (let x = 0; x <= W; x++) out += `<line x1="${x}" y1="0" x2="${x}" y2="${D}"/>`;
  for (let y = 0; y <= D; y++) out += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
  out += `</g>`;
  // Ghost of the layer below
  out += `<g fill="#3a414a" stroke="#4b535d" stroke-width="0.04">`;
  for (const b of plan.bricks) if (b.z === z - 1) out += `<rect x="${b.x + 0.05}" y="${b.y + 0.05}" width="${b.dx - 0.1}" height="${b.dy - 0.1}" rx="0.08"/>`;
  out += `</g>`;
  // This layer
  for (const b of plan.bricks) {
    if (b.z !== z) continue;
    const c = colorFor(b, colorMode, solid), edge = shade(c, 0.55);
    out += `<g class="pb" data-type="${b.type}"><rect x="${b.x + 0.06}" y="${b.y + 0.06}" width="${b.dx - 0.12}" height="${b.dy - 0.12}" rx="0.1" fill="${c}" stroke="${edge}" stroke-width="0.08"/>`;
    for (let j = 0; j < b.dy; j++) for (let i = 0; i < b.dx; i++) {
      out += `<circle cx="${b.x + i + 0.5}" cy="${b.y + j + 0.5}" r="0.3" fill="${c}" stroke="${edge}" stroke-width="0.05"/>`;
    }
    const t = BRICK_BY_ID[b.type];
    if (b.dx * b.dy >= 2) {
      const cx = b.x + b.dx / 2, cy = b.y + b.dy / 2;
      const label = `${t.w}×${t.l}`;
      const rot = b.dy > b.dx ? ` transform="rotate(90 ${cx} ${cy})"` : '';
      out += `<text x="${cx}" y="${cy}" dy="0.16" text-anchor="middle" font-size="0.46" font-weight="700" fill="#111" stroke="#fff" stroke-width="0.1" paint-order="stroke"${rot}>${label}</text>`;
    }
    out += `</g>`;
  }
  return out + `</svg>`;
}

/**
 * Isometric voxel thumbnail. Unit cubes are drawn far-to-near (x + y + z
 * ascending), and only faces whose neighbour is empty, so painter's order is
 * exact for this viewing direction.
 */
export function isoThumb(plan, { colorMode = 'white', solid, size = 160 } = {}) {
  const cells = new Map(); // "x,y,z" packed -> colour
  const pack = (x, y, z) => (z * KEY + y) * KEY + x;
  for (const b of plan.bricks) {
    const c = colorFor(b, colorMode, solid);
    for (let j = 0; j < b.dy; j++) for (let i = 0; i < b.dx; i++) cells.set(pack(b.x + i, b.y + j, b.z), c);
  }
  const cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6), hz = 1.2;
  const P = (x, y, z) => [(x - y) * cos, (x + y) * sin - z * hz];
  const list = [];
  for (const [k, c] of cells) {
    const x = k % KEY, y = Math.floor(k / KEY) % KEY, z = Math.floor(k / (KEY * KEY));
    list.push([x, y, z, c]);
  }
  list.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]) || a[2] - b[2]);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const polys = [];
  const poly = (pts, fill) => {
    const s = pts.map(([x, y, z]) => { const [px, py] = P(x, y, z); minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); return `${f(px)},${f(py)}`; }).join(' ');
    polys.push(`<polygon points="${s}" fill="${fill}"/>`);
  };
  if (plan.baseplate) { // the plate's top face and its two front edges, under everything
    const n = plan.baseplate.size, t = 0.15;
    poly([[0, 0, 0], [n, 0, 0], [n, n, 0], [0, n, 0]], BASEPLATE_COLOR);
    poly([[n, 0, -t], [n, n, -t], [n, n, 0], [n, 0, 0]], shade(BASEPLATE_COLOR, 0.78));
    poly([[0, n, -t], [n, n, -t], [n, n, 0], [0, n, 0]], shade(BASEPLATE_COLOR, 0.62));
  }
  for (const [x, y, z, c] of list) {
    if (!cells.has(pack(x, y, z + 1))) poly([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], c);
    if (!cells.has(pack(x + 1, y, z))) poly([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]], shade(c, 0.78));
    if (!cells.has(pack(x, y + 1, z))) poly([[x, y + 1, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], shade(c, 0.62));
  }
  if (!polys.length) return `<svg class="iso" viewBox="0 0 1 1" width="${size}" height="${size}"></svg>`;
  const w = maxX - minX, h = maxY - minY, m = Math.max(w, h) * 0.04;
  return `<svg class="iso" viewBox="${f(minX - m)} ${f(minY - m)} ${f(w + 2 * m)} ${f(h + 2 * m)}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<g stroke="rgba(0,0,0,.18)" stroke-width="${f(Math.max(w, h) / 900)}" stroke-linejoin="round">${polys.join('')}</g></svg>`;
}
