// Your bricks by size and colour, and how a plan's bricks are matched to them.
//
// A colour key is one of:
//   '21'        an exact LEGO colour, by LEGO colour number (src/palette.js)
//   'mix-grey'  a mixed pile: bricks of one colour family not yet sorted into
//               exact shades (light and dark bluish grey together, say)
//   'any'       bricks whose colour was never recorded (quick counts, presets)
//
// Stock is { [brickSize]: { [colourKey]: count } }. Plans pick brick sizes
// from the size totals as before; afterwards every brick is given a colour
// from your stock (assignColors), and only bricks no stock can cover go on
// the shopping list, in the colour the design asks for.

import { BRICKS } from './bricks.js';
import { COLOR_BY_ID, LEGO_COLORS } from './palette.js';
import { ROLE_LEGO, ROLE_COLORS, WHITE } from './colors.js';

export const ANY = 'any';
export const MAX_COUNT = 99999;

// Colour families for mixed piles. `members` are the exact colours a pile of
// that family can hold; `rep` is the colour it is drawn in.
export const MIXED_GROUPS = Object.freeze([
  { key: 'mix-grey', name: 'Grey', rep: 194, members: [194, 199] },
  { key: 'mix-blue', name: 'Blue', rep: 23, members: [23, 140, 102, 212, 321, 322, 135] },
  { key: 'mix-red', name: 'Red', rep: 21, members: [21, 154] },
  { key: 'mix-green', name: 'Green', rep: 28, members: [28, 37, 119, 141, 151, 326, 330] },
  { key: 'mix-yellow', name: 'Yellow', rep: 24, members: [24, 191, 226] },
  { key: 'mix-orange', name: 'Orange', rep: 106, members: [106, 38, 402, 191] },
  { key: 'mix-brown', name: 'Brown', rep: 192, members: [192, 308, 312, 18] },
  { key: 'mix-tan', name: 'Tan', rep: 5, members: [5, 138, 283] },
  { key: 'mix-purple', name: 'Purple', rep: 268, members: [268, 324, 325, 124] },
  { key: 'mix-pink', name: 'Pink', rep: 222, members: [222, 221, 353] },
].map((g) => Object.freeze({ ...g, members: Object.freeze(g.members) })));
const GROUP_BY_KEY = new Map(MIXED_GROUPS.map((g) => [g.key, g]));

/** Is this a colour key the app understands? */
export function isColorKey(k) {
  return k === ANY || GROUP_BY_KEY.has(k) || (/^\d+$/.test(k) && !!COLOR_BY_ID[Number(k)]);
}

/**
 * What a colour key means, for display: { key, kind, label, short, hex, trans }.
 * kind: 'exact' | 'mixed' | 'any'. `hex` is null for 'any' (no colour known).
 */
export function colorInfo(k) {
  if (k === ANY) return { key: k, kind: 'any', label: 'Colour not set', short: 'Colour not set', hex: null, trans: false };
  const g = GROUP_BY_KEY.get(k);
  if (g) return { key: k, kind: 'mixed', label: `${g.name} (mixed shades)`, short: `${g.name} (mixed)`, hex: COLOR_BY_ID[g.rep].hex, trans: false };
  const c = COLOR_BY_ID[Number(k)];
  if (!c) return null;
  const label = c.common && c.common !== c.name ? `${c.name} (${c.id}) · ${c.common}` : `${c.name} (${c.id})`;
  return { key: k, kind: 'exact', label, short: c.common || c.name, hex: c.hex, trans: c.trans };
}

/** Every colour you can add to a size, in menu order: mixed piles, then solid, then transparent LEGO colours. */
export const COLOR_CHOICES = Object.freeze([
  ...MIXED_GROUPS.map((g) => g.key),
  ...LEGO_COLORS.filter((c) => !c.trans).map((c) => String(c.id)),
  ...LEGO_COLORS.filter((c) => c.trans).map((c) => String(c.id)),
]);

const clampCount = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_COUNT) : 0;
};

/**
 * A clean stock object: known sizes only, counts clamped to 0..MAX_COUNT,
 * zero entries dropped. A colour key the app no longer knows keeps its
 * bricks under 'any', so no brick is lost when the palette changes.
 */
export function cleanStock(raw) {
  const out = {};
  for (const b of BRICKS) {
    const src = raw && typeof raw === 'object' && raw[b.id] && typeof raw[b.id] === 'object' ? raw[b.id] : {};
    const row = {};
    for (const [k, v] of Object.entries(src)) {
      const n = clampCount(v);
      if (!n) continue;
      const key = isColorKey(k) ? k : ANY;
      row[key] = Math.min(MAX_COUNT, (row[key] || 0) + n);
    }
    out[b.id] = row;
  }
  return out;
}

/** Bricks of one size, all colours. */
export const sizeTotal = (row) => Object.values(row || {}).reduce((a, n) => a + n, 0);

/** Size totals of a stock: { '2x4': 368, ... } for every size. */
export function stockTotals(stock) {
  return Object.fromEntries(BRICKS.map((b) => [b.id, sizeTotal(stock && stock[b.id])]));
}

/** Stock for a size-only inventory: every brick's colour not set. */
export function stockFromSizes(inv) {
  const out = {};
  for (const b of BRICKS) {
    const n = clampCount(inv && inv[b.id]);
    out[b.id] = n ? { [ANY]: n } : {};
  }
  return out;
}

/** Totals by colour key across every size, largest first: [[key, n], ...]. */
export function colorTotals(stock) {
  const t = new Map();
  for (const row of Object.values(stock || {})) for (const [k, n] of Object.entries(row)) t.set(k, (t.get(k) || 0) + n);
  return [...t.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

// ---------------------------------------------------------------- matching

// Colour distance in CIE L*a*b* (D65), so "close" means close to the eye.
function lab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const LAB = new Map(LEGO_COLORS.map((c) => [c.id, lab(c.hex)]));
// A see-through brick standing in for a solid one (or the other way round)
// counts as this much further away, so glass prefers glass.
const TRANS_PENALTY = 40;

/** How far a stock colour is from the colour a brick wants (LEGO numbers). Lower is closer. */
export function colorDistance(wantId, key) {
  const want = COLOR_BY_ID[wantId];
  const g = GROUP_BY_KEY.get(key);
  const haveId = g ? g.rep : Number(key);
  const have = COLOR_BY_ID[haveId];
  if (!want || !have) return Infinity;
  const [l1, a1, b1] = LAB.get(want.id), [l2, a2, b2] = LAB.get(have.id);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) + (want.trans !== have.trans ? TRANS_PENALTY : 0);
}

/** The LEGO colour number a brick's part of the design asks for. */
export const wantedColor = (b) => ROLE_LEGO[b.role];

/**
 * Give each brick of a plan a colour from your stock. Returns new bricks,
 * each with `color` (hex to draw), `stock` (the colour key it comes from, or
 * null if bought) and `match`:
 *   exact  the colour the design asks for
 *   mixed  from a mixed pile of that colour's family
 *   any    from bricks whose colour is not set (drawn in the asked colour)
 *   swap   a different colour you have, the closest one available
 *   buy    none of this size left: bought in the asked colour
 * plus a report: how many bricks matched each way ({ exact, mixed, any,
 * swap, buy }), the stand-ins ({ swaps: [{ type, want, got, n }] }) and the
 * bricks to buy by size and colour ({ toBuy: [{ type, want, n }] }).
 *
 * Exact matches are made for every brick before any pile is spent on a
 * stand-in, so a stand-in never takes a brick another part needed exactly.
 */
export function assignColors(bricks, stock) {
  const out = bricks.map((b) => ({ ...b, color: null, stock: null, match: null }));
  const left = {};
  for (const b of BRICKS) left[b.id] = { ...((stock && stock[b.id]) || {}) };
  const take = (b, k, match, hex) => { left[b.type][k]--; b.stock = k; b.match = match; b.color = hex; };
  const want = (b) => wantedColor(b);
  const wantHex = (b) => ROLE_COLORS[b.role] || WHITE;
  const open = () => out.filter((b) => !b.match);

  // 1. Exact colour.
  for (const b of out) {
    const k = String(want(b));
    if (left[b.type][k] > 0) take(b, k, 'exact', COLOR_BY_ID[want(b)].hex);
  }
  // 2. A mixed pile of the same family (drawn in the asked colour: it is one of the pile's shades).
  for (const b of open()) {
    const id = want(b);
    const g = MIXED_GROUPS.find((m) => m.members.includes(id) && left[b.type][m.key] > 0);
    if (g) take(b, g.key, 'mixed', wantHex(b));
  }
  // 3. Bricks whose colour is not set: they may well be the right one.
  for (const b of open()) if (left[b.type][ANY] > 0) take(b, ANY, 'any', wantHex(b));
  // 4. Stand-ins: the closest pairs (asked colour, stock colour) first, per size.
  const swaps = new Map();
  for (const t of BRICKS) {
    const need = open().filter((b) => b.type === t.id);
    if (!need.length) continue;
    const pairs = [];
    const wants = [...new Set(need.map(want))];
    for (const [k, n] of Object.entries(left[t.id])) {
      if (n <= 0 || k === ANY) continue;
      for (const w of wants) pairs.push([colorDistance(w, k), w, k]);
    }
    pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
    for (const [, w, k] of pairs) {
      for (const b of need) {
        if (b.match || want(b) !== w || !(left[t.id][k] > 0)) continue;
        take(b, k, 'swap', colorInfo(k).hex);
        const sk = `${t.id}|${w}|${k}`;
        swaps.set(sk, (swaps.get(sk) || 0) + 1);
      }
    }
  }
  // 5. Whatever is left is bought, in the asked colour.
  const buys = new Map();
  for (const b of open()) {
    b.match = 'buy'; b.color = wantHex(b);
    const bk = `${b.type}|${want(b)}`;
    buys.set(bk, (buys.get(bk) || 0) + 1);
  }

  const counts = { exact: 0, mixed: 0, any: 0, swap: 0, buy: 0 };
  for (const b of out) counts[b.match]++;
  const order = (type) => BRICKS.findIndex((t) => t.id === type);
  const report = {
    ...counts,
    swaps: [...swaps.entries()].map(([sk, n]) => { const [type, w, k] = sk.split('|'); return { type, want: Number(w), got: k, n }; })
      .sort((a, b) => order(a.type) - order(b.type) || b.n - a.n),
    toBuy: [...buys.entries()].map(([bk, n]) => { const [type, w] = bk.split('|'); return { type, want: Number(w), n }; })
      .sort((a, b) => order(a.type) - order(b.type) || b.n - a.n),
  };
  return { bricks: out, report };
}

