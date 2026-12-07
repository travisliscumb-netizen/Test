// SVG drawings as strings: brick icons, per-layer instruction plans, and
// isometric pictures of whole builds. Pure functions, no DOM.
//
// Viewpoint: the front of a build is its y = 0 side. Pictures look at it
// from the front right and above (camera towards +x, -y, +z), so you see the
// top, the front (-y) and the right side (+x). Layer plans are drawn as seen
// from above with the front at the bottom, matching the picture.

import { BRICK_BY_ID, TYPE_COLORS } from './bricks.js';

// Transparent LEGO colours (windows, lamps, water) are drawn see-through.
const GLASS_OPACITY = 0.55;
import { colorFor, isTrans, BASEPLATE_COLOR } from './colors.js';
import { KEY } from './tiler.js';

const f = (n) => Math.round(n * 1000) / 1000;

/** Earlier steps of a build are drawn in this grey; a step's new bricks get a dark outline. */
export const STEP_GREY = '#e1e5ea';
export const NEW_STROKE = '#14161a';

/** Blend two #rrggbb colours: t = 0 gives a, 1 gives b. */
export function mix(a, b, t) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** Scale a #rrggbb colour by a factor: below 1 darkens, above 1 lightens (clamped). */
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1))));
  return `#${((1 << 24) | (c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).slice(1)}`;
}

/**
 * A small 3D picture of one brick, seen from the front right like the
 * gallery pictures: three faces and its studs. `unit` is pixels per stud;
 * the colour defaults to the brick size's colour.
 */
export function brickIcon(id, unit = 14, color = TYPE_COLORS[id]) {
  const b = BRICK_BY_ID[id];
  const L = b.l, W = b.w, Z = 1.2, sh = 0.2125, sr = 0.3;
  const cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6);
  const p = (x, y, z) => [(x + y) * cos * unit, (x - y) * sin * unit - z * unit];
  const pts = (...q) => q.map((v) => p(...v).map(f).join(',')).join(' ');
  const edge = shade(color, 0.55);
  let svg = `<polygon points="${pts([0, 0, 0], [L, 0, 0], [L, 0, Z], [0, 0, Z])}" fill="${shade(color, 0.84)}"/>`
    + `<polygon points="${pts([L, 0, 0], [L, W, 0], [L, W, Z], [L, 0, Z])}" fill="${shade(color, 0.68)}"/>`
    + `<polygon points="${pts([0, 0, Z], [L, 0, Z], [L, W, Z], [0, W, Z])}" fill="${color}"/>`;
  // Studs, back to front so nearer ones overlap farther ones.
  const studs = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < L; x++) studs.push([x + 0.5, y + 0.5]);
  studs.sort((a, c) => (c[1] - c[0]) - (a[1] - a[0]));
  const rx = f(sr * Math.SQRT2 * cos * unit), ry = f(sr * Math.SQRT2 * sin * unit);
  for (const [x, y] of studs) {
    const [bx, by] = p(x, y, Z), ty = by - sh * unit;
    svg += `<path d="M${f(bx - rx)},${f(by)}A${rx},${ry} 0 0 0 ${f(bx + Number(rx))},${f(by)}L${f(bx + Number(rx))},${f(ty)}L${f(bx - rx)},${f(ty)}Z" fill="${shade(color, 0.76)}"/>`
      + `<ellipse cx="${f(bx)}" cy="${f(ty)}" rx="${rx}" ry="${ry}" fill="${shade(color, 1.12)}" stroke="${edge}" stroke-width="${f(unit * 0.04)}"/>`;
  }
  // Outline of the silhouette.
  svg += `<polygon points="${pts([0, 0, 0], [L, 0, 0], [L, W, 0], [L, W, Z], [0, W, Z], [0, 0, Z])}" fill="none" stroke="${edge}" stroke-width="${f(unit * 0.06)}" stroke-linejoin="round"/>`;
  const minX = 0, maxX = (L + W) * cos * unit;
  const minY = p(0, W, Z)[1] - sh * unit - unit * 0.2, maxY = p(L, 0, 0)[1];
  const m = unit * 0.12;
  const w = maxX - minX + 2 * m, h = maxY - minY + 2 * m;
  return `<svg class="brick-icon" viewBox="${f(minX - m)} ${f(minY - m)} ${f(w)} ${f(h)}" width="${f(w)}" height="${f(h)}" aria-hidden="true">${svg}</svg>`;
}

/**
 * Instruction plan for one layer, seen from above with the front at the
 * bottom: the layer below as a grey ghost, this layer's bricks in colour with
 * studs and a size label.
 */
export function layerPlan(plan, z, { colorMode = 'white', solid, unit = 24 } = {}) {
  const [W, D] = plan.footprintStuds;
  const pad = 0.5, foot = 1.1;
  const fy = (y, dy = 1) => D - y - dy; // flip so y = 0 (the front) is at the bottom
  const vb = `${-pad} ${-pad} ${W + 2 * pad} ${D + pad + foot}`;
  let out = `<svg class="layer-plan" viewBox="${vb}" width="${f((W + 2 * pad) * unit)}" height="${f((D + pad + foot) * unit)}" role="img" aria-label="Layer ${z + 1} plan, ${W} by ${D} studs, front at the bottom">`;
  out += `<rect x="0" y="0" width="${W}" height="${D}" fill="${plan.baseplate ? BASEPLATE_COLOR : 'var(--plan-bg, #e9edf2)'}" opacity="${plan.baseplate ? 0.32 : 1}"/>`;
  out += `<g stroke="var(--plan-grid, #c3cad3)" stroke-width="0.025">`;
  for (let x = 0; x <= W; x++) out += `<line x1="${x}" y1="0" x2="${x}" y2="${D}"/>`;
  for (let y = 0; y <= D; y++) out += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
  out += `</g>`;
  out += `<g fill="var(--plan-ghost, #b7bfc9)" stroke="var(--plan-ghost-edge, #98a2ae)" stroke-width="0.04">`;
  for (const b of plan.bricks) if (b.z === z - 1) out += `<rect x="${b.x + 0.05}" y="${fy(b.y, b.dy) + 0.05}" width="${b.dx - 0.1}" height="${b.dy - 0.1}" rx="0.08"/>`;
  out += `</g>`;
  for (const b of plan.bricks) {
    if (b.z !== z) continue;
    const c = colorFor(b, colorMode, solid), edge = shade(c, 0.55), y0 = fy(b.y, b.dy);
    const op = isTrans(c) ? ` fill-opacity="${GLASS_OPACITY + 0.15}"` : '';
    out += `<g class="pb" data-type="${b.type}"><rect x="${b.x + 0.06}" y="${y0 + 0.06}" width="${b.dx - 0.12}" height="${b.dy - 0.12}" rx="0.1" fill="${c}"${op} stroke="${edge}" stroke-width="0.08"/>`;
    for (let j = 0; j < b.dy; j++) for (let i = 0; i < b.dx; i++) {
      out += `<circle cx="${b.x + i + 0.5}" cy="${y0 + j + 0.5}" r="0.3" fill="${shade(c, 1.1)}"${op} stroke="${edge}" stroke-width="0.05"/>`;
    }
    const t = BRICK_BY_ID[b.type];
    if (b.dx * b.dy >= 2) {
      const cx = b.x + b.dx / 2, cy = y0 + b.dy / 2;
      const rot = b.dy > b.dx ? ` transform="rotate(90 ${cx} ${cy})"` : '';
      out += `<text x="${cx}" y="${cy}" dy="0.16" text-anchor="middle" font-size="0.46" font-weight="700" fill="#111" stroke="#fff" stroke-width="0.1" paint-order="stroke"${rot}>${t.w}×${t.l}</text>`;
    }
    out += `</g>`;
  }
  out += `<text x="${W / 2}" y="${D + 0.75}" text-anchor="middle" font-size="0.55" font-weight="700" fill="var(--plan-label, #5a6573)">▲ Front</text>`;
  return out + `</svg>`;
}

// Iso projection. One stud = 1 unit, one brick = HZ units tall.
const COS = Math.cos(Math.PI / 6), SIN = Math.sin(Math.PI / 6), HZ = 1.2;
const P = (x, y, z) => [(x + y) * COS, (x - y) * SIN - z * HZ];

// Wheels, in stud units (also used by the 3D view): radius, tyre width, and
// how far the chassis sits above the ground. A display choice, not a measurement.
export const WHEEL = Object.freeze({ radius: 0.9, width: 0.7, lift: 1.05 });
const TYRE = '#202226', HUB = '#c4c9cf';

/**
 * Isometric picture of a plan. Unit cubes are drawn far to near and only
 * their visible faces, so painter's order is exact for this viewpoint.
 * Brick seams are drawn where neighbouring cells belong to different
 * bricks, and studs on exposed tops when the picture is big enough to show them.
 *
 * `range` ({ start, end }) draws a building step: only bricks before `end`,
 * with the bricks before `start` (earlier steps) in grey and the step's own
 * bricks in colour with a bold outline.
 */
export function isoThumb(plan, { colorMode = 'white', solid, size = 160, studs = 'auto', range = null } = {}) {
  const pack = (x, y, z) => (z * KEY + y) * KEY + x;
  const owner = new Map();
  const colors = [];
  const glassy = [];
  const end = range ? Math.min(range.end, plan.bricks.length) : plan.bricks.length;
  const start = range ? range.start : 0;
  plan.bricks.forEach((b, i) => {
    if (i >= end) return;
    const c = colorFor(b, colorMode, solid);
    colors.push(i < start ? mix(c, STEP_GREY, 0.8) : c);
    glassy.push(isTrans(c));
    for (let j = 0; j < b.dy; j++) for (let k = 0; k < b.dx; k++) owner.set(pack(b.x + k, b.y + j, b.z), i);
  });
  const lift = plan.wheels ? WHEEL.lift / HZ : 0; // in layers
  const list = [];
  for (const [k, i] of owner) {
    const x = k % KEY, y = Math.floor(k / KEY) % KEY, z = Math.floor(k / (KEY * KEY));
    list.push([x, y, z, i]);
  }
  list.sort((a, b) => (a[0] - a[1] + a[2]) - (b[0] - b[1] + b[2]) || a[2] - b[2] || a[0] - b[0]);
  const same = (x, y, z, i) => owner.get(pack(x, y, z)) === i;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const pt = (x, y, z) => {
    const [px, py] = P(x, y, z + lift);
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
    return `${f(px)},${f(py)}`;
  };
  const out = [];
  const poly = (pts, fill, glass = false) => out.push(`<polygon points="${pts.map((p) => pt(...p)).join(' ')}" fill="${fill}"${glass ? ` fill-opacity="${GLASS_OPACITY}"` : ''}/>`);

  if (plan.baseplate) {
    const n = plan.baseplate.size, t = 0.12;
    poly([[0, 0, 0], [n, 0, 0], [n, n, 0], [0, n, 0]], BASEPLATE_COLOR);
    poly([[n, 0, -t], [n, n, -t], [n, n, 0], [n, 0, 0]], shade(BASEPLATE_COLOR, 0.72));
    poly([[0, 0, -t], [n, 0, -t], [n, 0, 0], [0, 0, 0]], shade(BASEPLATE_COLOR, 0.84));
  }

  // Wheels: a tyre and hub disc on each end of every axle.
  // yFace is the tyre side facing the viewer (-y); the other side is drawn first, darker.
  const wheelDiscs = (ax, yFace) => {
    const cx = ax + 1, zc = -lift + WHEEL.radius / HZ, r = WHEEL.radius, rz = WHEEL.radius / HZ;
    const ring = (rr, rrz, y) => Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return [cx + rr * Math.cos(a), y, zc + rrz * Math.sin(a)];
    });
    poly(ring(r, rz, yFace + WHEEL.width), shade(TYRE, 0.8));
    poly(ring(r, rz, yFace), TYRE);
    poly(ring(r * 0.5, rz * 0.5, yFace - 0.01), HUB);
  };
  const axles = plan.wheels ? plan.wheels.axles : [];
  for (const a of axles) wheelDiscs(a.x, a.y + a.w + 0.15);

  const stroke = 'rgba(0,0,0,.32)';
  const span = Math.max(plan.footprintStuds[0], plan.footprintStuds[1], (plan.layers || 1) * HZ);
  // The default stroke is 1/700 of the picture; a new brick's outline is a
  // fixed share of a stud, so it reads at any model size.
  const newWidth = 0.09;
  const tops = list.filter(([x, y, z]) => !owner.has(pack(x, y, z + 1))).length;
  const drawStuds = studs === true || (studs === 'auto' && size / span >= 5 && tops <= 900);
  const sr = 0.3 * Math.SQRT2, srx = f(sr * COS), sry = f(sr * SIN), sh = 1.7 / 8;

  for (const [x, y, z, i] of list) {
    const c = colors[i], g = glassy[i];
    const top = !owner.has(pack(x, y, z + 1));
    const right = !owner.has(pack(x + 1, y, z));
    const front = !owner.has(pack(x, y - 1, z));
    if (top) poly([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], c, g);
    if (right) poly([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]], shade(c, 0.7), g);
    if (front) poly([[x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1]], shade(c, 0.84), g);
    // Seams: an edge is drawn where the face meets a different brick or air.
    let d = '';
    const seg = (a, b) => { d += `M${pt(...a)}L${pt(...b)}`; };
    if (top) {
      if (!same(x - 1, y, z, i)) seg([x, y, z + 1], [x, y + 1, z + 1]);
      if (!same(x + 1, y, z, i)) seg([x + 1, y, z + 1], [x + 1, y + 1, z + 1]);
      if (!same(x, y - 1, z, i)) seg([x, y, z + 1], [x + 1, y, z + 1]);
      if (!same(x, y + 1, z, i)) seg([x, y + 1, z + 1], [x + 1, y + 1, z + 1]);
    }
    if (front) {
      seg([x, y, z], [x + 1, y, z]);
      if (!same(x - 1, y, z, i)) seg([x, y, z], [x, y, z + 1]);
      if (!same(x + 1, y, z, i)) seg([x + 1, y, z], [x + 1, y, z + 1]);
      if (!top) seg([x, y, z + 1], [x + 1, y, z + 1]);
    }
    if (right) {
      seg([x + 1, y, z], [x + 1, y + 1, z]);
      if (!same(x, y - 1, z, i)) seg([x + 1, y, z], [x + 1, y, z + 1]);
      if (!same(x, y + 1, z, i)) seg([x + 1, y + 1, z], [x + 1, y + 1, z + 1]);
      if (!top) seg([x + 1, y, z + 1], [x + 1, y + 1, z + 1]);
    }
    if (d) out.push(range && i >= start ? `<path d="${d}" fill="none" stroke="${NEW_STROKE}" stroke-width="${f(newWidth)}"/>` : `<path d="${d}" fill="none" stroke="${stroke}"/>`);
    if (top && drawStuds) {
      const [bx, by] = P(x + 0.5, y + 0.5, z + 1 + lift);
      const ty = by - sh;
      const op = g ? ` fill-opacity="${GLASS_OPACITY}"` : '';
      out.push(`<path d="M${f(bx - sr * COS)},${f(by)}A${srx},${sry} 0 0 0 ${f(bx + sr * COS)},${f(by)}L${f(bx + sr * COS)},${f(ty)}L${f(bx - sr * COS)},${f(ty)}Z" fill="${shade(c, 0.74)}"${op}/>`
        + `<ellipse cx="${f(bx)}" cy="${f(ty)}" rx="${srx}" ry="${sry}" fill="${shade(c, 1.12)}"${op}/>`);
    }
  }
  for (const a of axles) wheelDiscs(a.x, a.y - 0.15 - WHEEL.width);

  if (!out.length) return `<svg class="iso" viewBox="0 0 1 1" width="${size}" height="${size}"></svg>`;
  const w = maxX - minX, h = maxY - minY, m = Math.max(w, h) * 0.05;
  return `<svg class="iso" viewBox="${f(minX - m)} ${f(minY - m)} ${f(w + 2 * m)} ${f(h + 2 * m)}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<g stroke-width="${f(Math.max(w, h) / 700)}" stroke-linejoin="round" stroke-linecap="round">${out.join('')}</g></svg>`;
}
