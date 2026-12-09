// Inventory files: read and write the "brick-vault-inventory-v1" JSON format.
//
//   { "format": "brick-vault-inventory-v1", "asOf": "2026-12-06",
//     "bricks": { "2x4": { "Bright Red (21)": 27, "Grey": 75, "Unsorted": 4 }, ... },
//     "wheelSets": 10, "baseplates": { "32x32": 1 },
//     "specialty": { "Windows, frames and panes": 54, ... } }
//
// Colour names are matched in this order:
//   1. "Name (21)": a LEGO colour number in brackets (what export writes)
//   2. a colour family (Grey, Blue, Red, Green, Yellow, Orange, Brown, Tan,
//      Purple, Pink), with or without "(mixed)": a mixed pile. Plain family
//      names mean grouped shades in this format, so "Green" is the family,
//      not LEGO's "Green" (Dark Green, 28)
//   3. a LEGO colour name ("Bright Red"), then a common name ("Light Bluish
//      Gray"), then a few everyday names ("Clear", "Translucent yellow")
//   4. "Unsorted", "Any", "Mixed", "Unknown": colour not set
// A name matching none of these is loaded as colour not set and reported.
// Specialty items are kept in the file only; a line with "wheel" in its name
// is read as wheel sets, unless the file gives "wheelSets" itself.
//
// An ownership file ("brick-vault-owned-inventory-v1") reads the same way:
// its "bricks" are everything owned. Square thin baseplates the app knows
// (16, 32, 48) are also read from "foundations.verifiedFoundations"; other
// foundations are reported as kept in the file.

import { BRICK_BY_ID, BASEPLATE_BY_SIZE, BASEPLATES, BRICKS, WHEEL_SET } from './bricks.js';
import { LEGO_COLORS, COLOR_BY_ID } from './palette.js';
import { ANY, MIXED_GROUPS, MAX_COUNT, cleanStock, sizeTotal } from './stock.js';

export const FORMAT = 'brick-vault-inventory-v1';
export const OWNED_FORMAT = 'brick-vault-owned-inventory-v1';

const norm = (s) => String(s).toLowerCase().replace(/gray/g, 'grey').replace(/[^a-z0-9]+/g, ' ').trim();

const NAMES = new Map();
const addName = (name, key) => { const n = norm(name); if (n && !NAMES.has(n)) NAMES.set(n, key); };
for (const g of MIXED_GROUPS) { addName(g.name, g.key); addName(`${g.name} mixed`, g.key); addName(`${g.name} mixed shades`, g.key); }
for (const c of LEGO_COLORS) addName(c.name, String(c.id));
for (const c of LEGO_COLORS) addName(c.common, String(c.id));
for (const [name, id] of [['clear', 40], ['trans clear', 40], ['translucent', 40], ['translucent clear', 40], ['transparent clear', 40],
  ['translucent yellow', 44], ['transparent yellow', 44], ['trans yellow', 44], ['translucent red', 41], ['translucent blue', 43],
  ['translucent green', 48], ['translucent orange', 182], ['light grey', 194], ['dark grey', 199], ['bright light orange', 191],
  ['earth green', 141], ['dark purple', 268], ['lime green', 119], ['reddish brown', 192], ['dark tan', 138], ['dark red', 154],
  ['dark blue', 140], ['bright pink', 222], ['dark pink', 221], ['medium azure', 322], ['dark azure', 321],
  ['translucent light blue', 42], ['trans light blue', 42], ['transparent light blue', 42],
  ['translucent dark pink', 113], ['trans dark pink', 113], ['transparent dark pink', 113]]) addName(name, String(id));
for (const n of ['unsorted', 'any', 'mixed', 'unknown', 'colour not set', 'color not set', 'not set', 'other']) addName(n, ANY);

/** The colour key for a colour name in a file, or null if it means nothing to the app. */
export function colorKeyFor(name) {
  const m = /\((\d+)\)\s*$/.exec(String(name));
  if (m && COLOR_BY_ID[Number(m[1])]) return m[1];
  return NAMES.get(norm(name)) ?? null;
}

/** "2x4", "4 x 2", "2×4" → "2x4" (short side first), or null for a size the app doesn't have. */
export function sizeKeyFor(name) {
  const m = /^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/i.exec(String(name));
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])].sort((p, q) => p - q);
  const id = `${a}x${b}`;
  return BRICK_BY_ID[id] ? id : null;
}

const count = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_COUNT) : 0;
};

/**
 * Read an inventory file. Returns { stock, parts, report } where parts holds
 * wheel sets and baseplates by part id, and report says what was loaded,
 * what was guessed and what was left out. Throws on anything that is not an
 * inventory file.
 */
export function parseInventory(text) {
  let data;
  try { data = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('This file is not valid JSON.'); }
  if (!data || typeof data !== 'object' || !data.bricks || typeof data.bricks !== 'object') {
    throw new Error('This is not an inventory file: it has no "bricks" section.');
  }
  if (data.format && data.format !== FORMAT && data.format !== OWNED_FORMAT) throw new Error(`Unknown inventory format "${String(data.format).slice(0, 60)}".`);
  const raw = {};
  const report = { bricks: 0, sizes: 0, unknownColors: [], skippedSizes: [], ignored: [], wheelsFrom: null, asOf: typeof data.asOf === 'string' ? data.asOf.slice(0, 40) : '' };
  for (const [sizeName, colors] of Object.entries(data.bricks)) {
    const size = sizeKeyFor(sizeName);
    const n0 = colors && typeof colors === 'object' ? Object.values(colors).reduce((a, v) => a + count(v), 0) : count(colors);
    if (!size) { if (n0) report.skippedSizes.push([String(sizeName).slice(0, 40), n0]); continue; }
    const row = raw[size] || (raw[size] = {});
    // A size may also be a plain number: that many bricks, colour not set.
    const entries = colors && typeof colors === 'object' ? Object.entries(colors) : [[ANY, colors]];
    for (const [name, v] of entries) {
      const n = count(v);
      if (!n) continue;
      let k = name === ANY ? ANY : colorKeyFor(name);
      if (!k) { report.unknownColors.push([String(name).slice(0, 40), n]); k = ANY; }
      row[k] = (row[k] || 0) + n;
    }
  }
  const stock = cleanStock(raw);
  for (const b of BRICKS) {
    const n = sizeTotal(stock[b.id]);
    if (n) { report.bricks += n; report.sizes++; }
  }

  const parts = Object.fromEntries([...BASEPLATES.map((p) => [p.id, 0]), [WHEEL_SET.id, 0]]);
  if (data.baseplates && typeof data.baseplates === 'object') {
    for (const [name, v] of Object.entries(data.baseplates)) {
      const m = /^\s*(\d+)\s*(?:[x×*]\s*\1)?\s*$/.exec(String(name));
      const plate = m && BASEPLATE_BY_SIZE[Number(m[1])];
      if (plate) parts[plate.id] = count(v);
      else if (count(v)) report.ignored.push([`${String(name).slice(0, 40)} baseplate`, count(v)]);
    }
  }
  const found = data.foundations && Array.isArray(data.foundations.verifiedFoundations) ? data.foundations.verifiedFoundations : [];
  if (!(data.baseplates && typeof data.baseplates === 'object')) {
    for (const f of found) {
      const n = count(f && f.count);
      if (!n) continue;
      const m = /^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/.exec(String(f.size));
      const plate = m && m[1] === m[2] && /baseplate/i.test(String(f.kind)) && BASEPLATE_BY_SIZE[Number(m[1])];
      if (plate) parts[plate.id] += n;
      else report.ignored.push([`${String(f.size).slice(0, 20)} ${String(f.kind || 'foundation').toLowerCase().slice(0, 30)}`, n]);
    }
  }
  if (data.wheelSets !== undefined) parts[WHEEL_SET.id] = count(data.wheelSets);
  if (data.specialty && typeof data.specialty === 'object') {
    for (const [name, v] of Object.entries(data.specialty)) {
      const n = count(v);
      if (!n) continue;
      if (data.wheelSets === undefined && /wheel/i.test(name)) {
        parts[WHEEL_SET.id] += n;
        report.wheelsFrom = String(name).slice(0, 60);
      } else report.ignored.push([String(name).slice(0, 60), n]);
    }
  }
  return { stock, parts, report };
}

/** The name a colour key is written under: "Bright Red (21)", "Grey", "Unsorted". */
export function colorNameFor(k) {
  if (k === ANY) return 'Unsorted';
  const g = MIXED_GROUPS.find((m) => m.key === k);
  if (g) return g.name;
  const c = COLOR_BY_ID[Number(k)];
  return c ? `${c.name} (${c.id})` : 'Unsorted';
}

/** Write an inventory file for a stock and the other parts you counted. */
export function exportInventory(stock, inventory, asOf = new Date().toISOString().slice(0, 10)) {
  const bricks = {};
  for (const b of BRICKS) {
    const row = (stock && stock[b.id]) || {};
    const keys = Object.keys(row).filter((k) => row[k] > 0).sort((a, c) => row[c] - row[a] || (a < c ? -1 : 1));
    if (keys.length) bricks[b.id] = Object.fromEntries(keys.map((k) => [colorNameFor(k), row[k]]));
  }
  const baseplates = {};
  for (const p of BASEPLATES) if (inventory[p.id] > 0) baseplates[`${p.size}x${p.size}`] = inventory[p.id];
  return JSON.stringify({
    format: FORMAT,
    asOf,
    notes: 'Exported from Brick Planner. Colour names ending in (number) are exact LEGO colours; a plain family name (Grey, Blue...) is a pile of mixed shades; Unsorted is colour not recorded.',
    bricks,
    wheelSets: inventory[WHEEL_SET.id] || 0,
    baseplates,
  }, null, 2);
}

/** One line saying what an import did, for the status message. */
export function describeImport({ report, parts }) {
  const fmt = (n) => Number(n).toLocaleString();
  const out = [`Loaded ${fmt(report.bricks)} bricks in ${report.sizes} sizes`];
  const plates = BASEPLATES.reduce((a, p) => a + parts[p.id], 0);
  if (parts[WHEEL_SET.id]) out.push(`${fmt(parts[WHEEL_SET.id])} wheel set${parts[WHEEL_SET.id] === 1 ? '' : 's'}${report.wheelsFrom ? ` (read from "${report.wheelsFrom}")` : ''}`);
  if (plates) out.push(`${fmt(plates)} baseplate${plates === 1 ? '' : 's'}`);
  let text = `${out.join(', ')}${report.asOf ? `, counted ${report.asOf}` : ''}.`;
  if (report.unknownColors.length) text += ` Colours not recognised, loaded as colour not set: ${report.unknownColors.map(([n, c]) => `${n} (${fmt(c)})`).join(', ')}.`;
  if (report.skippedSizes.length) text += ` Sizes the app doesn't have, left out: ${report.skippedSizes.map(([n, c]) => `${n} (${fmt(c)})`).join(', ')}.`;
  if (report.ignored.length) text += ` Kept in the file but not used here: ${report.ignored.map(([n, c]) => `${n} (${fmt(c)})`).join(', ')}.`;
  return text;
}

