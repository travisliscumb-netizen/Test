// Builds src/palette.js: the LEGO colours in production now, with LEGO's own
// colour numbers and names. Run when the palette should be refreshed; the
// output is committed, so the app has no build step.
// Usage: node tools/palette.mjs
//
// Sources, joined on the LDraw colour code (Rebrickable numbers its colours
// with the same codes):
//   * LDraw LDConfig.ldr: LEGO colour number and name ("taken directly from
//     LEGO Digital Designer", per the file), the RGB value, transparency and
//     material.
//   * Rebrickable colors.csv: the common (BrickLink-style) name, the last
//     year the colour appeared in a set, and how many parts use it.

import { gunzipSync } from 'node:zlib';
import { writeFile } from 'node:fs/promises';

const ROOT = new URL('..', import.meta.url).pathname;
const LDCONFIG = 'https://library.ldraw.org/library/official/LDConfig.ldr';
const COLORS_CSV = 'https://cdn.rebrickable.com/media/downloads/colors.csv.gz';
// Still in production: seen in a set this recently, on enough different parts
// that a builder can realistically own bricks in it.
const MIN_LAST_YEAR = 2025;
const MIN_PARTS = 3000;

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const ldconfig = (await get(LDCONFIG)).toString('utf8');
const csv = gunzipSync(await get(COLORS_CSV)).toString('utf8');
const updated = (ldconfig.match(/!LDRAW_ORG Configuration UPDATE (\S+)/) || [])[1] || 'unknown';

// LDConfig: an optional "// LEGOID n - Name" comment line, then the !COLOUR line it describes.
const ldraw = new Map();
let legoId = null;
for (const line of ldconfig.split(/\r?\n/)) {
  // Some colours list two LEGO numbers ("1 / 426 - White"); the first is the main one.
  const c = line.match(/\/\/\s*LEGOID\s+(\d+)(?:\s*\/\s*\d+)*\s*-\s*(.+?)\s*$/);
  if (c) { legoId = { id: Number(c[1]), name: c[2] }; continue; }
  const m = line.match(/!COLOUR\s+(\S+)\s+CODE\s+(\d+)\s+VALUE\s+#([0-9A-Fa-f]{6})\s+EDGE\s+#([0-9A-Fa-f]{6})(.*)$/);
  if (!m) { if (line.trim() && !/^0\s*$/.test(line)) legoId = null; continue; }
  const rest = m[5];
  ldraw.set(Number(m[2]), {
    ldrawName: m[1].replace(/_/g, ' '),
    hex: `#${m[3].toLowerCase()}`,
    trans: /\bALPHA\b/.test(rest),
    special: /\b(CHROME|PEARLESCENT|METAL|RUBBER|MATERIAL|LUMINANCE)\b/.test(rest),
    lego: legoId,
  });
  legoId = null;
}

const [head, ...rows] = csv.trim().split(/\r?\n/);
const cols = head.split(',');
const rebrickable = rows.map((r) => {
  // Names have no commas in this file; checked below.
  const v = r.split(',');
  if (v.length !== cols.length) throw new Error(`unexpected CSV row: ${r}`);
  return Object.fromEntries(cols.map((k, i) => [k, v[i]]));
});

const norm = (s) => s.toLowerCase().replace(/grey/g, 'gray').replace(/[^a-z0-9]/g, '');
const byName = new Map([...ldraw.values()].map((l) => [norm(l.ldrawName), l]));
const rgb = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const distance = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const picked = [];
for (const r of rebrickable) {
  const code = Number(r.id);
  if (Number(r.y2) < MIN_LAST_YEAR || Number(r.num_parts) < MIN_PARTS) continue;
  if (/glitter|speckle|glow|opal|pearl|metallic|chrome|satin|neon|no color|unknown/i.test(r.name)) continue;
  // Join on the name where the two catalogues agree on it. Otherwise on the
  // code, but only if the RGB values show it is the same colour (a few codes
  // differ between the catalogues; a few colours have different names).
  let l = byName.get(norm(r.name));
  if (!l) {
    const c = ldraw.get(code);
    if (c && distance(c.hex, r.rgb) < 48) l = c;
    else { console.warn(`skipped ${r.name} (code ${code}): no matching LDraw colour`); continue; }
  }
  if (!l.lego || l.special) continue;
  if ((r.is_trans === 'True') !== l.trans) { console.warn(`skipped code ${code}: transparency disagrees`); continue; }
  if (picked.some((p) => p.id === l.lego.id)) { console.warn(`skipped ${r.name}: LEGO ${l.lego.id} already listed`); continue; }
  picked.push({ id: l.lego.id, name: l.lego.name, common: r.name, hex: l.hex, trans: l.trans, parts: Number(r.num_parts) });
}

// Display order: neutrals light to dark, then by hue; transparent colours last.
function hsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}
const rank = (c) => {
  const { h, s, l } = hsl(c.hex);
  const neutral = s < 0.12 || l < 0.18; // greys, white, and the near-black "Black"
  return [c.trans ? 1 : 0, neutral ? 0 : 1, neutral ? -l : h, -l];
};
picked.sort((a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });

const ids = new Set();
for (const c of picked) { if (ids.has(c.id)) throw new Error(`duplicate LEGO id ${c.id}`); ids.add(c.id); }

const body = picked.map((c) => `  { id: ${c.id}, name: ${JSON.stringify(c.name)}, common: ${JSON.stringify(c.common)}, hex: '${c.hex}', trans: ${c.trans} },`).join('\n');
const out = `// The LEGO colour palette: colours in production now, with LEGO's own colour
// numbers and names, the common (BrickLink-style) name and an RGB value.
// Generated by tools/palette.mjs on ${new Date().toISOString().slice(0, 10)}; do not edit by hand.
// Sources: LDraw LDConfig.ldr (update ${updated}) for LEGO numbers, names and
// RGB; Rebrickable colors.csv for common names and production years.
// Kept: last seen in a set in ${MIN_LAST_YEAR} or later, on at least ${MIN_PARTS} parts.

export const LEGO_COLORS = Object.freeze([
${body}
].map(Object.freeze));

export const COLOR_BY_ID = Object.freeze(Object.fromEntries(LEGO_COLORS.map((c) => [c.id, c])));
export const SOLID_COLORS = Object.freeze(LEGO_COLORS.filter((c) => !c.trans));
export const TRANS_COLORS = Object.freeze(LEGO_COLORS.filter((c) => c.trans));
const BY_HEX = new Map(LEGO_COLORS.map((c) => [c.hex, c]));
/** The palette entry for a hex value, or undefined. */
export const colorByHex = (hex) => BY_HEX.get(String(hex).toLowerCase());
`;
await writeFile(`${ROOT}src/palette.js`, out);
console.log(`src/palette.js: ${picked.length} colours (${picked.filter((c) => c.trans).length} transparent)`);
